const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),vm=require('node:vm');
const {znCorrect,znRestIndices,znEventStats}=require('../src/stats'),{Scope}=require('../io');
const e={base:[0,1,2],a:3,response:[3,4,5,6]};
const onset=(trace,c)=>znEventStats(trace,e,[0,1,2,3,4,6,9],c);
test('every name used in the program is declared somewhere',()=>{ // code that was moved can leave a variable behind; it fails only when that line runs
  const root=path.join(__dirname,'..'),src=path.join(root,'src'),run=(also,...f)=>require('node:child_process').spawnSync(process.execPath,['--expose-internals',path.join(__dirname,'tools/names.js'),'--also='+also,...f],{encoding:'utf8',env:{...process.env,ELECTRON_RUN_AS_NODE:'1'},timeout:60000});
  const all=[[run('dvn,define,node,fzstd,ImageDecoder,ADDON_CATALOG_TOKEN,ADDON_FORMAT_TOKEN,ADDON_GUIDE_TOKEN,LANG_LIST_TOKEN',...fs.readdirSync(src).filter(f=>/^[^.].*\.js$/.test(f)).map(f=>path.join(src,f)))],['main','io','updates','proof','record','published','addon_web','mcp','preload','plot','plot_preload'].map(f=>run('dvn',path.join(root,f+'.js'))),fs.readdirSync(path.join(root,'addons')).filter(f=>/^[^.].*\.js$/.test(f)).map(f=>run('progress',path.join(root,'addons',f)))].flat();
  for(const r of all)assert.equal(r.stdout.trim()+r.stderr.trim(),'');
});
test('zero SD preserves peak but leaves latency unavailable',()=>{
  const r=onset([1,1,1,2,2,2,2]);assert.equal(r.peak,100);assert.ok(Number.isNaN(r.delay));
  assert.equal(onset([1,1,1,2,2,2,2],{legacy:true,frames:1}).delay,0);
});
test('reject isolated noise and report the start of a sustained run',()=>{
  const y=[98,100,102,125,100,110,120];
  assert.equal(onset(y).delay,3);assert.equal(onset(y,{seconds:2.5}).delay,3);
  assert.ok(Number.isNaN(onset(y,{floor:12}).delay));assert.ok(Number.isNaN(onset(y,{frames:3}).delay));
});
test('trapezoid AUC uses true time intervals and keeps negative responses',()=>{
  const r=onset([98,100,102,100,90,100,110]);
  assert.equal(r.sd,2);assert.equal(r.auc,0);assert.equal(r.tPeak,6);
});
test('invalid local baseline and gaps',()=>{
  assert.ok(Number.isNaN(onset([0,0,0,1,1,2,1]).peak));
  assert.ok(Number.isNaN(onset([1,2,1,1,NaN,2,1]).auc));
});
test('selected linear range excludes an early response',()=>{
  const y=[700,400,100,99,98,97,96];
  const o=znCorrect(y,null,[2,4],'linear');
  assert.ok(Math.abs(o.values[6]-99)<1e-8);
  assert.ok(Number.isNaN(znCorrect(y,null,[2,4],'legacy').values[6]));
});
test('reject an unsafe fit as a whole',()=>{
  const y=[20,15,10,10,10,20,21];
  const q=znCorrect(y,null,[0,2],'linear');
  assert.match(q.status,/unsafe/);assert.deepEqual(q.values,y);
});
test('rest intervals omit all active codes and recovery, median resists spikes',()=>{
  const ids=znRestIndices([0,0,0,1,2,0,0,0,0],null,1);
  assert.deepEqual(ids,[0,1,2,6,7,8]);
  const q=znCorrect([100,100,500,180,190,120,80,80,80],null,[0,2],'rest',ids);
  assert.equal(q.trend[4],90);assert.equal(q.trend[8],80);
});
test('exponential decay fits offset and amplitude, excludes stimulus',()=>{
  const y=Array.from({length:101},(_,i)=>30+80*Math.exp(-i/100));
  y[50]+=60;
  const q=znCorrect(y,null,[0,3],'exp',y.map((_,i)=>i).filter(i=>i!==50));
  assert.ok(Math.abs(q.trend[100]-y[100])<1e-8);assert.ok(q.values[50]>q.values[0]);
});
const code=fs.readFileSync(path.join(__dirname,'../src/zn_detect.js'),'utf8');
const ctx={store:{get:()=>null},RI:{window:'each',pre:4,post:2},pcFileTimes:()=>null,riEvents:()=>[
  {a:2,b:3,base:[0,1],response:[2,3,4]},{a:6,b:7,base:[4,5],response:[6,7,8]}]};
vm.runInNewContext(code.slice(0,code.indexOf('async function sdMaps')),ctx);
test('separate map windows deduplicate and exclude response from baseline',()=>{
  const a=ctx.sdFrames({nt:10});assert.deepEqual([...a.bIdx],[0,1,5]);assert.deepEqual([...a.rIdx],[2,3,4,6,7,8]);
});
test('linear-time maximum filter matches direct neighborhood maxima including edges',()=>{
  const a=Array.from({length:45},(_,i)=>Math.sin(i));
  for(const r of [0,1,4,20]){
    const direct=a.map((v,i)=>Math.max(...a.filter((_,k)=>Math.abs(k%9-i%9)<=r&&Math.abs(Math.floor(k/9)-Math.floor(i/9))<=r)));
    assert.deepEqual([...ctx.sdMaxFilter2(a,9,5,r)],direct);
  }
});
// hash verification switched off, as a user would
function plainScope(dir){const {Proofs}=require('../proof'),s=new Scope('',new Proofs(path.join(dir,'cache'),(p,t)=>fs.promises.writeFile(p,t),()=>{}));s.run('mode',false);return s;}
function fixture(t){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'zn-io-')),root=path.join(dir,'data'),scope=plainScope(dir);
  fs.mkdirSync(root);scope.grant(root);t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));return {scope,root,dir};
}
test('only permitted directories and explicit output formats',async t=>{
  const {root,dir,scope}=fixture(t);
  await assert.rejects(scope.run('textWrite',dir+'/out.csv','x'));
  await assert.rejects(scope.run('bytes',root+'/source.png',new Uint8Array(2)));
  await assert.rejects(scope.run('textWrite',root+'/wrong.json','{}'));
  let linked=true;try{fs.symlinkSync(dir,root+'/link');}catch(e){if(e.code!=='EPERM')throw e;linked=false;} // Windows needs a right for this
  if(linked)await assert.rejects(scope.run('textWrite',root+'/link/out.csv','x'));
  scope.save(dir+'/out.csv');await assert.rejects(scope.run('textWrite',dir+'/out.csv_record.txt','x'));
  await scope.run('record',dir+'/out.csv',{text:'methods used',program:'x',sources:[]});await scope.run('textWrite',dir+'/out.csv','a\n1\n');
  assert.match(fs.readFileSync(dir+'/out.csv_record.txt','utf8'),/^methods used\r?\n[^]*Hash verification: off/);
});
test('stream cancellation and size mismatch preserve previous results',async t=>{
  const {root,scope}=fixture(t),p=root+'/table.csv';
  await scope.run('textWrite',p,'first');
  for(const stop of ['abort','close']){
    const id=await scope.run('open',p);await scope.run('chunk',id,'new');
    if(stop==='abort')await scope.run('abort',id);else await assert.rejects(scope.run('close',id,999));
    assert.equal(fs.readFileSync(p,'utf8'),'first');assert.deepEqual(fs.readdirSync(root),['table.csv']);
  }
});
test('scoring and ROI records round trip',async t=>{
  const {root,scope}=fixture(t);
  for(const name of ['scoring','rois']){
    const p=root+'/example.nd2.'+name+'.json';
    await scope.run('textWrite',p,'{}');assert.equal(await scope.run('text',p),'{}');
  }
});

test('local F0: each event uses its own rest and matches the response table',()=>{
  const {znLocalF0,znEventStats}=require('../src/stats.js');
  const trace=[10,10,30,20,20,20,50,40,40,40,90,40];
  const ev=[{a:2,b:2,base:[0,1],response:[2,3]},{a:6,b:6,base:[3,4,5],response:[6,7]},{a:8,b:8,base:[],response:[8]},{a:10,b:10,base:[9],response:[10,11]}];
  const {f0,windows}=znLocalF0(trace,ev);
  assert.deepEqual([...f0],[10,10,10,10,20,20,20,20,20,40,40,40]); // frame 3 still belongs to the first response
  assert.deepEqual(windows.map(w=>w.event),[0,1,3]);
  for(const e of ev.filter(e=>e.base.length)){
    const top=Math.max(...e.response.map(i=>100*(trace[i]-f0[i])/f0[i]));
    assert.ok(Math.abs(top-znEventStats(trace,e,null).peak)<1e-9);
  }
  assert.ok(znLocalF0([0,0,5],[{a:2,b:2,base:[0,1],response:[2]}]).f0.every(Number.isNaN));
});
test('optional steps: reference ratio, lowest point, marked decreases and response delay',()=>{
  const {znReference,znEventStats}=require('../src/stats.js');
  // signal and reference share one movement artifact: only the true 50 % rise is left
  const move=[1,1.02,.98,1,.8,.8,.9], sig=[100,100,100,100,150,150,100].map((v,i)=>v*move[i]), ref=move.map(m=>40*m);
  const q=znReference(sig,ref), f=(q[0]+q[1]+q[2]+q[3])/4;
  assert.deepEqual([...q].map(v=>Math.round(100*(v/f-1))),[0,0,0,0,50,50,0]);
  assert.ok(Number.isNaN(znReference([1,2],[0,1])[0]));
  const e={a:4,b:6,base:[0,1,2,3],response:[4,5,6]}, down=[100,101,99,100,70,60,90];
  const off=znEventStats(down,e,null), d=znEventStats(down,e,null,{mark:'down'}), up=znEventStats(down,e,null,{mark:'up'});
  assert.equal(off.responds,'');assert.ok(Number.isNaN(off.delay));
  assert.equal(d.responds,'decrease');assert.equal(d.delay,0);assert.equal(Math.round(d.trough),-40);assert.equal(up.responds,'no');
  assert.ok(Math.abs(d.mean+80/3)<1e-9);
  assert.equal(znEventStats(down,e,null,{mark:'down',floor:50}).responds,'no');
  const late={a:4,b:7,base:[0,1,2,3],response:[6,7]};
  assert.equal(znEventStats([100,101,99,100,100,100,150,150],late,null,{mark:'up',shift:2}).delay,0);
});
test('stimulus tables: separators, headers, seconds and frames, and refused input',()=>{
  const {znParseStimuli}=require('../src/stim.js'), t=Array.from({length:40},(_,i)=>i*0.5), g=s=>znParseStimuli(s,t,40).map(e=>[e.a,e.b,e.name,e.conc,e.trial]);
  assert.deepEqual(g('onset_s,offset_s,stimulus,concentration,trial\n5,7.5,"Odor, A",1e-3,2\n1,2,B,,'),[[2,3,'B','',''],[10,14,'Odor, A','1e-3','2']]);
  assert.deepEqual(g('\uFEFFOnset (s);Duration (s);Drug\r\n5;1;KCl\r\n'),[[10,11,'KCl','','']]);
  assert.deepEqual(g('onset_frame\toffset_frame\n3\t6\n'),[[2,5,'Stimulus','','']]);
  assert.deepEqual(g('onset\n5'),[[10,10,'Stimulus','','']]);
  for(const [s,m] of [['a,b\n1,2',/No onset/],['onset_s,offset_s\n1,3\n2,4',/overlap/],['onset_s\nx',/not a number/],['onset_s\n99',/outside/],['onset_s,offset_s\n5,4',/before the onset/],['onset_ms\n5',/seconds/],['onset_s,offset_frame\n1,5',/same unit/]])assert.throws(()=>g(s),m);
  assert.throws(()=>znParseStimuli('onset_s\n1',null,40),/frame times/);
});
test('trials: own F0, common time axis, mean and SEM',()=>{
  const {znAlign,znMeanSem}=require('../src/stim.js'), v=[10,10,20,15,20,20,60,30], ev=[{a:2,b:2,base:[0,1],response:[2,3]},{a:6,b:6,base:[4,5],response:[6,7]}];
  const r=znAlign(v,null,ev);assert.deepEqual(r.time,[-2,-1,0,1]);assert.deepEqual(r.trials.map(x=>x.y),[[0,0,100,50],[0,0,200,50]]);
  const m=znMeanSem(r.trials.map(x=>x.y));assert.deepEqual(m.mean,[0,0,150,50]);assert.ok(Math.abs(m.sem[2]-50)<1e-9);assert.deepEqual(m.n,[2,2,2,2]);
  const u=znAlign([1,1,2,3,3],[0,1,2,3.5,4],[{a:2,b:2,base:[0,1],response:[2,3,4]}],{dt:1});assert.ok(Math.abs(u.trials[0].y[3]-100*(2+1/1.5-1))<1e-9);
  assert.ok(Number.isNaN(znMeanSem([[1],[NaN]]).sem[0]));
});
test('data checks warn about low F0, drift and saturation, and are silent on clean data',()=>{
  const {znTraceChecks,znSaturated}=require('../src/stim.js'), n=30, ev=[{base:[5,6,7]}], rest=Array.from({length:n},(_,i)=>i), flat=Array(n).fill(100);
  const k=(raw,c,o={})=>znTraceChecks({raw,corrected:c,events:ev,base:[],rest,trend:false,...o}).map(x=>x.kind);
  assert.deepEqual(k(flat,flat),[]);assert.deepEqual(k(flat,flat.map(()=>5)),['f0']);assert.deepEqual(k(flat,flat.map(()=>-5)),['f0']);
  const d=flat.map((v,i)=>v-2*i);assert.deepEqual(k(d,d),['drift']);assert.deepEqual(k(d,d,{trend:true}),[]);
  assert.equal(znSaturated([4095,4095,3,4],[0,1,2,3]).fraction,.5);assert.equal(znSaturated([4000,4000],[0,1]).fraction,0);
});
test('add-on headers, results and search',()=>{
  const {znAddonMeta,znAddonResult,znFindScore}=require('../src/addon_core.js'), h='/* ZN-ADDON {"id":"ab","name":"N","version":"1.0.0","purpose":"p","inputs":[{"key":"k","label":"K","type":"number","default":2}]} */ function run(){}';
  {const {znAddonHints}=require('../src/addon_core.js'),one=x=>znAddonMeta(h.replace('"label":"K"',x)),i=one('"label":"Threshold","slider":[1,9],"ends":["a","b"],"more":true').inputs[0]; // controls of 2.8.9
    assert.deepEqual([i.slider,i.ends,i.more],[[1,9],['a','b'],true]);assert.equal(one('"label":"K","slider":[9,1],"draw":"star","histogram":"nothing"').inputs[0].slider,undefined);assert.ok(!('draw' in one('"label":"K","draw":"star"').inputs[0])&&!('histogram' in one('"label":"K","histogram":"nothing"').inputs[0]));
    assert.match(znAddonHints(one('"label":"Threshold"'))[0],/histogram/);assert.match(znAddonHints(one('"label":"Smallest cell (pixels)"'))[0],/draw/);assert.equal(znAddonHints(one('"label":"Threshold","slider":[1,9]')).length,0);assert.equal(znAddonHints(one('"label":"Frame"')).length,0);}
  { // saved results must tell every setting
    const {znAddonRecordGaps:gaps}=require('../src/addon_core.js'),of=(input,body,...x)=>{const c='/* ZN-ADDON {"id":"ab","name":"N","version":"1.0.0","purpose":"p","inputs":['+input+']} */\n'+body;return gaps(znAddonMeta(c),c,...x);};
    const k='{"key":"k","label":"K","type":"number","default":2}',auto='{"key":"m","label":"Mode","type":"choice","options":["Automatic","By hand"]}',lim='{"key":"t","label":"Limit","type":"number","default":null,"help":"Empty: worked out from the image."}';
    assert.deepEqual(of(k,'function run(i){return i.params.k}'),[]);assert.match(of(k,'function run(i){return 1} // k is not used\n/* k */')[0],/never reads it/);assert.match(of(k,'function run(i){return i.params.kk}')[0],/never reads it/);
    assert.match(of(auto,'function run(i){return {m:i.params.m}}')[0],/"used"/);assert.match(of(lim,'function run({params:{t}}){return {notes:[t]}}')[0],/"used"/);assert.deepEqual(of(lim,'function run({params:{t}}){const used=[];return {used,notes:[t]}}'),[]);
    const good='function run(i){return {used:i.params.t==null?[{name:"Limit",value:1}]:[]}}';assert.deepEqual(of(lim,good,{used:[{name:'Limit',value:1}]},{t:null}),[]);assert.match(of(lim,good,{used:[]},{t:null})[0],/"used"/);assert.deepEqual(of(lim,good,{used:[]},{t:5}),[]);
    assert.deepEqual(of('{"key":"c","label":"Cutoff","type":"number","default":null,"help":"Take it from a control."}','function run(i){return i.params.c}'),[]); // empty means: not judged
  }
  assert.equal(znAddonMeta(h).inputs[0].default,2);assert.throws(()=>znAddonMeta(h.replace('"number"','"list"')),/must be/);assert.throws(()=>znAddonMeta(h.replace('"purpose":"p",','"api":2,"purpose":"p",')),/newer/);
  assert.equal(znAddonResult({tables:[{name:'t',columns:['a'],rows:[[{x:1}]]}]}).tables[0].rows[0][0],'[object Object]');
  assert.throws(()=>znAddonResult({images:[{width:2,height:2,data:new Uint8Array(3)}]}),/3 bytes/);
  const a={name:'Count spots',keywords:['puncta'],purpose:'x'};assert.ok(znFindScore('counting puncta',a).full);assert.ok(!znFindScore('count animals',a).full);assert.equal(znFindScore('the of',a).score,0);
  {const n=90000,x=Array.from({length:n},(_,i)=>i),y=x.map(i=>i===70001?99:Math.sin(i)),s=znAddonResult({plots:[{series:[{x,y}]}]}).plots[0].series[0];assert.ok(s.x.length<=20000&&s.x[0]<9&&s.x.at(-1)>n-9&&s.y.includes(99)&&s.x.every((v,i)=>!i||v>=s.x[i-1]),'a long line keeps its end and its peaks');}
  assert.deepEqual(znAddonResult({notes:['n'],used:[{name:'T',value:3.5}]}).used,[{name:'T',value:3.5}]);
});
test('a stimulus table with times and frame numbers that disagree is never read silently',()=>{
  const {znParseStimuli}=require('../src/stim.js'), at=dt=>Array.from({length:240},(_,i)=>i*dt), csv='onset_frame,offset_frame,onset_time_s,offset_time_s,stimulus\n41,50,20,25,Odor', ab=l=>l.map(s=>[s.a,s.b]);
  assert.deepEqual(ab(znParseStimuli(csv,at(.5),240)),[[40,49]]);
  for(const c of [csv,'onset_s,offset_s,onset_frame,offset_frame\n20,25,41,50'])try{znParseStimuli(c,at(.25),240);assert.fail('read');}catch(e){assert.match(e.message,/different moments/);assert.deepEqual(ab(e.times()),[[80,99]]);assert.deepEqual(ab(e.frames()),[[40,49]]);}
  assert.throws(()=>znParseStimuli(csv.replace(',20,25',',22,27'),at(.5),240),/different moments/);
  assert.throws(()=>znParseStimuli(csv,null,240),/no frame times/);
  const t=at(1/3), r=x=>+x.toFixed(2);assert.deepEqual(ab(znParseStimuli('onset_frame,offset_frame,onset_s,offset_s\n12,20,'+r(t[11])+','+r(t[20]),t,240)),[[11,19]]);
});
test('sample table gaps and repeated region names',()=>{
  const {znMatchSamples,znSampleGaps,znUnique}=require('../src/addon_core.js'),row=(file,pos)=>({file,pos,cells:['x']}),files=['a.tif','b.tif','c.tif'];
  const s={columns:['animal'],rows:[row('a.tif',99),row('b.tif',1),row('b.tif',2),row('c.tif',0)]},m=znMatchSamples(s,files),seen=[['a.tif',1],['b.tif',1],['b.tif',2],['b.tif',3],['c.tif',1],['c.tif',2]].map(([file,pos])=>({file,pos}));
  const g=znSampleGaps(s,m,seen);assert.equal(g.length,2);assert.match(g[0],/a\.tif position 99\.$/);assert.match(g[1],/: a\.tif position 1, b\.tif position 3\.$/);
  assert.deepEqual(znSampleGaps(s,m,seen.filter(x=>x.file==='c.tif')),[]);
  assert.deepEqual(znUnique(['cell','cell','cell (2)','b']),['cell','cell (3)','cell (2)','b']);
});

test('records cover every file of a Bruker recording',async()=>{
  const {Proofs}=require('../proof'),dir=fs.mkdtempSync(path.join(os.tmpdir(),'zn-pf-')),keep=setInterval(()=>{},500);
  try{
    const names=['T-1_Cycle00001_Ch1_000001.ome.tif','T-1_Cycle00001_Ch1_000002.ome.tif','T-1_Cycle00002_Ch2_000001.ome.tif','T-1.xml','T-1_Cycle00001_VoltageRecording_001.csv'];
    for(const n of [...names,'T-2_Cycle00001_Ch1_000001.ome.tif','notes.txt','r.csv'])fs.writeFileSync(path.join(dir,n),n);
    let done;const end=new Promise(r=>done=r),P=new Proofs(path.join(dir,'cache'),(p,t)=>fs.promises.writeFile(p,t),m=>m.finished&&done()),R=require('../record');
    const scope=new Scope('',P);scope.grant(dir);scope.run('mode',true);await assert.rejects(scope.run('textWrite',path.join(dir,'r.csv'),'a'),/record/);
    await scope.run('record',path.join(dir,'r.csv'),{text:'methods used',program:'x',sources:[path.join(dir,names[0])]});await scope.run('textWrite',path.join(dir,'r.csv'),'a\n1\n');await end;
    const {doc:d,intact}=R.parse(fs.readFileSync(path.join(dir,'r.csv_record.txt'),'utf8'));assert.ok(intact);
    assert.deepEqual(d.raw.map(e=>e.name).sort(),[...names].sort());assert.equal(d.state,'finished');
    assert.ok(d.raw.every(e=>e.sha256===require('node:crypto').createHash('sha256').update(e.name).digest('hex')));
    assert.ok(!fs.readFileSync(path.join(dir,'cache'),'utf8').includes('T-1'));
  }finally{clearInterval(keep);fs.rmSync(dir,{recursive:true,force:true});}
});
const rg=require('../src/roi_io');
test('a random mask survives tracing, an ImageJ ROI file and a ZIP',async()=>{
  const W=23,H=17;let s=7;const m=Array.from({length:W*H},()=>(s=s*16807%2147483647)%5<3),on=(x,y)=>m[y*W+x];
  const rings=rg.rgTrace(on,0,0,W-1,H-1),[f]=await rg.rgUnzip(rg.rgZip([{name:'a é.roi',data:rg.rgRoiFile({name:'a é',rings})}])),r=rg.rgRoi(f.data).region;
  assert.equal(r.name,'a é');const out=[];let q=0;for(const n of r.outlines||[r.points.length]){out.push(r.points.slice(q,q+n).map(p=>[p[0]+r.x,p[1]+r.y]));q+=n;}
  const g=rg.rgFill(out);for(let y=0;y<H;y++)for(let x=0;x<W;x++)assert.equal(g.has(x,y),on(x,y));
});
test('labels, masks and pictures are told apart; damaged files are refused',async()=>{
  const img=(d,w=6)=>({w,h:d.length/w,data:Uint16Array.from(d)});
  assert.equal(rg.rgMask(img([0,3,3,0,9,0,0,3,0,0,9,9])).kind,'label');const k=rg.rgMask(img([0,1,0,0,1,1,1,0,0,0,0,0]));assert.equal(k.kind,'mask');assert.equal(k.find({}).n,2);
  assert.throws(()=>rg.rgMask(img(Array.from({length:600},(_,i)=>i*7919%251))),/ordinary picture/);
  assert.deepEqual(rg.rgRoi(new Uint8Array(80)),{skip:'damaged'});await assert.rejects(rg.rgUnzip(new Uint8Array(50)),/damaged/);
});
test('an MP4 named in the save dialog may have its record, in any folder',async()=>{
  const dir=fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(),'zn-mp4-'))),scope=plainScope(dir);
  try{
    for(const ext of ['mp4','avi']){
      const p=path.join(dir,'turn_'+ext+'.'+ext),record=p+'_record.txt';
      await assert.rejects(scope.run('record',p,{text:'methods used',program:'x'}));
      scope.save(p);await scope.run('record',p,{text:'methods used',program:'x',sources:[]});const id=await scope.run('open',p);await scope.run('chunk',id,new Uint8Array(4),0);await scope.run('close',id,4);
      assert.match(fs.readFileSync(record,'utf8'),/^methods/);
      await assert.rejects(scope.run('textWrite',path.join(dir,'other.csv_record.txt'),'x'));
    }
  }finally{scope.dispose();fs.rmSync(dir,{recursive:true});}
});
test('on Windows every path reaches the page in one form',async()=>{
  const back='C:\\Users\\me\\My images\\a.tif',want='C:/Users/me/My images/a.tif',load=platform=>{
    let api;const answer=(ch,op)=>ch==='zn:samples'?{list:[],dir:'C:\\s',pub:'C:\\p'}:ch==='zn:io'&&!['recent','results'].includes(op)?null:back;
    const electron={contextBridge:{exposeInMainWorld:(_,x)=>{api=x;}},webUtils:{getPathForFile:()=>back},webFrame:{},ipcRenderer:{invoke:async(ch,op)=>answer(ch,op),sendSync:()=>true,on(){},send(){}}};
    vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../preload.js'),'utf8'),{require:()=>electron,process:{platform,argv:['--zn-open='+encodeURIComponent(back)]},window:{addEventListener(){}},console});
    return api;
  };
  const w=load('win32');
  for(const p of [w.openArg,w.pathForFile({}),await w.openDialog(),await w.saveDialog(),await w.sample('a.tif'),await w.recent(),await w.results('x','y')])assert.equal(p,want);
  const s=await w.samples();assert.equal(w.join(s.dir,'a.tif'),s.dir+'/a.tif');assert.equal(s.pub,'C:/p');assert.equal(w.dirname(want),'C:/Users/me/My images');
  assert.equal(await load('darwin').sample('a.tif'),back); // a backslash is an ordinary letter on a Mac
});

test('response check: windows without a stimulus',()=>{
  const {znControlWindows,znControlCheck}=require('../src/stats.js');
  let seed=11;const u=()=>(seed=(Math.imul(1664525,seed)+1013904223)>>>0,(seed+.5)/4294967296),N=()=>Math.sqrt(-2*Math.log(u()))*Math.cos(2*Math.PI*u());
  const make=(n,on)=>{const act=new Int8Array(n);for(const a of on)for(let i=a;i<a+5;i++)act[i]=1;return {act,ev:on.map(a=>({a,b:a+4,base:Array.from({length:20},(_,i)=>a-20+i),response:Array.from({length:30},(_,i)=>a+i)}))};};
  const rule={sigma:3,floor:0,frames:2,mark:'up'},opt={post:25},ar=(n,rho,f=()=>0)=>{let x=N();return Float64Array.from({length:n},(_,i)=>(x=rho*x+Math.sqrt(1-rho*rho)*N(),100+x+f(i)));};
  // layout: the shape of the real windows, all at rest, no frame twice, away from the stimuli
  const {act,ev}=make(1000,[60,300]),W=znControlWindows(act,null,ev,opt),seen=new Set();
  assert.ok(W.windows.length>=12);
  for(const w of W.windows){assert.equal(w.base.length,20);assert.equal(w.response.length,30);for(const i of [...w.base,...w.response]){assert.ok(!seen.has(i)&&!act[i]);seen.add(i);for(const e of ev)assert.ok(i<e.a||i>e.b+50);}}
  // unequal times and an unknown state in the middle
  const T=Array.from({length:1000},(_,i)=>i*.5+(i>500?7:0)),q=act.slice();q[700]=-1;const V=znControlWindows(q,T,ev.map(e=>({...e})),{post:12.5});
  assert.ok(V.windows.length>5&&V.windows.every(w=>w.b<700&&w.response.at(-1)<700||w.base[0]>700));
  // independent noise almost never passes, correlated noise often does; a true response is counted only with the stimulus
  const run=(rho,f)=>znControlCheck(Array.from({length:80},()=>ar(1000,rho,f)),null,ev,act,rule,opt),amp=i=>i>=60&&i<300?12*Math.exp(-(i-60)/8):i>=300?12*Math.exp(-(i-300)/8):0;
  const white=run(0),red=run(.8),yes=run(0,amp);
  assert.ok(white.enough&&white.control.share<.01,String(white.control.share));assert.ok(red.control.share>.09&&red.control.share<.2,String(red.control.share));
  assert.ok(yes.real.share>.98&&yes.control.share<.01);assert.equal(yes.real.tests,160);assert.equal(yes.control.tests,80*yes.windows);
  // a jump of the whole picture at one moment: named, and still counted
  const w0=white.control.each[3].a,jump=run(0,i=>i>=w0&&i<w0+20?15:0);assert.equal(white.one,null);assert.equal(red.one,null);assert.equal(jump.one.a,w0);assert.equal(jump.one.pass,80);assert.ok(jump.control.share>.03&&jump.windows===white.windows);
  // steady brightening is left out, not counted; a short recording gives no verdict
  const up=run(0,i=>i*.1);assert.equal(up.enough,false);assert.ok(up.drifting>10);assert.equal(up.realDrifting,2);assert.equal(up.realSteady.tests,0);assert.equal(white.realSteady.tests,white.real.tests);
  const s=make(120,[40]),short=znControlCheck([ar(120,0)],null,s.ev,s.act,rule,opt);assert.equal(short.enough,false);assert.ok(short.windows<5);
});
test('drift: one long thin structure is matched, and bad frames in it are still marked',()=>{ // a thin organ such as an antenna: along it the match falls off slowly, also when it is perfect
  const src=fs.readFileSync(path.join(__dirname,'../src/zn_motion.js'),'utf8'),clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),X=vm.createContext({clamp,Math,Float32Array,Float64Array,Int8Array});
  vm.runInContext(src.split('/* ---------- the app')[0]+src.match(/function mcTrust[\s\S]*?\n}\n/)[0],X);
  const N=200,M=X.mcSetup(N,N,40);let s=5;const rnd=()=>(s=s*16807%2147483647)/2147483647,g=()=>Math.sqrt(-2*Math.log(rnd()))*Math.cos(6.2832*rnd());
  const beads=[-70,-38,-30,5,33,48],pic=(dx,dy,kind)=>X.mcFilter(Float32Array.from({length:N*N},(_,i)=>{const x=i%N-100-dx,y=(i/N|0)-100-dy,u=x*.9+y*.436,v=-x*.436+y*.9;return 100+g()*5+(kind?0:150*Math.exp(-v*v/8)+beads.reduce((a,b)=>a+200*Math.exp(-((u-b)**2/30+v*v/14)),0));}),N,N);
  const want=Array.from({length:12},(_,i)=>[(i*7)%19-9,(i*5)%13-6]),ref=X.mcSpectrum(M,pic(0,0)),list=want.map(([x,y],i)=>X.mcMatch(M,ref,pic(x,y,i===4||i===9))[0]),q=X.mcMatch(M,ref,pic(0,0))[0],self=q.second/q.score;
  assert.ok(self>0.7,'the case is a long structure: '+self);assert.equal(X.mcTrust(list.map(o=>({...o})),40)===null||X.mcTrust(list.map(o=>({...o})),40).length>2,true);
  assert.deepEqual([...X.mcTrust(list,40,self)],[4,9]);want.forEach(([x,y],i)=>{if(i!==4&&i!==9)assert.ok(Math.hypot(list[i].dx-x,list[i].dy-y)<1,`${i}: ${list[i].dx} ${list[i].dy} for ${x} ${y}`);});
});
test('version: the documents of a release name the same version',()=>{const v=require('../package.json').version.split('-')[0],f=n=>fs.readFileSync(path.join(__dirname,'..',n),'utf8');assert.ok(f('ZN_Viewer_2.8_Methods_and_References.txt').startsWith('ZN Viewer '+v+' |'));assert.match(f('CITATION.cff'),new RegExp('^version: "'+v.replaceAll('.','\\.')+'"$','m'));});
