// Writes what src/rec_files.js reads, for tests/rec_files_check.py. node tests/rec_files_dump.js OUT file...
const fs=require('fs'),path=require('path'),R=require('../src/rec_files.js'),[out,...files]=process.argv.slice(2);globalThis.hdf5=require('vm').runInThisContext(fs.readFileSync(path.join(__dirname,'../src/jsfive.js'),'utf8')+';hdf5');
fs.mkdirSync(out,{recursive:true});
const lazy=p=>{const fd=fs.openSync(p,'r'),size=fs.fstatSync(fd).size;return{name:path.basename(p),size,slice:(a,b=size)=>({arrayBuffer:async()=>{b=Math.min(b,size);const u=new Uint8Array(Math.max(0,b-a));fs.readSync(fd,u,0,u.length,a);return u.buffer;}})};};
(async()=>{for(const [i,p] of files.entries()){let o={file:path.resolve(p)};const fd=fs.openSync(path.join(out,i+'.f32'),'w');let at=0;
  try{const r=await R.recOpenFile(lazy(p));o={...o,format:r.format,notes:r.notes,blocks:[]};for(const b of r.blocks){const q={name:b.name,channels:b.channels,traces:[]};for(const t of b.traces){const v=await t.read();fs.writeSync(fd,Buffer.from(v.buffer,v.byteOffset,v.byteLength));q.traces.push({ch:t.ch,sweep:t.sweep,title:t.title,rate:t.rate,n:v.length,at});at+=v.length;}o.blocks.push(q);}}catch(e){o.error=e.message;}
  fs.closeSync(fd);fs.writeFileSync(path.join(out,i+'.json'),JSON.stringify(o));}})();
