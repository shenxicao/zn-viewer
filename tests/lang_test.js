// The Chinese pack: the screen changes, results do not, and English comes back exactly. node tests/lang_test.js movie.tif [app] [shots folder]
const {_electron:E}=require('playwright'),fs=require('fs'),os=require('os'),path=require('path'),http=require('http');
const R=path.join(__dirname,'..'),exe=process.argv[3],shots=process.argv[4];let bad=0;const ok=(n,v)=>{console.log((v?'ok   ':'FAIL ')+n);if(!v)bad++;};
(async()=>{
  const dir=fs.mkdtempSync(os.tmpdir()+'/znlang-'),file=path.join(dir,'movie.tif');fs.copyFileSync(process.argv[2],file);
  let spoil=false;const srv=http.createServer((q,a)=>{const n=path.basename(q.url);let b;try{b=fs.readFileSync(path.join(R,'lang',n));}catch{a.writeHead(404).end();return;}if(spoil&&n!=='catalog.json')b=Buffer.concat([b,Buffer.from(' ')]);a.end(b);});await new Promise(r=>srv.listen(0,'127.0.0.1',r));
  const start=async f=>{const app=await E.launch({executablePath:exe||require('electron'),args:[...(exe?[]:[R]),'--user-data-dir='+path.join(dir,'u'),...(f?[f]:[])],env:{...process.env,ZN_LANG_BASE:'http://127.0.0.1:'+srv.address().port+'/'}});const p=await app.firstWindow();p.errs=[];p.on('pageerror',e=>p.errs.push(e.message));p.on('console',m=>{if(/Language:/.test(m.text()))p.errs.push(m.text());});p.setDefaultTimeout(20000);await p.waitForFunction(()=>typeof langSet!=='undefined');if(f)await p.waitForFunction(()=>S.h&&S.planes?.[0]);return [app,p];};
  const pic=async(p,n)=>{if(shots)await p.screenshot({path:path.join(shots,n+'.png')});};
  let [app,p]=await start();
  ok('the start page offers a language',await p.locator('#bLang').isVisible());await p.click('#bLang');await pic(p,'choose');
  if(!exe){spoil=true;await p.click('[data-lang="zh-CN"]');await p.waitForSelector('#lgErr:not([hidden])');ok('a changed pack is refused',/checksum/.test(await p.textContent('#lgErr'))&&!fs.existsSync(path.join(dir,'u/languages/zh-CN.json')));spoil=false;}
  await p.click('[data-lang="zh-CN"]');await p.waitForFunction(()=>LANG.pack?.id==='zh-CN');ok('the pack is fetched and used',fs.existsSync(path.join(dir,'u/languages/zh-CN.json')));
  ok('the dialog follows',await p.textContent('#znDialog h2')==='语言');await p.click('#lgX');await pic(p,'start');await app.close();
  [app,p]=await start(file);ok('it is kept for the next start',await p.evaluate(()=>LANG.pack?.id)==='zh-CN');
  await p.setViewportSize({width:1500,height:950});
  // the same work in both languages gives the same tables, records and plots
  await p.evaluate(()=>{const a=riNew('ellipse');Object.assign(a,{cx:S.h.nx*.3,cy:S.h.ny*.3,rx:8,ry:6});const b=riNew('rect');Object.assign(b,{cx:S.h.nx*.8,cy:S.h.ny*.8,rx:6,ry:6,bg:true,name:'Background'});RI.rois.push(a,b);RI.sel=a;riChanged();});
  await p.waitForFunction(()=>RI.res&&!RI.busy&&!RI.stale);await p.waitForTimeout(600);await pic(p,'calcium');
  const work=()=>p.evaluate(async()=>{const q=s=>String(s).replace(/\d{4}-\d\d-\d\d[T ][\d:.]+Z?|\d+\/\d+\/\d+,? [\d:]+( [AP]M)?/g,'DATE');const tb=riTable();
    return {csv:JSON.stringify([tb.head,tb.rows]),record:q(riRecord('x.csv')),names:RI.rois.map(r=>r.name).join(),options:[...document.querySelectorAll('select')].filter(s=>!s.closest('dialog')).map(s=>(s.id||s.className)+'='+s.value+':'+[...s.options].map(o=>o.value)).join('\n'),image:adImageText(),ask:adAskText('count cells'),review:q(adReviewText()),steps:JSON.stringify(znSteps?.()??'')};});
  const text=()=>p.evaluate(()=>document.body.innerText+[...document.querySelectorAll('[title]')].map(e=>e.title).join('\n'));
  await p.waitForTimeout(1200);const zh=await work(),tz=await text();await p.evaluate(()=>{window.zhPack=LANG.pack;langSet(null);});const en=await work(),te=await text();
  for(const k of Object.keys(en))ok(k+' is the same in both languages',en[k]===zh[k]&&en[k].length>0&&!/[\u4e00-\u9fff]/.test(en[k]));
  ok('Chinese and English screens differ',/[\u4e00-\u9fff]/.test(tz)&&!/[\u4e00-\u9fff]/.test(te.replaceAll('语言','')));
  await p.evaluate(()=>langSet(zhPack));const t2=await text();await p.evaluate(()=>langSet(null));const e2=await text();ok('English comes back exactly',e2===te);if(e2!==te){const a=te.split('\n'),b=e2.split('\n');a.forEach((l,i)=>{if(l!==b[i]&&i<a.length)console.log('  ',l.slice(0,120),'=>',b[i]?.slice(0,120));});}await p.evaluate(()=>langSet(zhPack));ok('and Chinese again',t2===tz);
  // Find a function, help, dialogs
  await p.evaluate(()=>adFind());for(const [w,want] of [['共定位','Two-channel colocalization'],['数斑点','Count spots'],['时空图','Kymograph'],['colocalization','Two-channel colocalization']]){await p.fill('#znDialog input',w);const got=await p.evaluate(()=>LANG.seen.get(document.querySelector('#znDialog .fdRow b')?.firstChild)?.en);ok('finding '+w+' gives '+want+(got===want?'':', not '+got),got===want);}await pic(p,'find');await p.keyboard.press('Escape');
  await p.keyboard.press('F1');await p.waitForTimeout(300);await pic(p,'help');await p.fill('#helpFind','比例尺');ok('the help is searched in Chinese',await p.evaluate(()=>[...document.querySelectorAll('#helpDlg dt')].filter(d=>!d.hidden).length>0));await p.keyboard.press('Escape');
  const said=await p.evaluate(()=>(tr('Remove all marks from this image? (Undo can bring them back until you open another image.)')));ok('questions are translated',/[\u4e00-\u9fff]/.test(said));
  ok('an unknown text stays English',await p.evaluate(()=>tr('This sentence is new and unknown.'))===null);
  ok('file names stay as they are',await p.evaluate(()=>document.querySelector('#tree').textContent.includes('movie.tif')));
  const left=await p.evaluate(()=>{const out=new Set();const w=document.createTreeWalker(document.body,4);while(w.nextNode()){const n=w.currentNode,e=n.parentElement;if(!e||e.closest(LANG_SKIP)||!e.offsetParent)continue;const v=n.nodeValue.trim();if(/[A-Za-z]{3}/.test(v)&&!/[\u4e00-\u9fff]/.test(v))out.add(v.slice(0,90));}return [...out];});console.log('still English on the screen:',left.join(' | '));
  await p.evaluate(()=>document.querySelector('#znDialog')?.close());await p.setViewportSize({width:1280,height:620});await p.click('#bFile');ok('the File menu fits a small window',await p.evaluate(()=>{const m=document.querySelector('#fileMenu'),b=m.lastElementChild;b.scrollIntoView();return m.getBoundingClientRect().bottom<=innerHeight&&b.getBoundingClientRect().bottom<=innerHeight;}));
    await p.keyboard.press('Escape');await p.click('#bFile');await p.click('#fileMenu [data-m=lang]');ok('the File menu opens the languages',await p.isVisible('.lgDlg'));
    if(!exe){srv.closeAllConnections?.();await new Promise(r=>{srv.close(r);srv.closeAllConnections?.();});await p.evaluate(async()=>{langSet(await dvn.lang('use',null));await dvn.lang('remove','zh-CN');await dvn.lang('get','zh-CN');langSet(await dvn.lang('use','zh-CN'));});ok('without GitHub the copy in the program is used',await p.evaluate(()=>LANG.pack?.id==='zh-CN'&&LANG.map.size>2000));}
    ok('no page errors',p.errs.length===0);if(p.errs.length)console.log(p.errs.join('\n'));
  await app.close();srv.close();console.log(bad?bad+' failed':'all ok');process.exit(bad?1:0);
})().catch(e=>{console.error(e);process.exit(1);});
