const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),vm=require('node:vm');
const {znCorrect,znRestIndices,znEventStats}=require('../src/stats'),{Scope}=require('../io');
const e={base:[0,1,2],a:3,response:[3,4,5,6]};
const onset=(trace,c)=>znEventStats(trace,e,[0,1,2,3,4,6,9],c);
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
function fixture(t){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'zn-io-')),root=path.join(dir,'data'),scope=new Scope();
  fs.mkdirSync(root);scope.grant(root);t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));return {scope,root,dir};
}
test('only permitted directories and explicit output formats',async t=>{
  const {root,dir,scope}=fixture(t);
  await assert.rejects(scope.run('textWrite',dir+'/out.csv','x'));
  await assert.rejects(scope.run('bytes',root+'/source.png',new Uint8Array(2)));
  await assert.rejects(scope.run('textWrite',root+'/wrong.json','{}'));
  fs.symlinkSync(dir,root+'/link');await assert.rejects(scope.run('textWrite',root+'/link/out.csv','x'));
  scope.save(dir+'/out.csv');await scope.run('textWrite',dir+'/out_processing.txt','methods');
  assert.equal(fs.readFileSync(dir+'/out_processing.txt','utf8'),'methods');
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
