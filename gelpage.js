// The gel tab: GelFigure (gel/GelFigure.html, MIT, file not changed) shown inside the main window.
// It is served from its own address, zn-gel://figure/, so it keeps its own storage and cannot reach the viewer or files.
// While it is served, a style and a small script are added: they give it the look of ZN Viewer, put its steps into the
// settings panel, and pass on the open image. Its optional AI service, which would upload the gel, is hidden and has no network.
const fs=require('fs'),path=require('path');
const FILE=path.join(__dirname,'gel','GelFigure.html'),SCHEME='zn-gel',HOME=SCHEME+'://figure/',URL_=HOME+'?lang=en';
const POLICY="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; connect-src data: blob:; object-src 'none'; base-uri 'none'; form-action 'none'";
const HIDE='.brand,#btnStarTop,#btnCommunity,#btnSettings,#btnLang,#coach,#btnAutoFlowTop,#autoFlowHome,#btnAutoFlow,#btnWelcomeAIStatus,#btnWelcomeSetupFooter,#btnDemo,#exportThanks,#exportThanksMobile,.welcome-auto-badge';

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
body:not(.has-image) #znBy{display:none}
#znBy a{color:var(--zAccent)}
`;

function inside(){ // runs in the gel page
  const root=document.documentElement,tell=m=>parent.postMessage({gel:m},'*'),text=e=>e&&(e.isContentEditable||/^(?:input|textarea|select)$/i.test(e.tagName));
  const by=()=>{const p=document.getElementById('app');if(!p||document.getElementById('znBy'))return;const d=document.createElement('div'),a=document.createElement('a');d.id='znBy';a.href='https://github.com/BiosickQiuence/GelFigure';a.target='_blank';a.rel='noopener noreferrer';a.textContent='GelFigure';d.append('Gel functions: ',a,' 2.0.3 by BiosickQiuence and poplarity (MIT License). Please name it when you use the figure.');p.append(d);};
  const store=mode=>new Promise((yes,no)=>{const q=indexedDB.open('gelfigure',1);q.onupgradeneeded=()=>q.result.createObjectStore('drafts');q.onerror=()=>no(q.error);q.onsuccess=()=>{const t=q.result.transaction('drafts',mode);yes({db:q.result,t,st:t.objectStore('drafts')});};});
  async function add(list){ // projects made while the gel had a window of its own; nothing newer is replaced
    const {db,t,st}=await store('readwrite');await new Promise((yes,no)=>{t.oncomplete=yes;t.onerror=t.onabort=()=>no(t.error);for(const [k,v] of list){const q=st.getKey(k);q.onsuccess=()=>{if(q.result===undefined)st.put(v,k);};}});db.close();
  }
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
    if(m.old)turn=turn.then(()=>add(m.old)).then(()=>tell({moved:true}),()=>{});
    if(m.open)turn=turn.then(()=>open(m.open.name,m.open.data)).catch(x=>tell({error:x.message}));
    if(m.cmd==='undo'||m.cmd==='redo')App[m.cmd]();
  });
  addEventListener('keydown',e=>{const mod=e.ctrlKey||e.metaKey,k=e.key.toLowerCase();if(mod&&!e.altKey&&(k==='k'||k==='o')||e.key==='F1'||(e.key==='PageUp'||e.key==='PageDown')&&!text(e.target)){e.preventDefault();e.stopImmediatePropagation();tell({key:e.key,ctrl:e.ctrlKey,meta:e.metaKey,shift:e.shiftKey});}},true);
  addEventListener('pointerdown',()=>tell({down:true}),true);
  const state=()=>{const n=document.body.classList.contains('has-image')?(window.App&&App.S&&App.S.file.name||'gel'):'';if(n!==last){last=n;tell({image:n});}};
  addEventListener('load',()=>{by();new MutationObserver(state).observe(document.body,{attributes:true,attributeFilter:['class']});if(App.on)App.on(state);state();tell({ready:true});});
}

let page=null;
function build(){
  if(page)return page;let s=fs.readFileSync(FILE,'utf8');
  s=s.replace(/<style([^>]*)>([\s\S]*?)<\/style>/g,(all,a,css)=>'<style'+a+'>'+tone(css)+'</style>');
  s=s.replace(/<meta http-equiv="Content-Security-Policy"[^>]*>/,'');const at=s.indexOf('</head>');if(at<0)throw Error('The gel page is damaged');
  return page=s.slice(0,at)+'<style>'+STYLE+'</style><script>('+inside+')()</script>'+s.slice(at);
}
function serve(request){
  if(request.method!=='GET'||request.url.split(/[?#]/)[0]!==HOME)return new Response('',{status:404});
  return new Response(build(),{headers:{'content-type':'text/html; charset=utf-8','content-security-policy':POLICY,'cache-control':'no-store'}});
}
module.exports={FILE,SCHEME,HOME,serve,tone};
