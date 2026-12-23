// Playback and decoding of a big Zstd-compressed CZI: node tests/playback_test.js COPY.czi [exe]
// Checks that the WebAssembly decoder gives the same bytes as the JavaScript one, that the reduced picture painted while
// playing matches the full one, that stopping brings the full picture back, and how many frames per second are shown.
const {_electron}=require('playwright'),fs=require('fs'),os=require('os'),path=require('path'),assert=require('assert');
const [file,exe]=process.argv.slice(2),root=path.join(__dirname,'..');
(async()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'zn-play-'));
  const app=await _electron.launch({executablePath:exe||require('electron'),args:[...(exe?[]:[root]),'--user-data-dir='+dir,file]});
  try{
    const p=await app.firstWindow(),errs=[];p.on('pageerror',e=>errs.push(e.message));p.setDefaultTimeout(60000);
    await p.waitForFunction(()=>S.h&&S.planes?.[0]);
    const same=await p.evaluate(async()=>{
      const h=S.h,out=[];
      for(const [w,t] of [[0,0],[h.nw-1,h.nt>>1],[0,h.nt-1]]){
        const r=await h.rawPlane(h.sec(w,0,t));if(!r?.comp)return null;
        const q=r.raw,hs=r.comp===6?q[0]:0,hilo=hs===3&&q[1]===1&&(q[2]&1)===1,a=zstd.fast(q.subarray(hs),hilo),b=fzstd.decompress(q.subarray(hs)),n=b.length>>1;
        let ok=!!a&&a.length===b.length;if(ok)for(let i=0;i<n;i++)if(hilo?a[2*i]!==b[i]||a[2*i+1]!==b[n+i]:a[i]!==b[i]){ok=false;break;}
        const v=await getPlane(h,w,0,t),u=new Uint8Array(v.buffer,v.byteOffset,v.byteLength);if(ok)for(let i=0;i<u.length;i++)if(u[i]!==a[i]){ok=false;break;}
        const c=countsOf(v,h.px),d=new Uint32Array(h.px.lut);for(const x of v)d[x+h.px.off]++;if(ok)ok=c.every((x,i)=>x===d[i]);
        out.push(ok);
      }return out;
    });
    assert(same&&same.every(Boolean));console.log('ok decoded planes and value counts are identical in both decoders');
    await p.evaluate(()=>{PL.mode='t';fit();S.t=0;});await p.evaluate(()=>refresh());
    for(const fps of [8,30]){
      const r=await p.evaluate(async fps=>{
        PL.fps=fps;$('#bPlay').click();await new Promise(r=>setTimeout(r,2000));
        let n=0,t=S.t,s=performance.now();while(performance.now()-s<5000){await new Promise(r=>setTimeout(r,4));if(S.t!==t){n++;t=S.t;}}
        return {fps:n/5,quick:quick.on};
      },fps);
      const d=await p.evaluate(async()=>{ // the same time point, painted both ways
        S.playing=false;await refresh();await new Promise(r=>setTimeout(r,200));S.playing=true;
        const on=quick.on||recompositeQuick(S.h);if(!on){stopPlay();return null;}
        const a=ctx.getImageData(0,0,cv.width,cv.height).data;$('#bPlay').classList.remove('on');stopPlay();const b=ctx.getImageData(0,0,cv.width,cv.height).data;
        let s=0;for(let i=0;i<a.length;i++)s+=Math.abs(a[i]-b[i]);return {mean:s/a.length,quick:quick.on};
      });
      assert(r.fps>2);if(d){assert(d.mean<4);assert.equal(d.quick,false);}
      console.log(`ok set to ${fps} fps: ${r.fps.toFixed(1)} shown per second${d?`; reduced picture differs by ${d.mean.toFixed(2)} of 255 on average`:''}`);
    }
    assert.deepEqual(errs,[]);console.log('ok no errors');
  }finally{await app.close();fs.rmSync(dir,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exit(1);});
