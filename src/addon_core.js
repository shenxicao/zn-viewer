// The add-on format: header, input values and results. Pure functions, shared by the app, dev/addons.js and the tests.
const ZN_FIELDS={activity:'Activity over time',cells:'Cells and nuclei',shape:'Shape and structure',intensity:'Intensity and overlap',clean:'Clearer pictures',recordings:'Electrode recordings',behavior:'Animal behavior',other:'Other'}; // "field" in the header, for browsing
function znAddonMeta(code) {
  code=String(code);
  if(code.length>400000)throw Error('The add-on is larger than 400 kB.');
  const h=/\/\*\s*ZN-ADDON\s*(\{[\s\S]*?\})\s*\*\//.exec(code);
  if(!h)throw Error('This is not a ZN Viewer add-on: it does not start with a /* ZN-ADDON { … } */ header.');
  let m;try{m=JSON.parse(h[1]);}catch(e){throw Error('The add-on header is not valid JSON: '+e.message);}
  const str=(v,n)=>typeof v==='string'?v.trim().slice(0,n):'', list=(v,n)=>Array.isArray(v)?v.map(x=>str(x,n)).filter(Boolean).slice(0,40):[];
  const o={id:str(m.id,41),name:str(m.name,60),version:str(m.version,20),api:m.api??1,purpose:str(m.purpose,300),author:str(m.author,120),license:str(m.license,40),keywords:list(m.keywords,40),references:list(m.references,300),method:list(m.method,400),tested:str(m.tested,300),checked:['computed','independent'].includes(m.checked)?m.checked:''};
  // all of these are left out when not given, so that the list stays small
  if(/^\d+\.\d+\.\d+$/.test(m.app))o.app=m.app; // the oldest ZN Viewer it works with
  for(const [k,n] of [['cite',500],['about',1500],['changes',600]])if(str(m[k],n))o[k]=str(m[k],n); // how to cite it, more about it and its makers, what is new
  if(/^\d+\.\d+\.\d+$/.test(m.numbersSince))o.numbersSince=m.numbersSince; // since this version some numbers differ from earlier versions
  if(/^https:\/\/[\w.-]+\.[a-z]{2,}(\/[^\s"<>\\]*)?$/i.test(m.link)&&m.link.length<=300)o.link=m.link; // the author's page
  if(Object.hasOwn(ZN_FIELDS,m.field))o.field=m.field;
  if(Array.isArray(m.files)&&m.files.length)o.files=m.files.slice(0,10).map(f=>{ // large files, such as a trained model: fetched when the user agrees, handed over as input.files[name]
    const r={name:str(f?.name,60),what:str(f?.what,120),url:str(f?.url,500),bytes:f?.bytes,sha256:str(f?.sha256,64)};
    if(!/^[\w.-]+$/.test(r.name)||!Number.isSafeInteger(r.bytes)||r.bytes<1||r.bytes>1.5e9||!/^[0-9a-f]{64}$/.test(r.sha256))throw Error('Each of "files" needs a name, url, bytes (up to 1.5 GB) and sha256.');
    if(!/^https:\/\/(github\.com|raw\.githubusercontent\.com|huggingface\.co|zenodo\.org)\/[^\s"<>\\]+$/.test(r.url))throw Error('The file "'+r.name+'" must come from github.com, huggingface.co or zenodo.org.');
    return r;
  });
  if(m.translations&&typeof m.translations==='object'){ // its own texts in other languages: { "zh-CN": { "Channel": "通道" } }
    for(const [l,t] of Object.entries(m.translations).slice(0,20))if(/^[a-z]{2,3}(-[A-Za-z0-9]{2,8})?$/.test(l)&&t&&typeof t==='object')(o.translations||={})[l]=Object.fromEntries(Object.entries(t).slice(0,400).filter(([k,v])=>k&&typeof v==='string'&&v.trim()).map(([k,v])=>[k.slice(0,400),v.slice(0,600)]));
  }
  o.selfCheck=/\bfunction\s+check\s*\(|\bcheck\s*=/.test(code);
  if(!/^[a-z0-9][a-z0-9-]{1,40}$/.test(o.id))throw Error('The add-on needs an "id" of small letters, digits and hyphens.');
  if(!o.name||!o.purpose)throw Error('The add-on needs a "name" and a "purpose".');
  if(!/^\d+\.\d+\.\d+$/.test(o.version))throw Error('The add-on needs a "version" such as 1.0.0.');
  if(o.api!==1)throw Error('This add-on needs a newer version of ZN Viewer.');
  if(!/\bfunction\s+run\s*\(|\brun\s*=/.test(code))throw Error('The add-on has no run(input) function.');
  const n=m.needs||{};
  o.needs={pixels:['frame','stack','movie','series','frames','none'].includes(n.pixels)?n.pixels:'frame',traces:!!n.traces,...(n.recording?{recording:true}:{}),channels:Math.min(20,Math.max(1,Math.round(+n.channels)||1)),regions:Math.min(1000,Math.max(0,Math.round(+n.regions)||0)),lines:Math.min(100,Math.max(0,Math.round(+n.lines)||0))};
  if(m.preview===true&&o.needs.pixels==='frames')o.preview=true; // run() also answers for one frame: input.preview.frame
  const seen=new Set();
  o.inputs=(Array.isArray(m.inputs)?m.inputs:[]).slice(0,20).map(i=>{
    const r={key:str(i.key,30),label:str(i.label,60),type:i.type,help:str(i.help,300)};
    {const w=[i.when||[]].flat().filter(c=>c&&typeof c==='object'&&seen.has(c.key)).map(c=>({key:c.key,is:c.is}));if(w.length)r.when=w.length>1?w:w[0];}
    if(!/^[a-zA-Z]\w*$/.test(r.key)||seen.has(r.key))throw Error('Each input needs its own "key".');seen.add(r.key);
    if(!r.label)r.label=r.key;if(i.more===true)r.more=true; // under More settings
    if(['objectiveNA','immersionIndex','emissionNm','excitationNm','graphicsCard'].includes(i.from))r.from=i.from;
    if(r.type==='channel'&&['nuclei','marker'].includes(i.guess))r.guess=i.guess;
    if(r.type==='choice'&&Array.isArray(i.options)&&i.options.includes(i.withoutRegions))r.withoutRegions=i.withoutRegions;
    if(r.type==='number'){r.default=i.default===null?null:Number.isFinite(+i.default)?+i.default:0; // null: starts empty
      for(const k of ['min','max','step'])if(Number.isFinite(i[k]))r[k]=i[k];
      // 2.8.9: how it is set. Older versions show the number field alone.
      if(Array.isArray(i.slider)&&i.slider.length===2&&i.slider.every(Number.isFinite)&&i.slider[0]<i.slider[1])r.slider=i.slider.slice();
      if(Array.isArray(i.ends)&&i.ends.length===2)r.ends=i.ends.map(e=>str(e,40));
      if(i.draw==='diameter'||i.draw==='area')r.draw=i.draw;
      if(i.histogram&&typeof i.histogram==='object')r.histogram={table:str(i.histogram.table,80),column:str(i.histogram.column,120)};
      else if((Array.isArray(m.inputs)?m.inputs:[]).some(c=>c?.key===i.histogram&&c.type==='channel'))r.histogram=i.histogram;}
    else if(r.type==='choice'){r.options=list(i.options,80);if(!r.options.length)throw Error('Input "'+r.key+'" has no options.');r.default=r.options.includes(i.default)?i.default:r.options[0];}
    else if(r.type==='check')r.default=!!i.default;
    else if(r.type==='channel')r.default=Math.max(0,Math.round(+i.default)||0);
    else if(r.type==='file'){r.default=null;r.accept=list(i.accept,12).filter(x=>/^\.[a-z0-9]+$/i.test(x));} // a file of the user, such as a model of their own: { name, data: Uint8Array } or null
    else throw Error('Input "'+r.key+'" must be number, choice, check, channel or file.');
    return r;
  });
  return o;
}
// Advice, never a refusal: inputs that stand as bare numbers although a control fits (the rules are in addons/AI_GUIDE.md).
function znAddonHints(m) {
  const out=[],bare=m.inputs.filter(i=>i.type==='number'&&!i.slider&&!i.histogram&&!i.draw),px=i=>/pixel|\bpx\b/i.test(i.label+' '+i.help);
  if(m.needs.recording)return out; // the Recordings tab has its own marks
  for(const i of bare){
    if(/threshold|cut-?off|brighter|darker/i.test(i.label))out.push('"'+i.label+'": a threshold can be a line in a histogram ("histogram") or a slider ("slider").');
    else if(/diameter|\bsize\b|smallest|largest|\barea\b/i.test(i.label)&&px(i))out.push('"'+i.label+'": the user can measure a size on the image ("draw": "diameter" or "area").');
    else if(/radius|sigma|smooth|strength|sensitiv/i.test(i.label)&&!i.more)out.push('"'+i.label+'": a slider over the useful range ("slider") shows what it does.');
    else if(/^\s*[xy]\b|\b(position|left|top|start|end) (x|y)\b/i.test(i.label))out.push('"'+i.label+'": a place is better drawn as a line or region ("needs").');
  }
  const open=bare.filter(i=>!i.more).length;if(open>3)out.push(open+' plain number fields are in sight. Fold rarely changed ones ("more": true), give others a control, or calculate them.');
  return out;
}
// A condition, not advice: saved results must tell every choice that went into them. ZN Viewer writes all settings, regions, lines and files into the record by
// itself, but only the add-on knows what it did with them. Found here: a setting that is recorded although the code never reads it, and an automatic value
// that is not handed back in "used". A number written into the code cannot be found this way; whoever reads the code looks for those.
function znAddonRecordGaps(m,code,result,params) { // result and params: of a test run, when there was one
  const js=String(code).replace(/\/\*[\s\S]*?\*\//g,' ').replace(/(^|[^:\\])\/\/.*$/gm,'$1'),out=[];
  for(const i of m.inputs)if(!new RegExp('(^|[^\\w$])'+i.key+'(?![\\w$])').test(js))out.push('"'+i.label+'" ('+i.key+') is a setting, but the code never reads it. The record would name a setting that did nothing.');
  const auto=m.inputs.filter(i=>i.type==='choice'?i.options.some(o=>/^auto/i.test(o)):i.type==='number'&&i.default===null&&/automatic|calculated|estimated|worked out|measured by/i.test(i.label+' '+i.help));
  const now=params?auto.filter(i=>params[i.key]==null||/^auto/i.test(params[i.key])):auto,tell=l=>l.map(i=>'"'+i.label+'"').join(', ')+' can be automatic. Return the value that was really used in "used", so that it is in the record.';
  if(auto.length&&!/(^|[^\w$])used\s*[:,}]/.test(js))out.push(tell(auto));
  else if(result&&now.length&&!result.used.length)out.push(tell(now));
  return out;
}
// Results come from code the user may not know, so every field is checked and copied. Text is only ever shown as text.
function znAddonResult(r) {
  if(!r||typeof r!=='object')throw Error('The add-on returned nothing.');
  const str=(v,n)=>String(v??'').slice(0,n), arr=v=>Array.isArray(v)||ArrayBuffer.isView(v)?v:[];
  const cell=v=>typeof v==='number'||typeof v==='boolean'?v:v==null?'':str(v,500);
  const nums=v=>Array.from(arr(v),x=>typeof x==='number'?x:NaN);
  const out={notes:Array.from(arr(r.notes)).slice(0,50).map(n=>str(n,1000)),used:Array.from(arr(r.used)).slice(0,50).map(u=>({name:str(u?.name,120),value:cell(u?.value)})).filter(u=>u.name),tables:[],plots:[],images:[],stacks:[]};
  for(const t of Array.from(arr(r.tables)).slice(0,20)){
    const columns=Array.from(arr(t?.columns)).slice(0,200).map(c=>str(c,120)),rows=arr(t?.rows);
    if(!columns.length)throw Error('A result table has no columns.');
    if(rows.length>300000)throw Error('A result table has more than 300,000 rows.');
    out.tables.push({name:str(t.name||'Results',80),columns,rows:Array.from(rows,q=>columns.map((_,i)=>cell(q?.[i])))});
  }
  // for recordings: marks drawn on the traces, and the traces as they were used (after a filter)
  const at=v=>Number.isInteger(v)&&v>=0?v:-1,num=v=>Number.isFinite(v)?v:0;
  out.marks=Array.from(arr(r.marks)).slice(0,20000).filter(m=>['points','level','band'].includes(m?.kind)&&at(m.trace)>=0).map(m=>m.kind==='points'?{kind:m.kind,trace:m.trace,x:nums(m.x),y:nums(m.y),color:Math.min(6,Math.max(0,at(m.color))),used:!!m.used}:{kind:m.kind,trace:m.trace,from:num(m.from),to:num(m.to),y:num(m.y),used:!!m.used});
  out.traces=Array.from(arr(r.traces)).slice(0,5000).filter(t=>at(t?.trace)>=0&&t.y instanceof Float32Array).map(t=>({trace:t.trace,y:t.y}));
  // a plot holds up to 20000 points: from a longer line the lowest and highest point of each short stretch are drawn, so its end and its peaks stay. The tables are complete.
  const thin=(x,y,line)=>{const n=x.length,m=20000;if(n<=m)return {x,y};const k=[];if(!line){for(let i=0;i<m;i++)k.push(Math.floor(i*(n-1)/(m-1)));}else for(let b=0;b<m/2;b++){const a=Math.floor(b*n/(m/2)),e=Math.floor((b+1)*n/(m/2));let lo=a,hi=a;for(let i=a;i<e;i++){if(y[i]<y[lo]||!Number.isFinite(y[lo]))lo=i;if(y[i]>y[hi]||!Number.isFinite(y[hi]))hi=i;}k.push(Math.min(lo,hi),Math.max(lo,hi));}return {x:k.map(i=>x[i]),y:k.map(i=>y[i])};};
  for(const p of Array.from(arr(r.plots)).slice(0,20))out.plots.push({title:str(p?.title,120),xLabel:str(p?.xLabel,120),yLabel:str(p?.yLabel,120),kind:p?.kind==='points'?'points':'line',
    series:Array.from(arr(p?.series)).slice(0,60).map(s=>{const x=nums(s?.x),y=nums(s?.y);if(x.length!==y.length)throw Error('A plot has x and y of different length.');return {name:str(s?.name,80),...thin(x,y,p?.kind!=='points')};})});
  for(const m of Array.from(arr(r.images)).slice(0,8)){
    const w=m?.width,h=m?.height;
    if(!Number.isInteger(w)||!Number.isInteger(h)||w<1||h<1||w*h>1e8||!(m.data instanceof Uint8Array||m.data instanceof Uint8ClampedArray)||m.data.length!==w*h*3)throw Error('A result picture needs width, height and a Uint8Array with 3 bytes per pixel.');
    out.images.push({name:str(m.name||'Picture',80),width:w,height:h,data:m.data});
  }
  for(const m of Array.from(arr(r.stacks)).slice(0,2)){
    const w=m?.width,h=m?.height,p=Array.from(arr(m?.planes)),n=Math.round(+m?.channel)||0;
    if(!Number.isInteger(w)||!Number.isInteger(h)||w<1||h<1||!p.length||p.length>20000||n<0||!p.every(a=>a instanceof Float32Array&&a.length===w*h))throw Error('A result stack needs width, height and planes: one Float32Array with width * height values per section.');
    out.stacks.push({name:str(m.name||'New stack',80),width:w,height:h,channel:n,time:m.time===true,planes:p});
  }
  // regions the user can put on the image (2.8.9): a label image, where every number is a region, or outlines
  const L=r.labels;
  if(L!=null){
    const w=L.width,h=L.height;
    if(!Number.isInteger(w)||!Number.isInteger(h)||w<1||h<1||w*h>1e8||!ArrayBuffer.isView(L.data)||L.data instanceof DataView||L.data.length!==w*h)throw Error('"labels" needs width, height and data: a typed array with one whole number per pixel, 0 outside the regions.');
    for(const v of L.data)if(!Number.isInteger(v)||v<0||v>2147483647)throw Error('"labels" may only hold whole numbers from 0.');
    out.labels={name:str(L.name||'Object',60),width:w,height:h,data:Int32Array.from(L.data),separate:L.separate===true,names:Array.from(arr(L.names)).slice(0,65536).map(n=>str(n,80))};
  }
  if(r.outlines!=null){
    out.outlines=Array.from(arr(r.outlines)).slice(0,20000).map(o=>({name:str(o?.name,80),points:Array.from(arr(o?.points)).slice(0,20000).map(p=>[+p?.[0],+p?.[1]])}));
    if(!out.outlines.every(o=>o.points.length>2&&o.points.every(p=>Number.isFinite(p[0])&&Number.isFinite(p[1]))))throw Error('Each of "outlines" needs points: at least three [x, y] in pixels.');
  }
  if(!out.notes.length&&!out.tables.length&&!out.plots.length&&!out.images.length&&!out.stacks.length&&!out.labels&&!out.outlines)throw Error('The add-on returned no notes, tables, plots, images, stacks, labels or outlines.');
  return out;
}
// Results of an add-on's own check(): what it got on data with a known answer, and how far off that may be.
function znAddonCases(list) {
  if(!Array.isArray(list)||!list.length)throw Error('check() returned no cases.');
  return list.slice(0,100).map(c=>{
    const got=+c?.got,expected=+c?.expected,tolerance=Math.abs(+c?.tolerance||0);
    return {name:String(c?.name??'').slice(0,200),got,expected,tolerance,ok:Number.isFinite(got)&&Number.isFinite(expected)&&Math.abs(got-expected)<=tolerance+1e-12*Math.abs(expected)};
  });
}
// A sample table says which animal, group and so on every image belongs to: one line per image, any columns.
function znParseSamples(text,csvRows) {
  const rows=csvRows(text);if(rows.length<2)throw Error('The sample table needs a header line and at least one image.');
  const low=rows[0].map(h=>h.toLowerCase().replace(/[^a-z0-9]+/g,' ').trim()),f=low.findIndex(h=>/^(file|file ?name|image|image ?file|path)$/.test(h)),p=low.findIndex(h=>/^(position|scene|series|pos)$/.test(h));
  if(f<0)throw Error('The sample table needs a column named file.');
  const keep=low.map((h,i)=>i).filter(i=>i!==f&&i!==p&&rows[0][i]);
  if(!keep.length)throw Error('The sample table has no column besides file, such as animal or group.');
  if(keep.length>40)throw Error('The sample table has more than 40 columns.');
  const names=keep.map(i=>rows[0][i]);if(new Set(names.map(n=>n.toLowerCase())).size<names.length)throw Error('Two columns of the sample table have the same name.');
  const out=rows.slice(1).map((r,i)=>{const pos=p>=0&&r[p]?Number(r[p]):0;if(!Number.isInteger(pos)||pos<0)throw Error('Line '+(i+2)+': the position must be a whole number.');return {file:(r[f]||'').replace(/\\/g,'/').replace(/^\.\//,''),pos,cells:keep.map(k=>r[k]||''),line:i+2};}).filter(r=>r.file);
  const seen=new Map();for(const r of out){const k=r.file+'|'+r.pos;if(seen.has(k))throw Error('Lines '+seen.get(k)+' and '+r.line+' are for the same image: '+r.file);seen.set(k,r.line);}
  return {columns:names,rows:out};
}
// The full path below the folder decides; a bare file name is enough when only one image has it. Never guesses.
function znMatchSamples(samples,files) {
  const base=p=>p.split('/').at(-1),count=new Map(),byPath=new Map(),byName=new Map();
  for(const f of files)count.set(base(f),(count.get(base(f))||0)+1);
  const add=(m,k,r)=>m.set(k,[...(m.get(k)||[]),r]);
  for(const r of samples.rows)files.includes(r.file)?add(byPath,r.file,r):!r.file.includes('/')&&add(byName,r.file,r);
  const used=new Set(),of=(file,pos)=>{const l=byPath.get(file)||(count.get(base(file))===1?byName.get(base(file)):null);if(!l)return null;const r=l.find(x=>x.pos===pos)||l.find(x=>!x.pos);return r||null;};
  for(const f of files)for(const r of byPath.get(f)||(count.get(base(f))===1?byName.get(base(f)):null)||[])used.add(r);
  return {of,unused:samples.rows.filter(r=>!used.has(r)),ambiguous:[...byName.keys()].filter(n=>count.get(n)>1)};
}
// After a run: lines of the sample table whose position the file does not have, and positions that have no line.
function znSampleGaps(samples,match,seen) { // seen: {file,pos} of every position that was found
  const used=new Set(seen.map(s=>match.of(s.file,s.pos))),files=[...new Set(seen.map(s=>s.file))],at=x=>x.file+' position '+x.pos,few=l=>l.slice(0,5).join(', ')+(l.length>5?' and '+(l.length-5)+' more':'');
  const rows=samples.rows.filter(r=>r.pos&&!used.has(r)&&files.some(f=>match.of(f,r.pos)===r)),none=seen.filter(s=>!match.of(s.file,s.pos)),out=[];
  if(rows.length)out.push('Lines of the sample table that were not used, because there is no such position: '+few(rows.map(at))+'.');
  if(none.length)out.push('Not in the sample table, so without animal, group and so on: '+few(none.map(at))+'.');
  return out;
}
function znUnique(names) { // a repeated name gets a number: cell, cell (2)
  const all=new Set(names),seen=new Set();return names.map(n=>{let k=n;for(let i=2;seen.has(k)||k!==n&&all.has(k);i++)k=n+' ('+i+')';seen.add(k);return k;});
}
function znHeads(groups) { // column names of several sources side by side; a repeated one gets its source in front
  const seen=new Set();return groups.flatMap(([prefix,names])=>names.map(n=>{let k=n;if(seen.has(k.toLowerCase()))k=prefix+'_'+n;for(let i=2;seen.has(k.toLowerCase());i++)k=prefix+'_'+n+'_'+i;seen.add(k.toLowerCase());return k;}));
}
// What "What do you want to do?" searches. Words are matched by their beginning; the title counts more than the keywords.
function znFindScore(query,item) {
  const words=s=>String(s).toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{N}/ ]+/gu,' ').split(/\s+/).filter(Boolean);
  const drop=new Set('a an the i to of in on my for and or with how do can want need get is are it from me this that each every please would like much many one some any there does us our using use'.split(' '));
  const stem=w=>w.length>4?w.replace(/(?:ings?|ies|ation|ers?|es|ed|s)$/,''):w;
  const q=[...new Set(words(query).filter(w=>!drop.has(w)).map(stem))];
  if(!q.length)return {score:0,full:false};
  const sets=[[words(item.name).map(stem),3],[(item.keywords||[]).flatMap(words).map(stem),2],[words(item.purpose).map(stem),1]];
  let score=0,hit=0,strong=0;
  for(const w of q){let best=0;for(const [set,k] of sets)for(const v of set)if(v===w)best=Math.max(best,k);else if(w.length>2&&v.startsWith(w)||v.length>3&&w.startsWith(v))best=Math.max(best,k*0.7);score+=best;if(best)hit++;if(best>=1.4)strong++;}
  return hit?{score:score*hit/q.length,full:strong===q.length}:{score:0,full:false};
}
// 'ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 (0x00002560) Direct3D11 vs_5_0 ps_5_0, D3D11)' -> the name of the card and its kind.
// kind: 'dedicated', 'integrated' (shares the memory of the computer, slower), 'apple', 'software' or '' (not known)
function znGpuName(renderer){
  const name=String(renderer||'').replace(/^ANGLE \((.*)\)$/,'$1').replace(/^[^,]*, (?=.)/,'').replace(/^Vulkan [\d.]+ \(/,'').replace(/^ANGLE Metal Renderer: /,'').replace(/\s*(\(0x|Direct3D|\/PCIe|, ).*$/,'').replace(/\((R|TM)\)/gi,'').replace(/^Mesa /,'').replace(/^(\w+) \1 /,'$1 ').replace(/\s+/g,' ').trim(),has=r=>r.test(name);
  const kind=has(/swiftshader|basic render|llvmpipe|softpipe/i)?'software':has(/^Apple/i)?'apple':has(/nvidia|geforce|quadro|tesla/i)?'dedicated'
    :has(/intel/i)?has(/\bArc (Pro )?[AB]\d\d|Iris Xe MAX/i)?'dedicated':'integrated':has(/adreno|qualcomm/i)?'integrated'
    :has(/radeon|amd/i)?has(/Vega ?([1-9]|1[01])\b|Radeon( R\d)? Graphics\b|Radeon \d{3}M\b/i)?'integrated':has(/\bRX\b|Radeon Pro\b|Radeon VII/i)?'dedicated':'':'';
  return {name,kind};
}
if(typeof module!=='undefined')module.exports={ZN_FIELDS,znGpuName,znAddonMeta,znAddonHints,znAddonRecordGaps,znAddonResult,znFindScore,znAddonCases,znParseSamples,znMatchSamples,znSampleGaps,znUnique,znHeads};
