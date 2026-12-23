// Writes addons/catalog.json from the header of every add-on listed in addons/list.txt, with the SHA-256 of each file.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),vm=require('node:vm');
module.exports=()=>{
  const dir=path.join(__dirname,'../addons'),box={module:{exports:{}}};
  vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../src/addon_core.js'),'utf8'),box);
  const addons=fs.readFileSync(path.join(dir,'list.txt'),'utf8').split(/\r?\n/).filter(l=>l&&!l.startsWith('#')).map(id=>{
    const code=fs.readFileSync(path.join(dir,id+'.js')),m=box.module.exports.znAddonMeta(code.toString('utf8'));
    if(m.id!==id)throw Error('addons/'+id+'.js has the id '+m.id);
    if(!m.references.length||!m.tested||!m.checked)throw Error(id+': listed add-ons need "references" and "tested"');
    new vm.Script(code.toString('utf8'));
    return {...m,sha256:crypto.createHash('sha256').update(code).digest('hex')};
  });
  const out={api:1,addons};
  fs.writeFileSync(path.join(dir,'catalog.json'),JSON.stringify(out,null,1)+'\n');
  return out;
};
