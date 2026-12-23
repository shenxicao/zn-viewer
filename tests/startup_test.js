const {_electron:electron}=require('playwright'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict');
(async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'zn-clean-'));
 const env={...process.env,HOME:dir,CFFIXED_USER_HOME:dir};
 const launch=()=>electron.launch({executablePath:process.argv[2],args:[],env,timeout:15000});
 let app;
 try{
   app=await launch();
   const page=await app.firstWindow();
   await page.waitForFunction(()=>window.dvn&&typeof ZN_VERSION!=='undefined');
   const p=await app.evaluate(({app})=>app.getPath('userData'));
   console.log('fresh startup',p);
   assert.ok(p.includes(path.basename(dir)));
   assert.equal(path.basename(p),'ZN Viewer');
   assert.equal(await page.evaluate(()=>ZN_VERSION),require('../package.json').version.replace(/\.0$/,''));
   await page.evaluate(()=>store.set('smokeKey','preferences survive'));
   await app.close();app=null;
   app=await launch();
   const next=await app.firstWindow();
   await next.waitForFunction(()=>typeof store!=='undefined');
   assert.equal(await next.evaluate(()=>store.get('smokeKey')),'preferences survive');console.log('ok fresh profile, persistent settings');
   await app.close();app=null;
   const old=path.join(path.dirname(p),'ZN_Viewer');
   fs.renameSync(p,old);
   app=await launch();
   const migrated=await app.firstWindow();
   await migrated.waitForFunction(()=>typeof store!=='undefined');
   assert.equal(await migrated.evaluate(()=>store.get('smokeKey')),'preferences survive');
   assert.ok(fs.existsSync(path.join(old,'Local Storage')));
   console.log('ok simulated legacy profile migration');
 }finally{if(app)await app.close();fs.rmSync(dir,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exit(1)});
