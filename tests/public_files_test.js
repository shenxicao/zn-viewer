// Before every release: opens published files from real microscopes and compares every plane of the first image with separate readers.
// node tests/public_files_test.js [--exe app] [--cache DIR]   (about 190 MB from Zenodo on the first run, kept in DIR)
// Expected values are in public_files.json, written by public_files.py. Any difference, or a file that does not open, fails the test.
const {_electron}=require('playwright'),fs=require('fs'),os=require('os'),path=require('path'),crypto=require('crypto'),{spawnSync}=require('child_process');
const opt=n=>{const i=process.argv.indexOf(n);return i<0?null:process.argv[i+1];},exe=opt('--exe'),root=path.join(__dirname,'..');
const cache=path.resolve(opt('--cache')||path.join(os.tmpdir(),'zn-public-files')),list=JSON.parse(fs.readFileSync(path.join(__dirname,'public_files.json'),'utf8'));
const local=f=>path.join(cache,f.record+path.extname(f.name)),md5=p=>crypto.createHash('md5').update(fs.readFileSync(p)).digest('hex');
function get(f){
  const p=local(f);if(fs.existsSync(p)&&md5(p)===f.md5)return;
  const r=spawnSync('curl',['-fsSL','--retry','3','-o',p,f.url],{encoding:'utf8'});
  if(r.status!==0)throw Error('download failed: '+(r.stderr||r.error||'').toString().trim());
  if(md5(p)!==f.md5)throw Error('the downloaded file is not the one in the list (md5 differs)');
}
async function read(f){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'zn-public-'));
  const app=await _electron.launch({executablePath:exe||require('electron'),args:[...(exe?[]:[root]),'--user-data-dir='+dir,local(f)]});
  try{
    const p=await app.firstWindow(),errs=[];p.on('pageerror',e=>errs.push(e.message));
    try{await p.waitForFunction(()=>typeof S!=='undefined'&&S.h&&S.planes?.[0]&&!S.openingNode,null,{timeout:60000});}
    catch{throw Error('did not open: '+(await p.innerText('body').catch(()=>'')).replace(/\s+/g,' ').slice(-200));}
    const r=await p.evaluate(async()=>{
      const h=S.h,planes=[],first_plane=[];
      for(let t=0;t<h.nt;t++)for(let z=0;z<h.nz;z++)for(let w=0;w<h.nw;w++){
        const a=(await readSections(h,[h.sec(w,z,t)]))[0],b=new DataView(new ArrayBuffer(a.length*2));let lo=Infinity,hi=-Infinity,sum=0;
        for(let i=0;i<a.length;i++){const v=a[i];b.setUint16(i*2,v,true);if(v<lo)lo=v;if(v>hi)hi=v;sum+=v;}
        if(!t&&!z)first_plane.push([lo,hi,sum]);
        planes.push([...new Uint8Array(await crypto.subtle.digest('SHA-256',b.buffer))].slice(0,8).map(x=>x.toString(16).padStart(2,'0')).join(''));
      }
      return {nx:h.nx,ny:h.ny,nz:h.nz,nt:h.nt,channels:h.nw,um_per_pixel:h.dx,first_plane,planes};
    });
    if(errs.length)throw Error('error in the window: '+errs[0]);
    return r;
  }finally{await app.close().catch(()=>{});fs.rmSync(dir,{recursive:true,force:true});}
}
function differences(e,r){
  const d=[];for(const k of ['nx','ny','nz','nt','channels'])if(e[k]!==r[k])d.push(k+' '+r[k]+', expected '+e[k]);
  if(!(Math.abs(r.um_per_pixel-e.um_per_pixel)<=1e-5*e.um_per_pixel+1e-6))d.push('um per pixel '+r.um_per_pixel+', expected '+e.um_per_pixel);
  const bad=e.planes.filter((x,i)=>x!==r.planes[i]).length;
  if(bad)d.push(bad+' of '+e.planes.length+' planes differ; first plane [min, max, sum] '+JSON.stringify(r.first_plane)+', expected '+JSON.stringify(e.first_plane));
  return d;
}
(async()=>{
  fs.mkdirSync(cache,{recursive:true});let failed=0;
  for(const f of list){
    let d;try{get(f);d=differences(f.expected,await read(f));}catch(e){d=[e.message];}
    if(d.length)failed++;
    console.log((d.length?'FAIL ':'ok   ')+f.record+' '+f.name+(d.length?'\n     '+d.join('\n     '):' ('+f.expected.planes.length+' planes identical)'));
  }
  console.log(failed?failed+' of '+list.length+' files FAILED: do not release':'all '+list.length+' files open with the expected values');
  process.exitCode=failed?1:0;
})();
