/* Workbench. Keep existing controls and their shortcuts, grouped by task. */
function znNew(tag,cls,txt) {
  const n=document.createElement(tag);
  if(cls) n.className=cls;
  if(txt!=null) n.textContent=txt;
  return n;
}
function slNum(r) { // a number field beside a slider that had none; both change the same setting
  const n = znNew('input', 'slN'); n.type = 'number'; n.setAttribute('aria-label', r.getAttribute('aria-label') || r.closest('label')?.title || r.id); const sync = () => { n.min = r.min; n.max = r.max; n.step = r.step; n.disabled = r.disabled; if (document.activeElement !== n) n.value = r.value; };
  n.onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') n.blur(); }; n.onchange = e => { e.stopPropagation(); if (n.value !== '') { r.value = n.value; for (const t of ['input', 'change']) r.dispatchEvent(new Event(t, { bubbles: true })); } n.value = r.value; };
  r.addEventListener('input', sync); r.after(n); PD_SLIDES.push(sync); sync(); return n;
}
function znOptions(el,list,value) {
  const key=JSON.stringify(list);
  if(el.dataset.key!==key) {
    el.replaceChildren(...list.map(([k,v])=>new Option(v,k)));
    el.dataset.key=key;
  }
  el.value=String(value);
}
function znWorkbench() {
  const sec=$('#riSec'), right=$('#right');
  document.addEventListener('keydown',e=>{if(XP.busy) e.stopImmediatePropagation();},true);
  if(!store.get('layout')) right.prepend(sec);
  const old=$('#riMeasure').parentElement, raw=$('#xpOne').parentElement;
  const add=(html)=>{const n=znNew('div'); n.innerHTML=html;return n.firstElementChild};
  const group=(name,id)=>{
    const n=znNew('div','znGroup'); n.id=id;
    n.append(znNew('h4','',name));sec.append(n);return n;
  };
  const head=sec.querySelector('h3');
  head.append(add('<span id="znCount"></span>'));
  const layers=add('<div class="znLayers"><label title="Show or hide ROI names on the image"><input id="roiNames" type="checkbox"> Names</label></div>');
  layers.prepend($('#riShow').parentElement); layers.append($('#riReadout').parentElement);
  const listBar=add('<div class="pcrow"><span>Regions</span><select id="roiOrder" title="Sort without changing ROI identities or CSV order"><option value="draw">Draw order</option><option value="name">Name</option><option value="pos">Position along tissue</option><option value="peak">Peak ΔF/F₀</option><option value="response">Stimulus peak</option><option value="source">Where found</option></select><button id="resetPicks" title="Clear the comparison and show every trace">Show all</button></div>'), srcRow=add('<div class="pcrow" id="fromRow" hidden><span>Tick</span><select id="fromPick" title="Tick every region found in this way. Ticked regions are marked on the image and can be deleted together."></select><button id="fromDel" title="Delete the ticked regions. Undo brings them back.">Delete ticked</button></div>');
  const actions=add('<div class="btns znActions"><button id="znMatrix" title="Compare responses for every region and stimulus">Response matrix</button><button id="znTrials" title="Line up repeated stimuli and show their mean and SEM">Average trials</button></div>');
  actions.prepend($('#riMeasure'));actions.append($('#riPlotBtn'));
  sec.append(head,$('#riShapes'),$('#rgRow'),layers,actions,$('#riStatus'));
  const regions=group('Region list','znRegions');
  const move=group('Drift correction settings','znMove');
  move.append($('#riFollowRow'),$('#mcRow'),$('#riTrkOpt')); $('#riFollowRow').prepend($('#riDrift'),$('#riDriftBgL'));
  const detect=group('Auto detection settings','znDetect');
  detect.append($('#sdPxRow'),$('#sdRow4'),$('#sdLookRow'),$('#sdCmpRow'),$('#sdLikeRow'),$('#sdSlide'),$('#sdRow'),$('#sdGapRow'),$('#sdRow2'),$('#sdRow3'),$('#sdLegend'));
  const measurement=group('Stimulus & F₀','znStim');
  measurement.append(add('<div class="pcrow" id="znChannelRow"><span>Measure</span><select id="znChannel" title="Use this channel for detection, maps and the response matrix"></select></div>'),
    add('<div class="pcrow" id="znRestRow"><span>Rest valve</span><select id="znRest" title="Choose the resting state between stimuli"></select></div>'),
    $('#riSigRow'),
    add('<div class="pcrow" id="nameRow" hidden><span id="nameText" style="flex:1;white-space:normal"></span><button id="nameUse" title="Copy these names to this recording">Use</button><button id="nameNo" title="Hide until another file is opened">No</button></div>'),
    add('<div class="pcrow" id="stimRow"><span>Mark stimuli</span><button id="stimMark" title="Drag across the plot from the start to the end of each stimulus">Mark on plot</button><button id="stimTab" title="Type, name, import or export stimuli as a table">Table / CSV…</button></div>'));
  $('#nameUse').onclick=()=>{const last=store.get('sigAlias',{})||{};for(const g of S.h.signals||[])for(const n of g.multi&&!g.manual?[g.name,...g.multi,g.rest]:[g.name])if(n&&last[n])RI.names[n]=last[n];riSave();riUI();riPlot();draw();};
  $('#nameNo').onclick=()=>{RI.nameNo=true;riUI();};
  $('#stimMark').onclick=()=>{stimMarking(!RI.marking);znPopClose();znLayoutUI();}; $('#stimTab').onclick=()=>{znPopClose();stimTable();};
  detect.append(add('<div class="pcrow" id="znWindowRow"><span>Map window</span><select id="znWindow" title="Pool separate windows, isolate an event, or include the gaps as in earlier versions"></select></div>'));
  measurement.append(
    add('<div id="znDur"><div class="pcrow"><span>Before</span><input id="znPre" type="number" min="0.01" max="600" step="0.5" title="Rest before each onset for local F₀"><span id="znUnit0">s</span></div><div class="pcrow"><span>After</span><input id="znPost" type="number" min="0" max="600" step="0.5" title="Extend each window up to the next stimulus"><span id="znUnit">s</span></div></div>'),
    add('<div id="znFrames" class="znHint"></div>'),add('<div class="pcrow" id="znF0Row"><span>F₀ from</span><select id="znF0" title="Before each stimulus: every stimulus gets its own F₀, the mean of the rest just before it (length set by Before). One window: a single F₀ for the whole recording."><option value="first">One window</option><option value="each">Before each stimulus</option></select></div>'),$('#riBaseRow'));
  $('#riBaseRow').append(add('<button id="baseAuto" title="Reset the trace baseline to the interval before the first stimulus">Auto</button>'));
  $('#riBaseRow span').textContent='Trace F₀';
  const corr=group('Corrections','znCorr');
  corr.append(add('<div class="pcrow"><span>Background</span><select id="znBg" title="Subtract a background value from every region, frame by frame"><option value="off">Off</option><option value="roi">Background region (bkg)</option><option value="p2">2nd percentile of each frame</option></select></div>'),
    add('<div id="znBgHint" class="znHint warn" hidden>No region is ticked bkg, so nothing is subtracted.</div>'),
    add('<div class="pcrow" id="znRefRow"><span>Reference</span><select id="znRef" title="Divide by a channel that does not respond (such as tdTomato) in the same region, to cancel movement and focus changes. ΔF/F₀ then becomes ΔR/R₀."></select></div>'),
    $('#riBgRow'),$('#riDetrendRow'),add('<div class="pcrow" id="znMTRow"><label title="Apply the trend correction to the response table too"><input type="checkbox" id="znMatrixTrend"> Also correct the response table</label></div>'));
  $('#riBgRow').hidden=true;
  const resp=group('Responses','znResp');
  resp.append(add('<div class="pcrow" id="znDelayRow"><span>Delay after onset</span><input id="znDelay" type="number" min="0" max="600" step="0.5" title="Time for the stimulus to reach the tissue. Moves the response window later and counts onset times from there."><span id="znDelayU">s</span></div>'),
    add('<div class="pcrow"><span>Mark</span><select id="znMark" title="Mark a response when the curve stays beyond the threshold. Shown as dashed lines on the plot, and as a column in the response table."><option value="off">Off</option><option value="up">Increases</option><option value="down">Decreases</option><option value="both">Both</option></select></div>'),
    add('<div id="znThrRow"><div class="pcrow"><span>Threshold</span><input id="znFloor" title="Smallest change that counts, in percent" type="number" min="0" step="any"><span>%</span></div><div class="pcrow"><span>and at least</span><input id="znSigma" type="number" min="0.1" step="0.1" title="Multiple of the baseline SD. The larger of the two is used."><span>× SD</span></div></div>'),
    add('<div class="pcrow" id="znHoldRow"><span>For at least</span><input id="znHold" title="How long the curve must stay beyond the threshold" type="number" min="0.01" step="any"><select id="znRule" title="Frames in a row, or seconds (needs recorded times)"><option value="frames">frames</option><option value="seconds">seconds</option><option value="legacy">1.15 rule</option></select></div>'),
    add('<button id="znCtl" title="Applies the same rule to times without a stimulus and compares how often it is met. Nothing is changed.">Check on times without a stimulus…</button>'));
  $('#znCtl').onclick=()=>{znPopClose();ctlOpen();};
  regions.append(listBar,srcRow,$('#riList'));
  const qc=group('Data check','znQC'); qc.append(znNew('ul','qcList'),znNew('div','znHint','Hints only. Nothing is changed or left out.'));
  const save=group('Export','znExport');
  save.append(add('<div class="pcrow"><span>Resolution</span><select id="xpQuality" title="Full resolution reads original pixels. Fast uses the current preview when available."><option value="fast">Fast · preview</option><option value="full">Full resolution</option></select></div>'),old,raw);
  const more=add('<details id="xpMore"><summary title="Raw curves, channels in the tables, sample table, records and Verify">More</summary></details>'); save.append(more); // the less common ones, all still here
  old.append($('#xpAll')); more.append(raw);
  raw.append(add('<button id="znSummary" title="Save one row for every ROI and stimulus event, with peak, area and latency">Responses…</button>'));
  regions.append($('#riClear')); $('#riClear').classList.add('znClear');
  $('#riCsv').textContent='Intensity table…'; $('#riCopy').textContent='Copy table'; $('#xpOne').textContent='Raw table…';
  $('#riCopy').after(add('<button id="riCopyAll" title="Copies the table with all settings below it, so they stay together in the sheet">Copy with settings</button>')); $('#riCopyAll').onclick=()=>riCopy(true);
  $('#riBgRow label').lastChild.textContent=' Subtract';
  $('#riBgMode').options[0].text='Background ROI'; $('#riBgMode').options[1].text='Frame percentile 2';
  $('#sdDetect').textContent='Find cells';
  $('#sdFrom').options[0].text='Baseline + response'; $('#sdFrom').options[1].text='Response only'; $('#sdFrom').options[2].text='Whole movie'; $('#sdFrom').options[3].text='Correlation';
  $('#sdRow2 span').textContent='Search area';
  $('#riHead').insertBefore(add('<button id="znPop" title="Open a linked, resizable plot in a separate window">Pop out ↗</button>'),$('#riClose'));
  $('#znPop').hidden=!NATIVE;
  $('#riHead').insertBefore(add('<button id="riBig" title="Make the plot big (about 60 % of the window); click again for the usual size">⤢ Big</button>'),$('#znPop'));
  if ($('#riBig')) $('#riBig').onclick = () => { RI.big = !RI.big; $('#riBig').classList.toggle('on', RI.big); $('#riPanel').style.height = (RI.big ? Math.round(window.innerHeight * 0.62) : RI.plotH) + 'px'; draw(); riPlot(); };
  $('#riHead').insertBefore(add('<button id="znInfo" title="Show trace processing details">ⓘ</button>'),$('#riClose'));
  $('#znInfo').onclick=()=>toast($('#riNote').textContent || 'Measure a region to see trace details.',6500);
  $('#znInfo').onpointerenter=()=>$('#znInfo').title=$('#riNote').textContent || 'Trace processing details';
  $('#welcome h2').textContent='ZN Viewer '+ZN_VERSION;
  $('#welcome h2 + div').textContent='CZI  ·  ND2  ·  LIF  ·  DV  ·  TIFF  ·  MP4';
  $('#welcome .kbd').textContent='Or drop an image or folder here';
  RI.labels=store.get('roiNames',true)!==false;
  $('#roiNames').checked=RI.labels;
  $('#roiNames').onchange=e=>{RI.labels=e.target.checked;store.set('roiNames',RI.labels);draw();};
  $('#roiOrder').value=store.get('roiOrder','draw'); $('#roiOrder').onchange=()=>{store.set('roiOrder',$('#roiOrder').value);riUI();riPlot();};
  $('#resetPicks').onclick=()=>{RI.picks.clear();RI.only=false;$('#riOnly').checked=false;riUI();riPlot();draw();};
  $('#znChannel').onchange=e=>{RI.ch=+e.target.value; if(RI.ch===RI.den) RI.den=RI.ch?0:1;riAnalysisChanged();};
  $('#znRest').onchange=e=>{
    const h=S.h; h.setRest(e.target.value);stimAttach(h);RI.sig=0;RI.window='each';RI.sigShow=null;
    if(RI.baseAuto) RI.base=riDefaultBase(h);
    riAnalysisChanged();
  };
  $('#znWindow').onchange=e=>{RI.window=e.target.value;riAnalysisChanged();};
  for(const [id,k,min] of [['#znPre','pre',0.01],['#znPost','post',0]]) $(id).onchange=e=>{
    if(e.target.value) RI[k]=clamp(+e.target.value,min,600);
    if(RI.baseAuto) RI.base=riDefaultBase(S.h);
    riAnalysisChanged();
  };
  $('#znBg').onchange=e=>{const v=e.target.value;RI.bgSub=v!=='off';if(RI.bgSub)RI.bgMode=v;riAnalysisChanged();};
  $('#znRef').onchange=e=>{RI.ref=+e.target.value;riAnalysisChanged();};
  $('#znDelay').onchange=e=>{RI.delay=clamp(+e.target.value||0,0,600);riAnalysisChanged();};
  $('#znMark').onchange=e=>{RI.mark=e.target.value;riSave();riUI();riPlot();};
  $('#znF0').onchange=e=>{RI.f0Mode=e.target.value;store.set('riF0Mode',RI.f0Mode);riAnalysisChanged();};
  $('#baseAuto').onclick=()=>{RI.baseAuto=true;RI.base=riDefaultBase(S.h);riAnalysisChanged();};
  $('#xpQuality').value=store.get('xpQuality','fast')==='full'?'full':'fast';
  $('#xpQuality').onchange=()=>{store.set('xpQuality',$('#xpQuality').value);riUI();};
  $('#znMatrix').onclick=znMatrixOpen; $('#znTrials').onclick=znTrialsOpen; $('#znSummary').onclick=znSaveMatrix;
  znSettingsInit(add,measurement,save);RI.ready=true;
  if(!RI.picks) RI.picks=new Set();
  $('#riShow').parentElement.title='Show region outlines and labels on the image';
  $('#riReadout').parentElement.title='Show live values on the image only';
  $('#sdMap').parentElement.title='Overlay a response or activity heat map';
  $('#riOnly').parentElement.title='Plot a single selected region';
  $('#riSigStrip').parentElement.title='Show recorded signals below the plot';
  riUI();
}
function znUpdate() {
  rgUI();sdSrcUI();
  const h=S.h, n=RI.rois.length, time=h?.nt>1;
  $('#znCount').textContent=n?n+' ROI'+(n===1?'':'s'):'';
  $('#znStim').hidden=$('#znCorr').hidden=!time;$('#znDetect').hidden=!time;$('#znRegions').hidden=!n;
  $('#znChannelRow').hidden=!(h?.nw>1);
  $('#znRestRow').hidden=!h?.rest;
  const events=time?riEvents():[];
  $('#znResp').hidden=!events.length;
  const enabled=n && events.length && !RI.busy && !XP.busy && RI.rois.some(r=>!r.bg);
  $('#znMatrix').disabled=$('#znSummary').disabled=$('#znCtl').disabled=!enabled;
  $('#znMatrix').title=enabled?'Compare all regions by stimulus event':!n?'Draw or detect a region first':!events.length?'Choose a recorded stimulus with active frames':'Wait for measurement to finish';
  $('#znWindowRow').hidden=$('#znDur').hidden=$('#znFrames').hidden=!events.length;
  $('#znMove').hidden=!time; if(RI.sel?.fix){ if($('#znMove').classList.contains('fold')) znFold($('#znMove'),false); if($('#mcOne')) $('#mcOne').open=true; }
  $('#riFollow').style.display=n?'':'none';
  $('#riOnly').checked=!!RI.picks?.size || RI.only;
  $('#resetPicks').textContent=RI.picks?.size?'Clear '+RI.picks.size:'Show all';
  if(h) {
    znOptions($('#znChannel'),S.ch.map((c,i)=>[i,chanDesc(c,i)]),RI.ch);
    if(h.rest) znOptions($('#znRest'),h.settings.map(n=>[n,n]),h.rest);
    if(events.length) {
      znOptions($('#znWindow'),[['each','Separate windows'],['continuous','Continuous · legacy'],...events.map((e,i)=>[i,(i+1)+' · '+riSetShort(e.name)+'  T'+(e.a+1)+'–'+(e.b+1)])],RI.window);
      $('#znUnit0').textContent=$('#znUnit').textContent=pcFileTimes(h)?'s':'frames'; $('#znPre').value=RI.pre;$('#znPost').value=RI.post;
      const {bIdx,rIdx}=sdFrames(h);
      $('#znFrames').textContent=rIdx.length?events.length+' event'+(events.length===1?'':'s')+'   ·   '+bIdx.length+' baseline / '+rIdx.length+' response frames':'No resting baseline for this event';
    }
    $('#znBg').value=RI.bgSub?RI.bgMode:'off';$('#znBgHint').hidden=!(n&&RI.bgSub&&RI.bgMode==='roi'&&!RI.rois.some(r=>r.bg));
    znOptions($('#znRef'),[[-1,'Off'],...S.ch.map((c,i)=>[i,chanDesc(c,i)]).filter(([i])=>i!==RI.ch||i===RI.ref)],RI.ref);$('#znRefRow').hidden=!(h.nw>1);
    $('#znMTRow').hidden=!RI.detrend;$('#znDelay').value=RI.delay;$('#znDelayU').textContent=pcFileTimes(h)?'s':'frames';$('#znMark').value=RI.mark;
    $('#znThrRow').hidden=$('#znHoldRow').hidden=RI.mark==='off';
    $('#znF0Row').hidden=!events.length;$('#znF0').value=RI.f0Mode;
    // the single window still sets the linear and legacy trend corrections
    $('#riBaseRow').style.display=time&&(!riLocalEvents()||RI.detrend)?'':'none';
    $('#baseAuto').classList.toggle('on',!!RI.baseAuto);
  }
  stimUI();
  if(!RI.busy && !SD.busy) {
    const st=$('#riStatus');
    st.title=st.textContent;
    const measured=RI.res && !RI.stale;
    st.textContent=RI.corrupt || RI.warned?'ROI changes not saved':RI.missing?'Check saved stimulus or channel':!h?'Open an image to start':!n?'Draw a region or run detection':!measured?'Measure to refresh traces':
      (RI.res.bin>1?RI.res.bin+' × '+RI.res.bin+' preview':'Full resolution')+'  ·  '+RI.res.nt+' frames  ·  Ch '+(RI.ch+1);
    st.classList.toggle('warn',!!(RI.corrupt||RI.warned||RI.stale||RI.missing));
  }
  if(typeof znLayoutUI==='function')znLayoutUI();
  if(typeof PG==='object'&&PG)pgUI();
  $('#xpQuality').disabled=!!(RI.busy||XP.busy);
  const b=h && riBig(h)?riBinFor(h):1;
  $('#xpQuality').options[0].text=b>1?'Fast · '+b+' × '+b+' preview':'Fast · current data';
}
function znHot(r) {
  if(RI.hot!==r) {RI.hot=r; draw();riPlot();}
}
function znTraceHover() {
  const cv=$('#riCv');
  cv.addEventListener('pointermove',e=>{
    const G=RI.geom,t=RI.hover;
    if(!G || t<0) return znHot(null);
    const y=e.clientY-cv.getBoundingClientRect().top;
    let best=8, r=null;
    if(G.rowMode && RI.rowsG) { const R=RI.rowsG,k=Math.floor((y-R.T)/R.bh); r=R.list[k]?.r||null; }
    else for(const s of G.series) { const d=Math.abs(G.ys(s.v[t])-y);if(d<best){best=d;r=s.r;} }
    znHot(r);
  });
  cv.addEventListener('pointerleave',()=>znHot(null));
}


async function znSaveMatrix() {
  if(!riSignal() || !await xpReady()) return;
  const file=S.openNode, name=xpBase(file)+'_responses.csv';
  await qcSaturation();
  const csv='\uFEFF'+xpChannels().flatMap((w,i)=>riMatrixCSV(file.name,i===0,w)).join('\r\n')+'\r\n';
  const record=riRecord(name)+'Channels = '+xpChannels().map(w=>w+1).join(', ')+'\r\nLocal F0 is the mean of the corrected trace during available rest before each event. Signed AUC uses trapezoids from onset to the last included frame. Latency follows the onset settings above. Blank cells indicate unavailable values. The map selector does not filter this table.\r\n';
  if(!NATIVE) {const a=znNew('a');a.download=name;a.href=URL.createObjectURL(new Blob([csv]));a.click();return;}
  const data=pvMeasure(),path=await pvTablePath('Save stimulus responses',dvn.join(dvn.dirname(file.src.path),name));
  if(!path) return;
  try{await pvRecord(path,record.replace(name,dvn.basename(path)),{data});await dvn.writeText(path,csv);toastOk('Responses saved');}
  catch(e){toast(e.message);}
}
async function znMatrixOpen() {
  if(!await xpReady() || !riSignal() || $('#znDialog')) return;
  const {events,rows}=riMatrix(), dlg=znNew('dialog'); dlg.id='znDialog';
  const unit=RI.res.times?'s':'frames', labels=[['peak','Peak ΔF/F₀ (%)'],['trough','Lowest ΔF/F₀ (%)'],['mean','Mean ΔF/F₀ (%)'],['auc','Signed AUC (% · '+unit+')'],['delay','Latency ('+unit+')'],['tPeak','Time to peak ('+unit+')'],['f0','Local F₀']];
  dlg.innerHTML='<header><h2>Response matrix</h2><select title="Choose a response metric"></select><button id="matrixCtl" title="Applies the same rule to times without a stimulus and compares how often it is met. Nothing is changed.">Response check…</button><button id="matrixSave" class="primary" title="Export all metrics at the chosen resolution">Save table…</button><button id="matrixClose" title="Close matrix (Esc)">×</button></header><div class="meta"></div><div class="matrixScroll"><table></table></div><footer></footer>';
  document.body.append(dlg);
  const select=dlg.querySelector('select'), table=dlg.querySelector('table');
  znOptions(select,labels,'peak');
  dlg.querySelector('.meta').textContent=S.openNode.name+'  ·  Ch '+(RI.ch+1)+'  ·  '+rows.length+' regions  ×  '+events.length+(events.length===1?' event':' events')+'  ·  '+(RI.res.bin>1?RI.res.bin+' × '+RI.res.bin+' preview':'Full resolution');
  dlg.querySelector('.meta').textContent+=' · Trend '+(RI.matrixTrend?riMode():'off');
  if(riMismatch()){const n=znNew('div','matchNote'),b=znNew('button','','Match the curves');n.append(znNew('span','',riMismatch()+' Peaks can differ.'),b);b.title='Give the curves the same F₀ and trend as this table';b.onclick=()=>{riMatch();n.remove();toastOk('The curves now use the same F₀ and trend as the table.');};dlg.querySelector('.meta').after(n);}
  const render=()=>{
    const key=select.value;
    table.replaceChildren();
    const th=table.createTHead().insertRow();th.append(znNew('th','','Region'));
    for(const e of events) {
      const el=znNew('th','',riSetShort(e.name)); el.append(znNew('small','','T'+(e.a+1)+'–'+(e.b+1)));
      el.title=e.base.length+' baseline frames · '+e.response.length+' response frames';th.append(el);
    }
    const body=table.createTBody();
    let max=0;
    for(const row of rows) for(const v of row.stats) if(Number.isFinite(v[key])) max=Math.max(max,Math.abs(v[key]));
    for(const row of rows) {
      const tr=body.insertRow(), label=tr.insertCell(); label.textContent=row.r.name;
      row.stats.forEach((v,k)=>{
        const cell=tr.insertCell(), value=v[key];
        const b=znNew('button','',Number.isFinite(value)?String(+value.toFixed(2)):'—');
        if(v.responds==='increase'||v.responds==='decrease'){b.classList.add('resp');b.textContent=(v.responds==='increase'?'▲ ':'▼ ')+b.textContent;}
        b.title=(v.reason?v.reason+'. ':'')+'Select '+row.r.name+' at frame '+(events[k].a+1);
        if(Number.isFinite(value)) b.style.backgroundColor='rgba('+(value<0?'211,117,80':'17,151,143')+','+(0.09+0.68*Math.sqrt(Math.abs(value)/(max||1)))+')';
        b.onclick=()=>{dlg.close();RI.picks.clear();RI.sel=row.r;RI.only=true;riUI();riPlotShow(true);setT(events[k].a);draw();riPlot();};
        cell.append(b);
      });
    }
    dlg.querySelector('footer').textContent=({peak:'Maximum change from local F₀',trough:'Minimum change from local F₀',mean:'Mean change over the response window',auc:'Trapezoidal integral over the response window',delay:riLatencyText(),tPeak:'Time from onset to maximum',f0:'Mean corrected intensity before each onset'})[key]+(RI.mark==='off'?'':'   ·   ▲▼ '+riMarkText())+(max>0?'   ·   Colors: orange below 0, green above, strongest at ±'+(+max.toPrecision(2))+' (the largest value here)':'')+'   ·   — unavailable   ·   Select a cell to inspect its trace';
  };
  select.onchange=render; render();
  $('#matrixClose').onclick=()=>dlg.close();
  $('#matrixSave').onclick=()=>{dlg.close();znSaveMatrix();}; $('#matrixCtl').onclick=()=>{dlg.addEventListener('close',()=>setTimeout(ctlOpen),{once:true});dlg.close();};
  dlg.onclose=()=>dlg.remove();dlg.addEventListener('keydown',e=>e.stopPropagation());dlg.showModal();
}
function znTips() {
  const tips={
    sdDetect:'Find regions. Those found before are replaced; regions you drew stay.',sdFrom:'Choose anatomical detection or explore response peaks.',sdMap:'Overlay the selected response map.',sdKind:'Map stimulus responses or peak activity across the movie.',
    riMeasure:'Recalculate every region on the current Z section or projection.',riCsv:'Save intensities and corrected traces, plus processing details.',xpOne:'Save uncorrected means for all regions and channels.',xpAll:'Export every saved position in this folder and its subfolders.',
    riSig:'Choose the signal that defines stimulus events.',riMetric:'Choose raw, corrected, ΔF/F₀ or a two-channel ratio.',riDetrend:'Correct a linear trend fitted through the end of the trace baseline.',riSigPick:'Select signal lanes or show numeric values.',riBgMode:'Subtract marked regions or the full-frame second percentile.',riFollow:'Track the selected region through time.',riReadout:'Show current values on the image only.',riShow:'Show or hide region outlines.',riOnly:'Use only the selected region, or show all.',riSigStrip:'Show the stimulus lanes below the traces.',riClear:'Remove every region on this position. Undo with ⌘Z.',riBase:'Set the trace baseline by frame number, e.g. 1–20.',bLayout:'Choose which panels to show and reorder them.',bHelp:'Open the full reference and shortcut list.',sdArea:'Drag around the part of the image to analyze.',riUnfollow:'Stop tracking or cancel the current correction.',bFile:'Open files and export data.',riPlotBtn:'Show or hide the trace panel.',sdR:'Detection radius in micrometers.',sdThr:'Lower the threshold to detect dimmer regions.'
  };
  const assign=(el,later)=>{ // later: the page may be in another language by now. The tooltip is made from the English text, so that it can go back to English
    const attr=(x,a)=>later?langEnAttr(x,a):x?.getAttribute(a);
    const text=tips[el.id] || el.title || attr(el.closest('label'),'title') || attr(el,'aria-label') || (el.tagName==='BUTTON'?(later?langEn(el):el.textContent).trim():'');
    if(!text) return;
    if(!el.title || tips[el.id]) el.title=text;
    if(el.title.length>125 && el.matches('button,select,input')) {
      const brief=el.title.split(/\. |; /)[0];
      if(brief.length<123) el.title=brief;
    }
    if(!el.textContent.trim() && !el.hasAttribute('aria-label')) el.setAttribute('aria-label',text);
  };
  for(const el of document.querySelectorAll('button,select,input')) assign(el);
  // Native tooltips follow the OS hover delay and work in modal dialogs too.
  document.addEventListener('pointerover',e=>{
    const el=e.target.closest('button,select,input');
    if(el && !el.title) assign(el,true);
  },true);
}
znWorkbench();znTraceHover();znTips();


const PLOT_TEXTS = ['Overlaid: all curves on one axis. Stacked: one row per ROI on a common scale. Heat map: one row per ROI, color = value.', 'Overlaid', 'Stacked', 'Heat map', 'Zoom', 'Zoom in along the time axis', 'Show the entire recording', 'Fit', 'Keep this vertical range when panning and zooming (overlaid view)', 'Lock Y', 'Scroll to zoom, drag to pan, click to jump to a frame', 'Pan through the recording', 'Copy the visible graph and legend as PNG', 'Copy', 'Save this view as a PNG image', 'Save editable vector curves with the current scales']; // the texts of plot.html; the app sends their translations
function znPublishPlot() {
  if(RI.publishPending) return;
  RI.publishPending=requestAnimationFrame(()=>{
    RI.publishPending=0;
    if(!RI.popped) return;
    const d=riPlotData();
    let series=d?d.series:[];
    if(d&&typeof riSortedRois==='function'){const ix=new Map(riSortedRois().map((r,i)=>[r,i]));series=series.slice().sort((a,b)=>(ix.get(a.r)??1e9)-(ix.get(b.r)??1e9));} // same row order as the main plot
    const cs=getComputedStyle(document.documentElement),v=(n,f)=>cs.getPropertyValue(n).trim()||f;
    const look={bg:v('--bg','#11161d'),panel:v('--panel','#1a222d'),text:v('--text','#e1e9f1'),muted:v('--muted','#aabbce'),line:v('--line','#303b48'),btn:v('--panel2','#253143'),accent:v('--accent','#77c4ff'),stim:v('--accent','#70b6ff'),cursor:v('--text','#ffffff'),lineWidth:LOOK.line};
    dvn.plotData(!d?null:{
      title:S.openNode.name+'  ·  Ch '+(RI.ch+1)+'  ·  '+RI_METRIC[d.metric],
      words:Object.fromEntries(PLOT_TEXTS.map(s=>[s,tr(s)]).filter(x=>x[1])),units:d.xLabel,t:S.t, X:Array.from(d.X),events:riEvents().map(e=>[e.a,e.b,riSetShort(e.name)]),metric:d.metric,view:RI.view||'overlay',look,
      series:series.map(s=>({name:s.r.name,color:riColor(s.r),values:Array.from(s.v)}))
    });
  });
}
if(NATIVE) {
  $('#znPop').onclick=()=>dvn.openPlot();
  dvn.onPlot(open=>{RI.popped=open;if(open)znPublishPlot();});
  dvn.onSeek(t=>{if(S.h && !XP.busy && !$('#znDialog')) setT(clamp(t,0,S.h.nt-1));});
}


function znSettingsInit(add,measurement,save){
  znDefaults();
  $('#znDetect').append(add('<details><summary title="Settings for reproducing results from version 1.15">Map noise and 1.15 settings</summary>'+
    '<div class="pcrow"><button id="znLegacy" title="Use frame percentile 2, historical linear trend, population map SD and single-frame latency">1.15 preset</button></div>'+
    '<div class="pcrow"><span>Map SD</span><select id="znSD" title="Sample uses n−1. Population uses the original n convention."><option value="sample">Sample</option><option value="population">Population</option></select></div></details>'));
  $('#xpMore').append(add('<div class="pcrow"><span>Tables</span><select id="znScope" title="Channels in responses and batch long tables. Raw wide tables always contain all channels."><option value="all">All channels</option><option value="selected">Selected only</option></select></div>'));
  $('#znLegacy').onclick=znLegacyPreset;
  $('#znBleach').onchange=e=>{if(['linear','legacy'].includes(e.target.value))toast('Linear extrapolation may distort late responses. Inspect the fit with Check.');RI.bleach=e.target.value;RI.detrend=RI.bleach!=='off';riAnalysisChanged();};
  $('#znMatrixTrend').onchange=e=>{RI.matrixTrend=e.target.checked;riAnalysisChanged();};
  $('#znSD').onchange=e=>{SD.population=e.target.value==='population';riAnalysisChanged();};
  for(const id of ['znRule','znHold','znSigma','znFloor'])$('#'+id).onchange=()=>{
    const rule=$('#znRule').value,hold=+$('#znHold').value;
    RI.latency=rule==='legacy'?{legacy:true,frames:1,seconds:0,sigma:3,floor:0}:{
      legacy:false,frames:rule==='frames'?clamp(Math.round(hold)||2,1,100):2,seconds:rule==='seconds'?clamp(hold,0.01,600):0,
      sigma:clamp(+$('#znSigma').value||3,0.1,100),floor:clamp(+$('#znFloor').value||0,0,1e6)};
    riSave();riUI();riPlot();
  };
  $('#znPreview').onclick=znCheck;
  const task=add('<div id="znTask" hidden style="position:fixed;bottom:18px;right:18px;z-index:100000;background:#202932;padding:8px;border-radius:6px"><span></span> <progress style="width:85px"></progress> <button title="Stop after the current read. Completed batch items can be reused.">Cancel</button></div>');
  document.body.append(task);
  task.querySelector('button').onclick=()=>{
    XP.cancel=XP.busy;RI.cancel=true;RI.again=false;clearTimeout(riAutoMeasure._t);
    if(RI.filling)RI.epoch++;
    if(!XP.busy)$('#riStatus').textContent='Stopping…';
    sdInvalidate();toast('Stopping…');
  };
  setInterval(()=>{
    task.hidden=!(XP.busy||RI.busy||SD.busy||RI.filling);
    if(task.hidden)return;
    task.querySelector('span').textContent=XP.busy?XP.label||'Exporting':SD.busy?'Maps':RI.following?'Tracking':'Measuring';
    const bar=task.querySelector('progress');
    if(XP.busy&&XP.total){bar.max=XP.total;bar.value=XP.index;}
    else {const m=/(\d+)%/.exec($('#riStatus').textContent);if(m){bar.max=100;bar.value=+m[1];}else bar.removeAttribute('value');}
  },180);
}
function znSettingsUI(){
  pdSync();
  $('#znBleach').value=riMode();$('#znMatrixTrend').checked=RI.matrixTrend;
  $('#znSD').value=SD.population?'population':'sample';
  const c=RI.latency;
  $('#znRule').value=c.legacy?'legacy':c.seconds?'seconds':'frames';
  for(const [id,v] of [['znHold',c.seconds||c.frames],['znSigma',c.sigma],['znFloor',c.floor]]){
    const el=$('#'+id);el.disabled=c.legacy;if(document.activeElement!==el)el.value=v;
  }
  $('#znPreview').disabled=!RI.rois.length||RI.busy;
  $('#znBleach').title=riMode()==='linear'?'Extrapolation beyond the selected baseline may distort responses':'Rest and decay omit stimulus and recovery frames';
}
function xpChannels(){return $('#znScope').value==='all'?S.ch.map((_,i)=>i):[RI.ch];}
async function znCheck(){
  if(!await xpReady(false))return;
  const x=RI.res.rois.find(x=>x.r===RI.sel)||RI.res.rois.find(x=>RI.rois.includes(x.r)),w=RI.ch,q=riProcess(x,w);
  const dlg=znNew('dialog');dlg.id='znDialog';
  const close=znNew('button','','Close');close.title='Close the correction preview';close.onclick=()=>dlg.close();
  dlg.append(znNew('header','',x.r.name+' · Ch '+(w+1)+' · '+q.status),close);
  for(const [title,v] of [['Raw',x.F[w]],['After background',q.plain],['Reference',q.ref],['After reference',q.ref&&q.input],['Fit',q.trend],['Corrected',q.values],['ΔF/F₀ %',riSeries(x,'dff',w)]]){
    if(!v)continue;
    const cv=znNew('canvas');cv.width=990;cv.height=90;cv.style='width:100%;max-height:13vh';
    const ctx=cv.getContext('2d');ctx.fillStyle='#bdd3ed';ctx.font='15px system-ui';
    let lo=Infinity,hi=-Infinity;for(const y of v)if(Number.isFinite(y)){lo=Math.min(lo,y);hi=Math.max(hi,y);}
    ctx.fillText(title,5,36);ctx.fillText(Number.isFinite(lo)?+lo.toPrecision(4)+' … '+(+hi.toPrecision(4)):'Unavailable',5,58);
    ctx.strokeStyle='#7bc9ff';ctx.lineWidth=2;let pen=false;
    for(let i=0;i<v.length;i++){
      if(!Number.isFinite(v[i])){pen=false;continue;}
      const a=175+800*i/(v.length-1||1),b=80-70*(v[i]-lo)/(hi-lo||1);
      if(pen)ctx.lineTo(a,b);else ctx.moveTo(a,b);pen=true;
    }
    ctx.stroke();dlg.append(cv);
  }
  document.body.append(dlg);dlg.onclose=()=>dlg.remove();dlg.showModal();
}
