const R=(process.env.ZN_MODULES||'../node_modules')+'/',{_electron:electron}=require(R+'playwright'),fs=require('fs'),os=require('os'),path=require('path');
const root=path.join(__dirname,'../site-clone');
exports.root=root;
exports.start=async(args=[],o={})=>{const dir=fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(),'znrec-')));
 const app=await electron.launch({executablePath:require(R+'electron'),args:[root,'--user-data-dir='+dir+'/set','--force-device-scale-factor=2',...args]}),p=await app.firstWindow();p.setDefaultTimeout(20000);
 await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows().forEach(w=>{w.setOpacity(0);w.setIgnoreMouseEvents(true)})).catch(()=>{});
 p.on('pageerror',e=>console.log('PAGE ERROR',e.message));p.on('dialog',d=>d.accept());
 await p.setViewportSize({width:o.w||1280,height:o.h||800});await p.waitForFunction(()=>typeof DEMO!=='undefined'&&DEMO.list.length);
 if(process.env.ZN_LANG){await p.evaluate(async id=>{await dvn.lang('get',id);langSet(await dvn.lang('use',id))},process.env.ZN_LANG);await p.waitForTimeout(400)}
 const say=x=>app.evaluate(({dialog},x)=>{dialog.showOpenDialog=async()=>({canceled:false,filePaths:[x]});dialog.showSaveDialog=async()=>({canceled:false,filePath:x})},x);
 return {app,p,dir,say,close:async()=>{await app.close().catch(()=>{});fs.rmSync(dir,{recursive:true,force:true,maxRetries:4,retryDelay:200})}}};

exports.rec=(p,name)=>{const d=__dirname+'/'+(process.env.ZN_OUT||'out')+'/'+name;fs.rmSync(d,{recursive:true,force:true});fs.mkdirSync(d,{recursive:true});let n=0,img=null,cur=[640,560],cam=[0,0,1280],segs=[],cap='';
 const box=async s=>{if(Array.isArray(s))return s;const l=typeof s==='string'?p.locator(s).locator('visible=true').first():s;await l.scrollIntoViewIfNeeded().catch(()=>{});const b=await l.boundingBox();return [b.x+b.width/2,b.y+b.height/2]};
 const r={segs,snap:async()=>{img='f'+String(n++).padStart(3,'0')+'.png';await p.screenshot({path:d+'/'+img,scale:'device'});return img},
  seg(dur,o={}){const c1=o.cur||cur,m1=o.cam||cam;segs.push({img,dur,c0:cur,c1,m0:cam,m1,press:!!o.press,cap});cur=c1;cam=m1},
  hold(ms){r.seg(ms)},cam(x,y,w,ms=600){r.seg(ms,{cam:[x,y,w]})},cap(t){cap=t},
  async focus(s,pad=24,ms=600,min=560){const b=await p.locator(s).locator('visible=true').first().boundingBox();let w=Math.min(1280,Math.max(min,b.width+pad*2,(b.height+pad*2)*1.6));const x=Math.max(0,Math.min(1280-w,b.x+b.width/2-w/2)),y=Math.max(0,Math.min(800-w*.625,b.y+b.height/2-w*.3125));r.seg(ms,{cam:[x,y,w]})},wide(ms=500){r.seg(ms,{cam:[0,0,1280]})},
  async to(s,ms=650){const c=await box(s);await p.mouse.move(...c);const before=img;r.seg(ms,{cur:c});await r.snap();},
  async click(s,o={}){if(s)await r.to(s,o.ms);r.seg(150,{press:true});if(o.act)await o.act();else await p.mouse.click(...cur);if(o.wait)await o.wait();await p.waitForTimeout(o.settle??250);await r.snap();r.seg(o.hold??450)},
  async drag(a,b,steps=10,ms=900){a=await box(a);b=await box(b);await r.to(a);await p.evaluate(()=>{window.__f=e=>{if(!e.buttons)e.stopImmediatePropagation()};for(const t of ['pointermove','mousemove'])window.addEventListener(t,window.__f,true)});await p.mouse.down();for(let i=1;i<=steps;i++){const c=[a[0]+(b[0]-a[0])*i/steps,a[1]+(b[1]-a[1])*i/steps];await p.mouse.move(...c);await p.waitForTimeout(90);r.seg(ms/steps,{cur:c,press:true});await r.snap()}await p.mouse.up();await p.evaluate(()=>{for(const t of ['pointermove','mousemove'])window.removeEventListener(t,window.__f,true)});await p.waitForTimeout(200);await r.snap()},
  async type(s,t,ms=70){for(const ch of t){await p.keyboard.type(ch);await p.waitForTimeout(30);await r.snap();r.seg(ms)}},
  end(){fs.writeFileSync(d+'/segs.json',JSON.stringify(segs));console.log(name,segs.length,'segments',(segs.reduce((s,x)=>s+x.dur,0)/1000).toFixed(1)+' s',n,'pictures')}};return r};
