// The gel tab: GelFigure (gel/GelFigure.html, MIT, file not changed) shown inside the main window.
// It is served from its own address, zn-gel://figure/, so it keeps its own storage and cannot reach the viewer or files.
// While it is served, a style and a small script are added: they give it the look of ZN Viewer, put its steps into the
// settings panel, and pass on the open image. gelbands.js adds a view that measures the bands. Its optional AI service, which would upload the gel, is hidden and has no network.
const fs=require('fs'),path=require('path'),bands=require('./gelbands');
const FILE=path.join(__dirname,'gel','GelFigure.html'),SCHEME='zn-gel',HOME=SCHEME+'://figure/',URL_=HOME+'?lang=en';
const POLICY="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; connect-src data: blob:; object-src 'none'; base-uri 'none'; form-action 'none'";
const HIDE='.brand,#btnStarTop,#btnCommunity,#btnSettings,#btnLang,#coach,#btnAutoFlowTop,#autoFlowHome,#btnAutoFlow,#btnWelcomeAIStatus,#btnWelcomeSetupFooter,#btnDemo,#exportThanks,#exportThanksMobile,.welcome-auto-badge,#onboardingTour,#btnReplayTour,#btnWelcomeLocal,.welcome-footer';
// The start page in plain words, without its AI service. Text that is not found stays as it is.
const WORDS=[['Turn raw gel images into publication-ready figures','Gel or blot figure'],
 ['Drop a DNA or protein gel for automatic perspective correction, lane detection, and Marker labelling — then review and export.','The picture is straightened, and the lanes and the marker are found for you. Check them, name the lanes and save the figure.'],
 ['Drop a gel image, click to choose, or Ctrl+V paste','Drop a gel picture here, or click to choose'],['TIFF (8/16-bit) · PNG · JPG · Drop multiple exposures together','TIFF, PNG or JPG. Several exposures of one gel can be dropped together.'],
 ['Open project / Batch','Continue a project, or do many gels'],['Open a .gelfig project file or select multiple exposures','Open a saved .gelfig file, or use batch mode for several gels.'],['Open batch mode →','Batch mode…']];

// Fixed colors of its style sheet get a dark counterpart: light surfaces and dark text swap their lightness.
function hsl(hex){
  let h=hex.slice(1);if(h.length<5)h=[...h].map(c=>c+c).join('');const [r,g,b]=[0,2,4].map(i=>parseInt(h.slice(i,i+2),16)/255),mx=Math.max(r,g,b),mn=Math.min(r,g,b),d=mx-mn,l=(mx+mn)/2;
  const t=!d?0:mx===r?((g-b)/d+6)%6:mx===g?(b-r)/d+2:(r-g)/d+4;return {h:Math.round(t*60),s:d?d/(1-Math.abs(2*l-1)):0,l,a:h.slice(6)};
}
function dark(prop,hex){
  const c=hsl(hex);if(c.a)return hex;const text=prop==='color'||prop==='fill'||prop==='stroke';
  if(text?c.l>.55:c.l<.6)return hex; // light text on a colored button, and surfaces that are dark already
  const l=text?Math.max(.7,1-c.l):.1+(1-c.l)*.55,s=Math.min(c.s*(!text&&(c.h<70&&c.l>.8||c.l>.94)?.25:1),text?.75:.35);
  return `light-dark(${hex},hsl(${c.h} ${Math.round(s*100)}% ${Math.round(l*100)}%))`;
}
function tone(css){
  return css.replace(/(^|[;{\s])(color|background|background-color|border|border-(?:top|right|bottom|left|color)|fill|stroke)(\s*:\s*)([^;{}]+)/g,(all,a,prop,b,v)=>
    /url\(|gradient/.test(v)?all:a+prop+b+v.replace(/#[0-9a-fA-F]{3,8}\b|\bwhite\b/g,x=>dark(prop,x==='white'?'#ffffff':x)));
}

const STYLE=`
${HIDE}{display:none!important}
:root{--znR:336px;--znT:46px;--znB:44px;
 --brand:var(--zText);--brand-hover:var(--zText);--primary:var(--zAccent);--primary-dk:var(--zAccent);--primary-bg:var(--zAccentSoft);--accent-dk:var(--zAccent);--accent-bg:var(--zAccentSoft);
 --bg:var(--zBg);--surface:var(--zPanel);--panel:var(--zPanel);--line:var(--zLine);--line-2:var(--zLine);--canvas:var(--zStage);--canvas-line:var(--zLine);--text:var(--zText);--muted:var(--zMuted);--faint:var(--zMuted);
 --review:var(--zAccent);--review-bg:var(--zAccentSoft);--review-canvas:var(--zAccent);--ok:light-dark(#1D7A46,#6fcf97);--ok-bg:light-dark(#E6F6EC,#19392a);--warn:light-dark(#B45309,#e9b25a);--warn-bg:light-dark(#FFF4E5,#3a2e1a);--danger:light-dark(#B42318,#ff8a80);--danger-bg:light-dark(#FDECEE,#40211f);
 --accent:var(--zAccent);--font-sans:var(--zFont);--font-serif-en:var(--zFont);--font-serif-zh:var(--zFont);--shadow-sm:none}
html{color-scheme:inherit}
body{font-size:12px;position:relative}
@media (min-width:901px){
 .topbar{position:absolute;left:0;top:0;right:var(--znR);height:var(--znB);z-index:60;background:var(--zPanel);color:var(--zText);border-bottom:1px solid var(--zLine);padding:0 10px}
 .topbar .icon-btn,.topbar .chip,.topbar .cache-status,.topbar .readiness-badge{color:var(--zText);background:var(--zPanel2);border:1px solid var(--zLine);border-radius:6px;box-shadow:none}
 .topbar .icon-btn:hover,.topbar .chip:hover,.topbar .cache-status:hover{background:var(--zHover)}
 .topbar .btn.primary{background:var(--zAccent);color:#fff}
 #app{flex:1;min-height:0;display:grid;grid-template-columns:minmax(0,1fr) var(--znR);grid-template-rows:var(--znT) minmax(0,1fr) auto auto}
 #stage,.welcome-view{grid-column:1;grid-row:1/5;margin-top:var(--znB);min-height:0}
 #panel{grid-column:2;grid-row:2;width:auto!important;min-width:0;border:0;border-left:1px solid var(--zLine)}
 #reviewPanel{grid-column:2;grid-row:3;width:auto!important;max-height:34vh;border:0;border-left:1px solid var(--zLine);border-top:1px solid var(--zLine)}
 #znBy{grid-column:2;grid-row:4;padding:7px 14px;border-left:1px solid var(--zLine);border-top:1px solid var(--zLine);background:var(--zPanel);color:var(--zMuted);font-size:11px;line-height:1.4}
 @media (max-width:1250px){.topbar .readiness-badge,.topbar .divider{display:none!important}.topbar .chip{max-width:130px}.topbar .cache-status{max-width:120px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}}
 body.znNoR #panel,body.znNoR #reviewPanel,body.znNoR #znBy{display:none!important}
}
.toast{background:var(--zPanel2);color:var(--zText);border:1px solid var(--zAccentLine);border-radius:8px}
.welcome-drop{background:var(--zPanel2)!important;border-color:var(--zAccentLine)!important}
body:not(.has-image) :is(#znBy,#imgChip,#btnUndo,#btnRedo,.topbar .divider,.topbar .menu-wrap:has(#btnPNG)){display:none!important}
.welcome-view{padding:24px 20px}
.welcome-shell{width:min(520px,100%);margin:auto;gap:14px}
.welcome-hero{gap:5px;padding:0}
.welcome-hero h1{font-size:15px;font-weight:600;letter-spacing:0;padding:0}
.welcome-hero h1::after{display:none}
.welcome-hero p,.welcome-drop-sub,.welcome-card-tx span{font-size:12px;line-height:1.5}
.welcome-drop{border:1px dashed var(--zAccentLine)!important;border-radius:8px;padding:22px 18px;gap:7px}
.welcome-drop:hover,.welcome-drop.drag,body.dragging .welcome-drop{background:var(--zHover)!important;border-color:var(--zAccent)!important;box-shadow:none}
.welcome-drop-icon{width:30px;height:30px;border-radius:7px;background:var(--zAccentSoft);color:var(--zAccent);box-shadow:none}
.welcome-drop-icon .ic{width:17px;height:17px}
.welcome-drop h2{font-size:13px;font-weight:600;margin:2px 0 0}
.welcome-marker-chip{border-radius:6px;padding:4px 10px;font-size:12px;background:var(--zPanel)}
.welcome-marker-chip strong,.welcome-card-tx strong,.welcome-recent-head h3{font-size:12px;font-weight:600}
.welcome-marker-chip button{font-size:12px}
.welcome-cards{grid-template-columns:1fr;gap:8px}
.welcome-card{align-items:center;padding:10px 12px;gap:10px;border-radius:8px}
.welcome-card:hover{background:var(--zHover);transform:none;box-shadow:none}
.welcome-card-ic{width:28px;height:28px;border-radius:6px}
.welcome-card-ic .ic{width:15px;height:15px}
.welcome-card-tx{flex:1}.welcome-card-tx .welcome-card-sub-btn{display:inline-block;width:auto;border-radius:6px;padding:3px 9px;margin-top:6px;color:var(--zText);background:var(--zPanel2);border:1px solid var(--zLine)}.welcome-card-tx .welcome-card-sub-btn:hover{background:var(--zHover)}.welcome-card-tx strong{margin-bottom:1px}
#znBy a{color:var(--zAccent)}
/* the sizes and headings of the settings panel, so that the steps look like every other tab */
.step-card-head{padding:9px 16px!important}.step-title,.step3-names-head strong,.sec-head,.legend b,.review-head h3,.step-advanced>summary{font-size:11px!important;font-weight:600!important;letter-spacing:.7px;text-transform:uppercase;color:var(--zMuted)!important}.step-card.open .step-title{color:var(--zText)!important}
.step-badge,.sec-n,.review-badge-num{width:17px!important;height:17px!important;font-size:10px;line-height:17px}.step-summary,.h3-note,.review-progress-text{font-size:11.5px!important;letter-spacing:0;text-transform:none;font-weight:400}
.step-card-body{padding:6px 16px 14px!important}.step3-lane-input{height:27px;font-size:12px!important;background:var(--zPanel2)!important}#panel .btn,#reviewPanel .btn{font-size:12px!important;border-radius:6px;background:var(--zPanel2)}#panel .btn.primary,#reviewPanel .btn.primary{background:var(--zAccent)}
.tools{gap:6px}.tool{border-radius:6px!important;padding:7px 5px!important;font-size:12px!important;background:var(--zPanel2)!important}.tool small{color:var(--zMuted)}.review-head{padding:10px 16px 8px!important}.review-list{padding:8px 16px 4px!important}.review-item{border-radius:6px!important;background:var(--zPanel2)}.review-item-title{font-size:12px!important;font-weight:600!important}.review-foot{padding:8px 16px 10px!important}.step-advanced>summary{padding:10px 16px!important}.step3-names-box{border-bottom-style:solid!important}
`;

function inside(){ // runs in the gel page
  try{localStorage.setItem('gelfig.tourDone.v1','1');}catch{} // its tour points at buttons that are hidden here
  document.addEventListener('DOMContentLoaded',()=>{if(window.Onboarding)Onboarding.maybeStart=()=>{};});
  let words={};const BY1='Gel functions:',BY2='2.0.3 by BiosickQiuence and poplarity (MIT License). Please name it when you use the figure.',say=(s,...n)=>{let i=0,k=0;return (words[s]||s).replace(/#|\{\}/g,x=>x==='#'?n[i++]:n[n.length-1]);}; // the viewer sends the translations
  const root=document.documentElement,tell=m=>parent.postMessage({gel:m},'*'),text=e=>e&&(e.isContentEditable||/^(?:input|textarea|select)$/i.test(e.tagName));
  const by=()=>{const p=document.getElementById('app');if(!p)return;document.getElementById('znBy')?.remove();const d=document.createElement('div'),a=document.createElement('a');d.id='znBy';a.href='https://github.com/BiosickQiuence/GelFigure';a.target='_blank';a.rel='noopener noreferrer';a.textContent='GelFigure';d.append(say(BY1)+' ',a,' '+say(BY2));p.append(d);};
  const store=mode=>new Promise((yes,no)=>{const q=indexedDB.open('gelfigure',1);q.onupgradeneeded=()=>q.result.createObjectStore('drafts');q.onerror=()=>no(q.error);q.onsuccess=()=>{const t=q.result.transaction('drafts',mode);yes({db:q.result,t,st:t.objectStore('drafts')});};});
  async function add(list){ // projects made while the gel had a window of its own; nothing newer is replaced
    const {db,t,st}=await store('readwrite');await new Promise((yes,no)=>{t.oncomplete=yes;t.onerror=t.onabort=()=>no(t.error);for(const [k,v] of list){const q=st.getKey(k);q.onsuccess=()=>{if(q.result===undefined)st.put(v,k);};}});db.close();
  }
  // what was set for this figure, without the pixels
  const settings=s=>{try{return JSON.stringify(s,(k,v)=>v&&typeof v==='object'&&(ArrayBuffer.isView(v)||v instanceof ArrayBuffer||v instanceof Node||v instanceof Blob)||typeof v==='string'&&v.length>2000?undefined:v)}catch{return ''}};
  let turn=Promise.resolve(),last='';
  async function open(name,data){
    const sha=[...new Uint8Array(await crypto.subtle.digest('SHA-256',data))].map(b=>b.toString(16).padStart(2,'0')).join('');
    if(App.S&&App.S.file.sha256===sha)return;
    if(App.S&&!await App.saveDraft()&&!confirm('The work on this gel could not be stored. Save a project file first, or press OK to continue without it.'))return tell({kept:App.S.file.name});
    let old=null;try{const {db,t,st}=await store('readonly');old=await new Promise(r=>{const q=st.getAll(IDBKeyRange.bound('project:','project:\uffff'));q.onsuccess=()=>r(q.result.filter(p=>p.sha256===sha).sort((a,b)=>b.savedAt-a.savedAt)[0]);q.onerror=()=>r(null);});db.close();}catch{}
    if(old&&App.restoreHistory)try{if(await App.restoreHistory(old.projectId)!==false){tell({restored:name});return;}}catch{}
    const f=new DataTransfer(),i=document.getElementById('fileInput');f.items.add(new File([data],name));i.files=f.files;i.dispatchEvent(new Event('change',{bubbles:true}));
  }
  addEventListener('message',e=>{
    if(e.source!==parent||!e.data||typeof e.data!=='object')return;const m=e.data;
    if(m.look){for(const k in m.look)root.style.setProperty(k,m.look[k]);root.style.colorScheme=m.dark?'dark':'light';document.body.classList.toggle('znNoR',!!m.noR);dispatchEvent(new Event('resize'));}
    if(m.words&&typeof m.words==='object'){words=m.words;by();}
    if((m.lang==='en'||m.lang==='zh')&&window.I18N&&I18N.lang!==m.lang)I18N.set(m.lang);
    if(m.lang==='en'||m.lang==='zh')for(const [q,zh,en] of [['#step3NamesBox strong','泳道名','Lane names'],['#btnStep3Paste','批量粘贴','Paste']]){const el=document.querySelector(q);if(el)el.textContent=m.lang==='zh'?zh:en;} // these two are written only once by GelFigure
    if(m.old)turn=turn.then(()=>add(m.old)).then(()=>tell({moved:true}),()=>{});
    if(m.open)turn=turn.then(()=>open(m.open.name,m.open.data)).catch(x=>tell({error:x.message}));
    if(m.which)tell({which:m.which,file:App.S?{name:App.S.file.name,sha256:App.S.file.sha256,size:App.S.file.size}:null,state:App.S?settings(App.S):''});
    if(m.cmd==='undo'||m.cmd==='redo')App[m.cmd]();
  });
  addEventListener('keydown',e=>{const mod=e.ctrlKey||e.metaKey,k=e.key.toLowerCase();if(mod&&!e.altKey&&(k==='k'||k==='o')||e.key==='F1'||(e.key==='PageUp'||e.key==='PageDown')&&!text(e.target)){e.preventDefault();e.stopImmediatePropagation();tell({key:e.key,ctrl:e.ctrlKey,meta:e.metaKey,shift:e.shiftKey});}},true);
  addEventListener('pointerdown',()=>tell({down:true}),true);
  const state=()=>{const n=document.body.classList.contains('has-image')?(window.App&&App.S&&App.S.file.name||'gel'):'';if(n!==last){last=n;tell({image:n});}};
  // The ladder is guessed from the band pattern, and a guess can be wrong (a protein gel read as DNA). Until the user has chosen
  // or confirmed it, the check before export says so. ladderLocked is what the page itself sets when a ladder is chosen by hand.
  const LADDER='The ladder in lane # was guessed from the picture: {}. Confirm it or choose the one you loaded; until then the sizes are not reliable.',FIRST='For a protein gel, change the gel type first.',LOADED='This is the ladder I loaded';
  function ladders(){
    const sure=m=>{m.ladderLocked=true;App.commit();},plain=App.preflight;
    App.preflight=function(...a){
      const out=plain.apply(this,a),list=[];(App.S&&App.S.markers||[]).forEach(m=>{const l=Ladders.get(m.ladderId);if(l&&!m.ladderLocked&&!(App.S.lanes[m.lane]||{}).hidden)
        list.push({level:'block',text:say(LADDER,m.lane+1,l.name)+(App.gelKind()==='dna'?' '+say(FIRST):''),fix:{label:say(LOADED),run:()=>sure(m)}});});
      return list.concat(out);
    };
    document.addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('[data-rev-act^="marker-model-"]'),q=b&&/^marker-model-(\d+):0$/.exec(b.dataset.revAct),m=q&&App.S.markers[+q[1]];if(m)setTimeout(()=>sure(m));},true);
  }
  addEventListener('load',()=>{by();if(window.App&&App.preflight&&window.Ladders)ladders();new MutationObserver(state).observe(document.body,{attributes:true,attributeFilter:['class']});if(App.on)App.on(state);state();tell({words:[LADDER,FIRST,LOADED,BY1,BY2]});tell({ready:true});});
}

let page=null;
function build(){
  if(page)return page;let s=fs.readFileSync(FILE,'utf8');
  s=s.replace(/<style([^>]*)>([\s\S]*?)<\/style>/g,(all,a,css)=>'<style'+a+'>'+tone(css)+'</style>');
  for(const [a,b] of WORDS)s=s.split("'"+a+"'").join("'"+b+"'");
  s=s.replace(/<meta http-equiv="Content-Security-Policy"[^>]*>/,'');const at=s.indexOf('</head>');if(at<0)throw Error('The gel page is damaged');
  return page=s.slice(0,at)+'<style>'+STYLE+bands.STYLE+'</style><script>('+inside+')()</script><script>'+bands.SCRIPT+'</script>'+s.slice(at);
}
function serve(request){
  if(request.method!=='GET'||request.url.split(/[?#]/)[0]!==HOME)return new Response('',{status:404});
  return new Response(build(),{headers:{'content-type':'text/html; charset=utf-8','content-security-policy':POLICY,'cache-control':'no-store'}});
}
module.exports={WORDS,FILE,SCHEME,HOME,serve,tone};
