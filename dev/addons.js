// Writes the lists of add-ons from addons/list.txt and the header of each file, with the SHA-256 of the file:
//   addons/index.json    everything, for ZN Viewer 2.8.8 and later
//   addons/catalog.json  what older versions can use: our own add-ons that need nothing newer
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),vm=require('node:vm');
module.exports=()=>{
  const dir=path.join(__dirname,'../addons'),{znAddonMeta,znAddonRecordGaps,ZN_FIELDS}=require('../src/addon_core.js');
  const addons=fs.readFileSync(path.join(dir,'list.txt'),'utf8').split(/\r?\n/).filter(l=>l&&!l.startsWith('#')).map(l=>{
    const [id,field,by]=l.trim().split(/\s+/),code=fs.readFileSync(path.join(dir,id+'.js')),m=znAddonMeta(code.toString('utf8'));
    if(m.id!==id)throw Error('addons/'+id+'.js has the id '+m.id);
    if(!Object.hasOwn(ZN_FIELDS,field)||by&&by!=='community')throw Error('list.txt: '+l);
    if(!m.references.length||!m.tested||!(by?m.selfCheck:m.checked))throw Error(id+': listed add-ons need "references", "tested" and '+(by?'check()':'"checked"'));
    const gaps=znAddonRecordGaps(m,code.toString('utf8'));if(gaps.length)throw Error(id+': '+gaps[0]);
    new vm.Script(code.toString('utf8'));
    return {...m,field,...(by?{community:true,checked:''}:{}),sha256:crypto.createHash('sha256').update(code).digest('hex')};
  });
  if(new Set(addons.map(a=>a.id)).size!==addons.length)throw Error('list.txt names an add-on twice');
  // withdrawn.json: [{ "id", "sha256": [..] or "below": "1.2.0", "why" }], versions with a serious fault. Whoever has one is told.
  const withdrawn=JSON.parse(fs.readFileSync(path.join(dir,'withdrawn.json'),'utf8'));for(const w of withdrawn)if(!w.id||!w.why||!w.below&&!Array.isArray(w.sha256))throw Error('withdrawn.json: '+JSON.stringify(w));
  const save=(n,o)=>fs.writeFileSync(path.join(dir,n),JSON.stringify(o,null,1)+'\n'),old=addons.filter(a=>!a.community&&!a.app&&!a.files).map(({field,translations,...a})=>a);
  save('catalog.json',{api:1,addons:old});const out={api:1,addons,withdrawn};save('index.json',out);return out;
};
if(require.main===module)console.log(module.exports().addons.length+' add-ons listed');
