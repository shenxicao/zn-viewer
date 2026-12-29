'use strict';
// Fingerprints (SHA-256) of raw files and exported results, and the check of them later. Files are only read here;
// the one file written is NAME_fingerprint.json beside the results. A worker thread reads, so that windows stay quick.
const {Worker,isMainThread,parentPort}=require('node:worker_threads');
const fs=require('node:fs'), f=fs.promises, path=require('node:path'), crypto=require('node:crypto');
const sha=v=>crypto.createHash('sha256').update(v).digest('hex');

if(!isMainThread){
  let stop=0;
  parentPort.on('message',async m=>{
    if(m.stop){stop=m.stop;return;}
    try{
      const st=await f.stat(m.path);if(!st.isFile())throw Error('not a file');
      const fd=await f.open(m.path,'r'),h=crypto.createHash('sha256'),buf=Buffer.allocUnsafe(4<<20);let n=0,told=0;
      try{for(;;){
        if(stop===m.id)throw Error('stopped');
        const {bytesRead}=await fd.read(buf,0,buf.length,n);if(!bytesRead)break;h.update(buf.subarray(0,bytesRead));n+=bytesRead;
        if(Date.now()-told>250){told=Date.now();parentPort.postMessage({id:m.id,done:n,size:st.size});}
      }}finally{await fd.close();}
      const now=await f.stat(m.path);if(now.size!==st.size||now.mtimeMs!==st.mtimeMs||n!==st.size)throw Error('it changed while it was read');
      parentPort.postMessage({id:m.id,sha256:h.digest('hex')});
    }catch(e){parentPort.postMessage({id:m.id,error:e.code==='ENOENT'?'not found':e.message});}
  });
}

let worker=null,count=0;const waiting=new Map();
function start(){
  if(worker)return worker;
  worker=new Worker(__filename);
  const fail=e=>{worker=null;for(const w of waiting.values())w.no(Error(e?.message||'the reader stopped'));waiting.clear();};
  worker.on('error',fail);worker.on('exit',()=>{if(waiting.size)fail();worker=null;});
  worker.on('message',m=>{const w=waiting.get(m.id);if(!w)return;if(m.done!=null){w.progress?.(m.done,m.size);return;}waiting.delete(m.id);m.error?w.no(Error(m.error)):w.yes(m.sha256);});
  worker.unref(); // after the handlers: adding them would keep the program alive
  return worker;
}
function read(file,progress){ // -> {result, stop()}
  const w=start(),id=++count,result=new Promise((yes,no)=>waiting.set(id,{yes,no,progress}));w.postMessage({id,path:file});
  return {result,stop:()=>w.postMessage({stop:id})};
}

const TAIL='_fingerprint.json',APP='ZN Viewer fingerprint record';
// The code of a record is the SHA-256 of its JSON without spaces and without the code itself.
const codeOf=doc=>{const {code,...rest}=doc;return sha(JSON.stringify(rest));};
const text=doc=>JSON.stringify({...doc,code:codeOf(doc)},null,1)+'\n';
async function isRecord(p){try{return JSON.parse(await f.readFile(p,'utf8')).content===APP;}catch{return false;}}
const slashes=p=>p.split(path.sep).join('/');
function where(dir,file){ // a path from the record to the raw file, when they are close together; otherwise only the name
  const r=slashes(path.relative(dir,file));return path.isAbsolute(r)||r.split('/').filter(x=>x==='..').length>3?undefined:r;
}
// One Bruker recording is many files: every image of it, the .xml with the times and the voltage recordings.
async function whole(file){
  const m=/^(.*)_Cycle\d+_Ch\d+_\d+\.ome\.tiff?$/i.exec(path.basename(file));if(!m)return [file];
  const dir=path.dirname(file),list=await f.readdir(dir).catch(()=>[]);
  return list.filter(n=>n===m[1]+'.xml'||n.startsWith(m[1]+'_Cycle')&&/_Ch\d+_\d+\.ome\.tiff?$|_VoltageRecording_\d+\.(?:csv|xml)$/i.test(n)).sort().map(n=>path.join(dir,n));
}

class Proofs {
  constructor(cacheFile,write,tell){Object.assign(this,{cacheFile,write,tell,queue:[],now:null,left:0,checks:new Map()});}
  async cache(){ // known fingerprints of raw files, so that a large file is read once; the names are not kept
    if(!this.known)try{this.known=new Map(JSON.parse(await f.readFile(this.cacheFile,'utf8')));}catch{this.known=new Map();}
    return this.known;
  }
  async key(p){const s=await f.stat(p,{bigint:true});return {key:sha([p,s.dev,s.ino,s.size,s.mtimeNs,s.ctimeNs].join('|')),size:Number(s.size),changed:new Date(Number(s.mtimeMs)).toISOString()};}
  // outputs and sources are absolute paths that the caller has checked
  // given: raw files whose fingerprint was taken when they were opened (the gel page): {file (or only a name), size, sha256}
  // inputs: settings files such as saved regions, with the fingerprint of what was used: {file (or only a name), size, sha256}; copies: [{name, data}] of them, written here; code: the source of the add-on
  async make(outputs,sources,info,name,given=[],{inputs=[],copies=[],code}={}){
    const dir=path.dirname(outputs[0]);outputs=[...outputs];for(const c of copies){const p=path.join(dir,c.name);await this.write(p,c.data);outputs.push(p);}
    if(code!=null&&info.addon){const kept=await this.keep(dir,info.addon,code);info={...info,addon:{...info.addon,code:path.basename(kept)}};outputs=[...outputs,kept];}
    const stem=name||path.basename(outputs[0]).replace(/\.[^.]+$/,'');
    let dest=path.join(dir,stem+TAIL);for(let i=2;fs.existsSync(dest)&&!await isRecord(dest);i++)dest=path.join(dir,stem+'_'+i+TAIL);
    const doc={content:APP,format:1,made:new Date().toISOString(),...info,state:'unfinished',results:[],raw:given.map(g=>({name:path.basename(g.file),path:path.isAbsolute(g.file)?where(dir,g.file):undefined,size:g.size,sha256:g.sha256}))};
    if(inputs.length)doc.inputs=inputs.map(g=>({name:path.basename(g.file),path:path.isAbsolute(g.file)?where(dir,g.file):undefined,size:g.size,sha256:g.sha256}));
    for(const p of outputs){const s=await f.stat(p);doc.results.push({name:path.basename(p),size:s.size,sha256:await read(p).result});}
    const all=[...new Set((await Promise.all(sources.map(whole))).flat())],known=await this.cache(),todo=[];
    for(const p of all){
      const e={name:path.basename(p),path:where(dir,p)};doc.raw.push(e);
      try{const k=await this.key(p),old=known.get(k.key);Object.assign(e,{size:k.size,modified:k.changed});if(old)Object.assign(e,old);else todo.push({p,e});}catch(x){e.note='not read: '+x.message;}
    }
    if(!todo.length)doc.state='finished';
    await this.write(dest,text(doc));
    if(todo.length){this.queue.push({dest,doc,todo,was:codeOf(doc)});this.left+=todo.length;this.run();}
    return {name:path.basename(dest),state:doc.state,code:codeOf(doc)};
  }
  async keep(dir,addon,code){ // the add-on as it ran, once for all results in this folder. A text file: on Windows a double click on a .js file would start it
    const stem='addon_'+String(addon.id).replace(/[^\w-]/g,'')+'_'+String(addon.version).replace(/[^\w.-]/g,''),short=sha(code).slice(0,8);
    for(const n of [stem,stem+'_'+short,stem+'_'+short+'_'+Date.now()]){const p=path.join(dir,n+'.js.txt'),old=await f.readFile(p,'utf8').catch(e=>{if(e.code==='ENOENT')return null;throw e;});if(old===code)return p;if(old===null){await this.write(p,code);return p;}}
  }
  async run(){
    if(this.busy)return;this.busy=true;
    try{
      while(this.queue.length){
        const job=this.queue[0],known=await this.cache();
        for(const {p,e} of job.todo){
          if(job.stopped){e.note='not read: stopped';this.left--;continue;}
          try{
            const a=await this.key(p),old=known.get(a.key);
            if(old)Object.assign(e,old);
            else{
              this.now=read(p,(n,size)=>this.tell({name:e.name,done:n,size,left:this.left}));
              const sha256=await this.now.result;this.now=null;if((await this.key(p)).key!==a.key)throw Error('it changed while it was read');
              const got={sha256,read:new Date().toISOString()};Object.assign(e,{size:a.size,modified:a.changed},got);
              known.set(a.key,got);while(known.size>5000)known.delete(known.keys().next().value);
            }
          }catch(x){this.now=null;e.note='not read: '+x.message;}
          this.left--;
        }
        job.doc.state=job.doc.raw.every(e=>e.sha256)?'finished':'unfinished';let error='';
        // the record may have been replaced by a later export, moved or deleted in the meantime: then it is left alone
        try{if(JSON.parse(await f.readFile(job.dest,'utf8')).code===job.was)await this.write(job.dest,text(job.doc));}catch(x){error=x.code==='ENOENT'?'':x.message;}
        await this.write(this.cacheFile,JSON.stringify([...known])).catch(()=>{});
        this.queue.shift();this.tell({finished:path.basename(job.dest),state:job.doc.state,left:this.left,error});
      }
    }finally{this.busy=false;}
  }
  stop(){for(const j of this.queue)j.stopped=true;this.now?.stop();}

  /* ---------- checking ---------- */
  async find(p){ // the record itself, or the records beside a result that name it
    if(p.endsWith('.json'))return p;
    const dir=path.dirname(p),hits=[];
    for(const n of (await f.readdir(dir)).filter(n=>n.endsWith(TAIL)))try{const file=path.join(dir,n),d=JSON.parse(await f.readFile(file,'utf8'));if([...d.results,...d.raw].some(e=>e.name===path.basename(p)))hits.push({file,made:d.made});}catch{}
    if(!hits.length)throw Error('No fingerprint record in this folder names '+path.basename(p)+'.');
    return hits.sort((a,b)=>a.made<b.made?1:-1)[0].file;
  }
  async open(p,places){
    const file=await this.find(p);let doc;
    if((await f.stat(file)).size>5e7)throw Error('This is not a fingerprint record of ZN Viewer.');
    try{doc=JSON.parse(await f.readFile(file,'utf8'));}catch{}
    if(doc?.content!==APP||!Array.isArray(doc.results)||!Array.isArray(doc.raw))throw Error('This is not a fingerprint record of ZN Viewer.');
    const dir=path.dirname(file),items=[...doc.results.map(e=>({...e,kind:'result'})),...doc.raw.map(e=>({...e,kind:'raw'})),...(Array.isArray(doc.inputs)?doc.inputs:[]).map(e=>({...e,kind:'input'}))].map(e=>({...e,name:path.basename(String(e.name))}));
    for(const e of items){const at=e.kind!=='result'?[e.path&&path.resolve(dir,String(e.path)),path.join(dir,e.name),...places.map(d=>path.join(d,e.name))]:[path.join(dir,e.name)];e.at=at.find(q=>q&&path.basename(q)===e.name&&fs.existsSync(q));}
    const id=crypto.randomUUID();this.checks.set(id,items);
    return {id,file:path.basename(file),made:doc.made,program:doc.program,addon:doc.addon?{...doc.addon,kept:doc.results.find(e=>e.name===doc.addon.code)?.sha256===doc.addon.sha256}:null,state:doc.state,code:codeOf(doc),intact:doc.code===codeOf(doc),items:items.map(e=>({name:e.name,kind:e.kind,size:e.size,known:/^[0-9a-f]{64}$/.test(e.sha256),note:e.note||'',found:!!e.at}))};
  }
  async check(id,i,other,progress){ // always reads the file again; a remembered fingerprint is never used here
    const e=this.checks.get(id)?.[i];if(!e)throw Error('Open the record again.');
    if(other)e.at=other;if(!/^[0-9a-f]{64}$/.test(e.sha256))return {result:'unknown'};if(!e.at)return {result:'missing'};
    try{
      if((await f.stat(e.at)).size!==e.size)return {result:'changed'};
      this.reading=read(e.at,progress);return {result:await this.reading.result===e.sha256?'same':'changed'};
    }catch(x){return {result:x.message==='stopped'?'stopped':x.code==='ENOENT'?'missing':'error',why:x.message};}
    finally{this.reading=null;}
  }
  halt(){this.reading?.stop();}
  close(id){this.checks.delete(id);}
}
module.exports={Proofs,codeOf,TAIL};
