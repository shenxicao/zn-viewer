// Sandboxed bridge. The main process checks the viewer's directory grants.
const {contextBridge,ipcRenderer,webUtils,webFrame}=require('electron');
const arg=key=>decodeURIComponent(process.argv.find(v=>v.startsWith(key))?.slice(key.length)||'');
const io=(...args)=>ipcRenderer.invoke('zn:io',...args);
const cache=new Map(),pending=new Map(),errors=new Map();
const split=p=>String(p).split(/[\\/]/).filter(Boolean); // both separators, so Windows paths work too
// The page compares paths as text and joins them with '/'. Windows returns '\\', so every path that comes in is brought into one form.
const one=p=>process.platform==='win32'&&typeof p==='string'?p.replace(/\\/g,'/'):p;
const basename=p=>split(p).at(-1)||'';
function dirname(p){const unc=/^[\\/]{2}/.test(p)&&process.platform==='win32',drive=/^[A-Za-z]:/.test(p),parts=split(p);parts.pop();if(unc)return '//'+parts.join('/');if(drive)return parts.length===1?parts[0]+'/':parts.join('/');return '/'+parts.join('/');}
function relative(a,b){const x=split(a),y=split(b);while(x.length&&x[0]===y[0]){x.shift();y.shift();}return x.map(()=>'..').concat(y).join('/');}
function remember(p,v){cache.delete(p);cache.set(p,v);while(cache.size>24)cache.delete(cache.keys().next().value);}
function save(p,v){
  remember(p,v);
  const job=(pending.get(p)||Promise.resolve()).then(()=>v==null?io('remove',p):io('textWrite',p,v))
    .then(()=>errors.delete(p)).catch(e=>{errors.set(p,e);window.dispatchEvent(new CustomEvent('zn-save-error',{detail:String(e)}));})
    .finally(()=>{if(pending.get(p)===job)pending.delete(p);});
  pending.set(p,job);return job;
}
async function flush(){while(pending.size)await Promise.all([...pending.values()]);if(errors.size)throw errors.values().next().value;}
window.addEventListener('beforeunload',e=>{
  if(errors.size&&!pending.size&&!confirm('Some changes could not be saved. Close anyway?')){e.preventDefault();e.returnValue=false;return;}
  if(pending.size){e.preventDefault();e.returnValue=false;flush().then(()=>window.close()).catch(()=>{});}
});
contextBridge.exposeInMainWorld('dvn',{
  zoom:f=>webFrame.setZoomFactor(Math.min(1.5,Math.max(0.75,+f||1))),
  platform:process.platform,user:arg('--zn-user='),openArg:one(arg('--zn-open=')),
  openPlot:()=>ipcRenderer.send('zn:plot-open'),
  plotData:data=>ipcRenderer.send('zn:plot-data',data),
  onPlot:cb=>ipcRenderer.on('zn:plot-state',(_,state)=>cb(state)),
  onSeek:cb=>ipcRenderer.on('zn:seek',(_,t)=>cb(t)),
  onMenu: cb => { ipcRenderer.on('zn:menu', (e, cmd) => { try { cb(cmd); } catch (err) { console.error(err); } }); },
  dirname,basename,join:(...args)=>{const j=args.join('/'),unc=/^[\\/]{2}/.test(j)&&process.platform==='win32';return (unc?'/':'')+j.replace(/[\\/]+/g,'/');},relative,sep:'/',
  openDialog: opts => ipcRenderer.invoke('zn:openDialog', opts || {}).then(r => Array.isArray(r) ? r.map(one) : one(r)),
  saveDialog: opts => ipcRenderer.invoke('zn:saveDialog', opts || {}).then(one),
  showItem: p => ipcRenderer.invoke('zn:showItem', p),
  // deleting: the main program asks the user and then moves the file to the Recycle Bin (never deletes outright)
  trash: p => ipcRenderer.invoke('zn:trash', p),
  release:flush,
  newWindow: (p, tile) => ipcRenderer.invoke('zn:newWindow', p || null, tile !== false),
  tileWindows: () => ipcRenderer.invoke('zn:tile'),
  gel:p=>ipcRenderer.invoke('zn:gel',p), gelOld:()=>ipcRenderer.invoke('zn:gelOld'), onGelSaved:cb=>ipcRenderer.on('zn:gelSaved',(_,m)=>cb(m)),
  proof:(op,...a)=>ipcRenderer.invoke('zn:proof',op,...a).then(r=>op==='pick'||op==='pickdir'?r.map(one):op==='scan'?{...r,dirs:r.dirs.map(one),files:r.files.map(x=>({...x,path:one(x.path)}))}:op==='lost'?r.map(x=>({...x,path:one(x.path)})):r),onProof:cb=>ipcRenderer.on('zn:proof-state',(_,m)=>cb(m)),
  addonFiles:(...a)=>ipcRenderer.invoke('zn:addonFiles',...a),
  samples:()=>ipcRenderer.invoke('zn:samples').then(r=>({...r,dir:one(r.dir),pub:one(r.pub)})),sample:(f,fresh)=>ipcRenderer.invoke('zn:sample',f,fresh).then(one),published:f=>ipcRenderer.invoke('zn:published',f??null),onPublished:cb=>ipcRenderer.on('zn:publishedAt',(_,x)=>cb(x)),
  langNow:ipcRenderer.sendSync('zn:langNow')||null,lang:(op,id)=>ipcRenderer.invoke('zn:lang',op,id??null),
  update:(op,v)=>ipcRenderer.invoke('zn:update',op,v??null),setup:text=>ipcRenderer.invoke('zn:setup',text),setupNow:()=>ipcRenderer.sendSync('zn:setupNow'),
  authorPage:u=>ipcRenderer.invoke('zn:authorPage',u),mcp:()=>ipcRenderer.invoke('zn:mcp'),addonOpen:id=>ipcRenderer.invoke('zn:addonOpen',id??null),addonLink:t=>ipcRenderer.invoke('zn:addonLink',t),addonData:(op,x)=>ipcRenderer.invoke('zn:addonData',op,x??null),onAddonData:cb=>ipcRenderer.on('zn:addonDataAt',(_,x)=>cb(x)),
  source:n=>ipcRenderer.invoke('zn:source',n),
  dedicatedCard:on=>ipcRenderer.invoke('zn:gpu',!!on),addon:(id,own)=>ipcRenderer.invoke('zn:addon',id??null,own===true),web:url=>ipcRenderer.invoke('zn:web',url),
  memory:+arg('--zn-memory=')||undefined, // from main.js: a sandboxed page on Linux may not ask, and an error here would stop everything after it
  windowCount: () => ipcRenderer.invoke('zn:windowCount'),
  pathForFile:f=>{const p=webUtils.getPathForFile(f);return p&&ipcRenderer.sendSync('zn:drop',p)?one(p):'';},
  readDir:p=>io('dir',p),stat:p=>io('stat',p),read:(...args)=>io('read',...args),
  async prepare(p){
    await Promise.all(['.rois.json','.scoring.json','.3d.json'].map(async suffix=>{
      const file=p+suffix;
      await pending.get(file);
      if(errors.has(file))throw errors.get(file);
      const v=await io('text',file).catch(()=>'[unreadable record]');
      if(!pending.has(file))remember(file,v);
    }));
  },
  figure:text=>io('figure',text??null),recent:()=>io("recent").then(one),rememberRoot:p=>io("remember",p),
  mode:on=>io('mode',!!on),record:(p,o)=>io('record',p,o),recordEnd:(p,o)=>io('recordEnd',p,o??null),recordAdd:(p,line)=>io('recordAdd',p,line),copied:(v,o)=>io('copied',null,v,o),onPlotAsk:cb=>ipcRenderer.on('zn:plot-ask',(_,id)=>cb(id)),plotAbout:(id,o)=>ipcRenderer.send('zn:plot-about',id,o),
  flush,readText:p=>cache.get(p)??null,readRecord:p=>io('text',p),
  exists:p=>cache.get(p)!=null,remove:p=>save(p,null),
  writeText:(p,v)=>/\.(rois|scoring|3d)\.json$/i.test(p)?save(p,v):io('textWrite',p,v),
  writeBytes:(p,data)=>io('bytes',p,data),
  tOpen:p=>io('open',p.replace(/\.partial$/,'')),tWrite:(id,v)=>io('chunk',id,v),
  tDone:(id,tmp,final,size)=>io('close',id,size),tAbort:id=>id&&io('abort',id),
  wOpen:p=>io('open',p),wWrite:(id,v,pos)=>io('chunk',id,v,pos),wClose:id=>io('close',id),
  log:line=>ipcRenderer.invoke('zn:log',line).catch(()=>{}),
  results:(...args)=>io('results',...args).then(one),
  resume:(...args)=>io('resume',...args),checkpoint:(...args)=>io('checkpoint',...args),
  partOpen:(...args)=>io('partOpen',...args),appendPart:(...args)=>io('appendPart',...args)
});
