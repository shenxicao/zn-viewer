const { _electron: electron }=require('playwright'), fs=require('node:fs'), path=require('node:path'), os=require('node:os'), assert=require('node:assert/strict');
(async()=>{
  const root=path.resolve(__dirname,'..'),dir=fs.mkdtempSync(path.join(os.tmpdir(),'zn-workbench-')), sample=path.join(dir,'sample.nd2'), multi=path.join(dir,'multi.nd2'), output=path.join(dir,'csv');
  fs.mkdirSync(output);fs.copyFileSync(process.argv[2],sample);fs.copyFileSync(process.argv[3],multi);
  const app=await electron.launch({executablePath:process.argv[4]||require('electron'),args:[...(process.argv[4]?[]:[root]),'--user-data-dir='+dir+'/settings',sample]});
  try {
    const page=await app.firstWindow(),errors=[];
    page.on('pageerror',e=>{errors.push(e.message);console.error(e)});
    page.on('console',m=>{if(m.type()==='error')console.error(m.text())});
    await page.waitForFunction(()=>typeof S!=='undefined'&&S.h&&S.planes?.[0]);
    await page.setViewportSize({width:1366,height:850});
    const check=(name,val)=>{assert.ok(val,name); console.log('ok',name);};
    const shot=name=>page.screenshot({path:path.join(root,'dev/shots/'+name+'.png')});
    const data=await page.evaluate(async()=>{
      const r=Object.assign(riNew('ellipse'),{name:'S08',cx:211.5,cy:109.5,rx:9.9,ry:9.9});
      RI.rois=[r];RI.sel=r;RI.bgMode='p2';RI.detrend=true;
      await riMeasure(true);const orig=RI.res,d=riSeries(orig.rois[0],'dff',0);
      RI.fullMax=1;RI.binMax=S.h.nt*S.h.nw*S.h.planeBytes/3;RI.stack=null;
      SD.area=[[199,96],[224,96],[224,122],[199,122]];await riMeasure(true);
      const crop=RI.res,dd=riSeries(crop.rois[0],'dff',0);
      edNudge(10,0);edNudge(10,0);edNudge(10,0);
      const stale=RI.stale,ready=await xpReady(false),F=RI.res.rois[0].F[0][46];
      $('#sdAreaClr').click();const empty=!RI.stack;await xpReady(false);const bin=RI.res.bin;
      const exact=await xpReady(true);const raw=RI.res.rois[0].F[0][46];
      return {same:d.every((v,i)=>v===dd[i]),bg:orig.p2[0].every((v,i)=>v===crop.p2[0][i]),stale,ready,F,empty,bin,exact,raw};
    });
    console.log(data);check('crop preserves background and dFF',data.same&&data.bg);
    check('nudge invalidation and exact export',data.stale&&data.ready&&data.empty&&data.bin===2&&data.exact&&Math.abs(data.raw-5978.518)<.001&&data.F===data.raw);
    const state=await page.evaluate(async()=>{
      RI.fullMax=1.5e9;riResetCache();await xpReady(false);await sdShowMap(true);
      const old=!!sdMapSrc();$('#riSig').value='-1';$('#riSig').dispatchEvent(new Event('change'));
      const clear=!sdMapSrc() && !SD.show;riLoad(S.openNode);const restored=RI.sig;
      $('#riSig').value='0';$('#riSig').dispatchEvent(new Event('change'));await xpReady(false);
      const v=riEventStats([98,100,102,100,120,150],{base:[0,1,2],a:3,response:[3,4,5]},[0,1,2,3,4,6]);
      return {old,clear,restored,v};
    });
    console.log(state);check('map cleared, none restored',state.old&&state.clear&&state.restored===-1);
    check('sample SD, irregular time AUC, local peak and latency',state.v.auc===80&&state.v.delay===1&&state.v.peak===50&&state.v.tPeak===3);
    await page.evaluate(async()=>{RI.rois=[];RI.res=null;RI.detrend=false;SD.show=false;await sdDetect();await xpReady(false);setT(46);$('#toast').style.display='none';fit()});
    await page.waitForFunction(()=>RI.geom?.series.length===1);
    check('detection retains settings',await page.evaluate(()=>RI.bgMode==='p2'&&!RI.detrend));
    await page.evaluate(()=>znCheck());check('correction preview',await page.locator('#znDialog canvas').count()>=4);
    await page.evaluate(()=>$('#znDialog').close());await page.waitForSelector('#znDialog',{state:'detached'});
    await shot('workbench');
    await page.click('#znMatrix'); await page.waitForSelector('#znDialog');
    check('matrix cell count',await page.locator('#znDialog tbody button').count()===13);
    await shot('matrix');await page.click('#znDialog tbody tr:nth-child(8) button');
    check('matrix seeks to stimulus',await page.evaluate(()=>RI.sel.name==='S08'&&S.t===riEvents()[0].a));
    await page.locator('.riRow > input:first-child').nth(0).check();
    await page.locator('.riRow > input:first-child').nth(1).check();
    check('comparison set',await page.evaluate(()=>riPlotData().series.length===2));
    await page.click('#resetPicks');
    await page.selectOption('#roiOrder','peak');
    await page.click('#roiNames');check('hide names',await page.evaluate(()=>!RI.labels));
    const point=await page.evaluate(()=>{const g=RI.geom,r=$('#riCv').getBoundingClientRect(),s=g.series.find(s=>s.r.name==='S08');return [r.left+g.xs(g.X[46]),r.top+g.ys(s.v[46])]});
    await page.mouse.move(...point);
    check('linked hover',await page.evaluate(()=>RI.hot?.name==='S08'));
    const open=app.waitForEvent('window');await page.click('#znPop');const graph=await open;
    await graph.waitForFunction(()=>document.querySelectorAll('aside div').length===13);check('graph excluded from window count',await page.evaluate(()=>dvn.windowCount())===1);
    const plotted=await graph.evaluate(()=>{
      const row=$('aside div');
      zoom.value=3;zoom.oninput();pan.value=600;pan.oninput();
      const mid=(geometry.a+geometry.b)/2;
      zoom.value=5;zoom.oninput();
      const drift=Math.abs((geometry.a+geometry.b)/2-mid);
      $('#lock').click();const lo=geometry.lo;pan.value=100;pan.oninput();
      const keep=geometry.lo===lo;
      $('button').click();
      return [drift,keep,row===$('aside div'),exportView('svg').includes('<path'),exportView('png').startsWith('data:image/png')];
    });
    check('plot anchor, range, legend, SVG and PNG',plotted[0]<=1&&plotted.slice(1).every(Boolean));
    await graph.click('canvas');
    check('linked graph',await page.evaluate(()=>S.t>50));await graph.close();
    await page.click('.znNav button[data-section="znExport"]');
    await page.selectOption('#xpQuality','full');await shot('export');
    const multiData=await page.evaluate(async([multi,dir,output])=>{
      await openNode(new Node('multi.nd2','file',null,{path:multi}));
      const h=S.h;
      for(const i of [0,1]){
        await znSetPos(i);
        RI.rois=[Object.assign(riNew('ellipse'),{name:'S'+(i+1),cx:40,cy:30,rx:6,ry:6})];RI.ch=i;RI.den=1-i;RI.bgMode='p2';RI.pre=4;
        S.proj=true;PC.mode=i?'avg':'max';PC.z0=i;PC.z1=2;
        riSave();
      }
      await xpFolder(dir,output);
      return {np:h.np,pos:S.h.pos,channel:RI.ch,projection:S.proj&&PC.mode,range:[PC.z0,PC.z1],done:XP.last?.done,files:await dvn.readDir(output).then(a=>a.map(f=>f.name))};
    },[multi,dir,output]);
    console.log(multiData);
    check('positions and restored projection',multiData.done?.length===3&&multiData.pos===1&&multiData.channel===1&&multiData.projection==='avg'&&multiData.range.join()==='1,2'&&multiData.files.includes('multi_pos2_roi_raw.csv'));
    const lines=fs.readFileSync(output+'/all_roi_raw_long.csv','utf8').split('\r\n');
    check('batch channels, background and event table',lines[0].includes('background_value,mean_minus_background')&&lines.some(l=>l.startsWith('multi.nd2,S2,')&&l.includes(',2,2,'))&&fs.existsSync(output+'/all_responses.csv'));
    for(const pos of [1,2])for(const ch of [1,2])check('position '+pos+' channel '+ch,lines.some(l=>l.startsWith('multi.nd2,S'+pos+',')&&l.split(',').slice(11,13).join()===[pos,ch].join()));
    await page.waitForFunction(()=>!RI.busy&&!RI.stale&&RI.res!=null);
    const again=await page.evaluate(async([dir,out])=>{
      await xpFolder(dir,out);return XP.last;
    },[dir,output]);
    console.log('resume',again);check('resume 3, no duplicates',again.reused.length===3&&fs.readFileSync(output+'/all_roi_raw_long.csv','utf8').split('\r\n').length===lines.length);
    const cancel=await page.evaluate(async([dir,out])=>{
      const running=xpFolder(dir,out);$('#znTask button').click();await running;
      return XP.last.cancelled&&!XP.busy&&!$('#main').inert;
    },[dir,output]);
    check('cancel leaves completed tables intact',cancel&&fs.readFileSync(output+'/all_roi_raw_long.csv','utf8')===lines.join('\r\n'));
    await page.evaluate(async([dir,out])=>{$('#znScope').value='selected';await xpFolder(dir,out);},[dir,output]);
    const selected=fs.readFileSync(output+'/all_roi_raw_long.csv','utf8').split('\r\n').filter(l=>l.startsWith('multi.nd2,'));
    check('selected channels only',selected.length&&selected.every(l=>l.split(',')[11]===l.split(',')[12]));
    check('no uncaught errors',!errors.length);
  } finally {await app.close();fs.rmSync(dir,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exit(1)});
