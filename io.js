'use strict';
const fs=require('node:fs'), f=fs.promises, path=require('node:path'), crypto=require('node:crypto');
const records=/\.(?:rois|scoring|3d)\.json$/i;
const readable=/\.(?:czi|nd2|lif|dv|r3d|tiff?|btf|tf8|png|jpe?g|bmp|gif|webp|log|txt|xml|ome|csv|tsv|asc|abf|atf|wcp|edr|smr|dat|ibw|pxp|axgd|axgx|rhd|nwb|wav)$/i;
const outputs=/(?:\.csv|(?:_processing|_source)\.txt|\.avi|\.mp4|\.png|\.svg|\.tiff?|\.zip)$/i;
const within=(dir,p)=>p===dir||p.startsWith(dir+path.sep);
const hash=value=>crypto.createHash('sha256').update(value).digest('hex');
async function retry(fn) {
  for(let n=0;;n++)try{return await fn();}
  catch(e){if(n>=16||!['EBUSY','EAGAIN','EMFILE','EPERM'].includes(e.code))throw e;
    await new Promise(r=>setTimeout(r,Math.min(400,40*(n+1))));}
}
async function openTemp(dest) {
  const tmp=dest+'.'+crypto.randomUUID()+'.partial';
  const fd=await retry(()=>f.open(tmp,'wx',0o600));
  const abort=async()=>{await fd.close().catch(()=>{});await f.unlink(tmp).catch(()=>{});};
  return {fd,abort,async finish(size){
    try {
      if(size!=null&&(await fd.stat()).size!==size)throw Error('Incomplete output');
      await fd.sync();await fd.close();await retry(()=>f.rename(tmp,dest));
    }catch(e){await abort();throw e;}
  }};
}
async function atomic(dest,data) {
  const t=await openTemp(dest);
  try{await t.fd.writeFile(data);await t.finish();}
  catch(e){await t.abort();throw e;}
}
async function metadata(p) {
  try {const st=await f.stat(p);return {size:st.size,mtime:st.mtimeMs,dir:st.isDirectory()};}
  catch(e){if(e.code==='ENOENT')return null;throw e;}
}
class Scope {
  constructor(profile){this.profile=profile;}
  roots=new Set(); saves=new Set(); streams=new Map(); parts=new Map(); results=new Set(); // folders made by ZN Viewer for one batch run
  grant(p) {
    const real=fs.realpathSync(p),dir=fs.statSync(real).isDirectory()?real:path.dirname(real);
    this.roots.add(dir);
  }
  save(p){
    this.saves.add(path.join(fs.realpathSync(path.dirname(p)),path.basename(p)));
  }
  async exportTo(p){ // a file the user has just named in the save dialog, and nothing else
    const dest=path.join(await f.realpath(path.dirname(path.resolve(p))),path.basename(p));
    if(!this.saves.has(dest))throw Error('Choose the file in ZN Viewer first');
    return dest;
  }
  async resolve(p,kind='read') {
    if(typeof p!=='string'||!path.isAbsolute(p))throw Error('Absolute path required');
    const q=path.resolve(p),dir=await f.realpath(path.dirname(q)),dest=path.join(dir,path.basename(q));
    const real=await f.realpath(dest).catch(e=>{if(e.code==='ENOENT')return dest;throw e;});
    const permitted=[...this.roots].some(root=>within(root,real));
    if(kind==='save'||kind==='stat') {
      for(const s of this.saves) {
        const stem=s.replace(/\.(csv|avi|mp4|png|svg|tiff?)$/i,'');
        if(real===dest && outputs.test(dest) && (dest===s||dest===stem+'_processing.txt'||dest===s.replace(/\.txt$/i,'')+'_source.txt'||(/\.tif$/i.test(s)&&dest===stem+'_names.csv')||dest===stem.replace(/_counts$/i,'')+'_marks.csv'||
          (dest.startsWith(stem)&&/^(?:_[\w.-]+)?\.tiff?$/i.test(dest.slice(stem.length)))||
          (dest.startsWith(s)&&/^\.(csv|avi|mp4|png|svg|tiff?)$/i.test(dest.slice(s.length)))))return dest;
      }
    }
    if(!permitted || (kind==='save' && (dest!==real||!records.test(dest)&&!/(?:\.csv|(?:_processing|_source)\.txt)$/i.test(dest)&&!(/\.(?:png|tif)$/i.test(dest)&&this.results.has(path.dirname(dest))))))throw Error('Choose the file or folder in ZN Viewer first');
    return real;
  }
  async run(op,p,a,b) {
    if(this.profile&&(op==='recent'||op==='remember')){
      const dest=path.join(this.profile,'recent-image-folder.json');
      if(op==='remember'){
        const root=await this.resolve(p);
        if((await metadata(root))?.dir)await atomic(dest,JSON.stringify(root));
        return;
      }
      try{
        const root=JSON.parse(await f.readFile(dest,'utf8'));
        if(await f.realpath(root)===root&&(await metadata(root))?.dir){this.roots.add(root);return root;}
      }catch{}
      return null;
    }
    if(op==='close'||op==='abort'||op==='chunk'||op==='appendPart') {
      const t=this.streams.get(p);
      if(!t)throw Error('Stream closed');
      if(op==='chunk'){
        const data=Buffer.from(a);
        for(let i=0;i<data.length;){
          const {bytesWritten:n}=await t.fd.write(data,i,data.length-i,b==null?null:b+i);
          if(!n)throw Error('Short write');i+=n;
        }
        return;
      }
      if(op==='appendPart'){
        const part=this.parts.get(a)?.[b];if(!part||!['long','responses','rois'].includes(b))throw Error('Unknown batch file');
        if(await f.realpath(part)!==part)throw Error('Invalid batch part');
        for await(const chunk of fs.createReadStream(part,{flags:fs.constants.O_RDONLY|fs.constants.O_NOFOLLOW}))
          for(let i=0;i<chunk.length;){const {bytesWritten:n}=await t.fd.write(chunk,i,chunk.length-i,null);if(!n)throw Error('Short write');i+=n;} // explicit appends at the current position
        return;
      }
      this.streams.delete(p);return op==='close'?t.finish(a):t.abort();
    }
    if(op==='partOpen'){
      const dest=this.parts.get(p)?.[a];if(!dest||!['long','responses','rois'].includes(a))throw Error('Unknown table');
      if(await f.realpath(path.dirname(dest))!==path.dirname(dest))throw Error('Invalid batch folder');
      return this.start(dest);
    }
    if(op==='checkpoint'||op==='resume'){
      const out=await this.resolve(p), key=hash(JSON.stringify(a)),dir=path.join(out,'.zn-batch-v2');
      if(!await metadata(dir))await f.mkdir(dir,{recursive:true,mode:0o700});
      if(await f.realpath(dir)!==dir)throw Error('Invalid batch folder');
      const file=path.join(dir,key),parts={long:file+'.long.csv',responses:file+'.responses.csv',rois:file+'.rois.csv'};
      this.parts.set(key,parts);
      const files=[...Object.values(parts),...b.map(name=>path.join(out,path.basename(name)))];
      const signature=async()=>JSON.stringify(await Promise.all(files.map(async v=>{
        if((await f.lstat(v)).isSymbolicLink())throw Error('Unexpected symbolic link');
        return metadata(v);
      })));
      const marker=file+'.done';
      if(op==='checkpoint'){await atomic(marker,await signature());return;}
      let done=false;
      try{done=!(await f.lstat(marker)).isSymbolicLink()&&await f.readFile(marker,'utf8')===await signature();}catch{}
      return {key,done};
    }
    if(op==='results'){ // a new, empty folder for one batch run: never an existing one
      if(typeof a!=='string'||!/^[a-z0-9-]{2,41}_results_\d{8}_\d{6}$/.test(a))throw Error('Invalid folder name');
      const parent=await this.resolve(p);let dir=path.join(parent,a);
      for(let i=2;;i++)try{await f.mkdir(dir);break;}catch(e){if(e.code!=='EEXIST'||i>50)throw e;dir=path.join(parent,a+'_'+i);}
      this.results.add(dir);return dir;
    }
    const kind=['textWrite','remove','open','bytes'].includes(op)?'save':op==='stat'?'stat':'read';
    let file;
    try{file=await this.resolve(p,kind);}catch(e){if(op==='stat')return null;throw e;}
    switch(op) {
      case 'stat':return metadata(file);
      case 'dir':{
        const list=await f.readdir(file,{withFileTypes:true}),out=[];
        for(let i=0;i<list.length;i+=64){
          await Promise.all(list.slice(i,i+64).map(async d=>{
            if(d.isDirectory())out.push({name:d.name,dir:true});
            else if(d.isFile()){const st=await metadata(path.join(file,d.name)).catch(()=>null);if(st)out.push({...st,name:d.name});}
          }));
        }
        return out;
      }
      case 'read':{
        if(!readable.test(file)||![a,b].every(v=>Number.isSafeInteger(v)&&v>=0)||b>1024**3)throw Error('Invalid image range');
        const h=await f.open(file,fs.constants.O_RDONLY|fs.constants.O_NOFOLLOW);
        try{
          const buf=new Uint8Array(b);let i=0;
          while(i<b){const {bytesRead:n}=await h.read(buf,i,b-i,a+i);if(!n)break;i+=n;}
          return i===b?buf.buffer:buf.buffer.slice(0,i);
        }finally{await h.close();}
      }
      case 'text':
        if(!records.test(file))throw Error('Invalid record');
        try{return await f.readFile(file,'utf8');}catch(e){if(e.code==='ENOENT')return null;throw e;}
      case 'remove':
        if(!records.test(file))throw Error('Invalid record');
        await f.unlink(file).catch(e=>{if(e.code!=='ENOENT')throw e;});return;
      case 'textWrite':
        if(!records.test(file)&&!/(?:\.csv|\.svg|(?:_processing|_source)\.txt)$/i.test(file))throw Error('Invalid table');
        return atomic(file,String(a));
      case 'bytes':
        if(!/\.(?:png|zip)$/i.test(file))throw Error('Invalid picture');
        return atomic(file,Buffer.from(a));
      case 'open':
        if(!/\.(?:csv|avi|mp4|tiff?)$/i.test(file))throw Error('Invalid stream');
        return this.start(file);
      default:throw Error('Unknown file operation');
    }
  }
  async start(file) {
    const id=crypto.randomUUID();this.streams.set(id,await openTemp(file));return id;
  }
  dispose(){for(const t of this.streams.values())t.abort();this.streams.clear();}
}
module.exports={Scope,atomic};
