// Pop-out plot window: overlaid, stacked or heat-map traces in the viewer's colors, with PNG/SVG export.
const $=s=>document.querySelector(s), cv=$('canvas'),zoom=$('#zoom'),pan=$('#pan'),viewSel=$('#view');
const bitmap=document.createElement('canvas'),overlay=cv.getContext('2d');
let data,hover=-1,nearest,geometry,locked=null,drag=null,labels=[],stamp='',zoomVal=1,prims=[],viewChosen=false;
const LOOK0={bg:'#11161d',panel:'#1a222d',text:'#e1e9f1',muted:'#b0bece',line:'#303b48',btn:'#253143',accent:'#77c4ff',stim:'#70b6ff',lineWidth:2,cursor:'#ffffff'};
const look=()=>Object.assign({},LOOK0,data?.look||{});
const INFERNO=[[0,0,4],[40,11,84],[101,21,110],[159,42,99],[212,72,66],[245,125,21],[250,193,39],[252,255,164]];
function inferno(f){f=Math.min(1,Math.max(0,f))*(INFERNO.length-1);const i=Math.min(INFERNO.length-2,Math.floor(f)),u=f-i,a=INFERNO[i],b=INFERNO[i+1];return 'rgb('+(a[0]+(b[0]-a[0])*u|0)+','+(a[1]+(b[1]-a[1])*u|0)+','+(a[2]+(b[2]-a[2])*u|0)+')';}
function pct(arr,p){const a=arr.filter(Number.isFinite).sort((x,y)=>x-y);return a.length?a[Math.min(a.length-1,Math.max(0,Math.round(p*(a.length-1))))]:NaN;}
function nice(v,step){return String(+(+v).toPrecision(Math.max(2,Math.min(6,Math.ceil(Math.log10(Math.abs(v)/(step||1)+1))+2))));}
function theme(){
  const L=look(),r=document.documentElement.style;
  for(const [k,v] of Object.entries({bg:L.bg,panel:L.panel,text:L.text,muted:L.muted,line:L.line,btn:L.btn,accent:L.accent}))r.setProperty('--'+k,v);
}
function legend(series){
  const key=JSON.stringify(series.map(s=>[s.name,s.color]));
  if(key===stamp)return;
  stamp=key;const rows=[];
  labels=series.map(s=>{
    const row=document.createElement('div'),nm=document.createElement('span'),value=document.createTextNode('');
    nm.textContent=s.name;nm.style.color=s.color;row.append(nm,value);rows.push(row);return value;
  });
  $('aside').replaceChildren(...rows);
}
function cursor(){
  if(!geometry||!data)return;
  const {a,b,x,top,bottom}=geometry,{X,t}=data,cur=hover>=a&&hover<=b?hover:t,L=look();
  overlay.drawImage(bitmap,0,0,cv.clientWidth,cv.clientHeight);
  for(const i of new Set([t,cur]))if(i>=a&&i<=b){overlay.fillStyle=i===t?L.cursor:L.muted;overlay.fillRect(x(i),top,1,bottom-top);}
  labels.forEach((label,i)=>{const v=data.series[i].values[cur];label.nodeValue=Number.isFinite(v)?String(+v.toFixed(2)):'—';});
  $('footer span').textContent='T '+(cur+1)+' / '+X.length+' · '+data.units+' '+(+X[cur].toFixed(3));
}
function resize(){
  for(const c of [cv,bitmap]){
    c.width=Math.round(cv.clientWidth*devicePixelRatio);c.height=Math.round(cv.clientHeight*devicePixelRatio);
    c.getContext('2d').scale(devicePixelRatio,devicePixelRatio);
  }
  render();
}
// Drawing goes through these helpers, which also record what was drawn, so the SVG export matches the screen exactly.
function rec(ctx){
  return {
    text(s,x,y,color,align='left',max){ctx.fillStyle=color;ctx.textAlign=align;if(max)ctx.fillText(s,x,y,max);else ctx.fillText(s,x,y);prims.push({k:'text',s,x,y,color,align});},
    rule(x0,y0,x1,y1,color){ctx.strokeStyle=color;ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(x0,y0);ctx.lineTo(x1,y1);ctx.stroke();prims.push({k:'line',x0,y0,x1,y1,color});},
    rect(x,y,w,h,color,opacity=1,clip=false){ctx.globalAlpha=opacity;ctx.fillStyle=color;ctx.fillRect(x,y,w,h);ctx.globalAlpha=1;prims.push({k:'rect',x,y,w,h,color,opacity,clip});},
    frame(x,y,w,h,color){ctx.strokeStyle=color;ctx.lineWidth=1;ctx.strokeRect(x,y,w,h);prims.push({k:'frame',x,y,w,h,color});},
    path(pts,color,width,clip){ // pts: [[x,y]|null] (null breaks the line); clip: [x,y,w,h] of the plot area
      ctx.strokeStyle=color;ctx.lineWidth=width;ctx.lineJoin='round';ctx.beginPath();let pen=false;
      for(const p of pts){if(!p){pen=false;continue;}if(pen)ctx.lineTo(p[0],p[1]);else ctx.moveTo(p[0],p[1]);pen=true;}
      ctx.stroke();prims.push({k:'path',pts,color,width,clip});
    },
    image(c,x,y,w,h){ctx.imageSmoothingEnabled=false;ctx.drawImage(c,x,y,w,h);ctx.imageSmoothingEnabled=true;prims.push({k:'image',url:c.toDataURL('image/png'),x,y,w,h});}
  };
}
function render(){
  const W=cv.clientWidth,H=cv.clientHeight,L=look();
  const ctx=bitmap.getContext('2d');prims=[];theme();
  ctx.fillStyle=L.bg;ctx.fillRect(0,0,W,H);ctx.lineWidth=1;
  overlay.clearRect(0,0,W,H);geometry=null;
  legend(data?.series||[]);nearest=null;
  $('strong').textContent=data?.title||'Waiting for measurements';
  if(!data?.series.length || data.X.length<2)return;
  const {X,series,t,events}=data,n=X.length,view=viewSel.value,D=rec(ctx);
  $('#lock').disabled=view!=='overlay';
  const count=Math.max(2,Math.ceil(n/zoomVal)),a=Math.round((n-count)*pan.value/1000),b=a+count-1;
  pan.disabled=count===n;
  ctx.font='12px system-ui';ctx.textBaseline='alphabetic';
  const rows=view!=='overlay',nameW=rows?Math.max(...series.map(s=>ctx.measureText(s.name).width)):0;
  const left=rows?Math.max(65,nameW+16):65,top=30,right=W-(view==='raster'?72:20),bottom=H-40;
  if(right-left<40||bottom-top<30)return;
  const x=i=>left+(right-left)*(X[i]-X[a])/(X[b]-X[a]||1);
  nearest=u=>{let l=a,r=b;while(l<r){const j=(l+r)>>1;if(x(j)+x(j+1)<2*u)l=j+1;else r=j;}return l;};
  const edge=i=>i<=0?X[0]:i>=n?X[n-1]:(X[i-1]+X[i])/2,xe=v=>left+(right-left)*(v-X[a])/(X[b]-X[a]||1);
  let y=null,lo=0,hi=1;
  for(const [start,end,name] of events)if(end>=a && start<=b){
    const l=x(Math.max(a,start)),r=x(Math.min(b,end+1));
    if(view==='raster'){D.rect(l,top-6,Math.max(2,r-l),4,L.stim);D.text(name,l,top-10,L.stim,'left',Math.max(45,r-l));} // a bar above the heat map, which would hide shading
    else{D.rect(l,top,Math.max(2,r-l),bottom-top,L.stim,0.14);D.text(name,l,top-7,L.stim,'left',Math.max(45,r-l));}
  }
  for(let j=0;j<=5;j++){const i=Math.round(a+(b-a)*j/5);D.text(nice(X[i],(X[b]-X[a])/5),x(i),bottom+20,L.muted,'center');}
  D.text(data.units,(left+right)/2,bottom+36,L.muted,'center');
  if(view==='overlay'){
    lo=Infinity;hi=-Infinity;
    for(const s of series) for(let i=a;i<=b;i++){const v=s.values[i];if(Number.isFinite(v)){lo=Math.min(lo,v);hi=Math.max(hi,v);}}
    if(!Number.isFinite(lo)){lo=0;hi=1;}
    const pad=(hi-lo||1)*0.08;lo-=pad;hi+=pad;
    if(locked)[lo,hi]=locked;
    y=v=>bottom-(bottom-top)*(v-lo)/(hi-lo);
    for(let j=0;j<=5;j++){const v=lo+(hi-lo)*j/5;D.text(nice(v,(hi-lo)/5),left-8,y(v)+4,L.muted,'right');D.rule(left,y(v),right,y(v),L.line);}
    ctx.save();ctx.beginPath();ctx.rect(left,top,right-left,bottom-top);ctx.clip();
    const clip=[left,top,right-left,bottom-top];
    for(const s of series){const pts=[];for(let i=a;i<=b;i++){const v=s.values[i];pts.push(Number.isFinite(v)?[x(i),y(v)]:null);}D.path(pts,s.color,L.lineWidth,clip);}
    ctx.restore();
  }else{
    const N=series.length,bh=(bottom-top)/N,dff=data.metric==='dff';
    series.forEach((s,k)=>D.text(s.name,left-8,top+(k+0.5)*bh+4,s.color,'right'));
    if(view==='raster'){
      const all=[];for(const s of series)for(let i=a;i<=b;i++)all.push(s.values[i]);
      lo=dff?Math.min(0,pct(all,0.01)):pct(all,0.01);hi=pct(all,0.995);if(!(hi>lo))hi=lo+1;
      const cells=document.createElement('canvas');cells.width=b-a+1;cells.height=N;const cg=cells.getContext('2d'),img=cg.createImageData(cells.width,N);
      series.forEach((s,k)=>{for(let i=a;i<=b;i++){const v=s.values[i],o=4*(k*cells.width+i-a);const c=Number.isFinite(v)?inferno((v-lo)/(hi-lo)).match(/\d+/g).map(Number):[51,51,51];img.data[o]=c[0];img.data[o+1]=c[1];img.data[o+2]=c[2];img.data[o+3]=255;}});
      cg.putImageData(img,0,0);
      // even frame times: one stretched image; uneven times: cell by cell
      const step=(X[b]-X[a])/Math.max(1,b-a),even=X.slice(a,b+1).every((v,i,A)=>i<1||Math.abs((v-A[i-1])-step)<=0.02*Math.abs(step||1)); // jitter under 2 % of a frame interval is not visible
      if(even)D.image(cells,xe(edge(a)),top,xe(edge(b+1))-xe(edge(a)),bottom-top);
      else series.forEach((s,k)=>{for(let i=a;i<=b;i++){const v=s.values[i];D.rect(xe(edge(i)),top+k*bh,Math.max(1,xe(edge(i+1))-xe(edge(i)))+0.5,Math.ceil(bh)+0.5,Number.isFinite(v)?inferno((v-lo)/(hi-lo)):'#333');}});
      const cx=right+12,ch=Math.min(bottom-top,160);
      for(let i=0;i<ch;i+=2)D.rect(cx,top+i,10,2.5,inferno(1-i/ch));
      D.frame(cx+0.5,top+0.5,10,ch,L.line);
      const f=v=>nice(v,Math.abs(hi-lo)/10)+(dff?'%':'');
      D.text(f(hi),cx+14,top+9,L.muted);D.text(f(lo),cx+14,top+ch-1,L.muted);
    }else{
      const win=s=>{const w=[];for(let i=a;i<=b;i++)w.push(s.values[i]);return w;};
      const rng=series.map(s=>{const w=win(s);return pct(w,0.99)-pct(w,0.01);}).filter(v=>v>0),amp=pct(rng,0.75)||1,kk=bh*1.3/amp;
      const clip=[left,top-bh,right-left,bottom-top+bh];ctx.save();ctx.beginPath();ctx.rect(...clip);ctx.clip();
      series.forEach((s,k)=>{
        const base=top+(k+1)*bh-bh*0.18,v0=dff?0:pct(win(s),0.05);
        D.rule(left,base,right,base,L.line);
        const pts=[];for(let i=a;i<=b;i++){const v=s.values[i];pts.push(Number.isFinite(v)?[x(i),base-(v-v0)*kk]:null);}D.path(pts,s.color,Math.max(1,L.lineWidth*0.75),clip);
      });
      ctx.restore();
      let sb=Math.pow(10,Math.floor(Math.log10(amp)));for(const m of [5,2,1])if(m*sb<=amp*1.05){sb*=m;break;}
      const sh=sb*kk,sx=right-8,sy=bottom-4;D.rule(sx,sy,sx,sy-sh,L.text);D.text(nice(sb,sb)+(dff?' %':''),sx-5,sy-sh/2+4,L.text,'right');
    }
  }
  geometry={a,b,x,y,top,bottom,left,right,W,H,lo,hi,view};
  cursor();
}
const fixed=[...document.querySelectorAll('header *,footer *,canvas')].flatMap(e=>[...(e.title?[[e.title,t=>e.title=t]]:[]),...[...e.childNodes].filter(n=>n.nodeType===3&&/[A-Za-z]{2}/.test(n.nodeValue)&&n.parentElement.matches('option,label,button')).map(n=>[n.nodeValue,t=>n.nodeValue=t])]); // the texts of this window
window.graph.receive(d=>{
  if(d?.words)for(const [s,put] of fixed)put(d.words[s]||s); // what is drawn, and with it every saved graph, stays English
  if(d?.title!==data?.title){zoomVal=1;zoom.value=1;pan.value=0;hover=-1;locked=null;$('#lock').checked=false;}
  if(d&&!viewChosen&&d.view)viewSel.value=d.view; // follows the main window until a view is picked here
  data=d;render();
});
function zoomAt(fraction){
  if(!geometry)return;
  const {a,b}=geometry,n=data.X.length,count=Math.max(2,Math.ceil(n/zoomVal));
  pan.value=count===n?0:Math.min(1000,Math.max(0,1000*(a+fraction*(b-a-count+1))/(n-count)));
  render();
}
zoom.oninput=()=>{zoomVal=+zoom.value;zoomAt(0.5);};
pan.oninput=render;
viewSel.onchange=()=>{viewChosen=true;render();};
$('#fit').onclick=()=>{zoomVal=1;zoom.value=1;pan.value=0;render();};
$('#lock').onchange=e=>{locked=e.target.checked&&geometry?.view==='overlay'?[geometry.lo,geometry.hi]:null;render();};
cv.onwheel=e=>{ // zoom kept as a plain number, so the small steps of a trackpad add up
  if(!geometry)return;
  e.preventDefault();const {a,b}=geometry;
  const f=(nearest(e.offsetX)-a)/(b-a||1),dy=Math.max(-120,Math.min(120,e.deltaMode===1?e.deltaY*16:e.deltaY));
  zoomVal=Math.min(+zoom.max,Math.max(1,zoomVal*Math.exp(-dy*0.003)));zoom.value=zoomVal;zoomAt(f);
};
cv.onpointerdown=e=>{
  if(!geometry)return;cv.setPointerCapture(e.pointerId);drag={x:e.offsetX,pan:+pan.value};
};
cv.onpointermove=e=>{
  if(!nearest)return;
  if(drag&&Math.abs(e.offsetX-drag.x)>3)drag.moved=true;
  if(drag?.moved){
    const {a,b,left,right}=geometry;
    pan.value=drag.pan-(e.offsetX-drag.x)*1000*(b-a)/(right-left)/Math.max(1,data.X.length-b+a-1);
    hover=-1;render();return;
  }
  const i=nearest(e.offsetX);if(i!==hover){hover=i;cursor();}
};
cv.onpointerup=e=>{if(drag&&!drag.moved&&nearest)window.graph.seek(nearest(e.offsetX));drag=null;};
cv.onpointercancel=()=>drag=null;
cv.onpointerleave=()=>{hover=-1;cursor();};
new ResizeObserver(resize).observe(cv);

function exportView(format){
  const {W,H,left,right,top,bottom}=geometry,L=look(),dy=28;
  const width=W+200,height=Math.max(H+dy+10,60+data.series.length*19);
  const svg=format==='svg';
  if(!svg){
    const out=document.createElement('canvas'),C=out.getContext('2d');
    out.width=width*2;out.height=height*2;C.scale(2,2);C.font='12px system-ui';C.textBaseline='alphabetic';
    C.fillStyle=L.bg;C.fillRect(0,0,width,height);C.drawImage(bitmap,0,dy,W,H);
    C.fillStyle=L.text;C.fillText(data.title,10,18);
    data.series.forEach((s,j)=>{C.fillStyle=s.color;C.fillText(s.name,W+5,44+j*19);});
    return out.toDataURL('image/png');
  }
  const esc=v=>String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
  const anchor={left:'start',center:'middle',right:'end'};
  const xml=['<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 '+width+' '+height+'" width="'+width+'" height="'+height+'" font-family="sans-serif" font-size="12"><rect width="100%" height="100%" fill="'+esc(L.bg)+'"/>'];
  const clips=new Map();
  xml.push('<text x="10" y="18" fill="'+esc(L.text)+'">'+esc(data.title)+'</text>');
  for(const p of prims){
    if(p.k==='text')xml.push('<text x="'+p.x.toFixed(2)+'" y="'+(p.y+dy).toFixed(2)+'" text-anchor="'+anchor[p.align]+'" fill="'+esc(p.color)+'">'+esc(p.s)+'</text>');
    else if(p.k==='line')xml.push('<path stroke="'+esc(p.color)+'" d="M'+p.x0.toFixed(2)+' '+(p.y0+dy).toFixed(2)+'L'+p.x1.toFixed(2)+' '+(p.y1+dy).toFixed(2)+'"/>');
    else if(p.k==='rect')xml.push('<rect x="'+p.x.toFixed(2)+'" y="'+(p.y+dy).toFixed(2)+'" width="'+p.w.toFixed(2)+'" height="'+p.h.toFixed(2)+'" fill="'+esc(p.color)+'"'+(p.opacity<1?' opacity="'+p.opacity+'"':'')+'/>');
    else if(p.k==='frame')xml.push('<rect x="'+p.x+'" y="'+(p.y+dy)+'" width="'+p.w+'" height="'+p.h+'" fill="none" stroke="'+esc(p.color)+'"/>');
    else if(p.k==='image')xml.push('<image x="'+p.x.toFixed(2)+'" y="'+(p.y+dy).toFixed(2)+'" width="'+p.w.toFixed(2)+'" height="'+p.h.toFixed(2)+'" preserveAspectRatio="none" style="image-rendering:pixelated" xlink:href="'+p.url+'"/>');
    else if(p.k==='path'){
      let d='',pen=false;for(const q of p.pts){if(!q){pen=false;continue;}d+=(pen?'L':'M')+q[0].toFixed(2)+' '+(q[1]+dy).toFixed(2);pen=true;}
      if(!d)continue;let cid='';
      if(p.clip){const key=p.clip.join(',');if(!clips.has(key)){cid='c'+clips.size;clips.set(key,cid);xml.push('<clipPath id="'+cid+'"><rect x="'+p.clip[0]+'" y="'+(p.clip[1]+dy)+'" width="'+p.clip[2]+'" height="'+p.clip[3]+'"/></clipPath>');}cid=clips.get(key);}
      xml.push('<path'+(cid?' clip-path="url(#'+cid+')"':'')+' stroke="'+esc(p.color)+'" fill="none" stroke-width="'+p.width+'" stroke-linejoin="round" d="'+d+'"/>');
    }
  }
  data.series.forEach((s,j)=>xml.push('<text x="'+(W+5)+'" y="'+(44+j*19)+'" fill="'+esc(s.color)+'">'+esc(s.name)+'</text>'));
  return xml.join('')+'</svg>';
}
for(const format of ['png','svg','copy'])$('#'+format).onclick=async e=>{
  if(!geometry)return;
  const btn=e.currentTarget,old=btn.textContent;
  try{btn.disabled=true;if(await window.graph.save(format,exportView(format),'Shown in the window: '+viewSel.selectedOptions[0].textContent+', '+data.units+' '+(+data.X[geometry.a].toFixed(4))+' to '+(+data.X[geometry.b].toFixed(4))+(locked?', vertical range kept':'')+'; curves: '+data.series.map(s=>s.name).join(', ')))btn.textContent='✓';}
  catch(err){$('footer span').textContent=err.message;}
  finally{setTimeout(()=>{btn.textContent=old;btn.disabled=false;},900);}
};
