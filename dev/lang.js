// Writes lang/catalog.json from the packs in lang/ and returns the names for the start page.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
module.exports=()=>{
  const dir=path.join(__dirname,'../lang'),languages=fs.readdirSync(dir).filter(n=>/^[a-z]{2,3}(-\w+)?\.json$/.test(n)).sort().map(n=>{
    const b=fs.readFileSync(path.join(dir,n)),p=JSON.parse(b);if(p.id+'.json'!==n)throw Error('lang/'+n+' has the id '+p.id);
    const count=(s,re)=>(s.match(re)||[]).length;
    for(const [k,v] of Object.entries(p.text)){
      for(const re of [/#/g,/\{\}/g])if(count(k,re)!==count(v,re===re&&re.source==='#'?/#\d?/g:/\{~?\d?\}/g))throw Error(n+': another number of # or {} in “'+k.slice(0,80)+'”');
      if(/#\d/.test(v)&&/#(?!\d)/.test(v)||/\{~?\d/.test(v)&&/\{~?\}/.test(v))throw Error(n+': number every # or {}, or none, in “'+k.slice(0,80)+'”');
      const tags=s=>(s.match(/<\/?(?:b|i|em|strong|kbd|code|sub|sup|small)>/g)||[]).sort().join();if(tags(k)!==tags(v))throw Error(n+': other tags in “'+k.slice(0,80)+'”');
    }
    return {id:p.id,name:p.name,english:p.english,rev:p.rev,app:p.app,size:b.length,sha256:crypto.createHash('sha256').update(b).digest('hex')};
  });
  fs.writeFileSync(path.join(dir,'catalog.json'),JSON.stringify({api:1,languages},null,1)+'\n');
  return languages.map(({id,name,size})=>({id,name,size}));
};
