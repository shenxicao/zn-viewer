// Stimulus tables, trial alignment and data checks. Pure functions, shared by the app and the Node tests (2.4).
function znCsvRows(text) { // quoted cells; comma, semicolon or tab, whichever the first line uses most
  text=String(text).replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n');
  const first=text.split('\n').find(l=>l.trim())||'', sep=[',',';','\t'].sort((a,b)=>first.split(b).length-first.split(a).length)[0];
  const rows=[];let row=[],cell='',q=false;
  for(let i=0;i<=text.length;i++){
    const c=text[i];
    if(q){if(c==='"'&&text[i+1]==='"'){cell+='"';i++;}else if(c==='"')q=false;else if(c===undefined)q=false,i--;else cell+=c;}
    else if(c==='"'&&!cell.trim()){q=true;cell='';}
    else if(c===sep||c==='\n'||c===undefined){row.push(cell.trim());cell='';if(c!==sep){if(row.some(v=>v))rows.push(row);row=[];}}
    else cell+=c;
  }
  return rows;
}
// Turn a table of stimuli into time points. times: seconds of every frame from the first one, or null.
// A stimulus covers the frames recorded from its onset up to (not including) its offset, and always at least one.
function znParseStimuli(text,times,nt) {
  const rows=znCsvRows(text);
  if(rows.length<2)throw Error('The table needs a header line and at least one stimulus.');
  const head=rows[0].map(h=>h.toLowerCase().replace(/[^a-z0-9]+/g,' ').trim());
  const col=re=>head.findIndex(h=>re.test(h));
  const on=col(/^(on|onset|start|begin|time)\b/), off=col(/^(off|offset|end|stop)\b/), dur=col(/^(duration|dur|length)\b/);
  const name=col(/^(stimulus|stim|name|label|odou?r|condition|drug|compound|event)\b/), conc=col(/^(conc|concentration|dose|dilution|intensity|level)\b/), trial=col(/^(trial|repeat|rep|replicate)\b/);
  if(on<0)throw Error('No onset column. Name the first column onset_s (seconds) or onset_frame (time points).');
  const inFrames=k=>k>=0&&/\b(frames?|time points?|timepoints?|index)\b/.test(head[k]);
  const units=[on,off,dur].filter(k=>k>=0).map(inFrames);
  if(units.some(u=>u!==units[0]))throw Error('Onset, offset and duration must use the same unit.');
  const frames=units[0];
  if(!frames&&!times)throw Error('This recording has no frame times. Enter the seconds per frame first, or give onset_frame and offset_frame.');
  if(!frames&&[on,off,dur].some(k=>k>=0&&/\b(ms|msec|milliseconds?|min|mins|minutes?|h|hours?)\b/.test(head[k])))throw Error('Give the times in seconds.');
  const num=(r,k,line)=>{if(k<0||r[k]===undefined||r[k]==='')return NaN;const v=Number(r[k]);if(!Number.isFinite(v))throw Error('Line '+line+': "'+r[k]+'" is not a number.');return v;};
  const out=[];
  rows.slice(1).forEach((r,i)=>{
    const line=i+2,a=num(r,on,line);let b=num(r,off,line);const d=num(r,dur,line);
    if(!Number.isFinite(a))throw Error('Line '+line+': no onset.');
    let A,B;
    if(frames){A=Math.round(a)-1;B=Number.isFinite(b)?Math.round(b)-1:Number.isFinite(d)?A+Math.max(1,Math.round(d))-1:A;}
    else{
      if(!Number.isFinite(b)&&Number.isFinite(d))b=a+d;
      [A,B]=znSecondsToFrames(a,b,times);
    }
    if(A<0||A>=nt)throw Error('Line '+line+': the onset is outside the recording.');
    if(Number.isFinite(b)&&(frames?B<A:b<a))throw Error('Line '+line+': the offset is before the onset.');
    out.push({a:A,b:Math.min(nt-1,Math.max(A,B)),name:(name>=0&&r[name])||'Stimulus',conc:conc>=0&&r[conc]||'',trial:trial>=0&&r[trial]||''});
  });
  return znCheckStimuli(out);
}
function znSecondsToFrames(on,off,times){
  const e=1e-6;let a=times.findIndex(t=>t>=on-e);
  if(on<-e)a=-1;
  let b=a;
  if(Number.isFinite(off))while(b>=0&&b+1<times.length&&times[b+1]<off-e)b++;
  return [a,b];
}
function znCheckStimuli(list){
  const s=list.slice().sort((p,q)=>p.a-q.a);
  for(let i=1;i<s.length;i++)if(s[i].a<=s[i-1].b)throw Error('Stimuli '+i+' and '+(i+1)+' overlap. One stimulus must end before the next begins.');
  return s;
}
const znStimLabel=s=>s.name+(s.conc?' '+s.conc:'');

/* ---------- repeated trials ---------- */
// Every trial becomes dF/F0 with the F0 of its own baseline, on a common time axis with 0 at the onset. Values between
// two frames are interpolated linearly; nothing is extrapolated, so a grid point outside a trial stays blank there.
function znAlign(values,times,events,o={}) {
  const T=i=>times?times[i]:i, n=values.length, steps=[];
  for(let i=1;i<n;i++)if(T(i)>T(i-1))steps.push(T(i)-T(i-1));
  steps.sort((p,q)=>p-q);
  const dt=o.dt||steps[steps.length>>1]||1, use=events.filter(e=>e.base.length&&e.response.length);
  if(!use.length)return {time:[],trials:[],dt};
  const before=Math.max(...use.map(e=>T(e.a)-T(e.base[0]))), after=Math.max(...use.map(e=>T(e.response.at(-1))-T(e.a)));
  const k0=-Math.floor(before/dt+1e-6), k1=Math.floor(after/dt+1e-6), time=[];
  for(let k=k0;k<=k1;k++)time.push(+(k*dt).toPrecision(12));
  const trials=use.map(e=>{
    const base=e.base.map(i=>values[i]), f0=base.every(Number.isFinite)?base.reduce((s,v)=>s+v,0)/base.length:NaN;
    const lo=e.base[0], hi=e.response.at(-1);
    let i=lo;
    const y=time.map(x=>{
      const t=T(e.a)+x, eps=dt*1e-6;
      if(!(f0>0)||t<T(lo)-eps||t>T(hi)+eps)return NaN;
      while(i<hi&&T(i+1)<=t+eps)i++;
      const v=i>=hi||Math.abs(T(i)-t)<=eps?values[i]:values[i]+(values[i+1]-values[i])*(t-T(i))/(T(i+1)-T(i));
      return 100*(v-f0)/f0;
    });
    return {event:e,f0,y};
  });
  return {time,trials,dt};
}
function znMeanSem(curves) { // at every point: mean, standard error (sample SD / sqrt n) and how many curves have a value
  const m=curves[0]?.length||0, mean=[],sem=[],n=[];
  for(let k=0;k<m;k++){
    const v=curves.map(c=>c[k]).filter(Number.isFinite), a=v.length?v.reduce((s,x)=>s+x,0)/v.length:NaN;
    mean.push(a);n.push(v.length);
    sem.push(v.length>1?Math.sqrt(v.reduce((s,x)=>s+(x-a)**2,0)/(v.length-1)/v.length):NaN);
  }
  return {mean,sem,n};
}

/* ---------- data checks: they only warn ---------- */
const ZN_QC={base:3,f0:0.1,drift:0.2,sat:0.01};
function znTraceChecks({raw,corrected,events,base,rest,trend}) {
  const out=[], mean=(a,ids)=>{const v=ids.map(i=>a[i]).filter(Number.isFinite);return v.length?v.reduce((s,x)=>s+x,0)/v.length:NaN;};
  const ids=events.length?events.flatMap(e=>e.base):base, r0=mean(raw,ids), f0=mean(corrected,ids);
  if(ids.length&&r0>0){
    if(!(f0>0))out.push({kind:'f0',value:f0/r0});
    else if(f0/r0<ZN_QC.f0)out.push({kind:'f0',value:f0/r0});
  }
  if(events.length&&!trend&&rest.length>=9&&f0>0){
    const k=Math.floor(rest.length/3), med=a=>{const v=a.map(i=>corrected[i]).filter(Number.isFinite).sort((p,q)=>p-q);return v.length?(v[(v.length-1)>>1]+v[v.length>>1])/2:NaN;};
    const d=(med(rest.slice(-k))-med(rest.slice(0,k)))/f0;
    if(Math.abs(d)>ZN_QC.drift)out.push({kind:'drift',value:d});
  }
  return out;
}
// A detector or file format tops out at 2^k - 1. Pixels exactly at such a value, when it is also the largest in the plane, are taken as saturated.
function znSaturated(plane,indices) {
  let top=-Infinity;for(let i=0;i<plane.length;i++)if(plane[i]>top)top=plane[i];
  if(![255,1023,4095,16383,65535].includes(top))return {top,fraction:0};
  let n=0;for(const i of indices)if(plane[i]===top)n++;
  return {top,fraction:indices.length?n/indices.length:0};
}
if(typeof module!=='undefined')module.exports={znCsvRows,znParseStimuli,znSecondsToFrames,znCheckStimuli,znStimLabel,znAlign,znMeanSem,znTraceChecks,znSaturated};
