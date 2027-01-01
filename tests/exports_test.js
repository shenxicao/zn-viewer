const {_electron:electron}=require('playwright'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict');
(async()=>{
  const root=path.resolve(__dirname,'..'),dir=fs.mkdtempSync(path.join(os.tmpdir(),'zn-outputs-')),sample=dir+'/test "2026".nd2';
  fs.copyFileSync(root+'/dev/fixtures/multi.nd2',sample);
  const app=await electron.launch({executablePath:process.argv[2]||require('electron'),args:[...(process.argv[2]?[]:[root]),'--user-data-dir='+dir+'/prefs',sample]});
  try{
    const page=await app.firstWindow(),errors=[];
    page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')console.log(m.text());});
    await page.waitForFunction(()=>typeof S!=='undefined'&&S.planes?.[0]);
    await app.evaluate(({dialog},dir)=>{dialog.showSaveDialog=async(win,o)=>({canceled:false,filePath:dir+'/output.'+o.filters[0].extensions[0]});},dir);
    assert.equal(await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows()[0].webContents.getLastWebPreferences().sandbox),true);
    const result=await page.evaluate(async()=>{
      PC.t0=0;PC.t1=1;
      await pcExport({what:'stack',colors:S.ch.map(c=>c.color),bits:'16',merge:false,sep:'none'});
      const t=$('#toast').textContent;
      await mvExport({axis:'t',fps:5,zoom:1,jpeg:false,bar:'none'});
      const movie=$('#toast').textContent;
      await nativeSavePng(await new Promise(resolve=>viewCanvas(true).toBlob(resolve)));
      const png=$('#toast').textContent;
      const r=Object.assign(riNew('ellipse'),{name:'A',cx:32,cy:34,rx:5,ry:5});
      RI.rois=[r];RI.sel=r;store.set('tableKind','csv');
      await xpOne();
      const csv=$('#toast').textContent;
      const saved=riSettings();
      delete saved.bleach;delete saved.latency;delete saved.map_variance;delete saved.matrix_trend;saved.remove_bleaching_trend=true;
      riRestoreSettings(saved,S.h);
      const legacy=riMode()==='legacy'&&RI.latency.legacy&&SD.population&&RI.matrixTrend;
      znDefaults();RI.bleach='exp';RI.detrend=true;RI.latency.frames=3;
      riSave();await dvn.flush();riLoad(S.openNode);
      const restored=riMode()==='exp'&&RI.latency.frames===3&&!RI.matrixTrend;
      const file=await nativeFile(dvn.join(dvn.dirname(S.openNode.src.path),'output.tif'));
      const reread=await openImage(file),a=(await readSections(reread,[0]))[0],b=(await readSections(S.h,[0]))[0];
      return {t,movie,png,csv,legacy,restored,same:a.length===b.length&&a.every((v,i)=>v===b[i])};
    });
    console.log(result);
    assert.ok(result.legacy&&result.restored&&result.same);
    const movie=fs.readFileSync(dir+'/output.avi');assert.equal(movie.toString('utf8',0,4),'RIFF');assert.equal(movie.readUInt32LE(4),movie.length-8);
    assert.equal(fs.readFileSync(dir+'/output.png').toString('hex',0,8),'89504e470d0a1a0a');
    assert.ok(fs.readFileSync(dir+'/output.csv','utf8').includes('raw_mean ch2'));
    assert.ok(fs.readFileSync(dir+'/output.csv_record.txt','utf8').includes('ZN Viewer '+require('../package.json').version.replace(/\.0$/,'')));
    assert.deepEqual(errors,[]);console.log('ok TIFF pixel round trip, AVI header, PNG, CSV, legacy and 2.0 settings');
  }finally{await app.close();fs.rmSync(dir,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exit(1)});
