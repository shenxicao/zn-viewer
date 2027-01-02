'use strict';
// The processing record of an export: how it is written, where it goes inside each format, and how a file is recognized later.
// Nothing here opens a window or decides what may be read: io.js and main.js do. proof.js keeps the records and compares files.
//
//   beside the file   NAME.EXT_record.txt: text to read on top, the same facts as JSON below
//   inside the file   PNG (iTXt), TIFF and OME-TIFF (description), SVG (metadata), PPTX (document properties), PDF (document
//                     information), MP4 (comment), ROI set (comment of the ZIP file), XLSX (second sheet). Not in CSV and AVI
//   content hash      SHA-256 of what a reader sees: pixels or cell values. It stays the same when another program saves the file again
const fs=require('node:fs'),zlib=require('node:zlib'),crypto=require('node:crypto'),path=require('node:path'),{StringDecoder}=require('node:string_decoder');
const sha=v=>crypto.createHash('sha256').update(v).digest('hex');
const APP='ZN Viewer record',BESIDE='_record.txt',BEGIN='----- The same record for programs (JSON) -----';

// One fixed way to write JSON (RFC 8785), so that the same record has the same code in every programming language.
function canon(v){
  if(v===null||typeof v!=='object')return JSON.stringify(v)??'null';
  if(Array.isArray(v))return '['+v.map(canon).join(',')+']';
  return '{'+Object.keys(v).filter(k=>v[k]!==undefined).sort().map(k=>JSON.stringify(k)+':'+canon(v[k])).join(',')+'}';
}
const codeOf=doc=>{const {code,...rest}=doc;return sha(canon(rest));};
const line=t=>String(t).replace(/\r?\n/g,'\r\n');

/* ---------- the text file ---------- */
function top(doc){ // what a person reads; made from the JSON alone, so a change in one of them shows
  const L=[...doc.settings,'','Hash verification: on','Record ID: '+doc.id,'Written: '+doc.made+', '+doc.program];
  for(const p of doc.previous||[])L.push('Made from the result with record ID: '+p);
  L.push('','Results:');for(const r of doc.results)L.push('  '+r.name,'    SHA-256 of the file: '+r.sha256,...(r.content_sha256?['    SHA-256 of its '+(/\.(csv|xlsx)$/i.test(r.name)?'cell values':'pixels')+': '+r.content_sha256]:[]));
  if(doc.raw.length){L.push('','Raw files:');for(const r of doc.raw)L.push('  '+r.name,'    '+(r.sha256?'SHA-256: '+r.sha256:r.note||'SHA-256: not calculated yet'));}
  if(doc.inputs?.length){L.push('','Settings files used:');for(const r of doc.inputs)L.push('  '+r.name,'    SHA-256: '+r.sha256);}
  if(doc.addon?.code)L.push('','Code of the add-on as it ran: '+doc.addon.code);
  return L.map(line).join('\r\n')+'\r\n';
}
function write(doc){const d={...doc,code:codeOf(doc)};return top(d)+'\r\n'+BEGIN+'\r\n'+JSON.stringify(d,null,1)+'\r\n';}
const plain=lines=>lines.map(line).join('\r\n')+'\r\n\r\nHash verification: off\r\n'; // ordinary mode: the settings, nothing else
function parse(text){ // -> {doc, intact} or null
  text=String(text).replace(/^\uFEFF/,'').replace(/\r?\n/g,'\r\n');const at=text.lastIndexOf('\r\n'+BEGIN+'\r\n');if(at<0)return null;
  let doc;try{doc=JSON.parse(text.slice(at+BEGIN.length+4));}catch{return null;}
  if(doc?.content!==APP||!Array.isArray(doc.results)||!Array.isArray(doc.raw)||!Array.isArray(doc.settings))return null;
  return {doc,intact:doc.code===codeOf(doc)&&text.slice(0,at)===top(doc)};
}
const ours=text=>!!parse(text)||/\nHash verification: off\s*$/.test(text);

/* ---------- what may travel inside a file ---------- */
// A picture goes to journals and chats: no folders, no user name, and no names of raw files, which can tell of unpublished work.
function clean(lines,names){
  const list=[...new Set(names.filter(n=>n&&n.length>1).flatMap(n=>{const s=n.replace(/(\.ome)?\.[^.]+$/i,'');return s.length>3?[n,s]:[n];}))].sort((a,b)=>b.length-a.length).map(n=>n.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'));
  const re=list.length?new RegExp('(?<![\\p{L}\\p{N}])(?:'+list.join('|')+')(?![\\p{L}\\p{N}])','gu'):null;
  return lines.map(t=>{
    t=String(t).replace(/(?:[A-Za-z]:\\|\\\\|(?<![\w:/.])\/(?=[^\s/]+\/))[^"'<>|\r\n;]*/g,'(folder left out)');return re?t.replace(re,'(file name left out)'):t;
  });
}
function inside(doc,names,more){ // the short copy
  const {content,format,id,made,program,addon,model,manual_changes,previous}=doc;
  return JSON.stringify({content,format,id,made,program,settings:clean(doc.settings,names),...(addon?{addon:{id:addon.id,version:addon.version,sha256:addon.sha256}}:{}),model,manual_changes,previous,raw:doc.raw.map(r=>({size:r.size,sha256:r.sha256})),...more});
}
const ascii=s=>s.replace(/[\u007f-\uffff]/g,c=>'\\u'+c.charCodeAt(0).toString(16).padStart(4,'0'));
const xml=s=>s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g,'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
const unxml=s=>s.replace(/&(?:lt|gt|quot|apos|#(\d+)|#x([0-9a-f]+)|amp);/gi,(m,d,h)=>d?String.fromCodePoint(+d):h?String.fromCodePoint(parseInt(h,16)):{'&lt;':'<','&gt;':'>','&quot;':'"','&apos;':"'",'&amp;':'&'}[m.toLowerCase()]);

function chunk(type,...parts){const b=Buffer.concat([Buffer.from(type,'latin1'),...parts]),o=Buffer.alloc(b.length+8);o.writeUInt32BE(b.length-4);b.copy(o,4);o.writeUInt32BE(zlib.crc32?zlib.crc32(b):crc(b),b.length+4);return o;}
function crc(b){let c=-1;for(const x of b){c^=x;for(let k=0;k<8;k++)c=c>>>1^(c&1?0xedb88320:0);}return ~c>>>0;}
function embed(file,data,text){ // for formats that are written in one piece; TIFF, MP4 and PPTX get it from the code that builds them
  if(/\.png$/i.test(file)&&data.length>33&&data.readUInt32BE(0)===0x89504e47)return Buffer.concat([data.subarray(0,33),chunk('iTXt',Buffer.from('ZNRecord\0\0\0\0\0','latin1'),Buffer.from(text)),data.subarray(33)]);
  if(/\.svg$/i.test(file)){const s=String(data),m=/<svg\b(?:"[^"]*"|'[^']*'|[^>"'])*(?<!\/)>/.exec(s);if(!m)return data;const at=m.index+m[0].length;return Buffer.from(s.slice(0,at)+'<metadata id="ZNRecord">'+xml(text)+'</metadata>'+s.slice(at));}
  if(/\.zip$/i.test(file))return zipNote(data,text);
  if(/\.pdf$/i.test(file))return pdfAdd(data,text);
  return data;
}
function pdfAdd(b,text){ // an update at the end, as the format provides for: a new document information, everything else as it was
  const s=b.toString('latin1'),start=[...s.matchAll(/startxref\s+(\d+)\s+%%EOF/g)].at(-1),t=start&&s.slice(+start[1]).match(/^xref[\s\S]*?trailer\s*<<([\s\S]*?)>>\s*startxref/);if(!t)return b; // compressed cross-references: beside the file only
  const size=/\/Size\s+(\d+)/.exec(t[1]),root=/\/Root\s+\d+\s+\d+\s+R/.exec(t[1]),info=/\/Info\s+(\d+)\s+\d+\s+R/.exec(t[1]);if(!size||!root)return b;
  const old=info&&new RegExp('(?:^|[\\r\\n])'+info[1]+' 0 obj\\s*<<([^<>]*)>>').exec(s),n=+size[1],hex='FEFF'+Buffer.from(text,'utf16le').swap16().toString('hex').toUpperCase(),lead=/[\r\n]$/.test(s)?'':'\n',at=b.length+lead.length,obj=n+' 0 obj\n<<'+(old?old[1].replace(/\/Keywords\s*(?:\([^)]*\)|<[^>]*>)/,''):'')+' /ZNRecord <'+hex+'> >>\nendobj\n';
  return Buffer.concat([b,Buffer.from(lead+obj+'xref\n'+n+' 1\n'+String(at).padStart(10,'0')+' 00000 n \ntrailer\n<< /Size '+(n+1)+' '+root[0]+' /Info '+n+' 0 R /Prev '+start[1]+' >>\nstartxref\n'+(at+obj.length)+'\n%%EOF\n','latin1')]);
}

/* ---------- ZIP, for ROI sets, XLSX and PPTX ---------- */
function zipDir(b){
  let e=b.length-22;while(e>=0&&b.readUInt32LE(e)!==0x06054b50)e--;if(e<0)throw Error('Not a ZIP file');
  const n=b.readUInt16LE(e+10),at=b.readUInt32LE(e+16),out=[];let p=at;
  for(let i=0;i<n;i++){if(b.readUInt32LE(p)!==0x02014b50)throw Error('Damaged ZIP file');const a=b.readUInt16LE(p+28),x=b.readUInt16LE(p+30),c=b.readUInt16LE(p+32);out.push({name:b.toString('utf8',p+46,p+46+a),how:b.readUInt16LE(p+10),packed:b.readUInt32LE(p+20),size:b.readUInt32LE(p+24),at:b.readUInt32LE(p+42)});p+=46+a+x+c;}
  return {list:out,at,end:p,e};
}
function zipGet(b,name){const f=zipDir(b).list.find(f=>f.name===name);if(!f)return null;if(f.size>1.5e9)throw Error('Too large');const p=f.at+30+b.readUInt16LE(f.at+26)+b.readUInt16LE(f.at+28),d=b.subarray(p,p+f.packed);return f.how?zlib.inflateRawSync(d,{maxOutputLength:1.5e9}):d;}
function zipEntry(name,data,at,pack=true){
  const n=Buffer.from(name),d=pack?zlib.deflateRawSync(data):data,h=Buffer.alloc(30),c=Buffer.alloc(46),k=crcOf(data);
  h.writeUInt32LE(0x04034b50);c.writeUInt32LE(0x02014b50);c.writeUInt16LE(20,4);for(const [b,o] of [[h,4],[c,6]]){b.writeUInt16LE(20,o);b.writeUInt16LE(0x800,o+2);b.writeUInt16LE(pack?8:0,o+4);b.writeUInt16LE(33,o+8);b.writeUInt32LE(k,o+10);b.writeUInt32LE(d.length,o+14);b.writeUInt32LE(data.length,o+18);b.writeUInt16LE(n.length,o+22);}
  c.writeUInt32LE(at,42);return {file:Buffer.concat([h,n,d]),dir:Buffer.concat([c,n])};
}
const crcOf=b=>zlib.crc32?zlib.crc32(b):crc(b);
function zipEnd(n,size,at){const e=Buffer.alloc(22);e.writeUInt32LE(0x06054b50);e.writeUInt16LE(n,8);e.writeUInt16LE(n,10);e.writeUInt32LE(size,12);e.writeUInt32LE(at,16);return e;}
function zipNote(b,text){ // the comment of the ZIP file: ImageJ and Python tools expect nothing but ROIs as entries. It holds 65535 bytes at most
  let t=Buffer.from(ascii(text));if(t.length>65535){const d=JSON.parse(text);d.settings=['Too long for this file. The full record is beside it, or in ZN Viewer on the computer that saved it.'];t=Buffer.from(ascii(JSON.stringify(d)));if(t.length>65535)return b;}
  const {e}=zipDir(b),h=Buffer.from(b.subarray(e,e+22));h.writeUInt16LE(t.length,20);return Buffer.concat([b.subarray(0,e),h,t]);
}
function zip(files){let at=0;const a=[],d=[];for(const [n,v] of files){const x=zipEntry(n,Buffer.from(v),at);a.push(x.file);d.push(x.dir);at+=x.file.length;}const dir=Buffer.concat(d);return Buffer.concat([...a,dir,zipEnd(files.length,dir.length,at)]);}

/* ---------- tables ---------- */
class Rows { // a CSV read piece by piece: comma, semicolon or tab
  constructor(each,sep){this.each=each;this.sep=sep||'';this.dec=new StringDecoder('utf8');this.row=[];this.cell='';this.q=false;this.was='';this.first=true;}
  push(b){this.text(typeof b==='string'?b:this.dec.write(b));}
  text(s){
    if(this.first&&s){this.first=false;s=s.replace(/^\uFEFF/,'');if(!this.sep){const h=s.split(/\r?\n/)[0].replace(/"[^"]*"/g,''),n=c=>h.split(c).length;this.sep=n('\t')>Math.max(n(','),n(';'))?'\t':n(';')>n(',')?';':',';}}
    for(let i=0;i<s.length;i++){
      const c=s[i];
      if(this.q){if(c==='"'){this.q=false;this.was='"';}else this.cell+=c;continue;}
      if(c==='"'){if(this.was==='"')this.cell+='"';this.q=true;this.was='';continue;}this.was='';
      if(c===this.sep){this.row.push(this.cell);this.cell='';}else if(c==='\n'){this.row.push(this.cell);this.cell='';this.each(this.row);this.row=[];}else if(c!=='\r')this.cell+=c;
    }
  }
  end(){this.text(this.dec.end());if(this.cell||this.row.length){this.row.push(this.cell);this.each(this.row);}}
}
const NUM=/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i;
function cellOf(v,comma){v=String(v).trim();if(comma&&/^[+-]?\d*,\d+(?:e[+-]?\d+)?$/i.test(v))v=v.replace(',','.');if(NUM.test(v)){const n=+(+v).toPrecision(6);return Number.isFinite(n)?String(n||0):v;}return /^(true|false)$/i.test(v)?v.toUpperCase():v;}
function tableHash(){ // every cell, numbers with 6 significant digits; empty cells and rows at the end do not count
  const h=crypto.createHash('sha256').update('table\n');let wait='';
  return {row(r,comma){const c=r.map(v=>cellOf(v,comma));while(c.length&&c.at(-1)==='')c.pop();if(!c.length){wait+='\x1e';return;}h.update(wait+c.join('\x1f')+'\x1e');wait='';},end:()=>h.digest('hex')};
}
function textTable(text){const t=tableHash(),p=new Rows(r=>t.row(r,p.sep===';'));p.push(text);p.end();return t.end();}
const col=i=>{let s='';for(i++;i;i=Math.floor((i-1)/26))s=String.fromCharCode(65+(i-1)%26)+s;return s;};
function xlsx(csv,settings){ // the table on the first sheet, the settings on the second. Excel holds 1 048 576 rows
  const sheet=(rows,head)=>{const o=['<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'+(head?'<sheetViews><sheetView workbookViewId="0" tabSelected="1"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>':'<cols><col min="1" max="1" width="120" customWidth="1"/></cols>')+'<sheetData>'];
    rows.forEach((r,i)=>{let s='<row r="'+(i+1)+'">';r.forEach((v,k)=>{if(v==='')return;const at=' r="'+col(k)+(i+1)+'"'+(head&&!i?' s="1"':'');s+=head&&NUM.test(v)&&!/^[+-]?0\d|E/.test(v)?'<c'+at+'><v>'+(+v)+'</v></c>':'<c'+at+' t="inlineStr"><is><t xml:space="preserve">'+xml(v.slice(0,32767))+'</t></is></c>';});o.push(s+'</row>');});return o.join('')+'</sheetData></worksheet>';};
  const rows=[],p=new Rows(r=>rows.push(r),',');p.push(csv);p.end();if(rows.length>1048576||rows.some(r=>r.length>16384))throw Error('This table is too large for Excel. Save it as CSV');
  const X='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n',O='http://schemas.openxmlformats.org/',R=O+'officeDocument/2006/relationships',M=O+'spreadsheetml/2006/main',rel=l=>X+'<Relationships xmlns="'+O+'package/2006/relationships">'+l.map(([i,t,to])=>'<Relationship Id="rId'+i+'" Type="'+R+'/'+t+'" Target="'+to+'"/>').join('')+'</Relationships>',P='application/vnd.openxmlformats-officedocument.spreadsheetml.';
  return zip([['[Content_Types].xml',X+'<Types xmlns="'+O+'package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="'+P+'sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="'+P+'worksheet+xml"/><Override PartName="/xl/worksheets/sheet2.xml" ContentType="'+P+'worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="'+P+'styles+xml"/></Types>'],
    ['_rels/.rels',rel([[1,'officeDocument','xl/workbook.xml']])],['xl/_rels/workbook.xml.rels',rel([[1,'worksheet','worksheets/sheet1.xml'],[2,'worksheet','worksheets/sheet2.xml'],[3,'styles','styles.xml']])],
    ['xl/workbook.xml',X+'<workbook xmlns="'+M+'" xmlns:r="'+R+'"><sheets><sheet name="Data" sheetId="1" r:id="rId1"/><sheet name="Settings" sheetId="2" r:id="rId2"/></sheets></workbook>'],
    ['xl/styles.xml',X+'<styleSheet xmlns="'+M+'"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs></styleSheet>'],
    ['xl/worksheets/sheet1.xml',sheet(rows,true)],['xl/worksheets/sheet2.xml',sheet(settings.flatMap(t=>String(t).split(/\r?\n/)).map(t=>[t]),false)]]);
}
function xlsxRows(b,name){ // the cells of one sheet, also when Excel or LibreOffice has saved the file again
  const names=zipDir(b).list.map(f=>f.name),wb=String(zipGet(b,'xl/workbook.xml')||''),rels=String(zipGet(b,'xl/_rels/workbook.xml.rels')||''),tags=[...wb.matchAll(/<(?:\w+:)?sheet\b[^>]*>/g)].map(m=>m[0]),tag=tags.find(t=>unxml(/\bname="([^"]*)"/.exec(t)?.[1]||'')===name)||(name==='Data'?tags[0]:null);if(!tag)return null;
  const id=/\br:id="([^"]*)"/.exec(tag)?.[1],r=[...rels.matchAll(/<Relationship\b[^>]*>/g)].map(m=>m[0]).find(t=>t.includes('Id="'+id+'"')),to=(/Target="([^"]*)"/.exec(r||'')?.[1]||'').replace(/^\/?(?:xl\/)?/,'xl/');if(!names.includes(to))return null;
  const text=s=>[...s.replace(/<(?:\w+:)?rPh\b[\s\S]*?<\/(?:\w+:)?rPh>/g,'').matchAll(/<(?:\w+:)?t(?:\s[^>]*)?>([\s\S]*?)<\/(?:\w+:)?t>/g)].map(m=>unxml(m[1])).join(''),shared=[...String(zipGet(b,'xl/sharedStrings.xml')||'').matchAll(/<(?:\w+:)?si>([\s\S]*?)<\/(?:\w+:)?si>/g)].map(m=>text(m[1])),out=[];
  for(const m of String(zipGet(b,to)).matchAll(/<(?:\w+:)?row\b([^>]*?)(?:\/>|>([\s\S]*?)<\/(?:\w+:)?row>)/g)){
    const n=+(/\br="(\d+)"/.exec(m[1])?.[1]||out.length+1),row=[];while(out.length<n-1)out.push([]);
    for(const c of (m[2]||'').matchAll(/<(?:\w+:)?c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/(?:\w+:)?c>)/g)){const a=/\br="([A-Z]+)/.exec(c[1])?.[1],k=a?[...a].reduce((s,x)=>s*26+x.charCodeAt(0)-64,0)-1:row.length,t=/\bt="(\w+)"/.exec(c[1])?.[1],v=/<(?:\w+:)?v>([\s\S]*?)<\/(?:\w+:)?v>/.exec(c[2]||'')?.[1];while(row.length<k)row.push('');row[k]=t==='inlineStr'?text(c[2]||''):v==null?'':t==='s'?shared[+v]??'':t==='b'?(v==='1'?'TRUE':'FALSE'):unxml(v);}
    out.push(row);
  }
  return out;
}

/* ---------- pictures ---------- */
function png(b){ // 8 bits per value, as every program here writes; -> {w,h,rgba} or null
  if(b.length<33||b.readUInt32BE(0)!==0x89504e47)return null;const w=b.readUInt32BE(16),h=b.readUInt32BE(20),type=b[25],n={0:1,2:3,3:1,4:2,6:4}[type];if(b[24]!==8||!n||b[28]||w*h>4e8)return null;
  const data=[];let pal=null,tr=null;for(let p=8;p+8<=b.length;){const len=b.readUInt32BE(p),t=b.toString('latin1',p+4,p+8),d=b.subarray(p+8,p+8+len);if(t==='IDAT')data.push(d);else if(t==='PLTE')pal=d;else if(t==='tRNS')tr=d;else if(t==='IEND')break;p+=len+12;}
  const row=w*n,s=zlib.inflateSync(Buffer.concat(data),{maxOutputLength:(row+1)*h+64}),o=Buffer.alloc(w*h*4);if(s.length<(row+1)*h)return null;let old=Buffer.alloc(row);
  for(let y=0,q=0;y<h;y++){
    const f=s[y*(row+1)],r=s.subarray(y*(row+1)+1,(y+1)*(row+1));
    if(f===1)for(let i=n;i<row;i++)r[i]+=r[i-n];else if(f===2)for(let i=0;i<row;i++)r[i]+=old[i];else if(f===3)for(let i=0;i<row;i++)r[i]+=(i<n?0:r[i-n])+old[i]>>1;
    else if(f===4)for(let i=0;i<row;i++){const a=i<n?0:r[i-n],u=old[i],c=i<n?0:old[i-n],e=a+u-c,x=Math.abs(e-a),v=Math.abs(e-u),z=Math.abs(e-c);r[i]+=x<=v&&x<=z?a:v<=z?u:c;}
    for(let x=0,i=0;x<w;x++,q+=4){
      if(type===3){const k=r[i++]*3;o[q]=pal[k];o[q+1]=pal[k+1];o[q+2]=pal[k+2];o[q+3]=tr?tr[k/3]??255:255;}
      else if(n<3){o[q]=o[q+1]=o[q+2]=r[i];o[q+3]=n===2?r[i+1]:255;i+=n;}else{o[q]=r[i];o[q+1]=r[i+1];o[q+2]=r[i+2];o[q+3]=n===4?r[i+3]:255;i+=n;}
    }old=r;
  }
  return {w,h,rgba:o};
}
const pngHash=b=>{const p=png(b);return p&&crypto.createHash('sha256').update('picture '+p.w+' '+p.h+'\n').update(p.rgba).digest('hex');};
async function tiffTags(fd,size){ // all directories of an ordinary TIFF
  const get=async(at,n)=>{const b=Buffer.alloc(n);if(at<0||at+n>size)throw Error('Damaged TIFF');await fd.read(b,0,n,at);return b;},h=await get(0,8),le=h[0]===0x49,u16=(b,o)=>le?b.readUInt16LE(o):b.readUInt16BE(o),u32=(b,o)=>le?b.readUInt32LE(o):b.readUInt32BE(o);if(u16(h,2)!==42)return null;
  const out=[],seen=new Set();let at=u32(h,4);
  while(at&&out.length<2e6){
    if(seen.has(at))throw Error('Damaged TIFF');seen.add(at);const n=u16(await get(at,2),0),b=await get(at+2,n*12+4),t={};
    for(let i=0;i<n;i++){const o=i*12,tag=u16(b,o),type=u16(b,o+2),count=u32(b,o+4),w={1:1,2:1,3:2,4:4,7:1}[type];if(!w||![256,257,258,259,262,270,273,277,278,279,284,317,322,339].includes(tag))continue;if(tag===270&&out.length)continue;if(count*w>1e8)throw Error('Damaged TIFF');const d=count*w<=4?b.subarray(o+8,o+12):await get(u32(b,o+8),count*w);t[tag]=type===2||type===7?d.toString('utf8',0,count).replace(/\0[\s\S]*$/,''):Array.from({length:count},(_,k)=>w===2?u16(d,k*2):w===4?u32(d,k*4):d[k]);}
    out.push(t);at=u32(b,n*12);
  }
  return {le,list:out};
}
async function tiffHash(file,stop){ // the stored numbers, plane by plane, little-endian; null for kinds that ZN Viewer and Fiji do not write
  const fd=await fs.promises.open(file,'r');try{
    const T=await tiffTags(fd,(await fd.stat()).size);if(!T)return null;const h=crypto.createHash('sha256');
    for(const t of T.list){
      const w=t[256]?.[0],y=t[257]?.[0],spp=t[277]?.[0]||1,bits=t[258]?.[0]||1,how=t[259]?.[0]||1,B=bits/8;if(!w||!y||t[322]||!t[273]||!t[279]||![1,8,32946].includes(how)||(t[317]?.[0]||1)!==1||spp>1&&(t[284]?.[0]||1)!==1||![1,2,4].includes(B))return null;
      h.update('plane '+[w,y,spp,bits,t[339]?.[0]||1].join(' ')+'\n');let left=w*y*spp*B;
      for(let i=0;i<t[273].length&&left>0;i++){
        const take=async(at,n)=>{const b=Buffer.alloc(n);const {bytesRead}=await fd.read(b,0,n,at);if(bytesRead!==n)throw Error('Damaged TIFF');return b;},put=b=>{if(b.length>left)b=b.subarray(0,left);left-=b.length;if(!T.le&&B===2)b.swap16();else if(!T.le&&B===4)b.swap32();h.update(b);};
        if(how===1)for(let o=0;o<t[279][i];o+=8<<20){if(stop?.())throw Error('stopped');put(await take(t[273][i]+o,Math.min(8<<20,t[279][i]-o)));}else put(zlib.inflateSync(await take(t[273][i],t[279][i]),{maxOutputLength:2e9}));
      }
      if(left)return null;
    }
    return h.digest('hex');
  }finally{await fd.close();}
}

/* ---------- a file, seen from outside ---------- */
const kind=(file,name=file)=>(/\.(png|tiff?|csv|tsv|xlsx|svg|pptx|pdf|mp4|zip)$/i.exec(name)?.[1]||'').toLowerCase();
async function content(file,name,stop){ // the content hash, or null where the format has none
  const k=kind(file,name);if(k==='tif'||k==='tiff')return tiffHash(file,stop);
  if(k==='csv'||k==='tsv'){const t=tableHash(),p=new Rows(r=>t.row(r,p.sep===';'));for await(const c of fs.createReadStream(file,{highWaterMark:1<<20})){if(stop?.())throw Error('stopped');p.push(c);}p.end();return t.end();}
  if(k!=='png'&&k!=='xlsx'||(await fs.promises.stat(file)).size>1e9)return null;const b=await fs.promises.readFile(file);
  if(k==='png')return pngHash(b);const rows=xlsxRows(b,'Data');if(!rows)return null;const t=tableHash();for(const r of rows)t.row(r);return t.end();
}
async function within(file,name){ // the record inside a file, or null
  const k=kind(file,name),good=s=>{try{const d=JSON.parse(s);return d?.content===APP&&typeof d.id==='string'?d:null;}catch{return null;}};
  if(k==='tif'||k==='tiff'){const fd=await fs.promises.open(file,'r');try{const d=(await tiffTags(fd,(await fd.stat()).size))?.list[0]?.[270]||'',m=/^ZNRecord=(\{.*\})\s*$/m.exec(d)||/zn-viewer\/record"[^>]*>\s*<Value>([\s\S]*?)<\/Value>/.exec(d);return m?good(m[0][0]==='Z'?m[1]:unxml(m[1])):null;}finally{await fd.close();}}
  if(!k||k==='csv'||k==='tsv'||(await fs.promises.stat(file)).size>2e9)return null;const b=await fs.promises.readFile(file);
  if(k==='png'){for(let p=8;p+8<=b.length;){const n=b.readUInt32BE(p);if(b.toString('latin1',p+4,p+8)==='iTXt'&&b.toString('latin1',p+8,p+17)==='ZNRecord\0')return good(b.toString('utf8',p+21,p+8+n));p+=n+12;}return null;}
  if(k==='svg'){const m=/<metadata id="ZNRecord">([\s\S]*?)<\/metadata>/.exec(b.toString());return m?good(unxml(m[1])):null;}
  if(k==='zip'){const z=zipDir(b);return good(b.toString('utf8',z.e+22,z.e+22+b.readUInt16LE(z.e+20)));}
  if(k==='pptx'){const m=/<dc:description>([\s\S]*?)<\/dc:description>/.exec(String(zipGet(b,'docProps/core.xml')||''));return m?good(unxml(m[1])):null;}
  if(k==='xlsx'){const m=(xlsxRows(b,'Settings')||[]).map(r=>/^Record ID: ([\w-]+)$/.exec(r[0]||'')).find(Boolean);return m?{content:APP,id:m[1]}:null;}
  if(k==='pdf'){const m=[...b.toString('latin1').matchAll(/\/ZNRecord <FEFF([0-9A-F]+)>/g)].at(-1);return m?good(Buffer.from(m[1],'hex').swap16().toString('utf16le')):null;}
  if(k==='mp4'){const i=b.lastIndexOf(Buffer.from('\xa9cmt\0','latin1').subarray(0,4));return i>0&&b.toString('latin1',i+8,i+12)==='data'?good(b.toString('utf8',i+20,i-4+b.readUInt32BE(i-4))):null;}
  return null;
}
module.exports={APP,BESIDE,canon,codeOf,write,plain,parse,ours,clean,inside,ascii,embed,xlsx,xlsxRows,textTable,pngHash,content,within,zipDir,zipGet};
