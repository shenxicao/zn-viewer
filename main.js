// ZN Viewer — main process. Opens one window showing viewer.html. (DV Viewer's main process plus macOS behavior.)
const { app, BrowserWindow, Menu, dialog, ipcMain, shell, screen, session, protocol, nativeTheme } = require('electron');
const gel=require('./gelpage');
// Driven by a test program (Playwright starts the app with this switch): a test saves into a temporary folder and deletes it, so nothing is shown in
// Finder, File Explorer or another program. A test that looks at these calls puts its own function in their place.
if(app.commandLine.hasSwitch('remote-debugging-port')){
  const quiet=(what,back)=>async p=>{console.log('Not shown during a test: '+what);if(process.env.ZN_SHOWN)fs.appendFileSync(process.env.ZN_SHOWN,what+' '+p+'\n');return back;};
  shell.showItemInFolder=quiet('a file in its folder');shell.openPath=quiet('a folder','');shell.openExternal=quiet('a page in the browser');
}
protocol.registerSchemesAsPrivileged([{scheme:gel.SCHEME,privileges:{standard:true,secure:true}}]);
const path = require('path');
const fs = require('fs');

const {Scope,atomic}=require('./io');
const scopes=new Map();
const viewers=()=>BrowserWindow.getAllWindows().filter(w=>scopes.has(w.webContents));
function access(e) {
  const scope=scopes.get(e.sender);
  if(!scope||e.senderFrame!==e.sender.mainFrame)throw Error('Viewer required');
  return scope;
}
ipcMain.handle('zn:io',(e,...args)=>access(e).run(...args));
ipcMain.on('zn:drop',async(e,p)=>{try{e.returnValue=await access(e).allow(p);}catch{e.returnValue=false;}});
ipcMain.handle('zn:log',(e,line)=>{access(e);return log(line);});
async function log(line){
  const file=path.join(app.getPath('userData'),'save.log');
  if((await fs.promises.stat(file).catch(()=>null))?.size>300000)await fs.promises.rename(file,file+'.old');
  await fs.promises.appendFile(file,new Date().toISOString()+' '+String(line).slice(0,2000)+'\n');
}
const note=line=>log('v'+app.getVersion()+' '+line).catch(()=>{});
const IMG_EXT = /\.(czi|nd2|lif|dv|r3d|tif|tiff|btf|tf8|png|jpe?g|bmp|gif|webp|abf|atf|wcp|edr|smr|dat|ibw|pxp|axgd|axgx|rhd|nwb)$/i, VIDEO_EXT = /\.(avi|mp4|mov|m4v|mkv|webm|wmv|mpe?g)$/i; // MP4, MOV and AVI open; for the others the window says what to do
const MAC = process.platform === 'darwin' || process.env.ZN_TEST_MAC === '1'; // the second form lets the Mac menu and wording be exercised in tests on other systems
async function fileFromArgv(argv, cwd = process.cwd()) { // cwd: the folder in which it was typed
  for (const a of argv.slice(1)) {
    if (!a || a.startsWith('-')) continue;
    const p = path.resolve(cwd, a), st = await fs.promises.stat(p).catch(() => null); if (!st) continue;
    if (st.isFile() && (IMG_EXT.test(a) || VIDEO_EXT.test(a))) return p;
    if (st.isDirectory() && a !== '.' && !/[\\/]resources[\\/]app$/i.test(p) && p !== app.getAppPath()) return p;
  }
  return null;
}

// arrange every ZN Viewer window side by side (a grid when there are more than three) on the screen of `ref`
function tileWindows(ref) {
  const wins = viewers().filter(w => !w.isDestroyed() && !w.isMinimized()).sort((a, b) => a.id - b.id);
  if (!wins.length) return;
  const area = screen.getDisplayMatching((ref && !ref.isDestroyed() ? ref : wins[0]).getBounds()).workArea;
  const n = wins.length, cols = n <= 3 ? n : Math.ceil(Math.sqrt(n)), rows = Math.ceil(n / cols);
  const w = Math.floor(area.width / cols), h = Math.floor(area.height / rows);
  wins.forEach((win, i) => {
    if (win.isFullScreen()) win.setFullScreen(false);
    if (win.isMaximized()) win.unmaximize();
    win.setBounds({ x: area.x + (i % cols) * w, y: area.y + Math.floor(i / cols) * h, width: w, height: h });
  });
}
function createWindow(openPath, tile, ref, hidden) {
  const win = new BrowserWindow({
    width: 1500, height: 950, show: false, backgroundColor: nativeTheme.shouldUseDarkColors ? '#121417' : '#eceef1',
    icon: path.join(__dirname, MAC ? 'ZN_Viewer.png' : 'ZN_Viewer.ico'),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true, spellcheck: false, backgroundThrottling: !hidden, additionalArguments: ['--zn-memory='+require('os').totalmem(),'--zn-user='+encodeURIComponent(require('os').userInfo().username),...(openPath?['--zn-open='+encodeURIComponent(openPath)]:[])] },
  });
  const scope=new Scope(app.getPath('userData'),proofStore()),wc=win.webContents; scopes.set(wc,scope);
  if(openPath)scope.allow(openPath);
  win.on('close',e=>{ // reading a very large raw file can take minutes
    if(!proofs?.left||proofs.leave||viewers().length>1)return;
    const n=dialog.showMessageBoxSync(win,{type:'question',buttons:[T('Keep open'),T('Close anyway')],defaultId:0,cancelId:0,noLink:true,message:T('ZN Viewer is still reading a raw file for its hash.'),detail:T('If you close now, the record beside your results will have no hash of the raw file. The results themselves are saved.')});
    if(n===0)e.preventDefault();else proofs.leave=true;
  });
  win.once('closed',()=>{scope.dispose();scopes.delete(wc);share();});
  win.on('unresponsive',()=>note('a window does not answer; windows open: '+viewers().length));
  wc.on('did-finish-load',share);
  if (!hidden) win.once('ready-to-show', () => { if (tile) { win.show(); tileWindows(ref); } else { win.maximize(); win.show(); } });
  win.loadFile(updates().start()); // viewer.html of this version, or of a quick update (updates.js)
  // never navigate away from the viewer or open new windows
  win.webContents.on('will-navigate', e => e.preventDefault());
  win.webContents.on('will-frame-navigate', e => { if (!e.url.startsWith(gel.HOME)) e.preventDefault(); });
  win.webContents.setWindowOpenHandler(({ url }) => { if (GEL_WEB.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('before-input-event', (e, input) => {
    if (input.type !== 'keyDown') return;
    if (input.key === 'F12') win.webContents.toggleDevTools();
    if (input.key === 'F11') win.setFullScreen(!win.isFullScreen());
  });
  return win;
}

// Images kept in memory for quick stepping: all windows together at most a fifth of the memory of the computer
function share(){
  const all=viewers().filter(w=>!w.isDestroyed()),most=Math.round(Math.max(100e6,Math.min(600e6,require('os').totalmem()*.2/Math.max(1,all.length))));
  for(const w of all)if(!w.webContents.isCrashed())w.webContents.send('zn:menu','keep:'+most);
}
// The process of one window ended, often for lack of memory. Without this the window would stay there, empty, and look frozen.
app.on('render-process-gone', async (e, wc, d) => {
  console.error('ZN: window process gone:', d.reason, d.exitCode); const win = BrowserWindow.fromWebContents(wc); if (d.reason === 'clean-exit' || !win || !scopes.has(wc)) return;
  note('a window stopped: ' + d.reason + ' ' + d.exitCode + '; windows open: ' + viewers().length);
  const r = await dialog.showMessageBox(win, { type: 'warning', buttons: [T('Open it again'), T('Close this window')], defaultId: 0, cancelId: 1, noLink: true, message: T('This window stopped working.'), detail: T(d.reason === 'oom' ? 'The computer ran out of memory for it. Close other windows or programs before you go on.' : 'The other windows are not affected.') + ' ' + T('Your image files were not changed, and regions that were saved beside them are still there.') });
  if (win.isDestroyed()) return; if (r.response === 0) wc.reload(); else win.destroy();
});
app.on('child-process-gone', (e, d) => { if (d.reason !== 'clean-exit' && d.reason !== 'killed') note('a helper process stopped: ' + [d.type, d.name, d.reason, d.exitCode].filter(x => x != null && x !== '').join(' ')); });
ipcMain.handle('zn:openDialog', async (e, opts) => {
  const win = BrowserWindow.fromWebContents(e.sender);
  const o = { title: T(opts.title || 'Open'), properties: opts.folder ? ['openDirectory'] : opts.many ? ['openFile', 'multiSelections'] : ['openFile'] };
  if (opts.defaultPath) o.defaultPath = path.normalize(opts.defaultPath); // Windows dialogs want '\\'
  if (Array.isArray(opts.recordings)) o.filters = [{ name: T('Electrode recordings'), extensions: opts.recordings.map(String) }, { name: T('All files'), extensions: ['*'] }];
  else if (!opts.folder) o.filters = [
    { name: T('Images and videos (CZI, ND2, LIF, DV, TIFF, PNG, JPEG, MP4, MOV, AVI)'), extensions: ['czi', 'nd2', 'lif', 'dv', 'r3d', 'tif', 'tiff', 'png', 'jpg', 'jpeg', 'bmp', 'gif', 'btf', 'tf8', 'webp', 'mp4', 'm4v', 'mov', 'avi'] },
    { name: T('All files'), extensions: ['*'] }];
  const r = await dialog.showOpenDialog(win, o);
  if(r.canceled||!r.filePaths.length)return null;
  for(const p of r.filePaths)await access(e).allow(p);return opts.many?r.filePaths:r.filePaths[0];
});
ipcMain.handle('zn:saveDialog', async (e, opts) => {
  const win = BrowserWindow.fromWebContents(e.sender);
  const r = await dialog.showSaveDialog(win, { title: T(opts.title || 'Save'), defaultPath: opts.defaultPath ? path.normalize(opts.defaultPath) : undefined, filters: (opts.filters || []).map(x => ({ ...x, name: T(x.name) })) });
  if(r.canceled)return null;access(e).save(r.filePath);return r.filePath;
});
ipcMain.handle('zn:newWindow', async (e, p, tile) => { if(p)await access(e).resolve(p); createWindow(p || null, tile !== false, BrowserWindow.fromWebContents(e.sender)); });
// Add-ons: ZN Viewer goes online only when the user asks for the list, installs one, pastes a link, or downloads a published example (below).
// The page names a listed add-on; an address that the user pasted is taken apart and built again in addon_web.js.
let addonNet=null;
const addonWeb=()=>addonNet||=new (require('./addon_web').AddonWeb)({dir:path.join(app.getPath('userData'),'addon-files'),root:__dirname,bundled:app.isPackaged&&app.getVersion().includes('-'),base:!app.isPackaged&&process.env.ZN_ADDON_BASE||'',web:!app.isPackaged&&process.env.ZN_WEB_BASE||'',fetch:(u,o)=>require('electron').net.fetch(u,o)});
ipcMain.handle('zn:addon',(e,id,mine)=>{access(e);return addonWeb().listed(id,mine);});
ipcMain.handle('zn:mcp',e=>{access(e);return require('./mcp').config({exe:process.execPath,appImage:process.env.APPIMAGE,data:app.getPath('userData')});});
ipcMain.handle('zn:addonOpen',(e,id)=>{access(e);return addonWeb().open(id);});
ipcMain.handle('zn:addonLink',(e,text)=>{access(e);return addonWeb().link(text);});
ipcMain.handle('zn:addonData',async(e,op,x)=>{
  access(e);const w=addonWeb();
  if(op==='have')return w.have(x);if(op==='read')return w.read(x);if(op==='keep')return w.keep(x);if(op==='stop')return w.end();
  if(op==='take'){const r=await dialog.showOpenDialog(BrowserWindow.fromWebContents(e.sender),{title:x.name,properties:['openFile']});return r.canceled||!r.filePaths.length?false:w.take(x,r.filePaths[0]);}
  if(op==='load')return w.load(x,(got,all)=>{if(!e.sender.isDestroyed())e.sender.send('zn:addonDataAt',{sha256:x.sha256,got,all});});
  throw Error('Unknown request');
});
// Languages: lists of translated texts, no code (src/zn_lang.js). Fetched only when the user asks; the page names a language, never an address.
const LANGS=!app.isPackaged&&process.env.ZN_LANG_BASE||'https://raw.githubusercontent.com/shenxicao/zn-viewer/main/lang/';
const langDir=()=>path.join(app.getPath('userData'),'languages'),langId=id=>{if(typeof id!=='string'||!/^[a-z]{2,3}(-[A-Za-z0-9]{2,8})?$/.test(id))throw Error('Unknown language');return id;};
const langCheck=(text,id)=>{const p=JSON.parse(text);if(p.id!==id||typeof p.name!=='string'||!p.text||typeof p.text!=='object'||Object.values(p.text).some(v=>typeof v!=='string'))throw Error('This is not a language pack');return p;};
let langPack; // undefined: not read yet
// A pack that is as it was published is replaced by a newer one in the program, so new functions are not in English after an update. A pack that
// somebody has changed stays in use, and is kept beside the new one when they click Update. LANG_OLD: packs from before from.json was written.
const LANG_OLD='0655f7f21c73 097638947f27 0c8ceba5ce17 14918821638c 193c23c67dc1 226df52bd47e 29870ffd04f6 2f785d402483 34966070b674 35d0ea6a4558 3be77a933bd4 537f44874bdf 5ab4d43237f2 60fa258b1ac1 635fefae1e25 6dfc91f9f065 6f0059f9782b 7eddc4ef1c0d 83e618a3145a 86c3ce99ac76 8f9a49cea23e 93bd2e282d9b 95b3293162b0 9dc78d255e47 b3de58ba9005 b4b694e0ce6c b81ad8f595d6 b89a9f9e8a19 b9dabca41826 ba98ca0e33be be7113598b6d be8d97a790b1 cf740faae566 dfe0e4e07e25 e853c0358ea3 f0c0220954e3 fbb766657eef fe66020ce03f ffe6cdeef3aa',langSum=b=>require('crypto').createHash('sha256').update(b).digest('hex').slice(0,12);
const langFrom=()=>{try{const o=JSON.parse(fs.readFileSync(path.join(langDir(),'from.json'),'utf8'));return o&&typeof o==='object'?o:{};}catch{return {};}};
const langAsMade=(id,b)=>{const s=langSum(b);return LANG_OLD.includes(s)||langFrom()[id]===s;};
const langOwn=id=>{try{const b=fs.readFileSync(path.join(__dirname,'lang',langId(id)+'.json')),p=langCheck(b.toString('utf8'),id);return {b,rev:String(p.rev)};}catch{return null;}}; // the copy that came with the program
function langSave(id,b){
  const dir=langDir(),put=(n,x)=>{const t=path.join(dir,n+'.'+process.pid+'.tmp');fs.writeFileSync(t,x);fs.renameSync(t,path.join(dir,n));},at=path.join(dir,id+'.json');
  if(fs.existsSync(at)){const was=fs.readFileSync(at);if(!was.equals(b)&&!langAsMade(id,was)){let n=1;while(fs.existsSync(path.join(dir,`${id}.changed-${n}.json`)))n++;fs.copyFileSync(at,path.join(dir,`${id}.changed-${n}.json`));}}
  put('from.json',JSON.stringify({...langFrom(),[id]:langSum(b)}));put(id+'.json',b);
}
function langRead(id){ // the text of the pack in use, after it was brought up to date
  const b=fs.readFileSync(path.join(langDir(),langId(id)+'.json')),own=langOwn(id);let p=null;try{p=langCheck(b.toString('utf8'),id);}catch{}
  if(own&&langAsMade(id,b)&&(!p||own.rev>String(p.rev))){try{langSave(id,own.b);}catch{}return own.b.toString('utf8');}
  return b.toString('utf8');
}
function langNow(){
  if(langPack!==undefined)return langPack;langPack=null;
  try{const id=langId(JSON.parse(fs.readFileSync(path.join(langDir(),'use.json'),'utf8')).id);langPack=langCheck(langRead(id),id);}catch{}
  return langPack;
}
const T=s=>{if(typeof s!=='string')return s;const p=langNow();let t=p?.text[MAC?s.replace(/\bTrash\b/g,'Recycle Bin'):s];if(!t)return s;if(MAC)for(const [a,b] of Object.entries(p.mac||{}))t=t.replaceAll(a,b);return t;};
ipcMain.on('zn:langNow',e=>{try{access(e);const p=langNow();e.returnValue=p?JSON.stringify(p):'';}catch{e.returnValue='';}});
ipcMain.handle('zn:lang',async(e,op,id)=>{
  access(e);const f=fs.promises,dir=langDir();await f.mkdir(dir,{recursive:true});
  const own=op==='get'?langOwn(id):null;let had='';if(own)try{had=String(langCheck(await f.readFile(path.join(dir,id+'.json'),'utf8'),id).rev);}catch{}
  const wait=own&&own.rev>had?8000:20000; // shorter when the program has a copy that helps
  const get=async name=>{
    if(app.isPackaged&&app.getVersion().includes('-'))try{return await f.readFile(path.join(__dirname,'lang',name));}catch{/* a preview brings its own packs */}
    const {net}=require('electron'),stop=new AbortController(),timer=setTimeout(()=>stop.abort(),wait);
    try{const r=await net.fetch(LANGS+name,{cache:'no-store',credentials:'omit',redirect:'error',signal:stop.signal});if(!r.ok)throw Error('HTTP '+r.status);const b=Buffer.from(await r.arrayBuffer());if(b.length>3e6)throw Error('The file is too large');return b;}
    catch(err){throw Error(stop.signal.aborted?'no answer from GitHub':err.message);}finally{clearTimeout(timer);}
  };
  const online=async()=>JSON.parse((await get('catalog.json')).toString('utf8')).languages.filter(l=>{try{langId(l.id);return typeof l.name==='string';}catch{return false;}});
  if(op==='online')return online();
  if(op==='list'){const out=[];for(const n of await f.readdir(dir))if(/\.json$/.test(n)&&n!=='use.json'&&n!=='from.json')try{const l=n.slice(0,-5),p=langCheck(langRead(l),l);out.push({id:p.id,name:p.name,rev:p.rev,app:p.app,older:(langOwn(l)?.rev||'')>String(p.rev)});}catch{}return out;}
  if(op==='get'){
    let l,b;try{l=(await online()).find(l=>l.id===id);if(!l)throw Error('This language is not on the list');if(own&&own.rev>=String(l.rev)){b=own.b;l=null;}else b=await get(id+'.json');} // the newer one of GitHub and the program
    catch(err){if(wait!==8000)throw err;b=own.b;l=null;} // GitHub cannot be reached: the copy that came with the program
    if(l&&require('crypto').createHash('sha256').update(b).digest('hex')!==l.sha256)throw Error('The file does not match its checksum. Try again in a few minutes');
    langCheck(b.toString('utf8'),id);langSave(id,b);return true;
  }
  if(op==='use'){await atomic(path.join(dir,'use.json'),JSON.stringify({id}));langPack=undefined;const p=langNow();if(MAC)Menu.setApplicationMenu(macMenu());return p;}
  if(op==='remove'){await f.rm(path.join(dir,langId(id)+'.json'),{force:true});return true;}
  throw Error('Unknown request');
});
// The user's own add-ons: plain .js files in one folder. The page names a file; it never supplies a path into this folder.
ipcMain.handle('zn:addonFiles',async(e,op,name,text,was)=>{
  const scope=access(e),dir=path.join(app.getPath('userData'),'addons'),f=fs.promises,sha=b=>require('crypto').createHash('sha256').update(b).digest('hex');
  const file=n=>{if(typeof n!=='string'||!/^[A-Za-z0-9][\w .()-]{0,80}\.js$/.test(n))throw Error('Use letters, digits, spaces or hyphens in the file name');return path.join(dir,n);};
  const body=()=>{if(typeof text!=='string'||Buffer.byteLength(text)>400000||!/\/\*\s*ZN-ADDON/.test(text))throw Error('This is not an add-on, or it is larger than 400 kB');return text;};
  const old=async p=>{const s=await f.lstat(p).catch(x=>{if(x.code==='ENOENT')return null;throw x;});if(s&&!s.isFile())throw Error('This is not a plain file');return s?f.readFile(p):null;};
  await f.mkdir(dir,{recursive:true});
  if(op==='show'){const x=await shell.openPath(dir);if(x)throw Error(x);return true;}
  if(op==='list'){
    const out=[];
    for(const d of (await f.readdir(dir,{withFileTypes:true})).filter(d=>d.isFile()&&/\.js$/i.test(d.name)&&!d.name.startsWith('.')).sort((a,b)=>a.name<b.name?-1:1).slice(0,200)){
      const p=path.join(dir,d.name),s=await f.stat(p),o={name:d.name,changed:s.mtime.toISOString().slice(0,10)};
      if(s.size>400000)o.error='it is larger than 400 kB';else{const b=await f.readFile(p);o.text=b.toString('utf8');o.sha256=sha(b);}
      out.push(o);
    }
    return out;
  }
  if(op==='save'){ // was: checksum of the version being replaced, so a change made in another editor is never lost
    const p=file(name),now=await old(p);
    if(now&&sha(now)!==was)throw Error(was?'the file was changed by another program. Copy your code, then open the add-on again':'a file named '+name+' is already in the folder. Change the id');
    await atomic(p,body());return {name,sha256:sha(Buffer.from(text))};
  }
  if(op==='remove'){const p=file(name);if(await old(p))await shell.trashItem(p);return true;}
  if(op==='export'){if(!/\.js$/i.test(name))throw Error('The file name must end in .js');await atomic(await scope.exportTo(name),body());return true;}
  throw Error('Unknown request');
});
// Records of exports and the hashes of raw files and results (record.js, proof.js). The page names only files it may already use; what a record names is
// opened here, read only to compare it, and the page gets no path and no content.
const {Proofs}=require('./proof');let proofs=null;
const proofStore=()=>proofs||=new Proofs(path.join(app.getPath('userData'),'fingerprints.json'),atomic,m=>{for(const w of viewers())if(!w.isDestroyed())w.webContents.send('zn:proof-state',m);},path.join(app.getPath('userData'),'Records'));
// Example images, in the app's own data folder so that regions can be stored beside them: computed samples, copied from the
// app, and published images, which are read from the archive of their authors only when the user asks for one (published.js).
const SAMPLES=path.join(__dirname,'examples'),exampleDirs={syn:()=>path.join(app.getPath('userData'),'Samples (synthetic)'),pub:()=>path.join(app.getPath('userData'),'Published examples')};
const examples=async()=>{const read=async f=>JSON.parse(await fs.promises.readFile(path.join(SAMPLES,f),'utf8'));return[...await read('samples.json'),...await read('published.json')];};
const exampleDir=async pub=>{const d=exampleDirs[pub?'pub':'syn']();await fs.promises.mkdir(d,{recursive:true});return fs.promises.realpath(d);};
const examplePath=async x=>path.join(await exampleDir(x.pub),(x.pub?'':'synthetic_')+x.file),there=p=>fs.promises.stat(p).catch(()=>null);
async function exampleRecords(x,to){ // the regions, stimuli and lines that come with it
  for(const k of ['.rois.json','.scoring.json','.3d.json']){
    const text=await fs.promises.readFile(path.join(SAMPLES,x.file+k),'utf8').catch(()=>null);
    if(text)await fs.promises.writeFile(to+k,JSON.stringify({...JSON.parse(text),image:path.basename(to)},null,1));else await fs.promises.rm(to+k,{force:true});
  }
}
ipcMain.handle('zn:samples',async e=>{
  access(e);const list=await examples();for(const x of list)if(x.pub)x.have=!!await there(await examplePath(x));
  return{list,dir:await exampleDir(false),pub:await exampleDir(true)};
});
ipcMain.handle('zn:sample',async(e,file,fresh)=>{
  const scope=access(e),x=(await examples()).find(x=>x.file===file);if(!x)throw Error('Unknown sample');
  const to=await examplePath(x),st=await there(to),from=path.join(SAMPLES,file);if(x.pub&&!st)throw Error('This example is not on this computer yet');
  if(fresh||!x.pub&&(!st||st.size!==(await fs.promises.stat(from)).size)){if(!x.pub)await fs.promises.copyFile(from,to);await exampleRecords(x,to);}
  await scope.allow(to);return to;
});
// The page names an example; the address comes from examples/published.json in the app. Nothing about the user or their files is sent.
let publishedStop=null;
ipcMain.handle('zn:published',async(e,file)=>{
  access(e);if(file==null){publishedStop?.abort();return false;}
  const x=(await examples()).find(x=>x.pub&&x.file===file);if(!x)throw Error('Unknown example');if(publishedStop)throw Error('Another example is being downloaded');
  const stop=publishedStop=new AbortController(),base=!app.isPackaged&&process.env.ZN_PUBLISHED_BASE,{net}=require('electron');let last=0;
  try{
    const data=await require('./published.js').make(x,(u,o)=>net.fetch(base?u.replace('https://',base+'/'):u,o),stop.signal,(got,all)=>{if(Date.now()-last>150&&!e.sender.isDestroyed()){last=Date.now();e.sender.send('zn:publishedAt',{file,got,all});}});
    const to=await examplePath(x),part=to+'.partial';await fs.promises.writeFile(part,data);await exampleRecords(x,to);await fs.promises.rename(part,to);return true;
  }catch(err){throw Error(stop.signal.aborted?'Stopped':err.message);}
  finally{publishedStop=null;}
});
ipcMain.handle('zn:source',(e,n)=>{access(e);return fs.promises.readFile(path.join(__dirname,['gelbands.js','record.js'].includes(n)?n:'proof.js'),'utf8');}); // shown to the user, as it runs
ipcMain.handle('zn:proof',async(e,op,...a)=>{
  const scope=access(e),P=proofStore(),win=BrowserWindow.fromWebContents(e.sender),tell=(n,size)=>{if(!e.sender.isDestroyed())e.sender.send('zn:proof-state',{check:true,done:n,size});};
  if(op==='gel'){ // a figure that was just saved from the gel page: its record is made at once, and goes into the file where the format has a place for it
    const [id,o]=a,file=gelSaved.get(id);gelSaved.delete(id);if(!file||file.wc!==e.sender)throw Error('Invalid record');
    return scope.own(file.path,await fs.promises.readFile(file.path),o);
  }
  if(op==='seen')return P.seen(await scope.resolve(a[0]));if(op==='history')return P.size();if(op==='clear')return P.clear();
  if(op==='stop')return P.stop();if(op==='halt')return P.halt();if(op==='close')return P.close(a[0]);
  const who=e.sender.id,places=()=>[...scope.roots];
  if(op==='pick'){ // raw files, results and records, any number
    const r=await dialog.showOpenDialog(win,{title:T('Choose raw files, exported files or records'),properties:['openFile','multiSelections'],filters:[{name:T('All files'),extensions:['*']}]});
    if(r.canceled)return [];for(const p of r.filePaths)await scope.allow(p);return r.filePaths;
  }
  if(op==='pickdir'){const r=await dialog.showOpenDialog(win,{title:T('Choose a folder to check'),properties:['openDirectory','multiSelections']});if(r.canceled)return [];for(const p of r.filePaths)await scope.allow(p);return r.filePaths;}
  if(op==='scan'){const l=[];for(const p of a[0])l.push(await scope.resolve(p));return P.scan(l,who);}if(op==='lost'){const l=[];for(const p of a[0])l.push(await scope.resolve(p));return P.lost(who,l);}
  if(op==='take')return P.take(await scope.resolve(a[0]),tell,who,a[1]===true);if(op==='look')return P.look(await scope.resolve(a[0]),places(),who);if(op==='again')return P.forget(who);
  if(op==='pasted')return P.pasted(typeof a[0]==='string'?a[0].slice(0,5e7):Buffer.from(a[0]),places(),who);
  if(op==='check')return P.check(a[0],a[1],null,tell,who);
  if(op==='find'){const r=await dialog.showOpenDialog(win,{title:T('Find the file'),properties:['openFile']});return r.canceled||!r.filePaths.length?null:P.check(a[0],a[1],r.filePaths[0],tell,who);}
  throw Error('Unknown operation');
});
const again=args=>app.relaunch({args,...(process.env.APPIMAGE?{execPath:process.env.APPIMAGE}:{})}); // start again when this process has ended
// New versions: updates.js. The page names a version, never an address.
let updater=null;
const updates=()=>updater||=new (require('./updates').Updates)({dir:path.join(app.getPath('userData'),'updates'),root:__dirname,version:app.getVersion(),electron:process.versions.electron,base:(!app.isPackaged||app.getVersion().includes('-'))&&process.env.ZN_UPDATE_BASE||'', /* only for tests, never in a release */fetch:(u,o)=>require('electron').net.fetch(u,o)});
ipcMain.handle('zn:update',async(e,op,v)=>{
  access(e);const u=updates();
  if(op==='started')return u.started();if(op==='state')return u.state();if(op==='check')return u.check();if(op==='quick')return u.quick(v);if(op==='use')return u.use(v??null);
  if(op==='restart'){const p=typeof v==='string'&&v?await access(e).resolve(v):null;again([...process.argv.slice(1).filter(a=>a.startsWith('-')||path.resolve(a)===app.getAppPath()),...(p?[p]:[])]);app.quit();return true;}
  throw Error('Unknown request');
});
// A plain copy of what the user set up: add-ons that were pasted or read from a file, tabs, settings. The browser storage of the page
// holds the original; this file is what a rewritten ZN Viewer, or a new computer, can read. The add-on folder holds plain files already.
const KEPT=()=>path.join(app.getPath('userData'),'my-setup.json');
ipcMain.on('zn:setupNow',e=>{try{access(e);e.returnValue=fs.readFileSync(KEPT(),'utf8');}catch{e.returnValue=null;}});
ipcMain.handle('zn:setup',async(e,text)=>{
  access(e);if(typeof text!=='string'||text.length>3e7||JSON.parse(text).content!=='ZN Viewer setup')throw Error('Unknown request');
  await atomic(KEPT(),text);return true;
});
ipcMain.handle('zn:web',(e,url)=>{
  access(e);
  if(typeof url!=='string'||!/^https:\/\/(?:github\.com\/[\w-]+\/[\w.-]+(?:\/|$)|gist\.github\.com\/[\w-]+\/[0-9a-f]+$|doi\.org\/10\.|bbbc\.broadinstitute\.org\/BBBC\d+$)[\w./?=&%+()-]*$/.test(url))throw Error('Address not allowed');
  return shell.openExternal(url);
});
// The page of an add-on's author can be anywhere, so the whole address is shown first and nothing opens without a yes.
ipcMain.handle('zn:authorPage',async(e,url)=>{
  access(e);let u;try{u=new URL(url);}catch{throw Error('Address not allowed');}if(u.protocol!=='https:'||u.username||u.password||u.href.length>300)throw Error('Address not allowed');
  const r=await dialog.showMessageBox(BrowserWindow.fromWebContents(e.sender),{type:'question',buttons:[T('Open in the browser'),T('Cancel')],defaultId:1,cancelId:1,noLink:true,message:T('Open the page of the author?'),detail:u.href});
  if(r.response===0)await shell.openExternal(u.href);return r.response===0;
});
ipcMain.handle('zn:tile', e => { tileWindows(BrowserWindow.fromWebContents(e.sender)); });
ipcMain.handle('zn:windowCount', () => viewers().length);
ipcMain.handle('zn:showItem', async (e, p) => { shell.showItemInFolder(await access(e).resolve(p,'stat')); });
// Delete from the file list: always asks here first, and only ever moves things to the Recycle Bin.
ipcMain.handle('zn:trash', async (e, p) => {
  try {
    p = await access(e).resolve(p); if (!fs.statSync(p).isFile()) return { ok: false, error: 'not a file' };
    const side = p + '.scoring.json', hasSide = fs.existsSync(side);
    // records of the image itself and of further positions of a multi-position file (name.pos2.scoring.json, name.rois.json …)
    const base = path.basename(p), rois = fs.readdirSync(path.dirname(p)).filter(f => f.startsWith(base + '.') && /^(\.pos\d+)?\.(rois|scoring|3d)\.json$/.test(f.slice(base.length)) && f !== base + '.scoring.json').map(f => path.join(path.dirname(p), f));
    const r = await dialog.showMessageBox(BrowserWindow.fromWebContents(e.sender), {
      type: 'warning', buttons: [T(MAC ? 'Move to Trash' : 'Move to Recycle Bin'), T('Cancel')], defaultId: 1, cancelId: 1, noLink: true, title: T('Delete file'),
      message: T(MAC ? 'Move this file to the Trash?' : 'Move this file to the Recycle Bin?'), detail: path.basename(p) + (hasSide || rois.length ? '\n\n' + T('Its scoring, ROI and 3D records will go with it.') : '') + '\n\n' + T('Folder:') + ' ' + path.dirname(p),
    });
    if (r.response !== 0) return { ok: false, canceled: true };
    await shell.trashItem(p);
    let extra = false; if (hasSide) { try { await shell.trashItem(side); extra = true; } catch (err) { } }
    for (const r of rois) { try { await shell.trashItem(r); extra = true; } catch (err) { } }
    return { ok: true, extra };
  } catch (err) { return { ok: false, error: err.message }; }
});

// starting ZN Viewer again (or "Open with") adds a window to the running program, so windows can be tiled and share scaling
// Only migrate local preferences, never Chromium cookies or permission state.
if(app.isPackaged&&!app.commandLine.hasSwitch('user-data-dir')){
  const dest=path.join(app.getPath('appData'),app.getVersion().includes('-')?'ZN Viewer preview':'ZN Viewer'); // a preview keeps its own settings and runs beside the installed program
  app.setPath('userData',dest);
  const target=path.join(dest,'Local Storage');
  for(const old of ['ZN Viewer 1.15','ZN_Viewer']){
    const src=path.join(app.getPath('appData'),old,'Local Storage');
    if(fs.existsSync(src)&&!fs.existsSync(target)){
      try{fs.mkdirSync(dest,{recursive:true});fs.cpSync(src,target,{recursive:true,force:false,filter:p=>path.basename(p)!=='LOCK'});}
      catch(e){console.warn('Could not migrate preferences',e.message);}
    }
  }
}
// Windows gives the whole program one graphics card and ignores what a calculation asks for. With an add-on that calculates on the card, this
// asks for the dedicated one from the next start on; everybody else keeps the battery-saving one. --force_low_power_gpu switches it off.
const gpuMark=path.join(app.getPath('userData'),'use-dedicated-graphics');
ipcMain.handle('zn:gpu',async(e,on)=>{access(e);if(on)await fs.promises.writeFile(gpuMark,'');else await fs.promises.rm(gpuMark,{force:true});});
if(process.platform==='win32'&&!app.commandLine.hasSwitch('force_low_power_gpu')&&fs.existsSync(gpuMark))app.commandLine.appendSwitch('force_high_performance_gpu');
function noDictionary(){ // before the first window: on Windows and Linux the browser engine would fetch a spelling dictionary
  session.defaultSession.setSpellCheckerEnabled(false);
  session.defaultSession.setSpellCheckerDictionaryDownloadURL('http://127.0.0.1:9/'); // on Linux it asked for one all the same: nothing answers here
}
// For mcp.js: run one add-on on a sample in a window nobody sees, write down what came out, and leave.
async function checkRun(job){
  app.dock?.hide();noDictionary();const j=JSON.parse(fs.readFileSync(job,'utf8')),file=await fileFromArgv(process.argv);let r;
  try{const w=createWindow(file,false,null,true);await new Promise(f=>w.webContents.once('did-finish-load',f));r=await w.webContents.executeJavaScript('adHeadless('+JSON.stringify({code:j.code,params:j.params,run:j.run})+')');}
  catch(e){r={ok:false,error:e.message};}
  fs.writeFileSync(j.out,JSON.stringify(r));app.exit(0);
}
const checkJob=app.commandLine.getSwitchValue('zn-check');
if(app.commandLine.hasSwitch('zn-mcp')){app.dock?.hide();require('./mcp').serve().then(()=>app.exit(0));}
else if(checkJob){if(!app.commandLine.hasSwitch('user-data-dir'))app.exit(2);else app.whenReady().then(()=>checkRun(checkJob));}
else {
  // The program that is running may be just closing. Then nobody opens the file of this start, so it asks again up to three times, and takes over if the
  // other one has gone (by starting afresh: after a refusal this process never becomes ready). The number lets a running program see that it was asked twice.
  const me = { start: require('crypto').randomUUID() }, mine = startMark(me.start), taken = () => { try { fs.unlinkSync(mine); return true; } catch { return false; } }; // the running program leaves this mark when it has opened the file: nothing is left to do here
  const ask = waits => setTimeout(() => { if (taken()) app.exit(0); else if (app.requestSingleInstanceLock(me)) { app.releaseSingleInstanceLock(); again(process.argv.slice(1)); app.exit(0); } else if (waits.length > 1) ask(waits.slice(1)); else app.quit(); }, waits[0]);
  if (app.requestSingleInstanceLock(me)) begin(); else ask([1500, 2000, 3500]); // closing can take seconds on a busy computer
}
function startMark(id) { return path.join(app.getPath('userData'), 'start-' + id); }
function begin() {
  const seen = new Set(), wait = []; let up = false; // starts that came before the first window was there: several files opened at once
  let ends = false; app.on('before-quit', () => { ends = true; });
  const more = async ([argv, cwd, id]) => {
    const w = createWindow(await fileFromArgv(argv, cwd), true, viewers()[0]), mark = () => { if (/^[0-9a-f-]{36}$/.test(id || '')) try { fs.writeFileSync(startMark(id), ''); } catch { } };
    if (ends) w.webContents.once('did-finish-load', mark); else mark(); // while the program ends, a window may never come up
  };
  for (const n of fs.existsSync(app.getPath('userData')) ? fs.readdirSync(app.getPath('userData')) : []) if (/^start-[0-9a-f-]{36}$/.test(n)) try { const q = path.join(app.getPath('userData'), n); if (Date.now() - fs.statSync(q).mtimeMs > 6e4) fs.unlinkSync(q); } catch { } // left by a start that was stopped
  app.on('second-instance', (e, argv, cwd, d) => { if (d?.start) { if (seen.has(d.start)) return; seen.add(d.start); } if (up) more([argv, cwd, d?.start]); else wait.push([argv, cwd, d?.start]); });
  app.whenReady().then(async () => {
    noDictionary();
    gelReady();
    Menu.setApplicationMenu(MAC ? macMenu() : null);
    const file = pendingOpen || await fileFromArgv(process.argv); pendingOpen = null; createWindow(file); up = true; for (const w of wait) await more(w);
  });
}
app.on('window-all-closed', () => app.quit());
app.on('will-quit', () => app.releaseSingleInstanceLock()); // from here on a new start is a program of its own
// macOS: a file dropped on the Dock icon, or opened with "Open With > ZN Viewer"
let pendingOpen = null;
app.on('open-file', (e, p) => {
  e.preventDefault();
  if (!app.isReady()) { pendingOpen = p; return; }
  const wins = viewers();
  if (wins.length === 1 && !wins[0].isDestroyed()) { scopes.get(wins[0].webContents).allow(p); wins[0].webContents.send('zn:menu', 'openPath:' + p); wins[0].focus(); } else createWindow(p, wins.length > 0, wins[0]);
});
app.on('activate', () => { if (app.isReady() && !viewers().length) createWindow(null); });
// macOS expects a menu bar; without the Edit menu, Command-C/V/X/A would not work in text boxes.
// Shortcuts the page handles itself (Command-O, -S, -Z, -C on the image) reach the page first; the menu only acts when the page lets them through.
function macMenu() {
  const send = cmd => () => { const w = viewers().find(w=>w.isFocused()) || viewers()[0]; if (w) w.webContents.send('zn:menu', cmd); else if (cmd === 'newwin') createWindow(null); };
  return Menu.buildFromTemplate([
    { label: app.name, submenu: [{ role: 'about' }, { label: T('Check for Updates…'), click: send('update') }, { type: 'separator' }, { role: 'hide' }, { role: 'hideOthers' }, { role: 'unhide' }, { type: 'separator' }, { role: 'quit' }] },
    { label: T('File'), submenu: [{ label: T('Open Image…'), accelerator: 'Cmd+O', click: send('open') }, { label: T('Open Folder…'), accelerator: 'Shift+Cmd+O', click: send('folder') }, { type: 'separator' }, { label: T('Hash Check…'), click: send('verify') }, { type: 'separator' }, { label: T('New Window'), accelerator: 'Cmd+N', click: send('newwin') }, { label: T('Tile Windows Side by Side'), click: send('tile') }, { type: 'separator' }, { role: 'close' }] },
    { label: T('Edit'), submenu: [{ label: T('Undo'), accelerator: 'Cmd+Z', click: send('undo') }, { label: T('Redo'), accelerator: 'Shift+Cmd+Z', click: send('redo') }, { type: 'separator' }, { role: 'cut' }, { role: 'copy' }, { role: 'paste' }, { label: T('Duplicate ROI'), accelerator: 'Cmd+D', click: send('duplicate') }, { role: 'selectAll' }] },
    { label: T('View'), submenu: [{ label: T('Layout…'), click: send('layout') }, { label: T('Appearance…'), click: send('look') }, { type: 'separator' }, { role: 'togglefullscreen' }, { type: 'separator' }, { role: 'toggleDevTools' }] },
    { label: T('Window'), submenu: [{ role: 'minimize' }, { role: 'zoom' }, { type: 'separator' }, { role: 'front' }] },
    { label: T('Help'), submenu: [{ label: T('ZN Viewer Help'), accelerator: 'Cmd+/', click: send('help') }] },
  ]);
}

// Gel figures: GelFigure (gel/, MIT, not changed) inside the main window; see gelpage.js.
const GEL_TYPES=/\.(?:tiff?|png|jpe?g|bmp)$/i,GEL_WEB=/^https:\/\/github\.com\/BiosickQiuence\/GelFigure(?:[/?#][\w./?=&%+-]*)?$/;
const gelSaved=new Map(); // figures just saved from the gel page, until their record is made
function gelReady(){
  protocol.handle(gel.SCHEME,gel.serve);
  session.defaultSession.on('will-download',(e,item,wc)=>{
    if(!item.getURL().startsWith('blob:'+gel.SCHEME+':')||!/(?:\.(?:png|tiff?|svg|pptx|pdf|zip)|_bands\.csv)$/i.test(item.getFilename())||/_original_sha256-/.test(item.getFilename()))return; // projects, styles and the picture itself are no results
    const id=require('crypto').randomUUID(),tell=m=>{if(!wc.isDestroyed())wc.send('zn:gelSaved',{id,...m});};tell({batch:/^GelFigure_batch_/.test(item.getFilename())});
    item.once('done',(x,state)=>{if(state==='completed'){gelSaved.set(id,{wc,path:item.getSavePath()});tell({done:true});}});
  });
  // No page of ZN Viewer uses the network. Only this process does, for the add-on list and published examples.
  session.defaultSession.webRequest.onBeforeRequest({urls:['http://*/*','https://*/*','ws://*/*','wss://*/*']},(d,done)=>done({cancel:!!d.webContents||!!d.webContentsId}));
}
ipcMain.handle('zn:gel',async(e,p)=>{
  const scope=access(e);if(typeof p!=='string'||!GEL_TYPES.test(p))throw Error('Gel figures can be made from TIFF, PNG, JPG and BMP files');
  const real=await scope.resolve(p),s=await fs.promises.stat(real);if(!s.isFile()||s.size>200e6)throw Error('This file is larger than 200 MB');
  const b=await fs.promises.readFile(real);return{name:path.basename(p),data:b.buffer.slice(b.byteOffset,b.byteOffset+b.length)};
});
ipcMain.handle('zn:gelOld',async e=>{ // projects of versions 2.7 and 2.8, which had a gel window with its own storage; they stay there too
  access(e);if(!fs.existsSync(path.join(app.getPath('userData'),'Partitions','gelfigure','IndexedDB')))return[];
  const s=session.fromPartition('persist:gelfigure'),own=require('url').pathToFileURL(gel.FILE).href;
  s.webRequest.onBeforeRequest((d,done)=>done({cancel:!(d.url.split(/[?#]/)[0]===own||/^(?:data|blob):/.test(d.url))}));
  const w=new BrowserWindow({show:false,webPreferences:{session:s,contextIsolation:true,nodeIntegration:false,sandbox:true,spellcheck:false}});
  try{await w.loadFile(gel.FILE);return await w.webContents.executeJavaScript(`new Promise((yes,no)=>{const q=indexedDB.open('gelfigure');q.onerror=()=>no(q.error);q.onsuccess=()=>{const d=q.result;if(!d.objectStoreNames.contains('drafts'))return yes([]);const o=[],c=d.transaction('drafts').objectStore('drafts').openCursor();c.onerror=()=>no(c.error);c.onsuccess=()=>{const x=c.result;if(x){o.push([x.key,x.value]);x.continue();}else yes(o);};};})`);}
  finally{w.destroy();}
});

// One read-only graph window per viewer. No filesystem bridge in the graph.
const graphs = new Map();
ipcMain.on('zn:plot-open', event=>{
  if(!scopes.has(event.sender))return;
  const source=event.sender, parent=BrowserWindow.fromWebContents(source);
  if(!parent || parent.isDestroyed()) return;
  const existing=graphs.get(source);
  if(existing && !existing.isDestroyed()) {existing.focus();return;}
  const graph=new BrowserWindow({width:1040,height:610,minWidth:560,minHeight:320,show:false,
    backgroundColor:'#12161c',webPreferences:{contextIsolation:true,sandbox:true,nodeIntegration:false,spellcheck:false,preload:path.join(__dirname,'plot_preload.js')}});
  graphs.set(source,graph);
  graph.webContents.on('will-navigate',e=>e.preventDefault());
  graph.webContents.setWindowOpenHandler(()=>({action:'deny'}));
  const close=()=>{if(!graph.isDestroyed())graph.destroy();};
  parent.once('closed',close);
  graph.once('closed',()=>{
    graphs.delete(source); parent.removeListener('closed',close);
    if(!source.isDestroyed())source.send('zn:plot-state',false);
  });
  graph.webContents.once('did-finish-load',()=>{
    if(!source.isDestroyed()){graph.show();source.send('zn:plot-state',true);}
  });
  graph.loadFile(path.join(__dirname,'plot.html'));
});
ipcMain.on('zn:plot-data',(event,data)=>{
  const win=graphs.get(event.sender); if(win&&!win.isDestroyed())win.webContents.send('zn:data',data);
});
ipcMain.on('zn:seek',(event,t)=>{
  if(!Number.isInteger(t))return;
  for(const [source,win] of graphs)if(win.webContents===event.sender&&!source.isDestroyed())source.send('zn:seek',t);
});


ipcMain.handle('zn:graph-export',async(e,format,data,shown)=>{
  const win=[...graphs.values()].find(w=>w.webContents===e.sender);
  if(!win||!['svg','png','copy'].includes(format)||typeof data!=='string')throw Error('Invalid graph');
  const svg=format==='svg',ext=svg?'svg':'png';
  if(svg?!data.startsWith('<svg '):!data.startsWith('data:image/png;base64,'))throw Error('Invalid image');
  const bytes=svg?Buffer.from(data):Buffer.from(data.split(',')[1],'base64');
  // The viewer window knows the settings of this plot
  const source=[...graphs].find(([,w])=>w===win)[0],scope=scopes.get(source),about=await new Promise((yes,no)=>{const id=require('crypto').randomUUID(),t=setTimeout(()=>{graphAsks.delete(id);no(Error('The settings of this plot could not be read'));},8000);graphAsks.set(id,{source,yes:v=>{clearTimeout(t);yes(v);}});source.send('zn:plot-ask',id);});
  if(typeof shown==='string'&&shown.length<20000&&typeof about?.text==='string')about.text+=shown+'\r\n';
  if(format==='copy'){
    const {clipboard,nativeImage}=require('electron');await scope.run('copied',null,bytes,about);
    clipboard.writeImage(nativeImage.createFromBuffer(bytes));return true;
  }
  const r=await dialog.showSaveDialog(win,{defaultPath:'Traces.'+ext,filters:[{name:ext.toUpperCase(),extensions:[ext]}]});
  if(r.canceled)return false;
  await scope.own(r.filePath.toLowerCase().endsWith('.'+ext)?r.filePath:r.filePath+'.'+ext,bytes,about);return true;
});
const graphAsks=new Map();
ipcMain.on('zn:plot-about',(e,id,o)=>{const q=graphAsks.get(id);if(q?.source===e.sender){graphAsks.delete(id);q.yes(o);}});
