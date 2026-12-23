// Write each completed image to reusable parts, then concatenate them in deterministic order.
function xpCheck(){if(XP.cancel)throw Error('Cancelled');}
async function xpStream(open,produce){
  const id=await open;
  try{await produce(id);xpCheck();await dvn.wClose(id);}
  catch(e){await dvn.tAbort(id).catch(()=>{});throw e;}
}
async function xpLines(id,lines){
  let chunk='';
  for(const line of lines){
    chunk+=line+'\r\n';
    if(chunk.length>=128*1024){xpCheck();await dvn.tWrite(id,chunk);chunk='';}
  }
  if(chunk)await dvn.tWrite(id,chunk);
}
async function xpFolder(src0,out0){
  if(XP.busy||RI.busy||SD.busy||PC.busy||PC.saving){toast('Finish the current operation first.');return;}
  if(!NATIVE)return;
  const src=src0||await dvn.openDialog({folder:true,title:'Folder with images and saved regions',defaultPath:nativeStartDir()});
  if(!src)return;
  const files=[],parts=[],used=new Set(),done=[],skipped=[],reused=[];
  const exact=xpExact(),scope=$('#znScope').value,back=S.openNode,prevPos=S.h?.pos||0,prevT=S.t;
  let changed=false,out=out0;
  Object.assign(XP,{busy:true,cancel:false,index:0,total:0,label:'Scanning',last:null});
  stopPlay();clearTimeout(riAutoMeasure._t);xpUI();$('#main').inert=true;$('#top').inert=true;
  const walk=async dir=>{
    xpCheck();
    const entries=await dvn.readDir(dir),names=new Set(entries.map(e=>e.name));
    for(const e of entries){
      if(e.dir){if(!e.name.startsWith('.'))await walk(dvn.join(dir,e.name));continue;}
      const m=/^(.*?)(?:\.pos(\d+))?\.rois\.json$/i.exec(e.name);
      if(m&&names.has(m[1])&&isImage(m[1]))files.push({p:dvn.join(dir,m[1]),side:dvn.join(dir,e.name),pos:Number(m[2]||1)-1});
    }
  };
  try{
    await dvn.flush();await walk(src);
    files.sort((a,b)=>a.p.localeCompare(b.p)||a.pos-b.pos);
    if(!files.length){toast('No images with saved regions.');return;}
    out=out||await dvn.openDialog({folder:true,title:'Save tables for '+files.length+' images',defaultPath:store.get('xpDir',src)});
    if(!out)return;
    store.set('xpDir',out);XP.total=files.length;
    for(const {p,side,pos} of files){
      xpCheck();const rel=dvn.relative(src,p),tag=rel+' #'+(pos+1);
      XP.label='Exporting '+(++XP.index)+' / '+files.length;
      const stem=rel.replace(/[\\/]+/g,'__').replace(/(\.ome)?\.[^.]+$/i,'')+(pos?'_pos'+(pos+1):'');
      let base=stem;
      for(let j=2;used.has(base.toLowerCase());j++)base=stem+'_'+j;
      used.add(base.toLowerCase());
      const names=[base+'_roi_raw.csv',base+'_roi_raw_processing.txt'];
      try{
        const identity=async()=>[ZN_VERSION,p,rel,pos,await dvn.stat(p),await dvn.stat(side),exact,scope,store.get('fints',{}),store.get('tiffTime',{}),names];
        const sig=await identity(),{key,done:ready}=await dvn.resume(out,sig,names);
        if(ready){parts.push(key);done.push(tag);reused.push(tag);continue;}
        const target=new Node(dvn.basename(p),'file',null,{path:p});
        changed=true;await openNode(target);xpCheck();
        if(!S.h||S.openNode!==target||S.openNode.src.path!==p||pos<0||pos>=(S.h.np||1))throw Error('Image or position unavailable');
        if(pos!==(S.h.pos||0))await znSetPos(pos);
        xpCheck();
        if((S.h.pos||0)!==pos||!RI.rois.length||RI.corrupt||RI.missing||S.h.nt<2||!await xpReady(exact))throw Error('Check regions and measurement settings');
        xpCheck();
        const channels=xpChannels();await qcSaturation();xpCheck();
        await xpStream(dvn.wOpen(dvn.join(out,names[0])),id=>xpLines(id,xpWideLines()));
        await dvn.writeText(dvn.join(out,names[1]),riRecord(names[0])+'\r\nBatch channel IDs = '+channels.map(w=>w+1).join(', ')+'\r\n');
        await xpStream(dvn.partOpen(key,'long'),async id=>{for(const w of channels)await xpLines(id,xpLong(rel,w));});
        await xpStream(dvn.partOpen(key,'rois'),id=>xpLines(id,xpRois(rel)));
        await xpStream(dvn.partOpen(key,'responses'),async id=>{for(const w of channels)await xpLines(id,riMatrixCSV(rel,false,w));});
        if(JSON.stringify(sig)!==JSON.stringify(await identity()))throw Error('Source changed during export');
        await dvn.checkpoint(out,sig,names);parts.push(key);done.push(tag);
      }catch(e){xpCheck();skipped.push(tag+' ('+e.message+')');}
    }
    xpCheck();
    if(!done.length)throw Error('No images exported. '+skipped[0]);
    XP.label='Combining';
    const tables=[['all_roi_raw_long.csv','long',XP_LONG_HEAD],['all_rois.csv','rois',XP_ROI_HEAD],['all_responses.csv','responses',MATRIX_HEAD]];
    const ids=[];
    try{
      for(const [name,kind,head] of tables){
        const id=await dvn.wOpen(dvn.join(out,name));ids.push(id);
        await dvn.tWrite(id,'\uFEFF'+head+'\r\n');
        for(const key of parts){xpCheck();await dvn.appendPart(id,key,kind);}
      }
      xpCheck();XP.label='Finishing';
      for(const id of ids)await dvn.wClose(id);
    }catch(e){for(const id of ids)await dvn.tAbort(id).catch(()=>{});throw e;}
    XP.last={done,skipped,reused,out};
  }catch(e){XP.last={done,skipped,reused,out,cancelled:XP.cancel,error:e.message};}
  finally{
    try{
      if(changed&&back){await openNode(back);if(prevPos!==(S.h?.pos||0))await znSetPos(prevPos);setT(prevT);}
    }finally{
      $('#main').inert=false;$('#top').inert=false;XP.busy=false;XP.cancel=false;riUI();
      if(changed&&back&&RI.rois.length)riAutoMeasure(true);
      if(XP.last?.error)toast(XP.last.cancelled?'Stopped. Run again to resume.':'Export stopped. '+XP.last.error,9000);
      else if(XP.last){
        const msg='Exported '+done.length+' · reused '+reused.length;
        if(skipped.length)stickyError(msg+' · skipped '+skipped.length+' — '+skipped.slice(0,3).join(', '));
        else toastOk(msg);
      }
    }
  }
}
