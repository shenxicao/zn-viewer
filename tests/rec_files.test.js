// The readers of electrode recordings on files built here, byte by byte, and the add-ons for them. Real files: tests/rec_files_check.py
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {recOpenFile}=require('../src/rec_files');
const open=(name,data)=>recOpenFile(new File([data],name)),near=(a,b,e=1e-5)=>assert.ok(Math.abs(a-b)<=e,a+' is not '+b);
test('table with time in ms, units and a comma as decimal mark',async()=>{
  const r=await open('a.csv','Zeit (ms);Strom (nA)\n0,0;1,5\n0,5;-2,5\n1,0;3,25\n'.replace('Zeit','Time')),b=r.blocks[0];
  assert.deepEqual(b.channels,[{name:'Strom',unit:'nA'}]);near(b.traces[0].rate,2000);assert.deepEqual([...await b.traces[0].read()],[1.5,-2.5,3.25]);
});
test('time columns named Time_ms, t_ms or Timestamp (ms) are in ms',async()=>{
  for(const [h,rate] of [['Time_ms',10000],['t_ms',10000],['Timestamp (ms)',10000],['Time_s',10],['time',10]])near((await open('a.csv',h+',V\n0,1\n0.1,2\n0.2,3\n')).blocks[0].traces[0].rate,rate,1e-3);
});
test('table with a time column for every sweep keeps names and lengths apart',async()=>{
  const r=await open('a.csv','oocyte 1,,,oocyte 2,,\ntime,current,voltage,time,current,voltage\n0,1,-60,0,5,-60\n0.1,2,-60,0.2,6,-60\n0.2,3,-60,,,\n'),t=r.blocks[0].traces;
  assert.equal(r.blocks[0].channels.length,2);assert.deepEqual(t.map(x=>[x.ch,x.sweep,x.title,x.n]),[[0,0,'oocyte 1',3],[1,0,'oocyte 1',3],[0,1,'oocyte 2',2],[1,1,'oocyte 2',2]]);near(t[0].rate,10,1e-6);near(t[2].rate,5,1e-6);
});
test('table without time does not get an invented speed',async()=>{const r=await open('a.txt','1.5\n2.5\n0.5\n');assert.ok(!(r.blocks[0].traces[0].rate>0));});
test('WAV, 16 bit, two channels',async()=>{
  const b=Buffer.alloc(52);b.write('RIFF',0);b.writeUInt32LE(44,4);b.write('WAVEfmt ',8);b.writeUInt32LE(16,16);b.writeUInt16LE(1,20);b.writeUInt16LE(2,22);b.writeUInt32LE(10000,24);b.writeUInt32LE(40000,28);b.writeUInt16LE(4,32);b.writeUInt16LE(16,34);b.write('data',36);b.writeUInt32LE(8,40);[16384,-16384,-32768,0].forEach((v,i)=>b.writeInt16LE(v,44+2*i));
  const t=(await open('a.wav',b)).blocks[0].traces;assert.equal(t.length,2);assert.equal(t[0].rate,10000);assert.deepEqual([...await t[0].read()],[0.5,-1]);assert.deepEqual([...await t[1].read()],[-0.5,0]);
});
test('ABF2 with gain, offset and two sweeps',async()=>{
  // the sections the reader needs: protocol (1), ADC (2), data (4 at byte 236), sweeps (SynchArray at 316); block = 512 bytes
  const b=Buffer.alloc(512*6),sec=(at,block,size,n)=>{b.writeUInt32LE(block,at);b.writeUInt32LE(size,at+4);b.writeInt32LE(n,at+8);};
  b.write('ABF2',0);b.writeUInt32LE(2,12);sec(76,1,512,1);sec(92,2,128,1);sec(236,4,2,6);sec(316,5,8,2);
  b.writeInt16LE(5,512);b.writeFloatLE(100,514);b.writeFloatLE(10,512+110);b.writeInt32LE(32768,512+118); // episodes, 100 us per sample, +-10 V over 32768 steps
  for(const [o,v] of [[28,1],[40,0.5],[44,0.25],[48,1],[52,0]])b.writeFloatLE(v,1024+o); // gains 1, 0.5 V per unit, 1; offset 0.25
  [0,16384,-16384,3277,0,0].forEach((v,i)=>b.writeInt16LE(v,2048+2*i));[0,3,3,3].forEach((v,i)=>b.writeInt32LE(v,2560+4*i));
  const t=(await open('a.abf',b)).blocks[0].traces;assert.equal(t.length,2);near(t[0].rate,10000,1e-3);
  // by hand: 16384 / 32768 x 10 V = 5 V; / 0.5 V per unit = 10; + 0.25
  const y=await t[0].read(),z=await t[1].read();near(y[0],0.25);near(y[1],10.25);near(y[2],-9.75);near(z[0],3277/32768*20+0.25);assert.equal(z.length,3);
});
test('damaged, foreign and closed files are refused with a message',async()=>{
  await assert.rejects(open('a.smrx','x'),/export|Export/);await assert.rejects(open('a.xyz','x'),/not a recording/);
  for(const x of ['abf','wcp','edr','smr','dat','ibw','pxp','axgd','rhd','wav','nwb'])for(const d of [Buffer.alloc(0),Buffer.from('no recording at all'),Buffer.alloc(5000,255)])await assert.rejects(open('a.'+x,d),e=>e instanceof Error&&e.message.length>10,x);
});
for(const id of ['spike-analysis','receptor-currents'])test(id+' passes its own check',()=>{
  const c=vm.createContext({console});vm.runInContext(fs.readFileSync(path.join(__dirname,'../addons',id+'.js'),'utf8'),c);
  for(const q of vm.runInContext('check()',c))assert.ok(Math.abs(q.got-q.expected)<=q.tolerance,q.name+': '+q.got+', not '+q.expected);
});
