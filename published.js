// Published example images. Nothing is shipped with ZN Viewer: when the user asks for an example, only the parts of the
// original file that are needed are read from the archive where its authors put it, and an ordinary TIFF is made of them.
// Pixel values are never changed. What is done (pick images, join channels, crop) is written in examples/published.json.
const crypto=require('crypto'),zlib=require('zlib');
const CHUNK=4<<20,GAP=1<<18;

// A remote file, read in pieces. fetch(url,{headers,signal}) is given by the caller; size is the size the recipe was made for.
class Remote{
  constructor(fetch,url,size,signal,tick){Object.assign(this,{fetch,url,size,signal,tick,parts:[]});}
  async part(a,b){ // bytes a up to b, b not included
    for(let n=0;;n++){
      const stop=new AbortController(),end=()=>stop.abort();this.signal.addEventListener('abort',end);const timer=setTimeout(end,60000);
      try{
        if(this.signal.aborted)throw Error('Stopped');
        const r=await this.fetch(this.url,{headers:{Range:`bytes=${a}-${b-1}`,'User-Agent':'ZN-Viewer'},credentials:'omit',redirect:'error',cache:'no-store',signal:stop.signal});
        if(r.status!==206)throw Error('The archive answered '+r.status+(r.status===429?' (too many requests; try again in a minute)':''));
        const total=+/\/(\d+)$/.exec(r.headers.get('content-range')||'')?.[1];
        if(total!==this.size)throw Object.assign(Error('The file in the archive is not the one this example was made for'),{final:true});
        const d=Buffer.from(await r.arrayBuffer());if(d.length!==b-a)throw Error('The download was cut short');
        this.tick(d.length);return d;
      }catch(e){if(this.signal.aborted)throw Error('Stopped');if(e.final||n>=2)throw e;await new Promise(r=>setTimeout(r,1500*(n+1)));}
      finally{clearTimeout(timer);this.signal.removeEventListener('abort',end);}
    }
  }
  async load(a,b){ // keep a stretch in memory
    const out=[];for(let i=a;i<b;i+=CHUNK)out.push(await this.part(i,Math.min(b,i+CHUNK)));this.parts.push([a,b,Buffer.concat(out)]);
  }
  async get(a,n){
    if(a<0||n<0||a+n>this.size)throw Error('The file in the archive is damaged');
    let p=this.parts.find(p=>p[0]<=a&&a+n<=p[1]);if(!p){await this.load(a,Math.min(this.size,Math.max(a+n,a+32768)));p=this.parts.at(-1);}
    return p[2].subarray(a-p[0],a-p[0]+n);
  }
}
// The list at the end of a ZIP file: name -> place, sizes and method.
async function zipList(r){
  const n=Math.min(r.size,65557),t=await r.get(r.size-n,n),e=t.lastIndexOf(Buffer.from([0x50,0x4b,5,6]));if(e<0)throw Error('The archive has no list of files');
  const count=t.readUInt16LE(e+10),d=await r.get(t.readUInt32LE(e+16),t.readUInt32LE(e+12)),map=new Map();
  for(let i=0,p=0;i<count;i++){
    if(d.readUInt32LE(p)!==0x02014b50)throw Error('The list of files in the archive is damaged');
    const l=d.readUInt16LE(p+28);map.set(d.toString('utf8',p+46,p+46+l),{at:d.readUInt32LE(p+42),pack:d.readUInt32LE(p+20),size:d.readUInt32LE(p+24),how:d.readUInt16LE(p+10),crc:d.readUInt32LE(p+16)});
    p+=46+l+d.readUInt16LE(p+30)+d.readUInt16LE(p+32);
  }
  return map;
}
const unpack=(d,n)=>{try{return zlib.inflateRawSync(d,{maxOutputLength:n+1});}catch{return null;}};
async function zipGet(r,names){
  const map=await zipList(r),want=names.map(n=>{const e=map.get(n);if(!e)throw Error('Not in the archive: '+n);return e;});
  const spans=[];for(const e of [...new Set(want)].sort((a,b)=>a.at-b.at)){const a=e.at,b=Math.min(r.size,a+e.pack+2048),l=spans.at(-1);if(l&&a-l[1]<GAP)l[1]=Math.max(l[1],b);else spans.push([a,b]);}
  r.expect?.(spans.reduce((s,[a,b])=>s+b-a,0));for(const [a,b] of spans)await r.load(a,b);
  const out=[];for(const e of want){
    const h=await r.get(e.at,30);if(h.readUInt32LE(0)!==0x04034b50)throw Error('The archive is damaged');
    const raw=await r.get(e.at+30+h.readUInt16LE(26)+h.readUInt16LE(28),e.pack),d=e.how===8?unpack(raw,e.size):e.how===0?Buffer.from(raw):null;
    if(!d||d.length!==e.size||zlib.crc32&&zlib.crc32(d)!==e.crc)throw Error('A file in the archive is damaged');out.push(d);
  }
  return out;
}

// Uncompressed gray TIFF (all pages) and 8-bit BMP, the two forms the originals have.
async function tiffPages(get,only){
  const h=await get(0,8),le=h.toString('latin1',0,2)==='II',u2=(b,o)=>le?b.readUInt16LE(o):b.readUInt16BE(o),u4=(b,o)=>le?b.readUInt32LE(o):b.readUInt32BE(o),out=[];
  if(u2(h,2)!==42)throw Error('Not a TIFF file');let at=u4(h,4);
  for(let page=0;at&&(!only||page<=Math.max(...only));page++){
    const n=u2(await get(at,2),0),d=await get(at+2,n*12+4),tag={};
    for(let i=0;i<n;i++){const o=i*12,type=u2(d,o+2),count=u4(d,o+4),w=type===3?2:type===4?4:0;if(!w)continue;
      const v=count*w<=4?d.subarray(o+8,o+12):[273,279,258].includes(u2(d,o))?await get(u4(d,o+8),count*w):null;if(v)tag[u2(d,o)]=Array.from({length:count},(_,k)=>w===2?u2(v,k*2):u4(v,k*4));}
    at=u4(d,n*12);if(only&&!only.includes(page)){out.push(null);continue;}
    const w=tag[256][0],ht=tag[257][0],bits=tag[258]?.[0]||1;if((tag[259]?.[0]||1)!==1||(tag[277]?.[0]||1)!==1||bits!==8&&bits!==16)throw Error('This kind of TIFF is not expected here');
    const strips=[];for(let i=0;i<tag[273].length;i++)strips.push(await get(tag[273][i],tag[279][i]));
    const px=Buffer.from(Buffer.concat(strips).subarray(0,w*ht*bits/8));if(px.length!==w*ht*bits/8)throw Error('An image in the archive is incomplete');if(bits===16&&!le)px.swap16();
    out.push({w,h:ht,bits,px});
  }
  return out;
}
function bmp(b){
  if(b.toString('latin1',0,2)!=='BM'||b.readUInt16LE(28)!==8||b.readUInt32LE(30)!==0)throw Error('This kind of BMP is not expected here');
  const at=b.readUInt32LE(10),w=b.readInt32LE(18),hh=b.readInt32LE(22),h=Math.abs(hh),row=(w+3)&~3,colors=14+b.readUInt32LE(14),px=Buffer.alloc(w*h);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++)px[y*w+x]=b[colors+4*b[at+(hh>0?h-1-y:y)*row+x]]; // through the color table, which is a gray ramp
  return {w,h,bits:8,px};
}
function crop(p,[x,y,w,h]){
  const s=p.bits/8,px=Buffer.alloc(w*h*s);for(let j=0;j<h;j++)p.px.copy(px,j*w*s,((y+j)*p.w+x)*s,((y+j)*p.w+x+w)*s);return {w,h,bits:p.bits,px};
}
// An ImageJ hyperstack; planes in the order channel, section, time.
function writeTiff(planes,{c=1,z=1,t=1,um,step,seconds}){
  const {w,h,bits}=planes[0],size=w*h*bits/8,le=um>0;if(planes.length!==c*z*t||planes.some(p=>p.w!==w||p.h!==h||p.bits!==bits))throw Error('The images in the archive do not fit together');
  let text=`ImageJ=1.11a\nimages=${planes.length}\n`;if(c>1)text+=`channels=${c}\n`;if(z>1)text+=`slices=${z}\n`;if(t>1)text+=`frames=${t}\n`;if(planes.length>1)text+='hyperstack=true\n';
  if(c>1)text+='mode=composite\n';if(le)text+='unit=um\n';if(step)text+=`spacing=${step}\n`;if(seconds)text+=`finterval=${seconds}\n`;
  const note=Buffer.from(text+'\0','latin1'),entries=11,ifd=2+entries*12+4,extra=8+planes.length*ifd,start=(extra+note.length+16+15)&~15,b=Buffer.alloc(start+planes.length*size);
  b.write('II','latin1');b.writeUInt16LE(42,2);b.writeUInt32LE(8,4);note.copy(b,extra+16);
  const den=1000000,num=le?Math.round(den/um):1;b.writeUInt32LE(num,extra);b.writeUInt32LE(le?den:1,extra+4);b.writeUInt32LE(num,extra+8);b.writeUInt32LE(le?den:1,extra+12);
  planes.forEach((p,i)=>{
    let o=8+i*ifd;b.writeUInt16LE(entries,o);o+=2;
    for(const [tag,type,n,v] of [[256,4,1,w],[257,4,1,h],[258,3,1,bits],[259,3,1,1],[262,3,1,1],[270,2,note.length,extra+16],[273,4,1,start+i*size],[277,3,1,1],[278,4,1,h],[279,4,1,size],[282,5,1,extra]]){b.writeUInt16LE(tag,o);b.writeUInt16LE(type,o+2);b.writeUInt32LE(n,o+4);if(type===3)b.writeUInt16LE(v,o+8);else b.writeUInt32LE(v,o+8);o+=12;}
    b.writeUInt32LE(i+1<planes.length?8+(i+1)*ifd:0,o);p.px.copy(b,start+i*size);
  });
  return b;
}

// x.from: {url, size, take, bytes}; take: names in the archive ({n} counts), pages (from 0), crop, tiff. Without take the file is used as it is.
async function make(x,fetch,signal,progress){
  let got=0;const f=x.from,r=new Remote(fetch,f.url,f.size,signal,n=>{got+=n;progress(got,Math.max(got,f.bytes));}),k=f.take;let out;
  if(!k){await r.load(0,f.size);out=r.parts[0][2];}
  else if(k.copy)[out]=await zipGet(r,[k.copy]);
  else{
    const pages=k.pages&&k.pages.flatMap(p=>Array.isArray(p)?Array.from({length:p[1]-p[0]+1},(_,i)=>p[0]+i):[p]);let planes=[];
    if(k.names){
      const [a,b]=k.n||[1,1],names=[];for(let n=a;n<=b;n++)for(const m of k.names)names.push(m.replaceAll('{n}',n));
      for(const d of await zipGet(r,names)){if(/^BM/.test(d.toString('latin1',0,2)))planes.push(bmp(d));else{const all=await tiffPages(async(o,n)=>{if(o+n>d.length)throw Error('An image in the archive is incomplete');return d.subarray(o,o+n);},pages);planes.push(...(pages?pages.map(i=>all[i]):all));}}
    }else{const all=await tiffPages((o,n)=>r.get(o,n),pages);planes=pages.map(i=>all[i]);}
    if(planes.some(p=>!p))throw Error('An image is missing in the archive');if(k.crop)planes=planes.map(p=>crop(p,k.crop));out=writeTiff(planes,k.tiff||{});
  }
  if(crypto.createHash('sha256').update(out).digest('hex')!==x.sha256)throw Error('The result is not the image this example was made for, so it was not kept');
  return out;
}
module.exports={make,writeTiff,tiffPages,zipList};
