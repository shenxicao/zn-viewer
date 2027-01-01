function znDefaults(legacy=false){
  RI.bleach='off'; RI.detrend=false; RI.matrixTrend=legacy; SD.population=legacy;
  RI.latency={sigma:3,floor:0,frames:legacy?1:2,seconds:0,legacy};
}
function znLegacyPreset(){
  znDefaults(true);RI.f0Mode='first';RI.bgMode='p2';RI.bgSub=true;RI.detrend=true;RI.bleach='legacy';
  riAnalysisChanged();
}
function riMode(){return RI.detrend?(RI.bleach==='off'?'legacy':RI.bleach):'off';}
function riRest() { return znRestIndices(riCodes(), RI.res.times, RI.post + RI.delay); }
function riCodes() { // 0 at rest, above 0 while a stimulus is on, -1 unknown
  const h = S.h, sig = riSignal(), g = sig?.zen ? h.signals.find(s => s.multi) || sig : sig;
  return Array.from({ length: h.nt }, (_, i) => {
    if (!g) return 0;
    const v = h.signalAt(g, i);
    return !Number.isFinite(v) ? -1 : g.multi ? Math.round(v) : Number(v > (g.lo + g.hi) / 2);
  });
}
function riLatencyText(){
  const c=RI.latency;
  return c.legacy?'1.15 · first sample > 3 SD':(c.seconds?c.seconds+' s':c.frames+' frames')+' > '+c.sigma+' SD, minimum '+c.floor+'%';
}
/* Analysis settings and event windows. Time indices in memory are zero-based. */
function riSettings() {
  const h=S.h, sig=riSignal();
  return {
    channel:RI.ch+1, channel_label:S.ch[RI.ch]?.label, denominator:RI.den+1, metric:RI.metric,
    z:S.z+1, projection:S.proj?PC.mode:'off', sections:[PC.z0+1,PC.z1+1],
    stimulus:sig ? {id:sig.id,name:sig.name}:null, rest:h.rest || null,
    baseline_auto:RI.baseAuto, baseline:riBaseText(), f0_mode:RI.f0Mode, window:RI.window, pre:RI.pre, post:RI.post, response_delay:RI.delay, mark_responses:RI.mark, control_wait:RI.ctlWait??undefined,
    reference_channel:RI.ref>=0?RI.ref+1:null, reference_label:RI.ref>=0?S.ch[RI.ref]?.label:undefined,
    detection:{method:SD.from,radius:SD.rUm,circle_radius:SD.cUm||'automatic',threshold:SD.thr,set_by_hand:[SD.rHand&&'radius',SD.thrHand&&'threshold',SD.cHand&&'circle'].filter(Boolean).join(' ')||undefined,cells_look:SD.look,spacing_radii:SD.gap,tissue_by:SD.area&&TS.by!=='auto'?TS.by:undefined,tissue_steps_of_2:SD.area&&TS.off||undefined,correlation_spacing_radii:SD.corrGap,activity_threshold:SD.actThr,correlation_threshold:SD.corrThr,typed_pixel_um:h.pxTyped?h.dx:h.dx>0?undefined:SD.px||undefined}, last_detection:RI.provenance,
    edge_pixels:RI.edge?'by the part inside':undefined, subtract_background:RI.bgSub, background_method:RI.bgMode==='p2'?'percentile2':'roi',
    remove_bleaching_trend:RI.detrend, bleach:riMode(), latency:RI.latency, matrix_trend:RI.matrixTrend,
    map_variance:SD.population?'population':'sample', detection_area:SD.area || undefined, deleted_spots:TS.gone.length?TS.gone:undefined,
    preview_bin:riBig(h) ? riBinFor(h) || 1 : 1, measured_bin:RI.stale?null:RI.res?.bin,
    signal_codes:sig?.multi ? [sig.rest,...sig.multi] : undefined,
    stimulus_names:Object.keys(RI.names).length?RI.names:undefined,
    marked_stimuli:RI.stims.length?RI.stims.map(s=>({first_time_point:s.a+1,last_time_point:s.b+1,stimulus:s.name,concentration:s.conc||undefined,trial:s.trial||undefined})):undefined
  };
}
function riRestoreSettings(st,h) {
  const old=!Object.hasOwn(st,'bleach');
  znDefaults(old);
  RI.bleach=['legacy','linear','exp','rest','off'].includes(st.bleach)?st.bleach:st.remove_bleaching_trend?'legacy':'off';
  RI.detrend=RI.bleach!=='off';
  RI.matrixTrend=st.matrix_trend??old; RI.edge=st.edge_pixels==='by the part inside';
  SD.population=old||st.map_variance==='population';
  const c=st.latency;
  if(c)RI.latency={frames:clamp(Math.round(+c.frames||2),1,100),sigma:clamp(+c.sigma||3,0.1,100),floor:clamp(+c.floor||0,0,1e6),seconds:clamp(+c.seconds||0,0,600),legacy:!!c.legacy};
  if(st.rest && h.setRest) {h.setRest(st.rest);stimAttach(h);}
  RI.names={};
  if(st.stimulus_names && typeof st.stimulus_names==='object')for(const [k,v] of Object.entries(st.stimulus_names))if(typeof v==='string'&&v)RI.names[k]=v.slice(0,80);
  if(Array.isArray(st.marked_stimuli))stimRestore(st.marked_stimuli,h);
  if('stimulus' in st) {
    const g=st.stimulus;
    RI.sig=g?(h.signals||[]).findIndex(s=>s.name===g.name && (g.id==null || s.id===g.id)):-1;
    if(g && RI.sig<0) RI.missing=true;
  }
  if(st.channel) {
    RI.ch=clamp(st.channel-1,0,h.nw-1);
    if(st.channel>h.nw || (st.channel_label && S.ch[RI.ch]?.label!==st.channel_label)) RI.missing=true;
    RI.den=clamp((st.denominator||1)-1,0,h.nw-1); if(h.nw>1 && RI.den===RI.ch) RI.den=RI.ch?0:1;
  }
  if(RI.missing) toast('Saved channel or stimulus unavailable. Check the selection before export.',8000);
  if(Object.hasOwn(RI_METRIC,st.metric)) RI.metric=st.metric;
  if(st.z && Array.isArray(st.sections)) {
    S.z=clamp(st.z-1,0,h.nz-1); PC.z0=clamp(st.sections[0]-1,0,h.nz-1); PC.z1=clamp(st.sections[1]-1,PC.z0,h.nz-1);
    S.proj=h.nz>1 && ['max','avg'].includes(st.projection);
    if(S.proj) PC.mode=st.projection;
    pcUI(); updateNavUI();
  }
  RI.baseAuto=st.baseline_auto ?? RI.baseAuto;
  RI.f0Mode=st.f0_mode==='each'?'each':'first'; // records saved before this option used one window
  RI.pre=clamp(+st.pre||5,0.01,600); RI.post=clamp(+(st.post??3),0,600);
  RI.delay=clamp(+st.response_delay||0,0,600); RI.mark=['up','down','both'].includes(st.mark_responses)?st.mark_responses:'off';
  RI.ctlWait=Number.isFinite(st.control_wait)?clamp(st.control_wait,0,36000):null;
  RI.ref=st.reference_channel>=1&&st.reference_channel<=h.nw?st.reference_channel-1:-1;
  if(st.reference_channel&&(RI.ref<0||(st.reference_label&&S.ch[RI.ref]?.label!==st.reference_label)))RI.missing=true;
  RI.window=String(st.window??'each');
  RI.provenance=st.last_detection||null;
  const d=st.detection;
  if(d) {
    SD.rUm=clamp(+d.radius||6.5,0.5,30); SD.thr=clamp(+d.threshold||0.15,0.01,0.99);
    SD.rHand=/radius/.test(d.set_by_hand); SD.thrHand=/threshold/.test(d.set_by_hand); SD.cHand=/circle/.test(d.set_by_hand); SD.cUm=+d.circle_radius>0?clamp(+d.circle_radius,0.5,30):0;
    SD.learned=SD.cUm>0&&!SD.cHand;
    const x=d.circle_radius==null&&st.last_detection?.examples; // before 2.8.9 the examples also set the search and the threshold: that size is the one of the circles now
    if(x?.size==='median'&&!SD.rHand){SD.cUm=SD.rUm;SD.rUm=clamp(+store.get('sdR')||6.5,0.5,30);sdAim();SD.learned=true;} if(x?.threshold&&!SD.thrHand) SD.thr=clamp(+store.get('sdThr')||0.15,0.01,0.99);
    if(['both','map','act','corr'].includes(d.method)) SD.from=d.method;
    SD.look=d.cells_look==='dark'?'dark':'bright'; SD.gap=+d.spacing_radii===1.2?1.2:2; SD.actThr=clamp(+d.activity_threshold||8,1,100); SD.corrThr=clamp(+d.correlation_threshold||4,1,100); SD.corrGap=+d.correlation_spacing_radii===2?2:1.2;
    SD.px=clamp(+d.typed_pixel_um||0,0,1000); if(SD.px>0&&!(h.dx>0)){h.dx=h.dy=SD.px;h.pxTyped=true;fillInfo();}
  }
  $('#sdR').value=SD.rUm; $('#sdThr').value=SD[sdOwn()];
}
function riAreaChanged() {
  if(riBig(S.h)) riResetCache(); else SD.mapCv=null;
  riSave(); riUI(); riPlot(); draw();
  if(SD.show && riBig(S.h)) sdShowMap(true);
}
function riAnalysisChanged() {
  sdInvalidate(); riSave(); riUI(); riPlot(); draw();
  if(SD.show) sdShowMap(true);
}
function riEvents() {
  const h = S.h, signal = riSignal(), seen = new Map();
  if (!signal) return [];
  const ft = pcFileTimes(h), time = i => ft ? ft.t[i] : i;
  // A single valve still needs the other valves to delimit usable rest.
  const all = signal.zen ? h.signals.find(g => g.multi) || signal : signal;
  const active = i => {
    const v = h.signalAt(all, i);
    return !Number.isFinite(v) ? -1 : all.multi ? Math.round(v) : Number(v > (all.lo + all.hi) / 2);
  };
  const out = [], marked = signal.manual ? new Map(RI.stims.map(s => [s.a, s])) : null;
  for (let a = 0; a < h.nt;) {
    const code = active(a);
    if (code <= 0 || !riStimOn(a)) {
      a++;
      continue;
    }
    let b = a;
    const mine = marked?.get(a);
    if (mine) b = mine.b;
    else while (b + 1 < h.nt && active(b + 1) === code && riStimOn(b + 1)) b++;
    const base = [], response = [];
    for (let i = a - 1; i >= 0 && time(a) - time(i) <= RI.pre && active(i) === 0; i--) base.push(i);
    base.reverse();
    // the delay moves the whole response window later; the baseline stays before the onset
    for (let i = a; i <= b; i++) if (time(i) - time(a) >= RI.delay) response.push(i);
    for (let i = b + 1; i < h.nt && time(i) - time(b) <= RI.post + RI.delay && active(i) === 0; i++) if (time(i) - time(a) >= RI.delay) response.push(i);
    const name = all.multi ? all.multi[code - 1] : signal.name, count = (seen.get(name) || 0) + 1;
    seen.set(name, count);
    out.push({
      a,
      b,
      base,
      response,
      name,
      label: riAlias(name) || name,
      stimulus: mine?.name || riAlias(name) || name,
      conc: mine?.conc || '',
      trial: mine?.trial || String(count)
    });
    a = b + 1;
  }
  return out;
}
// 'each' needs a recorded stimulus with rest before at least one event; otherwise the single Trace F0 window is used.
function riLocalEvents(){if(RI.f0Mode!=='each')return null;const e=riEvents();return e.some(x=>x.base.length)?e:null;}
function riF0Text(events=riLocalEvents()) {
  if(!events)return 'F0 = mean of time points '+riBaseText()+(RI.f0Mode==='each'?' (no rest before a stimulus was found, so one window is used)':'');
  const none=events.flatMap((e,i)=>e.base.length?[]:[i+1]);
  return 'F0 = mean of the rest up to '+RI.pre+(pcFileTimes(S.h)?' s':' frames')+' before each stimulus: '+events.map((e,i)=>e.base.length?(i+1)+' '+riSetShort(e.name)+' '+(e.base[0]+1)+'-'+(e.base.at(-1)+1):'').filter(Boolean).join(', ')+
    (none.length?'; no rest before stimulus '+none.join(', ')+', which keep the F0 in use before them':'');
}
function riEventStats(trace, event, times) {
  return znEventStats(trace, event, times, { ...RI.latency, mark: RI.mark, shift: RI.delay });
}
function riMarkText(){return RI.mark==='off'?'off':({up:'increases',down:'decreases',both:'increases and decreases'})[RI.mark]+' beyond the larger of '+RI.latency.sigma+' x baseline SD and '+RI.latency.floor+'%, for at least '+(RI.latency.legacy?'1 frame':RI.latency.seconds?RI.latency.seconds+' s':RI.latency.frames+' frames');}
function riMatrix(w = RI.ch) {
  const events = riEvents(), rows = [];
  for (const x of RI.res.rois) {
    if (x.r.bg || !RI.rois.includes(x.r)) continue;
    const { values, status } = riProcess(x, w, RI.matrixTrend);
    rows.push({
      r: x.r,
      correction: status.startsWith('Skipped') ? status : RI.matrixTrend ? riMode() : 'off',
      stats: events.map(e => riEventStats(values, e, RI.res.times))
    });
  }
  return { events, rows };
}
const MATRIX_HEAD='file,position,channel,roi,event,stimulus,on_frame,off_frame,baseline_first,baseline_n,response_last,response_n,F0,peak_pct,auc_pct_time,latency,time_to_peak,time_unit,bin,status,channel_label,baseline_sd_pct,threshold_pct,correction,trough_pct,mean_pct,response_delay,responds,reference_channel,stimulus_name,concentration,trial,region_source,response_rule';
function riMatrixCSV(file,header=true,w=RI.ch) {
  const {events,rows}=riMatrix(w), unit=RI.res.times?'s':'frames', lines=[];
  if(header)lines.push(MATRIX_HEAD);
  rows.forEach(({r,stats,correction})=>stats.forEach((v,k)=>{
    const e=events[k];
    lines.push([file,(S.h.pos||0)+1,w+1,r.name,k+1,e.name,e.a+1,e.b+1,e.base.length?e.base[0]+1:'',e.base.length,e.response.length?e.response.at(-1)+1:'',e.response.length,v.f0,v.peak,v.auc,v.delay,v.tPeak,unit,RI.res.bin,v.reason,S.ch[w]?.label||'',v.sd,v.limit,correction,v.trough,v.mean,RI.delay,v.responds,riRefOn(w)?RI.ref+1:'',e.stimulus,e.conc,e.trial,riSource(r),riMarkText()].map(xpCell).join(','));
  }));
  return lines;
}
function riSortedRois() {
  const rows=RI.rois.slice(), mode=$('#roiOrder')?.value;
  if(mode==='name') return rows.sort((a,b)=>a.name.localeCompare(b.name,undefined,{numeric:true}));
  if(mode==='pos') return riAlongOrder(rows);
  if(mode==='source') return rows.map((r,i)=>[riSource(r).replace(', changed by hand',''),i,r]).sort((a,b)=>a[0].localeCompare(b[0])||a[1]-b[1]).map(x=>x[2]);
  if(!RI.res || RI.stale || !['peak','response'].includes(mode)) return rows;
  const score=new Map(), events=mode==='response'?riEvents():[];
  for(const x of RI.res.rois) {
    if(x.r.bg) continue;
    const tr=events.length?riProcess(x,RI.ch,RI.matrixTrend).values:riSeries(x,'dff',RI.ch);
    let best=-Infinity;
    if(events.length) {
      for(const e of events) {const v=riEventStats(tr,e,RI.res.times).peak;if(v>best) best=v;}
    } else for(const v of tr) if(v>best) best=v;
    score.set(x.r,best);
  }
  return rows.sort((a,b)=>(score.get(b)??-Infinity)-(score.get(a)??-Infinity));
}

function riAlongOrder(rows) { // order along the main axis of the ROI centers (e.g. along the labrum or palp), from the end nearest the image's top left; background ROIs go last and do not tilt the axis
  const tis=rows.filter(r=>!r.bg), bg=rows.filter(r=>r.bg), n=tis.length; if(n<3) return tis.concat(bg);
  const mx=tis.reduce((s,r)=>s+r.cx,0)/n, my=tis.reduce((s,r)=>s+r.cy,0)/n; let sxx=0,syy=0,sxy=0;
  for(const r of tis){const x=r.cx-mx,y=r.cy-my;sxx+=x*x;syy+=y*y;sxy+=x*y;}
  const a=0.5*Math.atan2(2*sxy,sxx-syy); let ux=Math.cos(a), uy=Math.sin(a); if(ux+uy<0){ux=-ux;uy=-uy;}
  const key=new Map(tis.map(r=>[r,(r.cx-mx)*ux+(r.cy-my)*uy])); return tis.sort((p,q)=>key.get(p)-key.get(q)).concat(bg);
}
