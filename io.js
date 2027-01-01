'use strict';
const fs=require('node:fs'), f=fs.promises, path=require('node:path'), crypto=require('node:crypto'),R=require('./record');
const records=/\.(?:rois|scoring|3d)\.json$/i;
const readable=/\.(?:czi|nd2|lif|dv|r3d|tiff?|btf|tf8|png|jpe?g|bmp|gif|webp|mp4|m4v|mov|avi|log|txt|xml|ome|csv|tsv|asc|abf|atf|wcp|edr|smr|dat|ibw|pxp|axgd|axgx|rhd|nwb|wav)$/i;
const outputs=/(?:\.csv|\.xlsx|_source\.txt|\.avi|\.mp4|\.png|\.svg|\.pptx|\.tiff?|\.zip)$/i;
const isResult=p=>outputs.test(p)&&!/_source\.txt$/i.test(p);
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
  return {fd,abort,async finish(size,before){ // before: what has to be on the disk before the file gets its name; it returns the way back
    try {
      if(size!=null&&(await fd.stat()).size!==size)throw Error('Incomplete output');
      await fd.sync();await fd.close();const back=before&&await before(tmp);
      try{await retry(()=>f.rename(tmp,dest));}catch(e){await back?.().catch(()=>{});throw e;}
    }catch(e){await abort();throw e;}
  }};
}
async function atomic(dest,data) {
  const t=await openTemp(dest);
  try{await t.fd.writeFile(data);await t.finish();}
  catch(e){await t.abort();throw e;}
}
// Every window reads through the same four threads, and a network drive can keep a thread waiting for minutes. So one drive never gets all of them.
const turns=new Map(),home=process.platform==='win32'?path.parse(__dirname).root.toLowerCase():'/';
const drive=p=>process.platform==='win32'?path.parse(p).root.toLowerCase():/^\/(?:Volumes|mnt|net|(?:run\/)?media\/[^/]+)\/[^/]+/.exec(p)?.[0]||'/';
async function turn(p,fn){
  const k=drive(p),q=turns.get(k)||{on:0,wait:[]},most=k===home?3:2;turns.set(k,q);
  if(q.on>=most)await new Promise(r=>q.wait.push(r));else q.on++; // whoever is done hands the place on
  try{return await fn();}finally{const next=q.wait.shift();if(next)next();else if(!--q.on)turns.delete(k);}
}
async function metadata(p) {
  try {const st=await turn(p,()=>f.stat(p));return {size:st.size,mtime:st.mtimeMs,dir:st.isDirectory()};}
  catch(e){if(e.code==='ENOENT')return null;throw e;}
}
class Scope {
  constructor(profile,books){this.profile=profile;this.books=books;this.hash=!!books;} // books: keeps the records (proof.js)
  roots=new Set(); saves=new Set(); streams=new Map(); parts=new Map(); results=new Set(); // folders made by ZN Viewer for one batch run
  grant(p) {
    const real=fs.realpathSync(p),dir=fs.statSync(real).isDirectory()?real:path.dirname(real);
    this.roots.add(dir);
  }
  ready=Promise.resolve();
  allow(p) { // as grant, without holding up the other windows while a network drive answers; resolve() waits for it
    const r=(async()=>{const real=await f.realpath(p);this.roots.add((await f.stat(real)).isDirectory()?real:path.dirname(real));return true;})().catch(()=>false);
    this.ready=Promise.all([this.ready,r]);return r;
  }
  save(p){
    this.saves.add(path.join(fs.realpathSync(path.dirname(p)),path.basename(p)));
  }
  // Every result has a record of its settings. It is handed over before the result, and this is the one way out for all formats, also for
  // those added later. With hash verification on, nothing is written without it; with it off, the settings still go beside the file as text.
  told=new Map(); folders=new Map(); last=new Map(); hash=true;
  async checked(o){ // what the page says about an export
    const text=v=>typeof v==='string',list=(v,ok,n=2e5)=>v==null||Array.isArray(v)&&v.length<=n&&v.every(ok),file=g=>text(g?.file)&&/^[0-9a-f]{64}$/.test(g.sha256)&&Number.isSafeInteger(g.size);
    if(!text(o?.text)||o.text.trim().length<8)throw Error('Not saved: the record of the settings is missing');
    if(o.text.length>5e7||!text(o.program)||!list(o.sources,text)||!list(o.given,file)||!list(o.inputs,file)||!list(o.also,text)||!list(o.previous,v=>/^[\w-]{10,60}$/.test(v),100)||!list(o.manual,v=>text(v)&&v.length<500,5000)||o.code!=null&&(!text(o.code)||o.code.length>400000)||
      !list(o.copies,c=>/^[\w.-]{1,80}_(regions_used\.json|sample_table_used\.(csv|tsv|txt))$/.test(c?.name),10)||o.name!=null&&!/^[\w.-]{1,80}$/.test(o.name)||o.data!=null&&JSON.stringify(o.data).length>5e7)throw Error('Invalid record');
    const at=async g=>({file:path.isAbsolute(g.file)?await this.resolve(g.file):path.basename(g.file),size:g.size,sha256:g.sha256}),all=async(v,f)=>{const a=[];for(const x of v||[])a.push(await f(x));return a;};
    return {settings:o.text.replace(/\s+$/,'').split(/\r?\n/),program:o.program.slice(0,80),addon:o.addon||null,code:o.code??null,data:o.data||null,model:o.model||null,previous:o.previous||[],manual:o.manual||[],hash:this.hash,embed:o.embed!==false,history:o.history!==false,elsewhere:text(o.elsewhere)?path.basename(o.elsewhere):'',
      sources:await all(o.sources,p=>this.resolve(p)),given:await all(o.given,at),inputs:await all(o.inputs,at),also:await all(o.also,p=>this.resolve(p,'stat')),copies:(o.copies||[]).map(c=>({name:c.name,data:text(c.data)?c.data:Buffer.from(c.data)}))};
  }
  async record(p,o){
    if(o==='template'){const q=await this.resolve(p,'save');if(!/\.csv$/i.test(q))throw Error('Only an empty table to fill in needs no record');this.told.set(q,{empty:true});return null;}
    if(!this.books)throw Error('No records here');const c=await this.checked(o);let r;
    if(o.folder){const dir=await this.resolve(p);if(!c||!o.name||!(await metadata(dir))?.dir)throw Error('Invalid record');r=await this.books.begin({...c,folder:dir,name:o.name});this.folders.set(dir,r);if(r.hash)await this.books.save(r);}
    else{const files=[];for(const q of [p].flat())files.push(await this.resolve(q,'save'));if(!files.length||!files.every(isResult)||files.some(q=>path.dirname(q)!==path.dirname(files[0])))throw Error('Invalid record');r=await this.books.begin({...c,files});for(const q of files)this.told.set(q,r);}
    return {id:r.doc?.id||'',inside:r.hash&&c.embed?R.ascii(r.inside):'',file:r.at};
  }
  recordOf(file){
    if(!this.books||!isResult(file))return null;const r=this.told.get(file)||this.folders.get(path.dirname(file));
    if(!r&&this.hash)throw Error('Not saved: the record of the settings is missing');return r||null;
  }
  async put(file,t,size){ // t: a file under its temporary name
    const r=this.recordOf(file);if(!r||r.empty)await t.finish(size);
    else{await t.finish(size,tmp=>this.books.result(r,file,tmp));this.last.delete(file);this.last.set(file,r);while(this.last.size>50)this.last.delete(this.last.keys().next().value);}
    this.told.delete(file);if(r&&!r.empty)await this.books.written(r,file);
  }
  async whole(file,data){ // a result in one piece
    const r=this.recordOf(file);let b=typeof data==='string'?Buffer.from(data):Buffer.from(data);
    if(/\.xlsx$/i.test(file)){const s=r?.o?R.clean(r.o.settings,r.hash?r.names:[]):[];b=R.xlsx(String(data),[...s,'',...(r?.hash?['Hash verification: on','Record ID: '+r.doc.id]:['Hash verification: off'])]);}
    else if(r?.hash&&r.o.embed){const c=/\.png$/i.test(file)&&b.length<4e7?R.pngHash(b):null;b=R.embed(file,b,c?JSON.stringify({...JSON.parse(r.inside),content_sha256:c}):r.inside);}
    const t=await openTemp(file);try{await t.fd.writeFile(b);}catch(e){await t.abort();throw e;}await this.put(file,t);
  }
  async own(p,data,o){ // a result whose place the main process knows itself: the gel page and the plot window
    if(!isResult(p)&&!/\.pdf$/i.test(p))throw Error('Invalid file');const c=await this.checked(o),r=await this.books.begin({...c,files:[p]});this.told.set(p,r);
    if(/\.pdf$/i.test(p)){const t=await openTemp(p);await t.fd.writeFile(r.hash&&c.embed?R.embed(p,data,r.inside):data);await t.finish(null,tmp=>this.books.result(r,p,tmp));this.told.delete(p);await this.books.written(r,p);}else await this.whole(p,data);
  }
  async exportTo(p){ // a file the user has just named in the save dialog, and nothing else
    const dest=path.join(await f.realpath(path.dirname(path.resolve(p))),path.basename(p));
    if(!this.saves.has(dest))throw Error('Choose the file in ZN Viewer first');
    return dest;
  }
  async resolve(p,kind='read') {
    if(typeof p!=='string'||!path.isAbsolute(p))throw Error('Absolute path required');
    await this.ready;const q=path.resolve(p),dir=await turn(q,()=>f.realpath(path.dirname(q))),dest=path.join(dir,path.basename(q));
    const real=await turn(q,()=>f.realpath(dest)).catch(e=>{if(e.code==='ENOENT')return dest;throw e;});
    const permitted=[...this.roots].some(root=>within(root,real));
    if(kind==='save'||kind==='stat') {
      for(const s of this.saves) {
        const stem=s.replace(/\.(csv|xlsx|avi|mp4|png|svg|pptx|tiff?)$/i,'');
        if(real===dest && outputs.test(dest) && (dest===s||dest===s.replace(/\.txt$/i,'')+'_source.txt'||(/\.tif$/i.test(s)&&dest===stem+'_names.csv')||dest===stem.replace(/_counts$/i,'')+'_marks'+path.extname(s)||
          (dest.startsWith(stem)&&/^(?:_[\w.-]+)?\.tiff?$/i.test(dest.slice(stem.length)))||
          (dest.startsWith(s)&&/^\.(csv|xlsx|avi|mp4|png|svg|tiff?)$/i.test(dest.slice(s.length)))))return dest;
      }
    }
    if(!permitted || (kind==='save' && (dest!==real||!records.test(dest)&&!/(?:\.csv|_source\.txt)$/i.test(dest)&&!(/\.(?:png|tif)$/i.test(dest)&&this.results.has(path.dirname(dest))))))throw Error('Choose the file or folder in ZN Viewer first');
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
    if(this.profile&&op==='figure'){ // the last figure of the Figure tab; it can bring back only files that were open when it was kept
      const dest=path.join(this.profile,'last-figure.json');
      if(p!=null){
        const rows=JSON.parse(p).rows,files=[];if(!Array.isArray(rows)||rows.length>100)throw Error('Invalid figure');
        for(const r of rows)files.push(await this.resolve(r.path));
        return atomic(dest,JSON.stringify({files,text:p}));
      }
      try{
        const v=JSON.parse(await f.readFile(dest,'utf8'));
        for(const file of v.files)if(await f.realpath(file).catch(()=>null)===file)this.roots.add(path.dirname(file));
        return v.text;
      }catch{return null;}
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
      this.streams.delete(p);if(op==='close')return t.file?this.put(t.file,t,a).catch(async e=>{await t.abort();throw e;}):t.finish(a);if(t.file)this.told.delete(t.file);return t.abort();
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
    if(op==='mode'){this.hash=p!==false;return;}
    if(op==='record')return this.record(p,a);
    if(op==='recordEnd'){const dir=await this.resolve(p),r=this.folders.get(dir);if(!r)throw Error('Invalid record');this.folders.delete(dir);if(a==null)return;const c=await this.checked(a);await this.books.finish(r,{...c,hash:r.hash});return r.at;}
    if(op==='recordAdd'){const r=this.last.get(await this.resolve(p,'save'));if(!r||typeof a!=='string'||a.length>500)throw Error('Invalid record');return this.books.add(r,a);}
    if(op==='copied'){const c=await this.checked(b);return this.books.copied(typeof a==='string'?a:Buffer.from(a),c);}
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
        const h=await turn(file,()=>f.open(file,fs.constants.O_RDONLY|fs.constants.O_NOFOLLOW));
        try{
          const buf=new Uint8Array(b);let i=0;
          while(i<b){const {bytesRead:n}=await turn(file,()=>h.read(buf,i,b-i,a+i));if(!n)break;i+=n;}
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
        if(!records.test(file)&&!/(?:\.csv|\.xlsx|\.svg|_source\.txt)$/i.test(file))throw Error('Invalid table');
        return isResult(file)?this.whole(file,String(a)):atomic(file,String(a));
      case 'bytes':
        if(!/\.(?:png|zip|pptx)$/i.test(file))throw Error('Invalid picture');
        return this.whole(file,a);
      case 'open':
        if(!/\.(?:csv|avi|mp4|tiff?)$/i.test(file))throw Error('Invalid stream');
        this.recordOf(file);return this.start(file,true);
      default:throw Error('Unknown file operation');
    }
  }
  async start(file,result) {
    const id=crypto.randomUUID(),t=await openTemp(file);if(result)t.file=file;this.streams.set(id,t);return id;
  }
  dispose(){for(const t of this.streams.values())t.abort();this.streams.clear();}
}
module.exports={Scope,atomic,turn};
