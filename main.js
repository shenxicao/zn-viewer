// ZN Viewer — main process. Opens one window showing viewer.html. (DV Viewer's main process plus macOS behavior.)
const { app, BrowserWindow, Menu, dialog, ipcMain, shell, screen, session } = require('electron');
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
ipcMain.on('zn:drop',(e,p)=>{try{access(e).grant(p);e.returnValue=true;}catch{e.returnValue=false;}});
ipcMain.handle('zn:log',async(e,line)=>{
  access(e);
  const file=path.join(app.getPath('userData'),'save.log');
  if((await fs.promises.stat(file).catch(()=>null))?.size>300000)await fs.promises.rename(file,file+'.old');
  await fs.promises.appendFile(file,new Date().toISOString()+' '+String(line).slice(0,2000)+'\n');
});
const IMG_EXT = /\.(czi|nd2|lif|dv|r3d|tif|tiff|btf|tf8|png|jpe?g|bmp|gif|webp)$/i;
const MAC = process.platform === 'darwin' || process.env.ZN_TEST_MAC === '1'; // the second form lets the Mac menu and wording be exercised in tests on other systems
function fileFromArgv(argv) {
  for (const a of argv.slice(1)) {
    if (!a || a.startsWith('-')) continue;
    try { if (IMG_EXT.test(a) && fs.statSync(a).isFile()) return path.resolve(a); } catch (e) { }
    try { if (fs.statSync(a).isDirectory() && a !== '.' && !/[\\/]resources[\\/]app$/i.test(path.resolve(a)) && path.resolve(a) !== app.getAppPath()) return path.resolve(a); } catch (e) { }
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
function createWindow(openPath, tile, ref) {
  const win = new BrowserWindow({
    width: 1500, height: 950, show: false, backgroundColor: '#121417',
    icon: path.join(__dirname, MAC ? 'ZN_Viewer.png' : 'ZN_Viewer.ico'),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true, additionalArguments: ['--zn-user='+encodeURIComponent(require('os').userInfo().username),...(openPath?['--zn-open='+encodeURIComponent(openPath)]:[])] },
  });
  const scope=new Scope(app.getPath('userData')),wc=win.webContents; scopes.set(wc,scope);
  if(openPath)try{scope.grant(openPath);}catch{}
  win.on('close',e=>{ // reading a very large raw file can take minutes
    if(!proofs?.left||proofs.leave||viewers().length>1)return;
    const n=dialog.showMessageBoxSync(win,{type:'question',buttons:['Keep open','Close anyway'],defaultId:0,cancelId:0,noLink:true,message:'ZN Viewer is still reading a raw file for its fingerprint.',detail:'If you close now, the record beside your results will have no fingerprint of the raw file. The results themselves are saved.'});
    if(n===0)e.preventDefault();else proofs.leave=true;
  });
  win.once('closed',()=>{scope.dispose();scopes.delete(wc);});
  win.once('ready-to-show', () => { if (tile) { win.show(); tileWindows(ref); } else { win.maximize(); win.show(); } });
  win.loadFile(path.join(__dirname, 'viewer.html'));
  // never navigate away from the viewer or open new windows
  win.webContents.on('will-navigate', e => e.preventDefault());
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('before-input-event', (e, input) => {
    if (input.type !== 'keyDown') return;
    if (input.key === 'F12') win.webContents.toggleDevTools();
    if (input.key === 'F11') win.setFullScreen(!win.isFullScreen());
  });
  return win;
}

app.on('render-process-gone', (e, wc, d) => { console.error('ZN: window process gone:', d.reason, d.exitCode); });
ipcMain.handle('zn:openDialog', async (e, opts) => {
  const win = BrowserWindow.fromWebContents(e.sender);
  const o = { title: opts.title || 'Open', properties: opts.folder ? ['openDirectory'] : ['openFile'] };
  if (opts.defaultPath) o.defaultPath = opts.defaultPath;
  if (!opts.folder) o.filters = [
    { name: 'Images (Zeiss CZI, Nikon ND2, Leica LIF, DV, TIFF, PNG, JPEG)', extensions: ['czi', 'nd2', 'lif', 'dv', 'r3d', 'tif', 'tiff', 'png', 'jpg', 'jpeg', 'bmp', 'gif', 'btf', 'tf8', 'webp'] },
    { name: 'All files', extensions: ['*'] }];
  const r = await dialog.showOpenDialog(win, o);
  if(r.canceled||!r.filePaths.length)return null;
  access(e).grant(r.filePaths[0]);return r.filePaths[0];
});
ipcMain.handle('zn:saveDialog', async (e, opts) => {
  const win = BrowserWindow.fromWebContents(e.sender);
  const r = await dialog.showSaveDialog(win, { title: opts.title || 'Save', defaultPath: opts.defaultPath, filters: opts.filters || [] });
  if(r.canceled)return null;access(e).save(r.filePath);return r.filePath;
});
ipcMain.handle('zn:newWindow', async (e, p, tile) => { if(p)await access(e).resolve(p); createWindow(p || null, tile !== false, BrowserWindow.fromWebContents(e.sender)); });
// Add-ons: the only time ZN Viewer goes online, and only when the user asks for the list or installs one.
// The page never supplies an address: it names an add-on, and this fixed folder is read.
const ADDONS=!app.isPackaged&&process.env.ZN_ADDON_BASE||'https://raw.githubusercontent.com/shenxicao/zn-viewer/main/addons/';
ipcMain.handle('zn:addon',async(e,id)=>{
  access(e);
  if(id!=null&&!/^[a-z0-9][a-z0-9-]{1,40}$/.test(id))throw Error('Unknown add-on');
  const {net}=require('electron'),stop=new AbortController(),timer=setTimeout(()=>stop.abort(),20000);
  try{
    const r=await net.fetch(ADDONS+(id==null?'catalog.json':id+'.js'),{cache:'no-store',credentials:'omit',redirect:'error',signal:stop.signal});
    if(!r.ok)throw Error('HTTP '+r.status);
    const b=Buffer.from(await r.arrayBuffer());
    if(b.length>400000)throw Error('The file is too large');
    return {text:b.toString('utf8'),sha256:require('crypto').createHash('sha256').update(b).digest('hex')};
  }catch(err){throw Error(stop.signal.aborted?'no answer from GitHub':err.message);}
  finally{clearTimeout(timer);}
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
// Fingerprints of raw files and results (proof.js). The page names only files it may already use; what a record names is
// opened here, read only to compare it, and the page gets no path and no content.
const {Proofs}=require('./proof');let proofs=null;
const proofStore=()=>proofs||=new Proofs(path.join(app.getPath('userData'),'fingerprints.json'),atomic,m=>{for(const w of viewers())if(!w.isDestroyed())w.webContents.send('zn:proof-state',m);});
ipcMain.handle('zn:proof',async(e,op,...a)=>{
  const scope=access(e),P=proofStore(),win=BrowserWindow.fromWebContents(e.sender),tell=(n,size)=>{if(!e.sender.isDestroyed())e.sender.send('zn:proof-state',{check:true,done:n,size});};
  if(op==='make'){
    const [outputs,sources,info,name]=a;if(!Array.isArray(outputs)||!outputs.length||!Array.isArray(sources)||name&&!/^[\w.-]{1,80}$/.test(name)||JSON.stringify(info).length>1e5)throw Error('Invalid record');
    const out=[],src=[];for(const p of outputs)out.push(await scope.resolve(p,'save'));for(const p of sources)src.push(await scope.resolve(p));
    if(out.some(p=>path.dirname(p)!==path.dirname(out[0])))throw Error('Results must be in one folder');
    const {program,addon,view}=info;return P.make(out,src,{program,addon,view},name);
  }
  if(op==='stop')return P.stop();if(op==='halt')return P.halt();if(op==='close')return P.close(a[0]);
  if(op==='open'){
    const r=await dialog.showOpenDialog(win,{title:'Choose a fingerprint record or one of the results',properties:['openFile'],filters:[{name:'Records and results',extensions:['json','csv','txt','png','svg','tif','tiff','avi','mp4']},{name:'All files',extensions:['*']}]});
    return r.canceled||!r.filePaths.length?null:P.open(r.filePaths[0],[...scope.roots]);
  }
  if(op==='check')return P.check(a[0],a[1],null,tell);
  if(op==='find'){const r=await dialog.showOpenDialog(win,{title:'Find the file',properties:['openFile']});return r.canceled||!r.filePaths.length?null:P.check(a[0],a[1],r.filePaths[0],tell);}
  throw Error('Unknown operation');
});
ipcMain.handle('zn:web',(e,url)=>{
  access(e);
  if(typeof url!=='string'||!/^https:\/\/(?:github\.com\/shenxicao\/zn-viewer(?:\/|$)|doi\.org\/10\.)[\w./?=&%+()-]*$/.test(url))throw Error('Address not allowed');
  return shell.openExternal(url);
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
      type: 'warning', buttons: [MAC ? 'Move to Trash' : 'Move to Recycle Bin', 'Cancel'], defaultId: 1, cancelId: 1, noLink: true, title: 'Delete file',
      message: MAC ? 'Move this file to the Trash?' : 'Move this file to the Recycle Bin?', detail: path.basename(p) + (hasSide || rois.length ? '\n\nIts scoring, ROI and 3D records will go with it.' : '') + '\n\nFolder: ' + path.dirname(p),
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
  const dest=path.join(app.getPath('appData'),'ZN Viewer');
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
if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', (e, argv) => { if (app.isReady()) createWindow(fileFromArgv(argv), true, viewers()[0]); });
  app.whenReady().then(() => {
    Menu.setApplicationMenu(MAC ? macMenu() : null);
    createWindow(pendingOpen || fileFromArgv(process.argv)); pendingOpen = null;
  });
}
app.on('window-all-closed', () => app.quit());
// macOS: a file dropped on the Dock icon, or opened with "Open With > ZN Viewer"
let pendingOpen = null;
app.on('open-file', (e, p) => {
  e.preventDefault();
  if (!app.isReady()) { pendingOpen = p; return; }
  const wins = viewers();
  if (wins.length === 1 && !wins[0].isDestroyed()) { scopes.get(wins[0].webContents).grant(p); wins[0].webContents.send('zn:menu', 'openPath:' + p); wins[0].focus(); } else createWindow(p, wins.length > 0, wins[0]);
});
app.on('activate', () => { if (app.isReady() && !viewers().length) createWindow(null); });
// macOS expects a menu bar; without the Edit menu, Command-C/V/X/A would not work in text boxes.
// Shortcuts the page handles itself (Command-O, -S, -Z, -C on the image) reach the page first; the menu only acts when the page lets them through.
function macMenu() {
  const send = cmd => () => { const g = BrowserWindow.getFocusedWindow(); if (gels.has(g)) { if (cmd === 'undo' || cmd === 'redo') { g.webContents[cmd](); return; } if (cmd !== 'open' && cmd !== 'folder' && cmd !== 'newwin') return; } const w = viewers().find(w=>w.isFocused()) || viewers()[0]; if (w) w.webContents.send('zn:menu', cmd); else if (cmd === 'newwin') createWindow(null); };
  return Menu.buildFromTemplate([
    { label: app.name, submenu: [{ role: 'about' }, { type: 'separator' }, { role: 'hide' }, { role: 'hideOthers' }, { role: 'unhide' }, { type: 'separator' }, { role: 'quit' }] },
    { label: 'File', submenu: [{ label: 'Open Image…', accelerator: 'Cmd+O', click: send('open') }, { label: 'Open Folder…', accelerator: 'Shift+Cmd+O', click: send('folder') }, { type: 'separator' }, { label: 'Verify Results…', click: send('verify') }, { type: 'separator' }, { label: 'New Window', accelerator: 'Cmd+N', click: send('newwin') }, { label: 'Tile Windows Side by Side', click: send('tile') }, { type: 'separator' }, { role: 'close' }] },
    { label: 'Edit', submenu: [{ label: 'Undo', accelerator: 'Cmd+Z', click: send('undo') }, { label: 'Redo', accelerator: 'Shift+Cmd+Z', click: send('redo') }, { type: 'separator' }, { role: 'cut' }, { role: 'copy' }, { role: 'paste' }, { label: 'Duplicate ROI', accelerator: 'Cmd+D', click: send('duplicate') }, { role: 'selectAll' }] },
    { label: 'View', submenu: [{ label: 'Layout…', click: send('layout') }, { type: 'separator' }, { role: 'togglefullscreen' }, { type: 'separator' }, { role: 'toggleDevTools' }] },
    { label: 'Window', submenu: [{ role: 'minimize' }, { role: 'zoom' }, { type: 'separator' }, { role: 'front' }] },
    { label: 'Help', submenu: [{ label: 'ZN Viewer Help', accelerator: 'Cmd+/', click: send('help') }] },
  ]);
}

// Gel figures: GelFigure (gel/, MIT, not changed) in a window of its own. It has no bridge to files or to the viewer,
// its own storage, and no network: its optional AI service, which would upload the gel, is off and its buttons are hidden.
const gels=new Set(),GEL=path.join(__dirname,'gel','GelFigure.html'),GEL_TYPES=/\.(?:tiff?|png|jpe?g|bmp)$/i,GEL_WEB=/^https:\/\/github\.com\/BiosickQiuence\/GelFigure(?:[/?#][\w./?=&%+-]*)?$/;
let gelSession=null;
function gelStore(){
  if(gelSession)return gelSession;
  const s=gelSession=session.fromPartition('persist:gelfigure'),own=require('url').pathToFileURL(GEL).href;
  s.setUserAgent(s.getUserAgent(),'en'); // English at first; the choice made in the window is kept
  s.webRequest.onBeforeRequest((d,done)=>done({cancel:!(d.url.split(/[?#]/)[0]===own||/^(?:data|blob|devtools):/.test(d.url))}));
  s.setPermissionRequestHandler((wc,what,done)=>done(what==='clipboard-sanitized-write'));
  return s;
}
ipcMain.handle('zn:gel',async(e,p)=>{
  const scope=access(e);let file=null;
  if(p){
    if(!GEL_TYPES.test(p))throw Error('Gel figures can be made from TIFF, PNG, JPG and BMP files');
    const real=await scope.resolve(p),s=await fs.promises.stat(real);if(!s.isFile()||s.size>200e6)throw Error('This file is larger than 200 MB');
    file={name:path.basename(p),data:(await fs.promises.readFile(real)).toString('base64')};
  }else{const old=[...gels][0];if(old){old.focus();return true;}}
  const win=new BrowserWindow({width:1400,height:900,minWidth:900,minHeight:600,title:'Gel figure',show:false,icon:path.join(__dirname,MAC?'ZN_Viewer.png':'ZN_Viewer.ico'),webPreferences:{session:gelStore(),contextIsolation:true,nodeIntegration:false,sandbox:true}}),wc=win.webContents;
  gels.add(win);win.once('closed',()=>gels.delete(win));
  win.on('page-title-updated',x=>x.preventDefault());wc.on('will-navigate',x=>x.preventDefault());
  wc.setWindowOpenHandler(({url})=>{if(GEL_WEB.test(url))shell.openExternal(url);return{action:'deny'};});
  await win.loadFile(GEL);
  await wc.insertCSS('#btnAutoFlowTop,#btnAutoFlow,#btnWelcomeAIStatus,#btnWelcomeSetupFooter,#btnDemo,.welcome-auto-badge{display:none!important}');
  if(file)await wc.executeJavaScript('(()=>{const f='+JSON.stringify(file)+',b=Uint8Array.from(atob(f.data),c=>c.charCodeAt(0)),t=new DataTransfer(),i=document.getElementById("fileInput");t.items.add(new File([b],f.name));i.files=t.files;i.dispatchEvent(new Event("change",{bubbles:true}));})()');
  win.show();return true;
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
    backgroundColor:'#12161c',webPreferences:{contextIsolation:true,sandbox:true,nodeIntegration:false,preload:path.join(__dirname,'plot_preload.js')}});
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


ipcMain.handle('zn:graph-export',async(e,format,data)=>{
  const win=[...graphs.values()].find(w=>w.webContents===e.sender);
  if(!win||!['svg','png','copy'].includes(format)||typeof data!=='string')throw Error('Invalid graph');
  const svg=format==='svg',ext=svg?'svg':'png';
  if(svg?!data.startsWith('<svg '):!data.startsWith('data:image/png;base64,'))throw Error('Invalid image');
  const bytes=svg?Buffer.from(data):Buffer.from(data.split(',')[1],'base64');
  if(format==='copy'){
    const {clipboard,nativeImage}=require('electron');
    clipboard.writeImage(nativeImage.createFromBuffer(bytes));return true;
  }
  const r=await dialog.showSaveDialog(win,{defaultPath:'Traces.'+ext,filters:[{name:ext.toUpperCase(),extensions:[ext]}]});
  if(r.canceled)return false;
  await atomic(r.filePath.toLowerCase().endsWith('.'+ext)?r.filePath:r.filePath+'.'+ext,bytes);return true;
});
