'use strict';
// The record of an export and the comparison of files with it later. How a record is written and where it goes inside a file: record.js.
// Raw files are only read. Written are: the record beside each result, the copies named in it, and the history in the program's own folder.
// A worker thread reads the files, so that windows stay quick.
const {Worker,isMainThread,parentPort}=require('node:worker_threads');
const fs=require('node:fs'), f=fs.promises, path=require('node:path'), crypto=require('node:crypto'), R=require('./record');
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
      let content=null;if(m.name)try{content=await R.content(m.path,m.name,()=>stop===m.id);}catch(e){if(e.message==='stopped')throw e;} // unusual kinds have none
      parentPort.postMessage({id:m.id,sha256:h.digest('hex'),content});
    }catch(e){parentPort.postMessage({id:m.id,error:e.code==='ENOENT'?'not found':e.message});}
  });
}

let worker=null,count=0;const waiting=new Map();
function start(){
  if(worker)return worker;
  worker=new Worker(__filename);
  const fail=e=>{worker=null;for(const w of waiting.values())w.no(Error(e?.message||'the reader stopped'));waiting.clear();};
  worker.on('error',fail);worker.on('exit',()=>{if(waiting.size)fail();worker=null;});
  worker.on('message',m=>{const w=waiting.get(m.id);if(!w)return;if(m.done!=null){w.progress?.(m.done,m.size);return;}waiting.delete(m.id);m.error?w.no(Error(m.error)):w.yes(w.both?{sha256:m.sha256,content:m.content}:m.sha256);});
  worker.unref(); // after the handlers: adding them would keep the program alive
  return worker;
}
function read(file,progress,name){ // -> {result, stop()}; with the name of a result also the hash of its content
  const w=start(),id=++count,result=new Promise((yes,no)=>waiting.set(id,{yes,no,progress,both:!!name}));w.postMessage({id,path:file,name});
  return {result,stop:()=>w.postMessage({stop:id})};
}

const TAIL='_fingerprint.json',APP='ZN Viewer fingerprint record'; // written up to 2.8.8, and still read
// The code of such a record is the SHA-256 of its JSON without spaces and without the code itself.
const codeOf=doc=>{const {code,...rest}=doc;return sha(JSON.stringify(rest));};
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

const TOLD=/_fingerprint\.json$|_record(_\d+)?\.txt$/i,BIG=2e8;
const NONE='No record found for this file. That does not mean something is wrong: it may come from another program, or it was resized or saved as JPEG.';
class Proofs {
  constructor(cacheFile,write,tell,history){Object.assign(this,{cacheFile,write,tell,history,queue:[],now:null,left:0,checks:new Map()});}
  async cache(){ // known fingerprints of raw files, so that a large file is read once; the names are not kept
    if(!this.known)try{this.known=new Map(JSON.parse(await f.readFile(this.cacheFile,'utf8')));}catch{this.known=new Map();}
    return this.known;
  }
  async key(p){const s=await f.stat(p,{bigint:true});return {key:sha([p,s.dev,s.ino,s.size,s.mtimeNs,s.ctimeNs].join('|')),size:Number(s.size),changed:new Date(Number(s.mtimeMs)).toISOString()};}
  // One record for one export of one or more files. All paths are absolute and were checked by the caller (io.js).
  // o: files (or folder and name, for a run on a folder), settings (lines), program, addon, code (source of the add-on), sources (raw files), given (raw files whose
  // hash was taken when they were opened: {file, size, sha256}), inputs (settings files, in the same form), copies ([{name, data}] of them), also (results that are there
  // already), data (settings for programs), previous (record IDs), hash (the switch), embed, history, elsewhere (the record that has the hashes of the raw files)
  async begin(o){
    const dir=o.folder||path.dirname(o.files[0]),stem=o.folder?path.join(dir,o.name):o.files[0];let at=stem+R.BESIDE;
    for(let i=2;fs.existsSync(at)&&!R.ours(await f.readFile(at,'utf8').catch(()=>''));i++)at=stem+'_'+i+R.BESIDE; // never over a file of the user
    const r={o,dir,at,hash:o.hash!==false,files:o.folder?null:new Set(o.files),left:new Set(o.files||[]),seen:new Set(),was:undefined,told:0};if(!r.hash)return r;
    const {id,version,sha256,from}=o.addon||{};
    r.doc={content:R.APP,format:2,id:crypto.randomUUID(),made:new Date().toISOString(),program:o.program,state:'unfinished',hash_verification:'on',settings:o.settings,...(o.data?{data:o.data}:{}),...(o.addon?{addon:{id,version,sha256,from}}:{}),model:o.model||null,manual_changes:o.manual||[],previous:o.previous||[],results:[],raw:[]};
    const known=await this.cache(),raw=[];for(const p of o.sources||[])try{const k=await this.key(p);raw.push({size:k.size,sha256:known.get(k.key)?.sha256});}catch{}for(const g of o.given||[])raw.push({size:g.size,sha256:g.sha256});
    r.names=[...(o.sources||[]),...(o.given||[]).map(g=>g.file),...(o.inputs||[]).map(g=>g.file),...(o.files||[])].map(p=>path.basename(p));r.inside=R.inside({...r.doc,raw},r.names);return r;
  }
  async save(r){if(r.was===undefined)r.was=await f.readFile(r.at,'utf8').catch(()=>null);await this.write(r.at,r.hash?R.write(r.doc):R.plain(r.o.settings));}
  // A result under its temporary name: its hashes go into the record, and the record is on the disk before the result gets its name. Returns the way back.
  async result(r,file,tmp){
    if(!r.hash){if(r.saved)return null;r.saved=true;try{await this.save(r);}catch(e){this.tell({warn:'Saved, but the text file with the settings could not be written: '+e.message});}return null;}
    const {sha256,content}=await read(tmp,null,path.basename(file)).result,size=(await f.stat(tmp)).size,name=path.basename(file),old=r.doc.results;
    r.doc.results=[...old.filter(e=>e.name!==name),{name,size,sha256,...(content?{content_sha256:content}:{})}];r.last=content||sha256;
    if(!r.o.folder||!r.told||Date.now()-r.told>3000){await this.save(r);r.told=Date.now();} // a run on a folder: every few seconds, and at the end
    return async()=>{r.doc.results=old;if(old.length||r.o.folder)await this.save(r);else if(r.was)await this.write(r.at,r.was);else await f.rm(r.at,{force:true});};
  }
  async written(r,file){r.left.delete(file);if(r.hash)this.tell({latest:r.last});if(!r.o.folder&&!r.left.size)await this.finish(r);}
  async finish(r,more){ // everything is written: what was used is kept beside it, and the raw files are read
    if(more){Object.assign(r.o,more);if(r.hash){r.doc.settings=r.o.settings;if(more.data)r.doc.data=more.data;}}
    const o=r.o;if(!r.hash){if(more){r.saved=false;await this.result(r);}return;}
    for(const c of o.copies||[]){const p=path.join(r.dir,c.name);await this.write(p,c.data);await this.also(r,p);}for(const p of o.also||[])await this.also(r,p);
    if(o.code!=null&&o.addon){const kept=await this.keep(r.dir,o.addon,o.code);r.doc.addon.code=path.basename(kept);await this.also(r,kept);}
    const part=g=>({name:path.basename(g.file),path:path.isAbsolute(g.file)?where(r.dir,g.file):undefined,size:g.size,sha256:g.sha256});
    r.doc.raw=(o.given||[]).map(part);if(o.inputs?.length)r.doc.inputs=o.inputs.map(part);
    const all=[...new Set((await Promise.all((o.sources||[]).map(whole))).flat())],known=await this.cache(),todo=[];
    for(const p of all){
      const e={name:path.basename(p),path:where(r.dir,p)};r.doc.raw.push(e);
      try{const k=await this.key(p),old=known.get(k.key);Object.assign(e,{size:k.size,modified:k.changed});if(old)Object.assign(e,old);else if(o.elsewhere)e.note='its SHA-256 is in '+o.elsewhere;else todo.push({p,e,was:{...e}});}catch(x){e.note='not read: '+x.message;}
    }
    if(!todo.length)r.doc.state='finished';await this.save(r);await this.remember(r);
    if(todo.length){this.queue.push({r,todo});this.left+=todo.length;this.run();}
  }
  async also(r,p){const {sha256,content}=await read(p,null,path.basename(p)).result;r.doc.results=[...r.doc.results.filter(e=>e.name!==path.basename(p)),{name:path.basename(p),size:(await f.stat(p)).size,sha256,...(content?{content_sha256:content}:{})}];}
  async add(r,line){r.o.settings=[...r.o.settings,line];if(!r.hash)return this.save(r);r.doc.settings=r.o.settings;await this.save(r);await this.remember(r);} // known only after the file was read again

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
        const r=job.r,doc=r.doc;let error='';job.was=R.codeOf({...doc,code:undefined,state:'unfinished',raw:doc.raw.map(e=>{const t=job.todo.find(t=>t.e===e);return t?t.was:e;})});doc.state=doc.raw.every(e=>e.sha256)?'finished':'unfinished';
        // the record may have been replaced by a later export, moved or deleted in the meantime: then it is left alone
        try{const now=R.parse(await f.readFile(r.at,'utf8'));if(now?.doc.id===doc.id&&now.doc.code===job.was){await this.write(r.at,R.write(doc));}}catch(x){error=x.code==='ENOENT'?'':x.message;}
        await this.remember(r).catch(()=>{});
        await this.write(this.cacheFile,JSON.stringify([...known])).catch(()=>{});
        this.queue.shift();this.tell({finished:path.basename(r.at),state:doc.state,left:this.left,error});
      }
    }finally{this.busy=false;}
  }
  stop(){for(const j of this.queue)j.stopped=true;this.now?.stop();}

  /* ---------- history: records and hashes in the program's own folder. No pixels, nothing is sent ---------- */
  async index(){ // hash -> record ID, the newest last
    if(!this.known2){this.known2=new Map();const t=this.history?await f.readFile(path.join(this.history,'index.jsonl'),'utf8').catch(()=>''):'';for(const l of t.split('\n'))try{const x=JSON.parse(l);for(const h of x.h)this.known2.set(h,x.id);}catch{}}
    return this.known2;
  }
  async remember(r){if(!r.hash||r.o.history===false||!this.history)return;const h=r.doc.results.flatMap(e=>[e.sha256,e.content_sha256]).filter(x=>x&&!r.seen.has(x));await this.note(r.doc,h);for(const x of h)r.seen.add(x);}
  async note(doc,h){
    await f.mkdir(this.history,{recursive:true});await this.write(path.join(this.history,doc.id+'.txt'),R.write(doc));this.docs?.set(doc.id,this.brief(doc));if(!h.length)return;
    const m=await this.index();await f.appendFile(path.join(this.history,'index.jsonl'),JSON.stringify({id:doc.id,made:doc.made,h})+'\n');for(const x of h)m.set(x,doc.id);
  }
  async copied(v,o){ // a picture or a table that went to the clipboard: found again by its content
    if(o.hash===false||o.history===false||!this.history)return null;const content=typeof v==='string'?R.textTable(v):R.pngHash(v);if(!content)return null;
    const r=await this.begin({...o,files:[path.join(this.history,'clipboard')]});r.doc.results=[{name:typeof v==='string'?'copied table':'copied picture',sha256:content,content_sha256:content}];r.doc.state='finished';r.doc.raw=(o.sources||[]).map(p=>({name:path.basename(p)}));await this.note(r.doc,[content]);this.tell({latest:content});return r.doc.id;
  }
  async seen(p){const k=await this.key(p).catch(()=>null);return k&&(await this.cache()).get(k.key)?.sha256||null;} // the hash of a raw file, if it was read before
  async past(id){return this.history&&/^[\w-]{10,60}$/.test(id||'')?f.readFile(path.join(this.history,id+'.txt'),'utf8').catch(()=>null):null;}
  async size(){let n=0,bytes=0;for(const x of this.history?await f.readdir(this.history).catch(()=>[]):[])if(/\.(txt|jsonl)$/.test(x)){if(x.endsWith('.txt'))n++;bytes+=(await f.stat(path.join(this.history,x))).size;}return {n,bytes};}
  async clear(){if(!this.history)return;for(const x of await f.readdir(this.history).catch(()=>[]))if(/^[\w-]+\.txt$|^index\.jsonl$/.test(x))await f.rm(path.join(this.history,x),{force:true});this.known2=new Map();this.docs=null;}

  /* ---------- checking ---------- */
  // Which record belongs to this file: it is one itself, it is beside the file, inside it, or in the history, found by the content of the file.
  async record(q){if((await f.stat(q)).size>5e7)return null;const t=await f.readFile(q,'utf8');if(q.endsWith('.json')){try{const d=JSON.parse(t);return d?.content===APP&&Array.isArray(d.results)&&Array.isArray(d.raw)?{doc:d,intact:d.code===codeOf(d),code:codeOf(d)}:null;}catch{return null;}}const r=R.parse(t);return r&&{...r,code:R.codeOf(r.doc)};}
  async find(p,got,who){
    const own=q=>this.record(q);
    if(/\.json$|_record(_\d+)?\.txt$/i.test(p)){const r=await own(p);if(!r&&R.ours(await f.readFile(p,'utf8').catch(()=>'')))throw Error('This file lists the settings only. It was saved with hash verification off, so there are no hashes to compare.');if(r)return {...r,file:p,dir:path.dirname(p),how:'record'};}
    const dir=path.dirname(p),base=path.basename(p),hits=[];
    const near=await this.recsIn(dir,who);for(const r of near)if(r.doc.results.some(e=>e.name===base)||r.doc.raw.some(e=>e.name===base))hits.push({...r,how:'beside'});
    const own1=r=>+path.basename(r.file).startsWith(base+'_'); // the record of this file comes before the one of a whole folder
    if(hits.length)return hits.sort((a,b)=>own1(b)-own1(a)||(a.doc.made<b.doc.made?1:-1))[0];
    const {sha256,content}=got||await read(p,null,base).result,m=await this.index(),same=async r=>{const e=r.doc.results.find(e=>e.sha256===sha256)||content&&r.doc.results.find(e=>e.content_sha256===content);return e?{...r,is:e.name}:null;};
    for(const r of near){const s=await same(r);if(s)return {...s,how:'content'};} // the file was renamed
    const far=(await this.pool(who)).made,o=far.get(sha256)||content&&far.get(content);if(o)return {...await same(o),how:'content'}; // the file was moved within the folders that were given
    const from=async(id,how)=>{const t=await this.past(id),r=t&&R.parse(t);return r?{...r,code:R.codeOf(r.doc),file:'',dir,how}:null;};
    let r=await from(m.get(sha256)||content&&m.get(content),'content');if(r)return await same(r)||r;
    const d=await R.within(p,base).catch(()=>null);if(d){r=await from(d.id,'inside');if(r)return {...r,is:r.doc.results.length===1?r.doc.results[0].name:undefined};if(d.settings)return {doc:{...d,results:[{name:base,content_sha256:d.content_sha256,note:'no hash of the whole file inside it'}],raw:[],partly:true},intact:true,code:'',file:'',dir,how:'inside',only:d};}
    throw Error(NONE);
  }
  async pasted(v,places,who){ // from the clipboard
    const text=typeof v==='string',only=text?v.split(/\r?\n[\t ]*\r?\n/)[0]:v,m=await this.index(),all=[text?R.textTable(only):R.pngHash(v),text&&R.textTable(v)].filter(Boolean),h=all.find(h=>m.has(h)),t=await this.past(m.get(h)||text&&/^Record ID: ([\w-]+)/m.exec(v)?.[1]),r=t&&R.parse(t),o={name:'',size:null,sha256:'',content:h||all[0]||'',face:h||all[0]||'',role:'none',uses:[],rec:null,why:''};
    if(!r)return {...o,why:'No record found for what was pasted. A screenshot, or a picture that was resized or saved as JPEG, cannot be recognized.'};
    const rec=await this.open('',places,{...r,code:R.codeOf(r.doc),file:'',dir:'',how:'content',is:h&&r.doc.results.find(e=>e.content_sha256===h)?.name,here:!!h},who),self=rec.items.findIndex(e=>e.kind==='result'&&(!h||e.hash===h));
    return {...o,role:'result',rec,how:'content',self,result:h?'content':'changed'};
  }
  /* ---------- the Hash check tab: raw files, results and records in any mix ---------- */
  // who: one window. What it gave is read once, completely; the hashes are used until "Check again".
  // files: path -> its hashes. hash, name: the given files by hash and by name. dirs: the records in each folder. opened: records that are shown.
  sess(who){if(!this.lately)this.lately=new Map();if(!this.lately.has(who))this.lately.set(who,{files:new Map(),hash:new Map(),name:new Map(),dirs:new Map(),given:new Set(),opened:new Map(),pool:null});return this.lately.get(who);}
  forget(who){for(const o of this.lately?.get(who)?.opened.values()||[])this.checks.delete(o.id);this.lately?.delete(who);}
  async recsIn(dir,who){ // the records in a folder, parsed once while a window works through its files
    const s=this.sess(who),mt=(await f.stat(dir).catch(()=>null))?.mtimeMs,old=s.dirs.get(dir);if(old&&old.mt===mt)return old.list;const list=[];
    for(const n of await f.readdir(dir).catch(()=>[]))if(TOLD.test(n)){const file=path.join(dir,n),r=await this.record(file).catch(()=>null);if(r)list.push({...r,file,dir});}
    s.dirs.set(dir,{mt,list});s.pool=null;return list;
  }
  async pool(who){ // everything that is known about files: the records in the folders of this window and the remembered ones, by hash and by name
    const s=this.sess(who);if(s.pool&&Date.now()-s.pool.at<10000)return s.pool;
    const o={at:Date.now(),sha:new Map(),name:new Map(),size:new Set(),all:new Set(),made:new Map()},put=(m,k,v)=>{if(k)m.has(k)?m.get(k).push(v):m.set(k,[v]);};
    const list=new Map(await this.history2());for(const d of s.given)for(const r of await this.recsIn(d,who)){list.set(r.doc.id||r.doc.code,this.brief(r.doc,d));for(const e of r.doc.results)for(const h of [e.sha256,e.content_sha256])if(h)o.made.set(h,r);}
    for(const b of list.values()){for(const e of b.used){put(o.sha,e.sha256,{...b,hit:e});if(e.sha256)put(o.name,e.name,{...b,hit:e});o.size.add(e.size);o.all.add(e.name);}for(const e of b.results){o.size.add(e.size);o.all.add(e.name);}}
    return s.pool=o;
  }
  async scan(paths,who){ // files and folders, with everything below them -> the files to check. Their records are used, not listed; links are not followed
    const s=this.sess(who),files=[],MAX=5000;let cut=false;const dirs=[];s.dirs.clear();s.pool=null;
    const walk=async(d,rel)=>{dirs.push(d);s.given.add(d);const told=new Set((await this.recsIn(d,who)).map(r=>path.basename(r.file)));for(const e of (await f.readdir(d,{withFileTypes:true})).sort((a,b)=>a.name.localeCompare(b.name,undefined,{numeric:true}))){
      if(files.length>=MAX){cut=true;return;}if(e.name.startsWith('.')||/^(thumbs\.db|desktop\.ini)$/i.test(e.name))continue;const p=path.join(d,e.name);
      if(e.isDirectory())await walk(p,rel+'/'+e.name).catch(()=>{});else if(e.isFile()&&!told.has(e.name)&&!(TOLD.test(e.name)&&R.ours(await f.readFile(p,'utf8').catch(()=>'')))&&!/\.(rois|scoring|3d)\.json$/i.test(e.name))files.push({path:p,dir:rel,size:(await f.stat(p)).size,quick:true});}};
    for(const p of paths){const t=await f.stat(p);if(t.isDirectory())await walk(p,path.basename(p));else{s.given.add(path.dirname(p));files.push({path:p,dir:'',size:t.size});}}
    return {files,cut,dirs};
  }
  async lost(who,dirs){ // results that a record in these folders names, but that are not there, also not under another name
    const s=this.sess(who),out=[],seen=new Set();
    for(const d of dirs){const there=new Set(await f.readdir(d).catch(()=>[]));for(const r of await this.recsIn(d,who))for(const e of r.doc.results){const k=d+'|'+e.name;if(there.has(e.name)||seen.has(k)||s.hash.has(e.sha256)||s.hash.has(e.content_sha256))continue;seen.add(k);if(out.length<1000)out.push({name:String(e.name),dir:path.basename(d),record:path.basename(r.file),made:r.doc.made,face:e.content_sha256||e.sha256||'',path:path.join(d,String(e.name))});}}
    return out;
  }
  async take(p,progress,who,quick){ // quick, for whole folders: a large file that no record can mean is not read
    const s=this.sess(who),k=await this.key(p),name=path.basename(p);
    if(quick&&k.size>BIG){const o=await this.pool(who);if(!o.size.has(k.size)&&!o.all.has(name))return {name,size:k.size,sha256:'',content:'',face:'',unread:true};}
    this.reading=read(p,progress,name);
    try{const v=await this.reading.result;const g={...v,key:k.key,size:k.size,name,given:true};s.files.set(p,g);s.hash.set(v.sha256,p);if(v.content)s.hash.set(v.content,p);if(quick)g.quick=true;else s.name.set(name,p); // in a folder many recordings can have the same name: there a name alone proves nothing
      if(!s.given.has(path.dirname(p))){s.given.add(path.dirname(p));s.pool=null;}return {name,size:k.size,sha256:v.sha256,content:v.content||'',face:v.content||v.sha256};}finally{this.reading=null;}
  }
  async history2(){ // the raw files and settings files of every remembered export: [{id, doc}], read once
    if(!this.docs){const docs=new Map();for(const n of this.history?await f.readdir(this.history).catch(()=>[]):[])if(n.endsWith('.txt')){const d=R.parse(await f.readFile(path.join(this.history,n),'utf8').catch(()=>''))?.doc;if(d)docs.set(d.id,this.brief(d));}this.docs=docs;}
    return this.docs;
  }
  brief(d,dir){const at=e=>dir&&e.name?path.resolve(dir,String(e.path||e.name)):'';const main=(d.results||[]).filter(e=>e.name!==d.addon?.code&&!/_(regions|sample_table)_used\.\w+$|_names\.csv$/.test(e.name));return {id:d.id||d.code,made:d.made,program:d.program,results:main.map(e=>({name:e.name,size:e.size,face:e.content_sha256||e.sha256})),used:[...(d.raw||[]).map(e=>({name:e.name,size:e.size,sha256:e.sha256,at:at(e),kind:'raw'})),...(Array.isArray(d.inputs)?d.inputs:[]).map(e=>({name:e.name,size:e.size,sha256:e.sha256,at:at(e),kind:'input'}))]};}
  async look(p,places,who){ // what this file is: a result, a record, or a file that results were made from
    const s=this.sess(who),v=s.files.get(p);if(!v)throw Error('Add the file again.');
    const o={name:v.name,size:v.size,sha256:v.sha256,content:v.content||'',face:v.content||v.sha256,role:'none',rec:null,uses:[],why:''};let hit=null;
    try{hit=await this.find(p,v,who);}catch(e){o.why=e.message;}
    const all=await this.pool(who),same=all.sha.get(v.sha256)||[];
    if(hit?.how==='content'&&same.length&&!hit.doc.results.some(e=>e.sha256===v.sha256))hit=null; // a raw file whose pixels were also exported unchanged is still the raw file
    if(hit){
      const key=hit.only?'':hit.how==='record'||hit.file?hit.file||p:hit.doc.id;let rec=key&&s.opened.get(key);if(rec&&!this.checks.has(rec.id))rec=null;if(!rec){rec=await this.open(p,places,hit,who);if(key)s.opened.set(key,rec);} // files of one record share it
      const it=this.checks.get(rec.id),self=hit.how==='record'?-1:it.findIndex(e=>e.kind==='result'&&(e.name===(hit.is||v.name)||e.sha256===v.sha256));
      if(hit.how==='record')Object.assign(o,{role:'record',rec,how:hit.how,face:rec.code||o.face});
      else if(self>=0){const e=it[self];Object.assign(o,{role:'result',rec,how:hit.how,self,face:e.content_sha256&&v.content?v.content:v.sha256,result:v.sha256===e.sha256?'same':e.content_sha256&&v.content===e.content_sha256?'content':'changed'});}
    }
    const pick=same.length?[...same]:(all.name.get(v.name)||[]).filter(b=>!v.quick||b.hit.at===p);
    if(same.length||o.role==='none'){const here=x=>x.results.some(e=>s.hash.has(e.face)||s.name.has(e.name));pick.sort((a,b)=>here(b)-here(a)||(a.made<b.made?1:-1)); // the exports on the list come first
      o.n_uses=pick.length;o.uses=pick.slice(0,20).map(({id,made,program,results})=>({id,made,program,n:results.length,results:results.slice(0,3)}));}
    if(o.role==='none'&&pick.length){const h=pick[0].hit;Object.assign(o,{role:h.kind,face:v.sha256,was:h.sha256,result:same.length?'same':'changed',why:''});}
    return o;
  }
  async open(p,places,got,who){
    const r=got||await this.find(p),{doc,dir}=r,base=p?path.basename(p):'',items=[...doc.results.map(e=>({...e,kind:'result'})),...doc.raw.map(e=>({...e,kind:'raw'})),...(Array.isArray(doc.inputs)?doc.inputs:[]).map(e=>({...e,kind:'input'}))].map(e=>({...e,name:path.basename(String(e.name))})),{hash:mine,name:named}=this.sess(who);
    for(const e of items){const at=e.kind==='result'?[r.is===e.name&&p,dir&&path.join(dir,e.name)]:[r.file&&e.path&&path.resolve(dir,String(e.path)),dir&&path.join(dir,e.name),...places.map(d=>path.join(d,e.name))];const same=mine.get(e.sha256)||mine.get(e.content_sha256),there=at.find(q=>q&&(q===p||path.basename(q)===e.name)&&fs.existsSync(q));e.at=(e.kind==='result'?there||same:same||there)||named.get(e.name);if(r.here&&r.is===e.name)e.here=true;}
    const id=crypto.randomUUID();this.checks.set(id,items);
    return {id,how:r.how,is:r.is,file:r.file?path.basename(r.file):base,made:doc.made,program:doc.program,record:doc.id||'',settings:doc.settings||[],addon:doc.addon?{...doc.addon,kept:doc.results.find(e=>e.name===doc.addon.code)?.sha256===doc.addon.sha256}:null,state:doc.state,code:r.code,intact:r.intact,previous:doc.previous||[],data:doc.data||null,items:items.map(e=>({name:e.name,kind:e.kind,size:e.size,known:/^[0-9a-f]{64}$/.test(e.sha256||e.content_sha256),note:e.note||'',found:!!e.at,hash:(e.kind==='result'&&e.content_sha256)||e.sha256||''}))};
  }
  async check(id,i,other,progress,who){ // reads the file; only what this window has read since "Check again" is not read twice. Hashes from earlier days are never used here
    const e=this.checks.get(id)?.[i];if(!e)throw Error('Open the record again.');
    if(e.here)return {result:'content'};const s=this.sess(who),got=s.hash.get(e.sha256)||s.hash.get(e.content_sha256);if(other)e.at=other;else if(got&&(e.kind!=='result'||!e.at))e.at=got;else e.at||=s.name.get(e.name);if(!/^[0-9a-f]{64}$/.test(e.sha256||e.content_sha256))return {result:'unknown'};if(!e.at)return {result:'missing'};
    try{
      const mine=s.files,k=(await this.key(e.at)).key,old=mine.get(e.at);let v=old?.key===k&&(!e.content_sha256||old.content!==undefined)?old:null;
      if(!v){this.reading=read(e.at,progress,e.content_sha256?e.name:null);v=await this.reading.result;v=typeof v==='string'?{sha256:v}:v;mine.set(e.at,{...v,key:k,name:path.basename(e.at),given:old?.given});}
      const result=v.sha256===e.sha256?'same':e.content_sha256&&v.content===e.content_sha256?'content':'changed';return {result,now:result==='changed'?e.content_sha256&&v.content||v.sha256:''};
    }catch(x){return {result:x.message==='stopped'?'stopped':x.code==='ENOENT'?'missing':'error',why:x.message};}
    finally{this.reading=null;}
  }
  halt(){this.reading?.stop();}
  close(id){this.checks.delete(id);}
}
module.exports={Proofs,codeOf,TAIL};
