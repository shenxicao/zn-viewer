// Band intensity (densitometry) for the gel tab. gelpage.js puts it into the page of the gel, where it is a third view beside
// "Figure" and "Raw image". GelFigure itself is not changed.
//
// How a band is measured, as in the gel tools of ImageJ and of imaging systems:
//   1. The profile of a lane is the mean gray value of every pixel row, over the width of the lane.
//   2. A background is taken away from the profile: a straight line from the top to the bottom edge of the band, one straight line
//      under a whole group of bands that touch, or a rolling ball.
//   3. Volume = the sum of what is left between the two edges x the width of the lane in pixels. A row that two bands share counts half for each.
// It uses the stored pixel values of the picture. Contrast, gamma and inversion of the figure play no part.

/* ---- the calculation; nothing here touches the page, so the tests run it by itself ---- */
function core(){
  const med=a=>{const s=Float64Array.from(a).sort(),m=s.length>>1;return s.length?s.length%2?s[m]:(s[m-1]+s[m])/2:0;};
  // Mean signal of every row y0..y1-1 between the columns x0..x1. img.data: 0 to 1, full: the largest value the file can hold.
  // mode 'bright': the value; 'dark': full - value; 'od': log10(full / value), the uncalibrated optical density of ImageJ
  function profile(img,x0,x1,y0,y1,full,mode){
    const p=new Float64Array(y1-y0),n=x1-x0+1,low=.5/full;
    for(let y=y0;y<y1;y++){let s=0;for(let i=y*img.w+x0,e=i+n;i<e;i++){const v=img.data[i];s+=mode==='bright'?v*full:mode==='od'?-Math.log10(Math.max(v,low)):(1-v)*full;}p[y-y0]=s/n;}
    return p;
  }
  function smooth(p,sigma){
    const r=Math.ceil(sigma*3),k=[],n=p.length,q=new Float64Array(n);for(let i=-r;i<=r;i++)k.push(Math.exp(-i*i/2/sigma/sigma));
    for(let i=0;i<n;i++){let s=0,w=0;for(let j=-r;j<=r;j++)if(i+j>=0&&i+j<n){s+=k[j+r]*p[i+j];w+=k[j+r];}q[i]=s/w;}
    return q;
  }
  const slide=(p,r,f)=>p.map((_,i)=>{let v=p[i];for(let j=Math.max(0,i-r),e=Math.min(p.length-1,i+r);j<=e;j++)v=f(v,p[j]);return v;});
  // The rolling ball of Sternberg on one line, with a flat ball: the lowest value within the radius, then the highest of those.
  // The three-row mean before it and the mean over the radius after it keep noise from pulling the background down.
  function ball(p,r){
    const m=p.map((v,i)=>(p[Math.max(0,i-1)]+v+p[Math.min(p.length-1,i+1)])/3),o=slide(slide(m,r,Math.min),r,Math.max),h=Math.max(1,r>>2);
    return o.map((_,i)=>{let s=0,n=0;for(let j=Math.max(0,i-h),e=Math.min(o.length-1,i+h);j<=e;j++){s+=o[j];n++;}return s/n;});
  }
  const at=(p,i)=>{let s=0,n=0;for(let j=i-1;j<=i+1;j++)if(j>=0&&j<p.length){s+=p[j];n++;}return s/n;}; // the height at an edge: mean of three rows
  // the background under one band (rows a..b of the profile)
  function under(p,a,b,bg,whole){
    if(bg==='none')return new Float64Array(b-a+1);if(bg==='ball'||bg==='group')return whole.slice(a,b+1);
    const s=at(p,a),e=at(p,b);return Float64Array.from({length:b-a+1},(_,i)=>b>a?s+(e-s)*i/(b-a):s);
  }
  const cover=(n,bands)=>{const c=new Uint16Array(n);for(const q of bands)for(let i=q.a;i<=q.e;i++)c[i]++;return c;}; // how many bands hold every row
  function volume(p,a,b,width,bg,whole,held){ // held: from cover; a row in two bands counts half for each, so that nothing is counted twice
    const u=under(p,a,b,bg,whole);let raw=0,back=0;for(let i=a;i<=b;i++){const n=held?.[i]||1;raw+=p[i]/n;back+=u[i-a]/n;}
    return {raw:raw*width,back:back*width,volume:(raw-back)*width};
  }
  // Bands that follow each other with less than half a band between them form a group. bands: [{a, e}], in order. Gives [first, last, end] of every group
  function groups(bands){
    const out=[];for(let i=0;i<bands.length;){let j=i,e=bands[i].e;while(j+1<bands.length&&bands[j+1].a-e<=Math.min(bands[j].e-bands[j].a,bands[j+1].e-bands[j+1].a)/2)e=Math.max(e,bands[++j].e);out.push([i,j,e]);i=j+1;}
    return out;
  }
  // One straight line under every group, from its first to its last edge. A band by itself gets the same line as before. If an outer edge lies on
  // signal, that line would run above the valleys and take away more than there is. Then the background goes through the lowest valleys instead (the
  // lower hull of the edges and the valleys), and from the last of them level to the edge on signal. This happens when a valley lies below the line
  // by what `edges` calls a new rise: 4 times the noise, or 3 % of the height of the group. high: receives the band with that edge if
  // the edge is at least a quarter as high as the band, both above the new background: a bell-shaped band cut there has lost about 5 % (a Gaussian: 4.8 %).
  // Below that, the edge can as well lie on a background that is a little higher on this side.
  function together(p,bands,high){
    const o=new Float64Array(p.length),noise=4*spread(p)/Math.sqrt(3);
    for(const [i,j,e] of groups(bands)){
      const a=bands[i].a,pt=k=>[k,at(p,k)],on=(u,v,k)=>v[0]===u[0]?u[1]:u[1]+(v[1]-u[1])*(k-u[0])/(v[0]-u[0]),A=pt(a),E=pt(e);
      let H=[A,E];const top=k=>{let m=bands[k].a;for(let x=m;x<=bands[k].e;x++)if(p[x]>p[m])m=x;return m;};
      if(i<j){
        const V=[];for(let k=i;k<j;k++){let m=-1,d=1/0;for(let x=top(k)+1;x<top(k+1);x++){const v=at(p,x)-on(A,E,x);if(v<d){d=v;m=x;}}if(m>=0)V.push(pt(m));}
        let hi=0;for(let k=a;k<=e;k++)hi=Math.max(hi,at(p,k)-Math.min(A[1],E[1],...V.map(v=>v[1])));
        const rise=Math.max(noise,.03*hi);if(V.some(v=>on(A,E,v[0])-v[1]>rise)){
          H=[];for(const q of [A,...V,E]){while(H.length>1&&on(H.at(-2),q,H.at(-1)[0])<=H.at(-1)[1])H.pop();H.push(q);}
          const I=H.slice(1,-1),low=V.filter(v=>{const n=H.findIndex(q=>q[0]>=v[0]);return v[1]-on(H[n-1],H[n],v[0])<=rise;}),over=q=>q[1]-(low.length>1?on(low[0],low.at(-1),q[0]):I[0][1]),left=over(A)>over(E); // which edge is too high, seen from the valleys that reach the background
          if(left)H[0]=[a,I[0][1]];else H[H.length-1]=[e,I.at(-1)[1]];const b=left?i:j,x=left?a:e,z=H.at(left?0:-1)[1];if(high&&at(p,x)-z>=.25*(at(p,top(b))-z))high.add(b);
        }
      }
      for(let n=1;n<H.length;n++)for(let k=H[n-1][0];k<=H[n][0];k++)o[k]=on(H[n-1],H[n],k);
    }
    return o;
  }
  // The rim of the wells and the border of a gel also look like bands, but they run on between the lanes. A place near the upper or lower end where
  // the strips on both sides of the lane stand out by more than 40 % of what the lane does is not a band. beside: the profiles of the two strips
  function rim(l,beside,y){
    const n=l.p.length;if(!(y<n*.15||y>n*.85))return false;const own=look(l.p).q,r=Math.max(2,Math.round(n*.006)),top=q=>{let m=0;for(let i=Math.max(0,y-r);i<=Math.min(n-1,y+r);i++)m=Math.max(m,q[i]);return m;};
    return beside.length>1&&beside.every(p=>top(look(p).q)>.4*own[y]);
  }
  // The cut edge of a gel often rises and falls, so that it is not at the same height halfway to the next lanes. From a place near the upper or lower
  // end of lane l, this follows what is at least 80 % as strong, up and down too. If it runs on past the middle of both gaps (or to the side of the
  // picture), it is the edge of the gel or of its wells.
  function edgeLine(img,full,mode,l,pitch,y){
    const n=l.p.length;if(!(y<n*.15||y>n*.85))return false;const k=look(l.p),need=k.s[y]-.2*k.q[y],low=.5/full,W=img.w,y0=l.y0||0,near=y<n*.15,u=y0+(near?0:Math.floor(n*.8)),v=y0+(near?Math.ceil(n*.2):n)-1;
    const x0=Math.max(0,Math.round(l.x-pitch*.5)),x1=Math.min(W-1,Math.round(l.x+pitch*.5)),w=x1-x0+1,seen=new Uint8Array(w*(v-u+1)),todo=[];
    const on=(x,r)=>{const i=(r-u)*w+x-x0;if(seen[i])return;seen[i]=1;const d=img.data[r*W+x];if((mode==='bright'?d*full:mode==='od'?-Math.log10(Math.max(d,low)):(1-d)*full)>=need)todo.push(x,r);};
    for(let r=Math.max(u,y+y0-2);r<=Math.min(v,y+y0+2);r++)for(let x=l.x0;x<=l.x1;x++)on(x,r);let left=false,right=false;
    while(todo.length&&!(left&&right)){const r=todo.pop(),x=todo.pop();if(x===x0)left=true;if(x===x1)right=true;for(let b=Math.max(u,r-1);b<=Math.min(v,r+1);b++)for(let a=Math.max(x0,x-1);a<=Math.min(x1,x+1);a++)on(a,b);}
    return left&&right;
  }
  // Bands of one lane that lie side by side: how high the valley between two of them stays, as a part of the smaller peak.
  // The background is the line under the whole group (together), so a slope makes no difference. bands: [{a, e}], in order. Gives for every
  // band the higher of its two valleys, or null without a close neighbor. A line under each band would start or end in such a valley.
  function valleys(p,bands){
    const out=bands.map(()=>null),base=together(p,bands),h=k=>p[k]-base[k],top=q=>{let m=q.a;for(let i=q.a;i<=q.e;i++)if(p[i]>p[m])m=i;return m;};
    for(const [i,j] of groups(bands)){
      for(let k=i;k<j;k++){const u=top(bands[k]),v=top(bands[k+1]);let low=1/0;for(let x=u;x<=v;x++)low=Math.min(low,h(x));const m=Math.min(h(u),h(v)),r=m>0?Math.max(0,low/m):0;for(const z of [k,k+1])out[z]=Math.max(out[z]??0,r);}
    }
    return out;
  }
  const spread=p=>{const d=[];for(let i=1;i<p.length;i++)d.push(Math.abs(p[i]-p[i-1]));return 1.4826*med(d)/Math.SQRT2;}; // noise of one row
  // Peaks of a lane that stand out from the valleys beside them by at least `least`. least 0: only prepare
  function look(p){
    const n=p.length,sg=Math.max(1,n/400),s=smooth(p,sg),b=ball(s,Math.max(8,Math.round(n*.06))),q=s.map((v,i)=>v-b[i]);
    return {s,q,noise:spread(p)/Math.sqrt(2*Math.sqrt(Math.PI)*sg),top:q.reduce((m,v)=>Math.max(m,v),0)};
  }
  function edges(l,i,lo,hi){ // from the peak outward until the band has faded, or to the lowest point before the next band
    const {s,q}=l,stop=Math.max(q[i]*.005,l.noise*1.5),go=(d,end)=>{let j=i,low=i,h=i;while(h!==end&&q[h]>q[i]/2)h+=d;const far=4*Math.max(2,Math.abs(h-i)); // a band does not reach further than four times its half width at half height
      while(j!==end){if(Math.abs(j-i)>=far)return j;j+=d;if(s[j]<s[low])low=j;if(q[j]<=stop)return j;if(s[j]>s[low]+Math.max(l.noise*4,q[i]*.03))return low;}return s[end]<=s[low]?end:low;};
    return [go(-1,lo),go(1,hi)];
  }
  // A second look at one band: the slope of the background around it is taken out, and the ball is made larger than the band.
  // Without this, a sloping background or a broad band pulls the edges in.
  function again(l,i,a,b,lo,hi){
    const n=l.s.length,W=Math.max(6,Math.round((b-a)*1.5)),u=Math.max(0,i-2*W),v=Math.min(n-1,i+2*W),k=ball(l.s,W),t=(k[v]-k[u])/(v-u||1),s=l.s.slice(u,v+1).map((y,j)=>y-t*(j+u-i)),f=ball(s,W);
    const [c,d]=edges({s,q:s.map((y,j)=>y-f[j]),noise:l.noise},i-u,Math.max(0,lo-u),Math.min(v,hi)-u);return [c+u,d+u];
  }
  function peaks(l,least){
    const {q}=l,n=q.length,out=[],e=l.top*1e-6; // e: the flat top of a saturated band is one peak, whatever the rounding
    for(let i=1;i<n-1;i++){
      if(!(q[i]>=least&&q[i]>q[i-1]&&q[i]>=q[i+1]))continue;let a=q[i],b=q[i];
      for(let j=i-1;j>=0&&q[j]<=q[i]+e;j--)a=Math.min(a,q[j]);for(let j=i+1;j<n&&q[j]<=q[i]+e;j++)b=Math.min(b,q[j]);
      if(q[i]-Math.max(a,b)<least)continue;const k=out.at(-1);let v=q[i];if(k!=null)for(let j=k;j<i;j++)v=Math.min(v,q[j]);
      if(k==null||q[i]-v>=least)out.push(i);else out[out.length-1]=(k+i)>>1;
    }
    return out;
  }
  // lanes: [{p, marker}]. share: the weakest band to find, as a part of the strongest one in the sample lanes
  function find(lanes,share){
    const L=lanes.map(l=>({...look(l.p),marker:l.marker})),some=L.filter(l=>!l.marker),top=Math.max(...(some.length?some:L).map(l=>l.top),0);
    return L.map(l=>{
      const t=peaks(l,Math.max(share*(l.marker?l.top:top),l.noise*5)),n=l.q.length;
      return t.filter(i=>i>n*.008&&i<n*.992).map(i=>{const k=t.indexOf(i),low=(a,b)=>{let m=a;for(let j=a;j<=b;j++)if(l.s[j]<l.s[m])m=j;return m;};
        const lo=k?low(t[k-1],i):0,hi=k<t.length-1?low(i,t[k+1]):n-1,[a,b]=again(l,i,...edges(l,i,lo,hi),lo,hi);return {y:i,a,b};}).filter(b=>b.b-b.a>=2);
    });
  }
  const width=got=>med(got.flat().map(b=>b.b-b.a))||8,level=h=>Math.max(3,h*.75),lanesAt=(got,k,y,tol)=>got.reduce((n,g,j)=>n+(j!==k&&Math.abs(j-k)<=3&&g.some(b=>Math.abs(b.y-y)<=tol)?1:0),0); // in how many lanes nearby something lies at this height
  // Leaves out what `rim` recognizes. A line across the gel, such as the front, is stronger inside some lanes and is taken for a band there. So a band
  // also goes if the rim was found at its height in two or more lanes nearby, and in at least as many as have a band there. beside(k): the strips of lane k.
  // follow(k, y): is this the edge of the gel (edgeLine)? A band that the end of the picture cuts off is left out too: it cannot be measured
  function clean(lanes,got,beside,follow){
    const S=[],out=got.map(()=>[]),left=got.map((g,k)=>g.filter(q=>{if(q.a<=0||q.b>=lanes[k].p.length-1)return false;const no=rim(lanes[k],S[k]??=beside(k),q.y)||!!follow?.(k,q.y);if(no)out[k].push(q);return !no;})),tol=level(width(left));
    return left.map((g,k)=>g.filter(q=>{const no=lanesAt(out,k,q.y,tol);return no<2||no<lanesAt(left,k,q.y,tol);}));
  }
  // Weak bands that lie at the height of a band in a lane nearby. A lane with one very strong band sets the limit of `find` high, and its weak bands
  // stay below it. A second look with a lower limit takes a peak only if a) two of the lanes at most three places away have a band at this height (one, if there are three lanes or fewer), b) it stands
  // out from the noise and from the unevenness of its own lane, and c) it runs across the whole lane: the left, the middle and the right third all
  // show it, and the middle not less than half of the sides (light from a neighbor falls off from the side). parts: the profiles of the three thirds.
  function faint(lanes,got,share,parts){
    const L=lanes.map(l=>look(l.p)),h=width(got),tol=level(h),seen=got.map((g,j)=>lanes[j].marker?[]:g),need=lanes.filter(q=>!q.marker).length>3?2:1;
    return lanes.map((lane,k)=>{
      if(lane.marker)return [];const l=L[k],n=l.q.length,mine=got[k],rest=[],off=new Uint8Array(n);for(const b of mine)for(let i=b.a;i<=b.b;i++)off[i]=1;for(let i=0;i<n;i++)if(!off[i])rest.push(l.q[i]);
      const mid=med(rest),grain=1.4826*med(rest.map(v=>Math.abs(v-mid))),least=Math.max(share*.1*l.top,l.noise*5,grain*3);
      const T=peaks(l,least).filter(i=>!off[i]&&i>n*.008&&i<n*.992&&lanesAt(seen,k,i,tol)>=need),Q=T.length?parts(k).map(p=>look(p).q):[],r=Math.max(2,Math.round(h/4)),out=[];
      for(const i of T){
        const t=Q.map(q=>{let m=0;for(let j=Math.max(0,i-r);j<=Math.min(n-1,i+r);j++)m=Math.max(m,q[j]);return m;});if(Math.min(...t)<.35*l.q[i]||t[1]<.5*Math.max(t[0],t[2]))continue;
        const low=(a,b)=>{let m=a;for(let j=a;j<=b;j++)if(l.s[j]<l.s[m])m=j;return m;},up=[...mine.map(b=>b.y),...T].filter(y=>y<i),dn=[...mine.map(b=>b.y),...T].filter(y=>y>i),lo=up.length?low(Math.max(...up),i):0,hi=dn.length?low(i,Math.min(...dn)):n-1;
        const [a,b]=again(l,i,...edges(l,i,lo,hi),lo,hi);if(b-a>=2)out.push({y:i,a,b,faint:true});
      }
      return out;
    });
  }
  function one(p,i,near){ // the band at a place that was clicked
    const l=look(p),n=p.length;let k=i;for(let j=Math.max(0,i-near);j<=Math.min(n-1,i+near);j++)if(l.q[j]>l.q[k])k=j;
    if(l.q[k]<l.noise*3)return null;const [a,b]=again(l,k,...edges(l,k,0,n-1),0,n-1);return b-a>=2?{y:k,a,b}:null;
  }
  // Bands of different lanes that lie at the same height get the same row. bands: [{lane, y, h}], lanes from left to right.
  function rows(bands){
    const h=med(bands.map(b=>b.h))||4,tol=Math.max(3,h*.75),R=[];
    for(const lane of [...new Set(bands.map(b=>b.lane))].sort((a,b)=>a-b)){
      const mine=bands.filter(b=>b.lane===lane),pairs=[];mine.forEach(b=>R.forEach(r=>{const d=Math.abs(b.y-r.y);if(d<=tol)pairs.push([d,b,r]);}));
      const used=new Set();pairs.sort((a,b)=>a[0]-b[0]).forEach(([,b,r])=>{if(b.r==null&&!used.has(r)){b.r=r.id;used.add(r);r.y=b.y;}});
      mine.forEach(b=>{if(b.r==null){b.r=R.length+1;R.push({id:b.r,y:b.y});}});
    }
    return bands;
  }
  // The lanes, from the columns that hold bands. d: values 0 to 1, W wide, H high. Gives [{x, w}], the middle and the width in pixels.
  // Bands are what stands out along the lane (vertical top-hat) and does not run across the whole gel (horizontal top-hat).
  function columns(d,W,H,bright){
    const f=Math.max(1,Math.round(W/700)),g=Math.max(1,Math.round(H/600)),w=W/f|0,h=H/g|0,s=new Float32Array(w*h),t=new Float32Array(w*h);if(w<20||h<20)return [];
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){let v=0;for(let j=0;j<g;j++)for(let i=0;i<f;i++)v+=d[(y*g+j)*W+x*f+i];s[y*w+x]=(bright?v:f*g-v)/(f*g);}
    const run=(a,r,up)=>{const n=a.length,o=new Float32Array(n),q=[];let e=0;for(let i=0;i<n+r;i++){if(i<n){while(q.length>e&&(up?a[q.at(-1)]<=a[i]:a[q.at(-1)]>=a[i]))q.pop();q.push(i);}if(q[e]<i-2*r)e++;if(i>=r)o[i-r]=a[q[e]];}return o;},open=(a,r)=>run(run(a,r,false),r,true);
    const rv=Math.max(4,Math.round(h*.03)),rh=Math.round(w*.12),col=new Float32Array(h);
    for(let x=0;x<w;x++){for(let y=0;y<h;y++)col[y]=s[y*w+x];const o=open(col,rv);for(let y=0;y<h;y++)t[y*w+x]=col[y]-o[y];}
    for(let y=0;y<h;y++){const r=t.subarray(y*w,y*w+w),o=open(r,rh);for(let x=0;x<w;x++)r[x]-=o[x];}
    // noise is left out, and strong bands are cut to a common height, so that weak lanes count too
    const v=Float32Array.from(t).sort(),at=q=>v[Math.min(v.length-1,v.length*q|0)],noise=at(.5)+4*(at(.75)-at(.5)),cap=Math.max(noise*3,at(.985)*.5),c=new Float64Array(w);
    for(let y=0;y<h;y++){const r=open(t.subarray(y*w,y*w+w),Math.max(1,Math.round(w*.006)));for(let x=0;x<w;x++)if(r[x]>noise)c[x]+=Math.min(r[x],cap);} // thin specks go: a band is wider
    const soft=a=>{const r=Math.max(1,Math.round(w*.002));return a.map((_,i)=>{let s=0,n=0;for(let j=Math.max(0,i-r);j<=Math.min(w-1,i+r);j++){s+=a[j];n++;}return s/n;});},z=soft(soft(c)).map(Math.sqrt),top=[...z].sort((a,b)=>a-b)[w*.95|0];if(!(top>0))return [];
    const E=[];let up=true,hi=0,lo=0; // peaks and the valleys between them
    for(let i=0;i<=w;i++){const q=i<w?z[i]:-1;if(up){if(q>z[hi])hi=i;if(q<z[hi]*.82-.04*top){if(z[hi]>.25*top)E.push([lo,hi]);up=false;lo=Math.min(i,w-1);}}else{if(q>=0&&q<z[lo])lo=i;if(q>z[lo]+Math.max(.06*top,.18*z[lo])){up=true;hi=i;}}}
    let L=E.map(([a,i],k)=>{const e=E[k+1]?E[k+1][0]:w-1,m=.6*Math.min(z[i],.9*top);let l=i,r=i;while(l>a&&z[l-1]>m)l--;while(r<e&&z[r+1]>m)r++;return [l,r+1];});
    const mid=(a,q)=>a.map(l=>l[1]-l[0]).sort((x,y)=>x-y)[Math.floor(a.length*q)];L=L.filter(l=>l[1]-l[0]>.35*mid(L,.5));const u=mid(L,.3);
    // lanes that touch each other make one wide peak: it is divided at its lowest places
    const R=L.flatMap(([a,b])=>{const n=Math.max(1,Math.round((b-a)/u)),cut=[a];for(let k=1;k<n;k++){const m=Math.round(a+(b-a)*k/n);let best=m;for(let i=Math.round(m-u/4);i<=m+u/4;i++)if(z[i]<z[best])best=i;cut.push(best);}cut.push(b);return cut.slice(1).map((e,k)=>({x:(e+cut[k])/2*f,w:(e-cut[k])*f}));});
    // an empty lane: where the lanes stand at even distances, a gap of two, three or four distances holds one, two or three more. Without them the lanes behind would get wrong numbers
    const D=R.slice(1).map((l,i)=>l.x-R[i].x),m=med(D);if(R.length<4||D.filter(v=>Math.abs(v-m)<.1*m).length<.6*D.length)return R;
    return R.flatMap((l,i)=>{const n=i?Math.round(D[i-1]/m):1,even=n>1&&n<5&&Math.abs(D[i-1]-n*m)<.15*m;return [...(even?Array.from({length:n-1},(_,k)=>({x:R[i-1].x+D[i-1]*(k+1)/n,w:med(R.map(q=>q.w))})):[]),l];});
  }
  return {columns,med,profile,ball,under,together,rim,edgeLine,cover,volume,valleys,find,faint,clean,one,rows};
}

/* ---- the words. The viewer sends their translations (lang/); # is a number ---- */
const WORDS={
  tab:'Measure bands',title:'Band intensity',lead:'Measures how strong every band is, from the stored pixel values. The figure is not changed.',
  tipBox:'Click a band to select it. Drag its upper or lower edge to change it, or its middle to move it. Double-click an empty place to add a band.',
  find:'Find bands again',weak:'Weak bands',fewer:'fewer',more:'more',keep:'Bands you changed or added stay as they are.',
  bg:'Background',line:'Straight line under each band',group:'One straight line under touching bands',ball:'Rolling ball',none:'None (not advised)',radius:'Radius: # pixels',
  width:'Lane width: #% of the lane spacing',signal:'Signal of dark bands',inv:'Gray value',od:'Optical density',
  compare:'Compare',ref:'Reference lane (= 1)',ctl:'Loading control',noctl:'None',row:'Band row',marker:'Measure the marker lane too',area:'Only the area of the figure',
  sel:'Selected band',nosel:'No band is selected.',lane:'Lane',newrow:'New row',fill:'Same band in every lane',fillTip:'Adds the band at this height to the lanes where none was found, so that a weak or missing band gets a number too.',del:'Delete band',
  csv:'Save table (CSV)',png:'Save picture (PNG)',copy:'Copy table',copied:'The table was copied.',look:'Brightness, on the screen only',
  lanes:'Change the lanes',size:'Size',volume:'Band volume',share:'% of lane',rel:'Relative',sat:'Saturated',note:'Note',
  profile:'Profile of lane #',nobands:'No bands were found. Move the slider to “more”, or double-click a band.',nolanes:'No lanes were found. Add them under “Raw image (lanes / crop)” first.',
  wSat:'# measured bands contain saturated pixels. They are stronger than the number says, so do not compare them. Use a shorter exposure.',
  wSat1:'One measured band contains saturated pixels. It is stronger than the number says, so do not compare it. Use a shorter exposure.',
  wJpg:'This is a JPEG. It changes gray values, and cameras often do too. Use the original TIFF of the imaging system for numbers.',
  w8:'This picture has 8 bits, only 256 gray levels. Weak bands are measured roughly. Use the original 16-bit TIFF if you have it.',
  wCol:'This is a color picture. The gray value is calculated from red, green and blue.',
  wTurn:'The picture was turned or straightened after the bands were measured, so they were found again.',
  wRef:'No usable band to compare with',wSize:'To see sizes here, confirm the ladder in the step “Marker” of the figure.',
  wLanes:'The figure has # lanes, but the bands look like # lanes. Wrong lanes give wrong numbers.',wOff:'Some lanes of the figure do not lie on the bands. Wrong lanes give wrong numbers.',useLanes:'Use the # lanes of the bands',keepLanes:'Keep the lanes of the figure',
  wNear:'# bands lie so close to a neighbor that the valley between them is still above the background. The line under each band starts or ends in that valley, so it takes away part of the band and the number is too low. Use one line under the bands that touch, or compare with the rolling ball: the edges of the bands stay, and you see whether shares and order change.',useGroup:'One line under touching bands',wAuto:'The lanes were set from the bands: # instead of the # that were guessed for the figure. Look whether every lane is there.',backLanes:'Back to the # lanes of the figure',useBall:'Measure with the rolling ball',near:'Close to a neighbor, reads low',
  wHigh:'Bands with an outer edge on signal: #. The edge is much higher than the valley on the other side of the band, so part of the band or a neighbor probably lies outside. The number can be too low, and the shares of this lane may be off. Look at the profile: drag the edge to where it is flat, or add the missing band. If it is flat there already, leave it.',high:'Edge on signal',under:'No signal above the background',
  tipNear:'Two bands touch? Look at the valley between them in the profile. If it is still above the background, use one line under both, or the rolling ball.',
  how:'How it is calculated',
  how1:'Profile: the mean of every pixel row, over the width of the lane. Volume: the sum of the profile minus the background, between the two edges of the band, times the lane width in pixels. A row that two bands share counts half for each.',
  how2:'Straight line: from the profile at the upper edge to the profile at the lower edge, as with the line tool in ImageJ. One line under touching bands: from the first to the last edge of the group, and each band keeps the rows between its own edges. If that line would run above a valley, it goes through the lowest valleys instead, and level to the edge that lies on signal. Rolling ball: the background follows the profile but cannot enter peaks narrower than the ball. The ball must be larger than the widest band. On a sloping background the line is more exact; where bands overlap, the ball is.',
  how3:'Relative: volume divided by the volume of the same row in the reference lane. With a loading control, each volume is first divided by the control band of its own lane.',
  how4:'Numbers from different gels or exposures cannot be compared directly. Check with a dilution series that your signal is in the linear range.',
  how5:'A band is found where the profile stands out from the valleys beside it. Close to the upper and lower end, what runs on between the lanes is left out: it is the rim of the wells, the front or the border of the gel. A much weaker band is taken too if lanes nearby have a band at the same height and it runs across the whole lane. Finding is only a help: check the edges of every band.'
};

const STYLE=`
#znB{display:none;position:absolute;left:0;right:0;bottom:0;z-index:12;background:var(--canvas);color:var(--zText);grid-template-rows:minmax(0,1fr) auto minmax(110px,36%)}
#stage{position:relative}
body.znBands.has-image #znB{display:grid}
body.znBands #stageFigControls{visibility:hidden}body.znBands :is(#figCol,#rawCol){visibility:hidden}
body.znBands #panel>:not(#znBP),body.znBands #reviewPanel{display:none!important}
body.znBands #panel{grid-row:2/4}
#znBP{display:none;padding:12px 14px 16px;color:var(--zText)}
body.znBands.has-image #znBP{display:block}
#znBP h3{font-size:13px;margin:0 0 4px}#znBP h4{font-size:12px;margin:14px 0 6px;padding-top:10px;border-top:1px solid var(--zLine)}
#znBP select+p,#znBP .r+p{margin-top:8px}#znBP p{margin:0 0 8px;color:var(--zMuted);line-height:1.5}#znBP .w{color:var(--warn);background:var(--warn-bg);border-radius:6px;padding:7px 9px;margin:6px 0}
#znBP label{display:block;margin:8px 0 3px;color:var(--zMuted)}#znBP label.c{display:flex;gap:7px;align-items:center;color:var(--zText)}#znBP label.c input{margin:0}
#znBP select,#znBP input[type=range]{width:100%}#znBP select{background-color:var(--zPanel2);color:var(--zText);border-color:var(--zLine)}
#znBP input[type=range]{background:var(--zLine)}
#znBP .ends{display:flex;justify-content:space-between;color:var(--zMuted);font-size:11px;margin-top:3px}
#znBP .r{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px}
#znBP button,#znB button{font-size:12px;border-radius:6px;padding:5px 10px;border:1px solid var(--zLine);background:var(--zPanel2);color:var(--zText);cursor:pointer}
#znBP button:hover{background:var(--zHover)}#znBP button.p{background:var(--zAccent);border-color:var(--zAccent);color:#fff}#znBP button:disabled{opacity:.45;cursor:default}
#znBP summary{cursor:pointer;color:var(--zMuted)}#znBP details{margin-top:14px;border-top:1px solid var(--zLine);padding-top:10px}
#znBG{position:relative;min-height:0;min-width:0;overflow:hidden}#znBG canvas{position:absolute;left:0;top:0;width:100%;height:100%;outline:none}
#znBS{display:flex;gap:6px;justify-content:flex-end;padding:7px 10px;border-top:1px solid var(--zLine);background:var(--zPanel)}#znBS .p{background:var(--zAccent);border-color:var(--zAccent);color:#fff}#znBS button:disabled{opacity:.45;cursor:default}
#znBT{overflow:auto;border-top:1px solid var(--zLine);background:var(--zPanel)}
#znBT table{border-collapse:collapse;width:100%;font-size:12px;font-variant-numeric:tabular-nums}
#znBT th{position:sticky;top:0;background:var(--zPanel2);text-align:right;font-weight:600;padding:6px 10px;white-space:nowrap;color:var(--zMuted)}
#znBT td{text-align:right;padding:4px 10px;border-top:1px solid var(--zLine);white-space:nowrap}
#znBT :is(th,td):first-child{text-align:left}#znBT td:first-child{max-width:170px;overflow:hidden;text-overflow:ellipsis}#znBT :is(th,td):last-child{text-align:left}
#znBT tr[data-i]{cursor:pointer}#znBT tr[data-i]:hover{background:var(--zHover)}#znBT tr.on{background:var(--zAccentSoft)}#znBT td.s{color:var(--warn)}
#znBT .e{padding:18px;color:var(--zMuted)}
`;

/* ---- the page; runs inside the page of the gel ---- */
function page(C,W){
  const $=(t,c,x)=>{const e=document.createElement(t);if(c)e.className=c;if(x!=null)e.textContent=x;return e;},tell=m=>parent.postMessage({gel:m},'*');
  let words={},on=false,sel=-1,drag=null,lum=1,R=null,said='',view=null,shot=null,A,E,box,cv,tab,pan;
  const w=(k,...n)=>{let i=0;return (words[W[k]]||W[k]).replace(/#/g,()=>n[i++]??'#');},eng=(k,...n)=>{let i=0;return W[k].replace(/#/g,()=>n[i++]);};
  const start=()=>({v:1,key:key(),share:.05,bg:'line',radius:0,width:50,sig:'inv',ref:-1,ctl:0,marker:false,area:false,bands:[]}),key=()=>JSON.stringify([A.S.rotation,A.S.orient,A.S.perspective||null]);
  const B=()=>A.S.znBands,NEAR=.1; // a valley of 10 % of the smaller peak: from there on the line takes about 10 % or more from the smaller band (tests/bands_test.js)

  /* what the file holds */
  function full(){ // the largest value a pixel of this file can have; some systems store 12 or 14 bits in 16 and say so
    const f=A.S.file,b=f.bits,d=A.rawSrc.data;if(full.d===d)return full.v;let v=b<=16?2**b-1:1;
    if(b>8&&b<=16&&!A.rawRGB)for(const c of [v,4095,16383,1023]){let ok=true;for(let i=0,n=Math.max(1,d.length/4000|0);i<d.length&&ok;i+=n){const x=d[i]*c;ok=Math.abs(x-Math.round(x))<.02;}if(ok){v=c;break;}}
    let top=0,low=1;for(let i=0;i<d.length;i++){if(d[i]>top)top=d[i];if(d[i]<low)low=d[i];}
    const many=t=>{let n=0;for(let i=0;i<d.length;i++)if(d[i]===t)n++;return b>8&&n>=30;}; // clipped below the largest value: many pixels with exactly the same highest value
    full.d=d;full.v=v;full.hi=many(top)?Math.min(.995,top*.998):.995;full.lo=many(low)&&low<.1?Math.max(.005,low*1.002):.005;return v;
  }
  const mode=()=>A.S.bright?'bright':B().sig==='od'?'od':'dark';

  // The whole picture is measured, because the area of the figure is often cut close to one band and leaves out the loading control.
  function area(){const c=A.S.crop,r=A.ensureRot();if(!B().area)return {x:0,y:0,w:r.w,h:r.h};const x=Math.max(0,Math.round(c.x)),y=Math.max(0,Math.round(c.y));return {x,y,w:Math.max(4,Math.min(r.w,Math.round(c.x+c.w))-x),h:Math.max(4,Math.min(r.h,Math.round(c.y+c.h))-y)};}
  // A marker lane is left out if its ladder was confirmed, or if it has the many bands of a ladder: on a blot the guess of a marker is often wrong.
  const markers=()=>{const S=A.S;return new Set(S.markers.filter(m=>m.ladderLocked||C.find([{p:C.profile(A.ensureRot(),...cols(S.lanes[m.lane]),0,A.rot.h,full(),mode())}],.05)[0].length>4).map(m=>m.lane));};
  const cols=l=>{const half=Math.max(1,(A.S.lanePitch||A.S.laneHalfW/.3)*B().width/200);return [Math.max(0,Math.min(A.rot.w-2,Math.round(l.x-half))),Math.max(1,Math.min(A.rot.w-1,Math.round(l.x+half)))];};
  /* lanes, profiles and results, all from the state */
  function other(){ // the lanes that the bands show, if they are not the lanes of the figure
    const S=A.S,rot=A.ensureRot(),k=S.file.sha256+key();if(other.k!==k){other.k=k;other.v=C.columns(rot.data,rot.w,rot.h,S.bright);}
    const N=other.v,L=S.lanes.filter(l=>!l.hidden),near=(x,a,d)=>a.some(l=>Math.abs(l.x-x)<d);if(B().keepLanes||N.length<2)return null;
    const p=C.med(N.slice(1).map((l,i)=>l.x-N[i].x));return N.length===L.length&&N.every(l=>near(l.x,L,p*.4))?null:{N,n:L.length,p};
  }
  // A marker that somebody chose, confirmed or corrected. The others, and the name M that they got, are a guess of the figure for lanes that were guessed too.
  const firm=m=>m.ladderLocked||m.userAssigned||m.bandMode==='fixed'||m.bands?.some(b=>b.manual),guessedM=i=>A.S.lanes[i].name==='M'&&A.S.markers.some(m=>m.lane===i&&!firm(m));
  function useLanes({N,p}){ // names, chosen markers and conditions stay with the nearest lane; a guessed marker does not move to another lane, where it would hide a sample
    const S=A.S;S.lanes.forEach((l,i)=>{if(guessedM(i))l.name='';});S.markers=S.markers.filter(firm);
    const old=S.lanes,from=N.map(n=>{let k=-1,d=p*.5;old.forEach((l,i)=>{const e=Math.abs(l.x-n.x);if(e<d&&(k<0||!old[k].name||l.name)){d=e;k=i;}});return k;}),to=new Map();old.forEach((l,i)=>{let k=0;N.forEach((n,j)=>{if(Math.abs(n.x-l.x)<Math.abs(N[k].x-l.x))k=j;});to.set(i,k);});
    S.lanes=N.map((n,i)=>({name:'',...(from[i]>=0?old[from[i]]:{}),hidden:false,x:n.x}));S.markers=S.markers.map(m=>({...m,lane:to.get(m.lane)})).filter((m,i,a)=>a.findIndex(o=>o.lane===m.lane)===i);
    S.conditions.forEach(c=>{const v=c.values;c.values=from.map(k=>k>=0?v[k]||'':'');});S.groups=S.groups.map(g=>({...g,from:to.get(g.from),to:to.get(g.to)}));S.lanePitch=p;S.laneHalfW=Math.max(1,p*.3);S.laneLinked=false;A.selLane=-1;A.fixIndices();
    const b=B();b.bands=[];b.ref=-1;b.ctl=0;find();save();
  }
  function lanes(){
    const S=A.S,rot=A.ensureRot(),b=B(),mk=markers(),c=area(),y0=c.y,y1=c.y+c.h,F=full();
    return (b.area?A.figureLanes():S.lanes.map((l,i)=>i).filter(i=>!S.lanes[i].hidden)).map(i=>{const l=S.lanes[i],[x0,x1]=cols(l);
      return {i,x:l.x,x0,x1,y0,y1,name:(l.name||'').replace(/\*/g,'').trim(),marker:mk.has(i),p:C.profile(rot,x0,x1,y0,y1,F,mode())};});
  }
  const laneOf=(L,b)=>{let k=-1,d=(A.S.lanePitch||A.S.laneHalfW/.3)*.5;L.forEach((l,i)=>{const e=Math.abs(l.x-b.x);if(e<d){d=e;k=i;}});return k;};
  const radius=()=>B().radius||Math.max(10,Math.round(C.med(B().bands.map(b=>b.y1-b.y0))*1.5)||30);
  function calc(){
    const b=B(),rot=A.ensureRot(),L=lanes(),bright=A.S.bright;full();const r=radius();if(b.bg==='ball')L.forEach(l=>{l.ball=C.ball(l.p,r);});
    const all=b.bands.map((q,i)=>{
      const k=laneOf(L,q),l=L[k];if(!l||l.marker&&!b.marker)return null;const a=Math.max(0,q.y0-l.y0),e=Math.min(l.p.length-1,q.y1-l.y0);if(e-a<1)return null;
      let sat=0;for(let y=a+l.y0;y<=e+l.y0;y++)for(let x=l.x0;x<=l.x1;x++){const z=rot.data[y*rot.w+x];if(bright?z>=full.hi:z<=full.lo)sat++;}
      const s=sure()?A.estimateInfo((q.y0+q.y1)/2):null;return {i,k,lane:l,r:q.r,a,e,y:(q.y0+q.y1)/2,sat,hand:!!q.m,size:s};
    }).filter(Boolean);
    L.forEach((l,k)=>{const mine=all.filter(q=>q.k===k),held=C.cover(l.p.length,mine);const own=[...mine].sort((x,y)=>x.a-y.a),high=new Set(),t=C.together(l.p,own,high);if(b.bg==='group')l.ball=t;own.forEach((q,i)=>{q.high=high.has(i)&&(b.bg==='line'||b.bg==='group');});for(const q of mine)Object.assign(q,C.volume(l.p,q.a,q.e,l.x1-l.x0+1,b.bg,l.ball,held));});
    const ids=[...new Set(all.map(q=>q.r))].map(id=>({id,y:C.med(all.filter(q=>q.r===id).map(q=>q.y))})).sort((x,y)=>x.y-y.y),no=new Map(ids.map((r,i)=>[r.id,i+1]));
    const inLane=(k,id)=>all.find(q=>q.k===k&&q.r===id),good=q=>q&&!q.sat&&q.volume>0;let ref=L.findIndex(l=>l.i===b.ref&&(!l.marker||b.marker));if(ref<0)ref=L.findIndex((l,k)=>!l.marker&&all.some(q=>q.k===k&&good(q)));
    for(const q of all){
      q.no=no.get(q.r);const sum=all.filter(o=>o.k===q.k).reduce((s,o)=>s+Math.max(0,o.volume),0);q.share=sum>0?100*q.volume/sum:null;
      const div=o=>{if(!o)return null;if(!b.ctl)return o.volume;const c=inLane(o.k,b.ctl);return good(c)?o.volume/c.volume:null;},r0=inLane(ref,q.r);
      q.norm=b.ctl?div(q):null;const d=good(r0)?div(r0):null,m=div(q);q.rel=d>0&&m!=null&&!q.sat?m/d:null;
    }
    all.sort((x,y)=>x.k-y.k||x.y-y.y);
    L.forEach((l,k)=>{const mine=all.filter(q=>q.k===k).sort((x,y)=>x.a-y.a);C.valleys(l.p,mine).forEach((v,i)=>{mine[i].valley=v;mine[i].near=b.bg==='line'&&v>=NEAR;});});
    return R={L,all,rows:ids,no,ref,r};
  }
  function strips(l){ // the picture halfway to the lanes on both sides
    const rot=A.ensureRot(),d=A.S.lanePitch||A.S.laneHalfW/.3,h=Math.max(1,d*.06),F=full();return [-.5,.5].map(k=>l.x+k*d).filter(x=>x-h>=0&&x+h<rot.w-1).map(x=>C.profile(rot,Math.round(x-h),Math.round(x+h),l.y0,l.y1,F,mode()));
  }
  function thirds(l){const rot=A.ensureRot(),F=full(),w=(l.x1-l.x0+1)/3;return [0,1,2].map(k=>{const a=Math.round(l.x0+k*w);return C.profile(rot,a,Math.max(a,Math.round(l.x0+(k+1)*w-1)),l.y0,l.y1,F,mode());});} // the left, middle and right part of a lane
  function find(hands){
    const b=B(),L=lanes(),side=k=>strips(L[k]),pitch=A.S.lanePitch||A.S.laneHalfW/.3,edge=(k,y)=>C.edgeLine(A.ensureRot(),full(),mode(),L[k],pitch,y),strong=C.clean(L,C.find(L,b.share),side,edge),weak=C.faint(L,strong,b.share,k=>thirds(L[k])),got=C.clean(L,strong.map((g,k)=>[...g,...weak[k]].sort((x,y)=>x.y-y.y)),side,edge),keep=(hands||[]),out=keep.map(q=>({...q}));
    got.forEach((g,k)=>g.forEach(q=>{const y0=q.a+L[k].y0,y1=q.b+L[k].y0;if(!keep.some(h=>laneOf(L,h)===k&&h.y0<y1&&h.y1>y0&&Math.min(h.y1,y1)-Math.max(h.y0,y0)>.4*Math.min(h.y1-h.y0,y1-y0)))out.push({x:L[k].x,y0,y1,c:q.y+L[k].y0});}));
    const list=out.map(q=>({q,lane:laneOf(L,q),y:q.c??(q.y0+q.y1)/2,h:q.y1-q.y0})).filter(q=>q.lane>=0),ctl=B().ctl,old=ctl?R?.rows.find(r=>r.id===ctl)?.y:null; // no loading control stays none
    C.rows(list.map(o=>o));list.forEach(o=>{o.q.r=o.r;delete o.q.c;});b.bands=list.map(o=>o.q);b.key=key();
    if(old!=null){const t=list.map(o=>[Math.abs(o.y-old),o.r]).sort((x,y)=>x[0]-y[0])[0];b.ctl=t&&t[0]<=20?t[1]:0;}sel=-1;
  }
  function ready(){ // the state of this picture; bands are found when the view is opened for the first time
    if(!B()){said='';const S=A.S;S.znBands=start();const o=S.lanes.some((l,i)=>(l.name||'').trim()&&!guessedM(i))||S.markers.some(firm)||S.conditions.length||S.groups.length?null:other(); // nothing was typed for these lanes yet
      if(o){const old=JSON.stringify({lanes:S.lanes,markers:S.markers,lanePitch:S.lanePitch,laneHalfW:S.laneHalfW,laneLinked:S.laneLinked});useLanes(o);B().guess=old;B().auto=[o.N.length,o.n];}else find();A.commit();}else if(B().key!==key()){A.S.znBands={...B(),bands:[],ctl:0};find();said='wTurn';A.commit();}
  }
  const save=()=>{said='';A.commit();};

  /* the picture and the profile */
  const PW=()=>Math.min(300,Math.max(150,box.clientWidth*.3)),TOP=26,PAD=10;
  function place(){const c=area(),W0=box.clientWidth-PW()-PAD*3-34,H0=box.clientHeight-TOP-PAD*2,sx=W0/c.w,sy=H0/c.h,s=Math.min(sx,sy);
    // a flat gel is stretched in height, so that thin bands can be taken hold of; the numbers do not depend on it
    const ky=Math.min(sy,s*2.5),kx=s;return view={kx,ky,x:PAD+Math.max(0,(W0-c.w*kx)/2),y:TOP+PAD,c,px:box.clientWidth-PW()-PAD,pw:PW()};}
  const X=x=>view.x+(x-view.c.x)*view.kx,Y=y=>view.y+(y-view.c.y)*view.ky,Yi=v=>(v-view.y)/view.ky+view.c.y,Xi=v=>(v-view.x)/view.kx+view.c.x;
  function gray(){ // the crop in gray with its own contrast, for the screen only
    const rot=A.ensureRot(),c=area(),k=[rot.w,rot.h,A.S.rotation,A.S.orient,JSON.stringify(A.S.perspective||0),c.x,c.y,c.w,c.h,lum,A.S.file.sha256].join();if(shot?.k===k)return shot.c;
    const x0=Math.max(0,Math.round(c.x)),y0=Math.max(0,Math.round(c.y)),ww=Math.min(rot.w-x0,Math.round(c.w)),hh=Math.min(rot.h-y0,Math.round(c.h)),v=[];
    for(let i=0,n=ww*hh,st=Math.max(1,n/60000|0);i<n;i+=st)v.push(rot.data[(y0+(i/ww|0))*rot.w+x0+i%ww]);v.sort((a,b)=>a-b);const lo=v[v.length*.002|0],hi=Math.max(lo+1e-6,v[Math.min(v.length-1,v.length*.998|0)]),o=$('canvas'),im=new ImageData(ww,hh);
    for(let y=0;y<hh;y++)for(let x=0;x<ww;x++){let t=(rot.data[(y0+y)*rot.w+x0+x]-lo)/(hi-lo);t=Math.max(0,Math.min(1,t));t=A.S.bright?Math.pow(t,1/lum):1-Math.pow(1-t,1/lum);const i=(y*ww+x)*4;im.data[i]=im.data[i+1]=im.data[i+2]=t*255;im.data[i+3]=255;}
    o.width=ww;o.height=hh;o.getContext('2d').putImageData(im,0,0);shot={k,c:o};return o;
  }
  const css=n=>getComputedStyle(document.documentElement).getPropertyValue(n).trim();
  function boxes(g,q,k,X,Y,name){ // one band; used for the screen and for the saved picture
    const l=q.lane,x=X(l.x0),y=Y(q.a+l.y0),ww=X(l.x1+1)-x,h=Y(q.e+l.y0+1)-y,col=q.sat?'#ff9f43':k?'#ffffff':'#4d9dff';g.lineWidth=k?2:1.25;g.strokeStyle=col;g.setLineDash([]);g.strokeRect(x,y,ww,h);
    g.font=name;g.textAlign='left';g.textBaseline='middle';const t=String(q.no),tw=g.measureText(t).width+6;g.fillStyle=col;g.fillRect(x+ww,y+h/2-7,tw,14);g.fillStyle=k?'#111':q.sat?'#111':'#fff';g.fillText(t,x+ww+3,y+h/2+.5);
  }
  function draw(){
    if(!on||!R||!box.clientWidth)return;const d=devicePixelRatio||1,g=cv.getContext('2d');cv.width=box.clientWidth*d;cv.height=box.clientHeight*d;g.setTransform(d,0,0,d,0,0);place();const c=view.c,text='#d6dde6',mute='#8d97a5',f='11px '+(css('--zFont')||'sans-serif');
    g.imageSmoothingEnabled=view.kx<2;g.drawImage(gray(),X(Math.round(c.x)),Y(Math.round(c.y)),c.w*view.kx,c.h*view.ky);
    const cur=R.all.find(q=>q.i===sel),k=cur?cur.k:Math.max(0,Math.min(R.L.length-1,view.lane??R.ref));view.lane=draw.lane=k;
    g.font=f;g.textAlign='center';g.textBaseline='alphabetic';
    R.L.forEach((l,i)=>{const x=X(l.x0),ww=X(l.x1+1)-x;g.setLineDash([3,3]);g.lineWidth=1;g.strokeStyle=i===k?'#ffffffb0':'#ffffff40';g.strokeRect(x,Y(l.y0),ww,(l.y1-l.y0)*view.ky);g.setLineDash([]);g.fillStyle=i===k?'#fff':mute;let t=l.name||String(l.i+1);const room=(A.S.lanePitch||50)*view.kx-4;while(t.length>1&&g.measureText(t).width>room)t=t.slice(0,-1);g.fillText(t,X(l.x),TOP+2);});
    R.all.forEach(q=>q.i!==sel&&boxes(g,q,false,X,Y,f));if(cur)boxes(g,cur,true,X,Y,f);
    // the profile stands beside the gel and shares its height
    const l=R.L[k];if(!l)return;const {px,pw}=view,b=B();let hi=-1/0,lo=1/0;for(const v of l.p){if(v>hi)hi=v;if(v<lo)lo=v;}const low=b.bg==='none'?0:lo,V=v=>px+6+(v-low)/(hi-low||1)*(pw-14),yy=i=>Y(i+l.y0+.5);
    g.fillStyle='#ffffff0a';g.fillRect(px,Y(l.y0),pw,(l.y1-l.y0)*view.ky);g.fillStyle=text;g.textAlign='left';g.fillText(w('profile',l.name||l.i+1),px,TOP+2);
    for(const q of R.all.filter(q=>q.k===k)){const u=C.under(l.p,q.a,q.e,b.bg,l.ball);g.beginPath();g.moveTo(V(u[0]),yy(q.a));for(let i=q.a;i<=q.e;i++)g.lineTo(V(l.p[i]),yy(i));for(let i=q.e;i>=q.a;i--)g.lineTo(V(u[i-q.a]),yy(i));g.fillStyle=q.sat?'#ff9f4366':q.i===sel?'#4d9dffb0':'#4d9dff55';g.fill();
      g.strokeStyle=q.i===sel?'#fff':'#4d9dff';g.lineWidth=1;for(const i of [q.a-.5,q.e+.5]){g.beginPath();g.moveTo(px,yy(i));g.lineTo(px+pw,yy(i));g.stroke();}
      if(b.bg==='line'||b.bg==='group'){g.strokeStyle='#ffb454';g.lineWidth=1.5;g.beginPath();g.moveTo(V(u[0]),yy(q.a));g.lineTo(V(u.at(-1)),yy(q.e));g.stroke();}
      g.fillStyle=text;g.textAlign='right';g.fillText(String(q.no),px+pw-3,(yy(q.a)+yy(q.e))/2+4);}
    if(b.bg==='ball'){g.strokeStyle='#ffb454';g.lineWidth=1.5;g.beginPath();l.ball.forEach((v,i)=>i?g.lineTo(V(v),yy(i)):g.moveTo(V(v),yy(i)));g.stroke();}
    g.strokeStyle='#e8edf3';g.lineWidth=1.2;g.beginPath();l.p.forEach((v,i)=>i?g.lineTo(V(v),yy(i)):g.moveTo(V(v),yy(i)));g.stroke();
  }

  /* numbers */
  const num=v=>v==null?'–':Math.abs(v)<.0005?'0':Math.abs(v)>=1000?Math.round(v).toLocaleString('en-US'):Math.abs(v)>=10?v.toFixed(1):v.toFixed(3),rel=v=>v==null?'–':v.toFixed(3).replace(/^-(0\.0+)$/,'$1');
  const sure=()=>A.S.markers.length&&A.S.markers.every(m=>m.ladderLocked),unit=()=>A.gelKind()==='protein'?'kDa':'bp',size=q=>!q.size?null:unit()==='kDa'?+q.size.bp.toPrecision(3):Math.round(+q.size.bp.toPrecision(3));
  const laneName=l=>String(l.i+1)+(l.name?' '+l.name:'');
  function table(){
    const t=$('table'),h=$('tr'),b=B(),cols=['lane','row',...(R.all.some(q=>q.size)?['size']:[]),'volume','share','rel','note'];for(const c of cols)h.append($('th','',w(c)));t.append(h);
    if(!R.all.length){pan.replaceChildren($('div','e',w(R.L.length?'nobands':'nolanes')));return;}
    for(const q of R.all){const r=$('tr',q.i===sel?'on':'');r.dataset.i=q.i;const v={lane:laneName(q.lane),row:q.no,size:q.size?(q.size.extrap?'≈ ':'')+size(q)+' '+unit():'–',volume:num(q.volume),share:q.share==null?'–':q.share.toFixed(1).replace('-0.0','0.0'),rel:rel(q.rel),note:[q.sat?w('sat'):q.rel==null?w('wRef'):'',q.near?w('near'):'',q.high?w('high'):'',q.volume<=0?w('under'):''].filter(Boolean).join(' · ')};
      for(const c of cols)r.append($('td',c==='note'&&(q.sat||q.near||q.high||q.volume<=0)?'s':'',v[c]));r.onclick=()=>{sel=q.i;show();};t.append(r);}
    const y=pan.scrollTop;pan.replaceChildren(t);pan.scrollTop=y;const s=t.querySelector('tr.on');if(s&&(s.offsetTop<pan.scrollTop+26||s.offsetTop+s.offsetHeight>pan.scrollTop+pan.clientHeight))pan.scrollTop=s.offsetTop-pan.clientHeight/2;
  }
  // The tables stay in English in every language. One line per band, with all that is needed to repeat the measurement.
  function rowsOut(){
    const b=B(),f=A.S.file,ctl=b.ctl?R.no.get(b.ctl)??'':'',L=R.L[R.ref],out=[['file','lane','lane_name','band_row','size_'+unit(),'size_from_ladder','volume','percent_of_lane','relative','reference_lane','loading_control_row','volume_per_control','saturated_pixels','total_before_background','background','left_px','right_px','top_px','bottom_px','edges','background_method','ball_radius_px','signal','largest_possible_value','picture_turned_degrees','valley_to_neighbor_percent','remark']];
    const n=v=>v==null?'':String(+v.toPrecision(8));
    for(const q of R.all)out.push([f.name,q.lane.i+1,q.lane.name,q.no,size(q)??'',!q.size?'':q.size.extrap?'outside the ladder':'yes',n(q.volume),n(q.share),n(q.rel),L?L.i+1:'',ctl,n(q.norm),q.sat,n(q.raw),n(q.back),q.lane.x0,q.lane.x1,q.a+q.lane.y0,q.e+q.lane.y0,q.hand?'set by hand':'found',{line:'straight line',group:'one straight line under touching bands',ball:'rolling ball',none:'none'}[b.bg],b.bg==='ball'?R.r:'',{bright:'gray value',dark:'largest possible value - gray value',od:'log10(largest possible value / gray value)'}[mode()],full(),+(+A.S.rotation||0).toFixed(3),q.valley==null?'':+(100*q.valley).toFixed(1),[q.near?'the line under the band ends in a valley above the background: reads low':'',q.high?'outer edge probably on signal: may read low':'',q.volume<=0?'no signal above the background':''].filter(Boolean).join('; ')]);
    return out;
  }
  const cell=v=>{v=String(v);return /[",\r\n]/.test(v)?'"'+v.replace(/"/g,'""')+'"':v;},base=()=>A.S.file.name.replace(/\.[^.]+$/,'');
  function give(blob,name){const a=$('a');a.href=URL.createObjectURL(blob);a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),6e4);}
  const csv=()=>'\uFEFF'+rowsOut().map(r=>r.map(cell).join(',')).join('\r\n')+'\r\n';
  function picture(){ // the gel with the measured boxes, white around it, English
    const c=area(),k=Math.max(1,Math.min(4,1400/c.w)),m=24*Math.max(1,k/2),o=$('canvas'),g=o.getContext('2d'),X=x=>m+(x-c.x)*k,Y=y=>m*1.6+(y-c.y)*k,f='13px Arial, sans-serif';o.width=c.w*k+m*2.4;o.height=c.h*k+m*2.4;
    g.fillStyle='#fff';g.fillRect(0,0,o.width,o.height);g.drawImage(gray(),X(Math.round(c.x)),Y(Math.round(c.y)),c.w*k,c.h*k);g.font=f;g.fillStyle='#111';g.textAlign='center';R.L.forEach(l=>g.fillText(l.name||String(l.i+1),X(l.x),m*1.6-8));R.all.forEach(q=>boxes(g,q,false,X,Y,f));return o;
  }

  /* settings */
  function panel(){
    const b=B(),P=document.getElementById('znBP'),cur=R.all.find(q=>q.i===sel),top=P.parentElement.scrollTop,add=(...e)=>P.append(...e),warn=(k,...n)=>add($('p','w',w(k,...n))),open=P.querySelector('details')?.open;
    const pick=(label,list,v,go,id)=>{const s=$('select');s.id=id;for(const [k,t] of list){const o=$('option','',t);o.value=k;s.append(o);}s.value=String(v);s.onchange=()=>go(s.value);const l=$('label','',label);l.htmlFor=id;add(l,s);return s;};
    const slide=(label,min,max,step,v,live,id,done)=>{const s=$('input'),l=$('label','',label(v));s.type='range';Object.assign(s,{min,max,step,value:v,id});l.htmlFor=id;s.oninput=()=>{l.textContent=label(+s.value);live(+s.value);};s.onchange=()=>done&&done();add(l,s);return s;};
    const btn=(k,go,c)=>{const e=$('button',c,w(k));e.type='button';e.onclick=go;return e;},row=(...e)=>{const d=$('div','r');d.append(...e);add(d);};
    P.replaceChildren();add($('h3','',w('title')),$('p','',w('lead')));
    const n=R.all.filter(q=>q.sat).length;if(said)warn(said);if(n)warn(n>1?'wSat':'wSat1',n);if(/\.jpe?g$/i.test(A.S.file.name))warn('wJpg');else if(A.S.file.bits<=8)warn('w8');if(A.rawRGB)warn('wCol');
    const o=other();if(o){o.n===o.N.length?warn('wOff'):warn('wLanes',o.n,o.N.length);const u=btn('useLanes',()=>useLanes(o),'p');u.textContent=w('useLanes',o.N.length);u.id='znBu';row(u,btn('keepLanes',()=>{b.keepLanes=true;save();}));}
    if(b.auto){warn('wAuto',...b.auto);const u=btn('backLanes',()=>{Object.assign(A.S,JSON.parse(b.guess));delete b.guess;delete b.auto;b.keepLanes=true;b.bands=[];b.ref=-1;b.ctl=0;A.selLane=-1;A.fixIndices();find();save();});u.textContent=w('backLanes',b.auto[1]);u.id='znBback';row(u);}
    add($('p','',w('tipBox')));
    slide(()=>w('weak'),0,100,1,Math.round(100*Math.log(b.share/.3)/Math.log(.005/.3)),v=>{b.share=+(.3*(.005/.3)**(v/100)).toPrecision(4);find(b.bands.filter(q=>q.m));light();},'znBs',save);const e=$('div','ends');e.append($('span','',w('fewer')),$('span','',w('more')));add(e);
    row(btn('find',()=>{find(b.bands.filter(q=>q.m));save();}),btn('lanes',()=>{turn(false);document.querySelector('[data-stage-view=raw]').click();}));if(b.bands.some(q=>q.m))add($('p','',w('keep')));
    pick(w('bg'),[['line',w('line')],['group',w('group')],['ball',w('ball')],['none',w('none')]],b.bg,v=>{b.bg=v;save();},'znBb');
    {const n=R.all.filter(q=>q.high).length;if(n){warn('wHigh',n);P.lastChild.id='znBhigh';}}
    if(b.bg==='line'){const n=R.all.filter(q=>q.near).length;if(n){warn('wNear',n);P.lastChild.id='znBnear';row(btn('useGroup',()=>{b.bg='group';save();},'p'),btn('useBall',()=>{b.bg='ball';save();}));}else if(R.all.some(q=>q.valley>.03))add($('p','',w('tipNear')));}
    if(b.bg==='ball')slide(v=>w('radius',v),4,Math.max(60,Math.round(area().h/3)),1,R.r,v=>{b.radius=v;light();},'znBr',save);
    slide(v=>w('width',v),20,100,1,b.width,v=>{b.width=v;light();},'znBw',save);
    if(!A.S.bright)pick(w('signal'),[['inv',w('inv')],['od',w('od')]],b.sig,v=>{b.sig=v;save();},'znBo');
    const tick=(k,id,name)=>{const l=$('label','c'),c=$('input');c.type='checkbox';c.id=id;c.checked=b[name];c.onchange=()=>{b[name]=c.checked;save();};l.append(c,w(k));add(l);};tick('area','znBa','area');if(R.L.some(l=>l.marker))tick('marker','znBm','marker');
    slide(()=>w('look'),1,5,.1,lum,v=>{lum=v;draw();},'znBl');
    add($('h4','',w('compare')));pick(w('ref'),R.L.filter(l=>!l.marker||b.marker).map(l=>[l.i,laneName(l)]),R.L[R.ref]?.i??'',v=>{b.ref=+v;save();},'znBf');
    pick(w('ctl'),[[0,w('noctl')],...R.rows.map((r,i)=>[r.id,w('row')+' '+(i+1)])],b.ctl,v=>{b.ctl=+v;save();},'znBc');
    if(A.S.markers.length&&!sure())add($('p','',w('wSize')));
    add($('h4','',w('sel')));
    if(!cur)add($('p','',w('nosel')));else{
      add($('p','',w('lane')+' '+laneName(cur.lane)+' · '+w('volume')+' '+num(cur.volume)));const q=b.bands[sel],next=1+Math.max(0,...b.bands.map(x=>x.r));
      pick(w('row'),[...R.rows.map((r,i)=>[r.id,String(i+1)]),[next,w('newrow')]],q.r,v=>{const o=R.all.find(z=>z.k===cur.k&&z.r===+v&&z.i!==sel);if(o)b.bands[o.i].r=q.r;q.r=+v;save();},'znBn'); // two bands of a lane never share a row: they swap
      const f=btn('fill',()=>{fill(q);save();});f.title=w('fillTip');row(f,btn('del',kill));}
    const s=btn('csv',()=>give(new Blob([csv()],{type:'text/csv;charset=utf-8'}),base()+'_bands.csv'),'p'),i=btn('png',()=>{const t=atob(picture().toDataURL('image/png').split(',')[1]);give(new Blob([Uint8Array.from(t,x=>x.charCodeAt(0))],{type:'image/png'}),base()+'_bands.png');}),c=btn('copy',async()=>{await navigator.clipboard.writeText(rowsOut().map(r=>r.join('\t')).join('\n'));c.textContent=w('copied');setTimeout(()=>{c.textContent=w('copy');},1500);});
    for(const x of [s,i,c])x.disabled=!R.all.length;s.id='znBcsv';i.id='znBpng';document.getElementById('znBS').replaceChildren(c,i,s);
    const d=$('details');d.open=!!open;d.append($('summary','',w('how')));for(const k of ['how1','how2','how3','how5','how4'])d.append($('p','',w(k)));for(const t of ['Schneider CA, Rasband WS, Eliceiri KW (2012) Nat Methods 9:671–675. doi:10.1038/nmeth.2089','Sternberg SR (1983) Computer 16:22–34. doi:10.1109/MC.1983.1654163'])d.append($('p','',t));add(d);P.parentElement.scrollTop=top;
  }
  const light=()=>{calc();draw();table();}; // while a slider moves the settings stay as they are, or the slider would be lost
  function show(){if(!on||!A.S)return;document.querySelectorAll('[data-stage-view]').forEach(b=>b.classList.remove('on'));calc();if(!R.all.some(q=>q.i===sel))sel=-1;draw();table();if(!drag&&document.activeElement?.type!=='range'||!document.getElementById('znBP').contains(document.activeElement))panel();}

  /* hands */
  function fill(q){ // the same row in every lane: at the height given by the nearest lanes that have it, with the height of this band
    const b=B(),have=R.all.filter(o=>o.r===q.r).map(o=>({k:o.k,y:o.y})),h=q.y1-q.y0;
    R.L.forEach((l,k)=>{if(l.marker&&!b.marker||have.some(o=>o.k===k))return;const a=have.filter(o=>o.k<k).at(-1),c=have.find(o=>o.k>k),y=a&&c?a.y+(c.y-a.y)*(k-a.k)/(c.k-a.k):(a||c).y,y0=Math.max(l.y0,Math.round(y-h/2)),y1=Math.min(l.y1-1,y0+h);
      if(R.all.some(o=>o.k===k&&Math.min(o.e+l.y0,y1)-Math.max(o.a+l.y0,y0)>h*.5))return;b.bands.push({x:l.x,y0,y1,r:q.r,m:1});});
  }
  function kill(){if(sel<0)return;B().bands.splice(sel,1);sel=-1;save();}
  function hit(e){
    const r=cv.getBoundingClientRect(),x=(e.clientX-r.left)*box.clientWidth/r.width,y=(e.clientY-r.top)*box.clientHeight/r.height,side=x>=view.px,k=side?draw.lane:R.L.findIndex(l=>x>=X(l.x0)-3&&x<=X(l.x1+1)+3),yi=Yi(y);let best=null;
    for(const q of R.all.filter(q=>q.k===k)){const a=Y(q.a+q.lane.y0),b=Y(q.e+q.lane.y0+1),n=Math.min(5,Math.max(2,(b-a)/4)),d=Math.min(Math.abs(y-a),Math.abs(y-b));let part=y>=a-5&&y<=b+5?(d<=n||y<a||y>b?(Math.abs(y-a)<Math.abs(y-b)?'y0':'y1'):'all'):null;if(part&&(!best||q.i===sel||best.q.i!==sel&&d<best.d))best={q,part,d};}
    return {k,yi,side,best};
  }
  function hands(){
    cv.addEventListener('pointerdown',e=>{if(e.button||!R)return;cv.focus();const h=hit(e);if(h.k>=0&&view)view.lane=draw.lane=h.k;if(!h.best){sel=-1;show();return;}sel=h.best.q.i;const q=B().bands[sel];drag={part:h.best.part,yi:h.yi,y0:q.y0,y1:q.y1,moved:false};cv.setPointerCapture(e.pointerId);show();});
    cv.addEventListener('pointermove',e=>{
      if(!R||!view)return;if(!drag){const b=hit(e).best;cv.style.cursor=!b?'default':b.part==='all'?'grab':'ns-resize';return;}
      const q=B().bands[sel],l=R.L[laneOf(R.L,q)],d=Math.round(Yi((e.clientY-cv.getBoundingClientRect().top)*box.clientHeight/cv.getBoundingClientRect().height)-drag.yi),lo=l.y0,hi=l.y1-1;if(!d&&!drag.moved)return;drag.moved=true;
      if(drag.part==='y0')q.y0=Math.max(lo,Math.min(drag.y1-2,drag.y0+d));else if(drag.part==='y1')q.y1=Math.min(hi,Math.max(drag.y0+2,drag.y1+d));else{const m=Math.max(lo-drag.y0,Math.min(hi-drag.y1,d));q.y0=drag.y0+m;q.y1=drag.y1+m;}q.m=1;light();
    });
    const end=()=>{if(!drag)return;const m=drag.moved;drag=null;if(m)save();else show();};cv.addEventListener('pointerup',end);cv.addEventListener('pointercancel',end);
    cv.addEventListener('dblclick',e=>{
      const h=hit(e);if(h.k<0||h.best||!R.L[h.k])return;const l=R.L[h.k],b=B();if(l.marker)b.marker=true;const i=Math.round(h.yi)-l.y0;if(i<0||i>=l.p.length)return;const tall=Math.round(C.med(b.bands.map(q=>q.y1-q.y0)))||10,got=C.one(l.p,i,Math.max(3,Math.round(6/view.ky)));
      let y0=got?got.a+l.y0:Math.max(l.y0,i+l.y0-(tall>>1)),y1=got?got.b+l.y0:Math.min(l.y1-1,y0+tall);for(const o of R.all.filter(o=>o.k===h.k)){const a=o.a+l.y0,z=o.e+l.y0;if(z<h.yi)y0=Math.max(y0,z);if(a>h.yi)y1=Math.min(y1,a);}if(y1-y0<2)return;
      const y=(y0+y1)/2,near=R.rows.filter(r=>!R.all.some(o=>o.k===h.k&&o.r===r.id)).map(r=>[Math.abs(r.y-y),r.id]).sort((p,q)=>p[0]-q[0])[0],r=near&&near[0]<=Math.max(3,tall*.75)?near[1]:1+Math.max(0,...b.bands.map(q=>q.r));b.bands.push({x:l.x,y0,y1,r,m:1});sel=b.bands.length-1;save();
    });
    addEventListener('keydown',e=>{ // the other views have keys of their own, for example Delete for a lane; they rest while the bands are shown
      if(!on||e.ctrlKey||e.metaKey||e.altKey||/^(?:input|textarea|select)$/i.test(e.target.tagName)||e.key==='Tab'||e.key==='Enter'||e.key===' ')return;e.stopImmediatePropagation();const q=B()?.bands[sel],d={ArrowUp:-1,ArrowDown:1}[e.key];
      if(e.key==='Escape'){sel=-1;show();}else if(q&&(e.key==='Delete'||e.key==='Backspace')){e.preventDefault();kill();}else if(q&&d){e.preventDefault();const l=R.L[laneOf(R.L,q)];if(q.y0+d>=l.y0&&q.y1+d<l.y1){q.y0+=d;q.y1+=d;q.m=1;save();}}
    },true);
  }

  function turn(v){
    on=v&&!!A.S;document.body.classList.toggle('znBands',on);tab.classList.toggle('on',on);tab.setAttribute('aria-selected',on);
    if(on){document.querySelectorAll('[data-stage-view]').forEach(b=>b.classList.remove('on'));const s=document.getElementById('stageSwitcher'),st=document.getElementById('stage');document.getElementById('znB').style.top=s.getBoundingClientRect().bottom-st.getBoundingClientRect().top+'px';ready();show();}
    else{const raw=document.body.classList.contains('stage-raw');document.querySelectorAll('[data-stage-view]').forEach(b=>b.classList.toggle('on',(b.dataset.stageView==='raw')===raw));}
  }
  function label(){tab.textContent=w('tab');}
  addEventListener('load',()=>{
    A=window.App;E=window.Engine;const seg=document.querySelector('#stageSwitcher .stage-seg'),st=document.getElementById('stage'),p=document.getElementById('panel');if(!A||!seg||!st||!p)return;
    tab=$('button','stage-seg-btn');tab.type='button';tab.id='znBtab';tab.setAttribute('role','tab');tab.onclick=()=>turn(true);label();const put=()=>{const g=document.querySelector('#stageSwitcher .stage-seg');if(!g||tab.parentElement===g)return;g.append(tab);g.addEventListener('click',e=>{if(on&&e.target.closest('[data-stage-view]'))turn(false);},true);if(on)g.querySelectorAll('[data-stage-view]').forEach(b=>b.classList.remove('on'));};put();
    if(window.I18N)I18N.onChange(()=>setTimeout(put)); // GelFigure builds these buttons anew in the other language
    const v=$('div');v.id='znB';box=$('div');box.id='znBG';cv=$('canvas');cv.tabIndex=0;pan=$('div');pan.id='znBT';box.append(cv);const bar=$('div');bar.id='znBS';v.append(box,bar,pan);st.append(v);const s=$('div');s.id='znBP';p.append(s);hands();new ResizeObserver(draw).observe(box);
    A.on(what=>{if(!on)return;if(!A.S)return turn(false);if(what==='loaded'){sel=-1;said='';}if(!drag){ready();show();}});
    addEventListener('message',e=>{if(e.source!==parent||!e.data)return;if(e.data.words&&typeof e.data.words==='object'){words=e.data.words;label();show();}if(e.data.look)requestAnimationFrame(draw);if(e.data.cmd==='bands'){if(A.S)turn(true);else{const n=x=>{if(x==='loaded'){A.listeners.splice(A.listeners.indexOf(n),1);turn(true);}};A.on(n);}}});
    window.ZNBands={get on(){return on;},turn,calc:()=>calc(),csv,get R(){return R;},pick:i=>{sel=i;show();},at:(x,y)=>[X(x),Y(y)]};tell({words:Object.values(W)});
  });
}
module.exports={core:core(),WORDS,STYLE,SCRIPT:'('+page+')(('+core+')(),'+JSON.stringify(WORDS)+')'};
