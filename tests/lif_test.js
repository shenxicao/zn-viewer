// Leica files against a separate reader: node tests/lif_test.js OUT.json FILE.lif... [--exe app], then python3 tests/lif_test.py OUT.json (needs readlif)
const {_electron}=require('playwright'),fs=require('fs'),os=require('os'),path=require('path'),assert=require('assert'),crypto=require('crypto');
const args=process.argv.slice(2),k=args.indexOf('--exe'),exe=k<0?null:args.splice(k,2)[1],[out,...files]=args,root=path.join(__dirname,'..');
(async()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'zn-lif-')),res=[];
  const app=await _electron.launch({executablePath:exe||require('electron'),args:[...(exe?[]:[root]),'--user-data-dir='+dir,path.resolve(files[0])]});
  try{
    const p=await app.firstWindow(),errs=[];p.on('pageerror',e=>errs.push(e.message));p.setDefaultTimeout(60000);
    for(const f of files){
      const full=path.resolve(f);
      await p.evaluate(()=>{window.dvnTest=1;}); await p.waitForFunction(()=>S.h&&S.planes?.[0]);
      if(await p.evaluate(()=>S.openNode.src.path)!==full){await p.evaluate(n=>{const q=S.root.children.find(c=>c.name===n);return openNode(q);},path.basename(f));}
      await p.waitForFunction(q=>S.openNode?.src.path===q&&S.planes?.[0]&&!S.openingNode,full);
      const np=await p.evaluate(()=>S.h.np);
      for(let i=0;i<np;i++){
        if(await p.evaluate(()=>S.h.pos)!==i){if(await p.evaluate(()=>S.h.np>1)&&await p.isVisible('#posSel'))await p.selectOption('#posSel',String(i));else await p.evaluate(i=>znSetPos(i),i);await p.waitForFunction(i=>S.h.pos===i&&S.planes?.[0]&&!S.openingNode&&S.planes[0].length===S.h.nx*S.h.ny,i);}
        const r=await p.evaluate(async()=>{const h=S.h,sums=[];for(let t=0;t<h.nt;t++)for(let z=0;z<h.nz;z++)for(let w=0;w<h.nw;w++){const a=(await readSections(h,[h.sec(w,z,t)]))[0],d=await crypto.subtle.digest('SHA-256',a.slice().buffer);sums.push([...new Uint8Array(d)].map(b=>b.toString(16).padStart(2,'0')).join(''));}
          return {name:h.posNames[h.pos],nx:h.nx,ny:h.ny,nz:h.nz,nt:h.nt,nw:h.nw,dx:h.dx,dy:h.dy,dz:h.dz,ch:S.ch.length,colors:S.ch.map(c=>c.color),acquired:h.acquired,objective:h.objective,times:pcFileTimes(h)?.t,sums};});
        assert.equal(r.ch,r.nw);res.push({file:full,pos:i,...r});
      }
    }
    assert.deepEqual(errs,[]);fs.writeFileSync(out,JSON.stringify(res,null,1));console.log('ok read '+res.length+' series');
  }finally{await app.close();fs.rmSync(dir,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exit(1);});
