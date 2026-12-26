// Scroll film: photoreal pictures drawn on a canvas. After the last one the tower can be turned and its floors picked.
// Between two pictures nothing is faded over: every point travels along its own path (motion.bin, made by make_motion.py), so edges stay single.
// Camera numbers match blender/render_story.py and render_orbit.py, so floors line up with the pictures.
import {bring,open,field,release} from './film-worker.js';
const pad=i=>String(i).padStart(4,'0'),TAU=Math.PI*2,clamp=(v,a=0,b=1)=>Math.min(b,Math.max(a,v)),soft=k=>k*k*(3-2*k),mod=(a,n)=>((a%n)+n)%n;
export const level=f=>{const z=f===0?0:f===20?66.2:5+(f-1)*3.2,h=f===0?5:f>18?3.6:3.2,x=f>18?15:21,y=f>18?8:10.4;return[[-x,-y,z],[x,y,z+h]]};
const sub=(a,b)=>a.map((v,i)=>v-b[i]),dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],norm=a=>{const l=Math.hypot(...a);return a.map(v=>v/l)};
const RATIO=9/16,LIMIT=290,TINY=640*360*4/1e6;      // megabytes: everything together, and the packed full pictures in it

export function createFilm({canvas,back,info,base='assets/film/',onLoad=()=>{},calm=false,stage='auto',limit=LIMIT,packed:PACKED=45,crew:many=2,head=0,patience=9000}){      // head: so many sharp pictures of the beginning are there before the page opens. patience: but no longer than this, in ms
  const want=Math.max(innerWidth,innerHeight/RATIO)*Math.min(devicePixelRatio,2),slow=/2g|3g/.test(navigator.connection?.effectiveType||'')||navigator.connection?.saveData;
  const width=slow?info.sizes[0]:info.sizes.find((s,i)=>s>=want*.85&&(i||info.sizes.length<2))||info.sizes.at(-1),low=info.sizes[0]<width?info.sizes[0]:0;      // low: the small set, a coarse version of the whole story
  const wide=info.fine&&width===info.sizes.at(-1)?info.fine:null,finer=new Set(wide?wide.keys.split(' '):[]),wideOf=k=>finer.has(k)?wide.width:width;      // fine: the places where the visitor rests, as single larger pictures
  const J=info.journey,O=info.orbit,E=info.enter||0,count={j:J,o:O,e:E},names=[],known=new Set();for(const [k,n] of[['j',J],['e',E],['o',O]])for(let i=0;i<n;i++){names.push(k+i);known.add(k+i)}
  let t=0,goal=0,go=0,goGoal=0,spin=0,spinTo=0,vt=0,vg=0,vs=0,drawn='',dirty=true,floor=null,dead=false,ahead=1,speed=0,sharp=0,settle=0,still=0,first=true,live=true,held=null,pose=null,nearer=1,resting=false,tell=()=>{};      // pose: the picture is moved by journey.js. resting: a room is open, the memory belongs to it

  // ---- helpers in the background, or in the page where a host forbids workers
  const calls=new Map();let ids=0,crew=[],turnOf=0,alone=false;
  const local=({op,arg,give,cut})=>op==='bring'?bring(arg,give,cut.signal):op==='open'?open(arg):field(arg);
  function solo(){if(alone)return;alone=true;crew.forEach(h=>h.w.terminate());crew=[];for(const c of calls.values())local(c).then(c.yes,c.no);calls.clear()}
  function hire(){
    const h={w:new Worker(new URL('./film-worker.js',import.meta.url),{type:'module'})};h.w.onerror=e=>{e.preventDefault?.();solo()};
    h.w.onmessage=({data:m})=>{const c=calls.get(m.id);if(!c)return;if(m.items)return c.give(m.items,m.whole);calls.delete(m.id);m.wrong?c.no(Error(m.wrong)):c.yes(m.done)};return h;
  }
  try{crew=Array.from({length:many},hire)}catch{alone=true}
  function ask(op,arg,give){const c={op,arg,give,cut:new AbortController()};c.stop=()=>{c.cut.abort();c.w?.postMessage({op:'stop',arg:c.id})};
    c.end=new Promise((yes,no)=>{c.yes=yes;c.no=no;if(alone)return local(c).then(yes,no);
      const h=crew[op==='bring'?0:turnOf++%crew.length];      // always the same two: each helper that is sent away leaves a few megabytes behind for good
      c.id=++ids;c.w=h.w;calls.set(c.id,c);h.w.postMessage({id:c.id,op,arg})});return c}

  // ---- where each picture comes from: its own file, a binary bundle (.bin), or a JSON bundle
  function source(id,w){
    const s={id,blob:new Map(),busy:new Map(),lost:new Set(),tries:new Map(),bytes:0,files:null,at:new Map()},dir=`${base}w${w}/`;
    if(id==='path'){if(!info.motion)return null;s.files=info.motion.json||[{file:info.motion.file,sizes:info.motion.sizes,keys:names.filter(k=>k!=='j'+(J-1)&&k!=='e'+(E-1))}]}
    else if(info.bins?.[w])s.files=info.bins[w];else if(info.json?.[w])s.files=info.json[w];else if(info.packs){s.packs=[...info.packs];s.dir=dir;return s}else{s.dir=dir;return s}
    s.files=s.files.map(f=>{const keys=typeof f.keys==='string'?f.keys.split(' '):f.keys;let at=0;const all=f.sizes?keys.map((k,i)=>[k,(at+=f.sizes[i])-f.sizes[i],f.sizes[i]]):keys.map(k=>[k]),o={url:base+f.file,bin:!!f.sizes,all};all.forEach(([k],i)=>s.at.set(k,[o,i]));return o});return s;
  }
  const full=source('full',width),small=low?source('small',low):null,path=source('path'),sets=[small,path,full].filter(Boolean),fine=k=>full.blob.get(k),rough=k=>small?.blob.get(k);
  function job(s,k){
    if(s.packs)return null;if(s===full&&finer.has(k))return{keys:[k],arg:{url:`${base}${wide.dir}/${k[0]}${pad(+k.slice(1))}.webp`,as:'file',name:k,high:first}};const f=s.at.get(k);if(!f){if(s.files)return null;return{keys:[k],arg:{url:s.dir+k[0]+pad(+k.slice(1))+'.webp',as:'file',name:k,high:first}}}
    const [o,i]=f;if(!o.bin)return{keys:o.all.map(a=>a[0]),arg:{url:o.url,as:'json'}};if(s.whole)return{keys:o.all.map(a=>a[0]),arg:{url:o.url,as:'bin',items:o.all}};
    const free=j=>j>=0&&j<o.all.length&&!s.blob.has(o.all[j][0])&&!s.busy.has(o.all[j][0]),most=s===full?1.2e6:7e5;let a=i,b=i,sum=o.all[i][2];      // take the neighbours along in one request
    for(let d=1;d<200&&sum<most;d++){const n=ahead>0?b+1:a-1;if(!free(n))break;sum+=o.all[n][2];if(ahead>0)b=n;else a=n}
    const items=o.all.slice(a,b+1);return{keys:items.map(x=>x[0]),arg:{url:o.url,as:'bin',items,part:{all:o.all}}};
  }

  // ---- how far a picture is from the visitor. The building and the flight are one line, turning the tower is a side road at its middle
  const line=k=>k[0]==='e'?J+ +k.slice(1):+k.slice(1),round=(a,b)=>{const d=mod(a-b,O);return Math.min(d,O-d)};
  let points=[],order=[],orderKey='';
  function far(k,i){let best=1e9;for(const p of points){let d;
    if(p.o){d=k[0]==='o'?round(i,p.at):Math.abs(line(k)-J+1)+round(p.at,0)*.5+8}else if(k[0]==='o')d=Math.abs(p.at-J+1)+round(i,0)+8;else{d=line(k)-p.at;d=Math.abs(d)*(d*p.dir<0?1.7:1)}
    if(d+p.tax<best)best=d+p.tax}return best}
  function sort(){                                    // all names, nearest first. Looks ahead along the way the visitor is moving
    const o=where()[0]==='o',at=held?(o?held[1]:line(held[0]+Math.round(held[1]))):o?spin/TAU*O:t<1&&go<=0?t*(J-1):J+go*(E-1),to=goGoal>0?J+goGoal*(E-1):goal*(J-1),v=o?vs/TAU*O:vg*(E-1)+vt*(J-1),lead=clamp(v*.14,-Math.abs((o?spinTo/TAU*O:to)-at),Math.abs((o?spinTo/TAU*O:to)-at));
    points=[{o,at:at+lead,dir:ahead,tax:0},{o,at,dir:ahead,tax:Math.abs(v)*.05},o&&goGoal<=0&&goal>.985?{o,at:spinTo/TAU*O,dir:ahead,tax:2}:{o:false,at:to,dir:ahead,tax:2}];
    const key=points.map(p=>(p.o?'o':'l')+Math.round(p.at)+p.dir).join();if(key===orderKey)return;orderKey=key;order=names.map(k=>[far(k,+k.slice(1)),k]).sort((a,b)=>a[0]-b[0]);
  }

  // ---- loading: one sharp picture, a few across the whole story, then sharp ones around the visitor and the rest of the coarse version
  const start=small||(!full.packs&&width<1000?full:null);      // the set that gives the coarse version. On a slow line that is the only one
  const lead=slow||!head||full.packs?[]:[...Array(Math.min(head,J))].map((_,i)=>'j'+i).concat('j'+(J-1));
  const boot=new Set(start?names.filter(k=>+k.slice(1)%16===0||k==='j'+(J-1)||k==='e'+(E-1)):[]),need=info.packs?1:boot.size+1+lead.length;
  let ready,failed=0,opened_=false,firstDone=false,total=small?names.length:full.packs?full.packs.length:Math.min(names.length,190),packsDone=0,timer=0;const opened=new Promise(r=>ready=r),jobs=new Set(),began=performance.now();
  const got=()=>small?small.blob.size:full.packs?packsDone:full.blob.size,room=()=>full.packs?1e9:Math.floor(PACKED*.9e6/(full.blob.size?full.bytes/full.blob.size:3e5));
  function gate(){
    let n=0;for(const k of boot)if(start.blob.has(k)||start.lost.has(k))n++;const seen=full.packs?packsDone>0:firstDone||full.lost.has('j0'),led=lead.filter(k=>full.blob.has(k)||full.lost.has(k)).length,waited=performance.now()-began>patience,done=info.packs?+(packsDone>0):n+ +seen+(waited&&n===boot.size&&seen?lead.length:led);onLoad(clamp(got()/total),clamp(done/need));
    if(opened_)return;if(done>=need&&(firstDone||full.lost.has('j0'))||n===boot.size&&n&&performance.now()-began>6000){opened_=true;first=false;ready(sets.some(s=>s!==path&&s.blob.size>0))}
  }
  function run(s,j){
    const c=ask('bring',j.arg,(items,whole)=>{if(whole&&!s.whole){s.whole=true;for(const o of jobs)if(o!==c&&o.set===s)o.stop()}for(const [k,b] of items){if(!s.blob.has(k)&&known.has(k)){s.blob.set(k,b);s.bytes+=b.byteLength}else release(b);s.busy.delete(k)}if(!backKey)behind('j0');dirty=true;trim();gate()});
    c.set=s;c.keys=j.keys;jobs.add(c);j.keys.forEach(k=>s.busy.set(k,c));
    c.end.then(()=>{if(j.pack)packsDone++},e=>{if(c.cut.signal.aborted)return;j.keys.forEach(k=>{if(s.blob.has(k))return;const n=(s.tries.get(k)||0)+1;s.tries.set(k,n);if(n>2){s.lost.add(k);failed++}});if(j.pack&&(j.n=(j.n||0)+1)<3)return new Promise(r=>setTimeout(r,600*j.n)).then(()=>s.packs.unshift(j));if(j.pack){packsDone++;failed++}return new Promise(r=>setTimeout(r,500))})
      .finally(()=>{jobs.delete(c);j.keys.forEach(k=>{if(s.busy.get(k)===c)s.busy.delete(k)});gate();load()});
  }
  function trim(){if(full.packs||full.bytes<PACKED*1e6)return;sort();for(let i=order.length-1;i>=0&&full.bytes>PACKED*1e6;i--){const k=order[i][1],b=full.blob.get(k);if(b){full.bytes-=b.byteLength;full.blob.delete(k);release(b)}}}
  function load(){
    if(resting||pose&&opened_&&sharp)return;if(!live&&opened_&&(!small||small.blob.size>=names.length))return;sort();
    const here=now(),lanes=full.files||small?.files?4:!full.packs&&opened_&&!full.blob.has(here.p<.5||!here.b?here.a:here.b)&&Math.abs(speed)<20?3:6,open_=s=>{let n=0;for(const c of jobs)if(c.set===s)n++;return n},miss=(s,k)=>!s.blob.has(k)&&!s.busy.has(k)&&!s.lost.has(k);
    if(full.packs){while(full.packs.length&&open_(full)<3){let p=full.packs.shift();if(typeof p==='string')p={pack:p,keys:[],arg:{url:full.dir+p,as:'json'}};run(full,p)}}
    else if(opened_){const keep=new Set(order.slice(0,room()*1.3|0).map(o=>o[1]));for(const c of jobs)if(c.set===full&&!c.keys.some(k=>keep.has(k))){c.stop();jobs.delete(c);c.keys.forEach(k=>full.busy.delete(k))}}      // the visitor went somewhere else: so does the loading
    if(first&&miss(full,'j0')&&!full.packs){const j=job(full,'j0');if(j.arg.part&&j.keys.length>1){j.arg.items=j.arg.items.filter(a=>a[0]==='j0');j.keys=['j0']}run(full,j)}
    if(!opened_&&lead.length&&!small?.lost.size&&[...boot].every(k=>!miss(start,k))&&miss(full,'j'+(J-1)))run(full,job(full,'j'+(J-1)));      // the finished tower, where the visitor rests
    if(!opened_){for(const k of boot)if(jobs.size<lanes+2&&miss(start,k))run(start,job(start,k));if(!start&&full.blob.size<1&&!full.packs)return}
    if(first&&start&&[...boot].some(k=>miss(start,k)))return;
    for(let guard=0;jobs.size<lanes&&guard<12;guard++){
      let best=null,cost=1e9;const n=room(),fast=Math.abs(speed)>70,hurry=low>640&&Math.abs(speed)>8&&small.blob.size<names.length?40:0;
      order.forEach(([d,k],i)=>{
        if(small&&miss(small,k)){const c=d<2?-3:+k.slice(1)%8===0?1.5+d*.02:d<24?d*.6:20+Math.min(d,400)*.05;if(c<cost){cost=c;best=[small,k]}}
        if(path&&miss(path,k)&&path.at.has(k)){const c=d<2?-2:d*.6+1;if(c<cost){cost=c;best=[path,k]}}
        if(!full.packs&&live&&i<n&&miss(full,k)&&!(fast&&d>14)&&(!small||open_(full)<lanes-1)){const c=(d<5?-1+d*.4:d+2)+hurry;if(c<cost){cost=c;best=[full,k]}}
      });
      if(!best)break;const j=job(...best);if(!j)break;run(best[0],j);
    }
  }

  // ---- unpacked pictures: only what is near
  const big=new Map(),little=new Map(),paths=new Map(),opening=new Set(),queue=[];let view_=null,megs=0,backKey='';
  const near_=()=>end()&&go<=0||pose?wide?.width||width:width,fit_=(k=1,most=near_())=>Math.min(most,Math.round(plain().W*Math.min(devicePixelRatio||1,2)*k));
  const weight=()=>{const w=fit_();return w*w*RATIO*4/1e6},shell=()=>canvas.width*canvas.height*8/1e6;
  const anchors=names.filter(k=>+k.slice(1)%16===0),LITTLE=limit<280?14:24,SMALL=low?low*low*RATIO*4/1e6:TINY;
  function room2(){const packed=(full.packs?full.bytes/1e6:PACKED)+(small?small.bytes/1e6:0)+(path?path.bytes/1e6:0);return clamp(Math.floor((limit-shell()-packed-LITTLE*SMALL-anchors.length*TINY-2*weight())/weight()),3,36)}
  const ok=k=>big.get(k)?.done||little.get(k)?.done;
  function unpack(){
    if(!view_)return;sort();const w=fit_(),n=resting?1:pose?Math.max(1,Math.min(big.size,room2())):live?Math.min(room2(),36):2;      // on the way to a floor or back nothing else is unpacked
    let N=0,busyBig=0,busyLittle=0;for(const o of opening)o[0]==='b'?busyBig++:o[0]==='l'?busyLittle++:0;
    const pair=now(),near=[pair.a,pair.b];for(let i=1;i<9&&Math.abs(speed)>20;i++){const p=pairAt(pair.kind,pair.at+speed*i/60);near.push(p.a,p.b)}
    // motion fields
    for(const k of[pair.a,...near,...order.slice(0,24).map(o=>o[1])])if(k&&path?.blob.has(k)&&!paths.has(k)&&!opening.has('m'+k)&&opening.size<12){opening.add('m'+k);
      ask('field',{data:path.blob.get(k),grid:info.motion.grid}).end.then(r=>{paths.set(k,view_.path(r.out,info.motion.grid));if(paths.size>70){const f=[...paths.keys()].map(q=>[far(q,+q.slice(1)),q]).sort((a,b)=>b[0]-a[0])[0][1];view_.free(paths.get(f));paths.delete(f)}dirty=true},()=>path.blob.delete(k)).finally(()=>opening.delete('m'+k))}
    // the coarse version
    const close_=new Set([pair.a,pair.b,...near,...order.slice(0,LITTLE).map(o=>o[1])]),wishL=[...new Set([pair.a,pair.b,...(live&&!pose?anchors:[]),...near,...order.slice(0,resting||pose?3:LITTLE).map(o=>o[1])].filter(Boolean))],keepL=new Set(wishL);
    for(const k of wishL){if(busyLittle>5)break;const b=rough(k)||(small?null:fine(k));const tiny=!small||low>640&&!close_.has(k),L=little.get(k);if(!b||opening.has('l'+k)||L&&(tiny||L.w>640))continue;busyLittle++;opening.add('l'+k);ask('open',{data:b,width:tiny?640:0}).end.then(r=>take(little,k,r),()=>{small?.blob.delete(k);opening.delete('l'+k)})}
    for(const [k,s] of little){if(!keepL.has(k)&&little.size>wishL.length)drop(little,k);else if(s.w>640&&!close_.has(k)&&anchors.includes(k)&&far(k,+k.slice(1))>LITTLE*1.5)drop(little,k)}
    // the full pictures. At high speed first those at the place where the visitor will stop
    const wish=[];for(const k of[pair.p<.999&&pair.a,pair.p>.001&&pair.b])if(k&&Math.abs(speed)<50)wish.push(k);for(const [,k] of order){if(wish.length>=n)break;if(!wish.includes(k))wish.push(k)}
    const keep=new Set(wish);for(let i=queue.length-1;i>=0;i--){const q=queue[i];if(!(q.map===big?keep:keepL).has(q.k))away_(queue.splice(i,1)[0])}      // no longer wanted
    for(const [k,s] of big)if(!keep.has(k)&&(big.size+busyBig>=n||!live))drop(big,k);
    for(const k of wish){if(busyBig>many||big.size+busyBig>=n+1)break;const b=fine(k),have=big.get(k),mid=k===pair.a&&nearer>1,w=fit_(1,wideOf(k)),W=mid?fit_(nearer,wideOf(k)):w;if(!b||opening.has('b'+k)||have&&have.w>=W*.98&&(have.w<=w*1.3||k===pair.a))continue;busyBig++;opening.add('b'+k);
      ask('open',{data:b,width:W!==wideOf(k)?W:0,strips:view_.strips(W)}).end.then(r=>take(big,k,r),()=>{const x=full.blob.get(k);if(x){full.bytes-=x.byteLength;full.blob.delete(k);full.lost.add(k)}opening.delete('b'+k)})}
    megs=0;for(const s of big.values())megs+=s.mb;for(const s of little.values())megs+=s.mb;for(const q of queue)megs+=q.r.w*q.r.h*4/1e6;
  }
  const away_=q=>{q.r.parts.forEach(p=>p.close?.());if(q.s)view_.free(q.s);opening.delete((q.map===big?'b':'l')+q.k)};
  function take(map,k,r){if(dead)return away_({map,k,r});queue.push({map,k,r,i:0,s:null});if(map===little)queue.sort((a,b)=>(a.map===big)-(b.map===big))}
  function drop(map,k){const s=map.get(k);if(s){view_.free(s);map.delete(k)}}
  function hand(){                                    // hand strips to the graphics card, a few milliseconds per screen refresh
    const stop=performance.now()+(Math.abs(speed)>1?4:7);let n=0;
    while(queue.length&&(n++<1||performance.now()<stop)){const q=queue[0];q.s??=view_.slot(q.r.w,q.r.h);view_.put(q.s,q.r,q.i++);if(q.i<q.r.parts.length)continue;queue.shift();opening.delete((q.map===big?'b':'l')+q.k);drop(q.map,q.k);Object.assign(q.s,{w:q.r.w,mb:q.r.w*q.r.h*4/1e6,done:true});q.map.set(q.k,q.s);dirty=true}
  }

  // ---- which two pictures, and how far between them
  const end=()=>O>0&&t>.985,side=()=>{const p=mod(spin/TAU*O,O);return p<.02||p>O-.02?0:p},idx=()=>((Math.round(spin/TAU*O)%O)+O)%O;
  function where(){if(held)return held;return end()&&side()?['o',side()]:E&&go>.0005?['e',go*(E-1)]:['j',t*(J-1)]}
  function pairAt(kind,at){const n=count[kind];at=kind==='o'?mod(at,O):clamp(at,0,n-1);const i=Math.floor(at+1e-4),p=clamp(at-i);return{kind,at,a:kind+i,b:p<.001?null:kind+(kind==='o'?(i+1)%n:Math.min(i+1,n-1)),p:p<.001?0:p}}
  function now(){if(held)return pairAt(...held);let [kind,at]=where();const r=Math.round(at);at=calm||pose?r:at+(r-at)*soft(settle);if(kind==='o'&&mod(at,O)===0)kind='j',at=Math.round(t*(J-1));return pairAt(kind,at)}      // at rest it always comes to stand on a real picture
  const shown=()=>{const p=now();return p.kind==='o'?p.at:0};

  // ---- camera of the current picture
  function view(){
    const a=end()?shown()/O*TAU:0,w=Math.min(1,Math.sin(a/2)**2*2.2),c=Math.cos(a),s=Math.sin(a),rot=(px,py)=>[px*c-py*s,px*s+py*c];
    const pos=[...rot(45,-90),2.6+30*w],tar=[...rot(6*(1-w),0),2.6+30.4*w],f=norm(sub(tar,pos)),r=norm(cross(f,[0,0,1])),u=cross(r,f);return{pos,f,r,u,k:info.lens/36,sx:-.1,sy:.205*(1-w)+.01*w};
  }
  const MOST=2.2;let zoom=1,zoomTo=1,zv=0,lift=0,liftTo=0,lv=0;      // zoom: closer to the tower at rest. lift: how far the picture is moved up or down then, in heights of the picture
  function closer(){const b=plain();if(zoom<=1.0005)return b;const w=canvas.clientWidth,h=canvas.clientHeight,[ax]=project([0,0,36],view(),b),W=b.W*zoom,H=b.H*zoom,x=ax+(w/2-ax)*(1-1/zoom);return{W,H,ox:clamp(x-(ax-b.ox)*zoom,w-W,0),oy:clamp(h/2-(h/2-b.oy)*zoom+lift*H,h-H,0)}}
  const reachY=z=>{const b=plain(),h=canvas.clientHeight,H=b.H*z,mid=h/2-(h/2-b.oy)*z;return[(h-H-mid)/H,-mid/H]};      // never past the edge of the picture
  function zoomBy(z,y=liftTo){const n=clamp(z,1,MOST);if(!end()||goGoal>0)return;zoomTo=n;const [a,b]=reachY(n);liftTo=n===1?0:clamp(y,a,b);if(n>1)nearer=Math.max(nearer,MOST);if(calm){zoom=zoomTo;lift=liftTo}dirty=true}
  const fit=()=>pose?.box||closer(),plain=()=>{const w=canvas.clientWidth,h=canvas.clientHeight,W=Math.max(w,h/RATIO),H=W*RATIO;return{W,H,ox:(w-W)*(w<h?.66:.5),oy:(h-H)/2}};
  const project=(p,v=view(),b=fit())=>{const d=sub(p,v.pos),z=dot(d,v.f);return[b.ox+(.5+dot(d,v.r)/z*v.k-v.sx)*b.W,b.oy+b.H/2-(dot(d,v.u)/z*v.k-v.sy)*b.W]};
  function pick(cx,cy){
    if(t<.97||go>.01)return null;const v=view(),b=fit(),X=(cx-b.ox)/b.W-.5+v.sx,Y=(b.H/2-(cy-b.oy))/b.W+v.sy,d=[0,1,2].map(i=>v.f[i]+(v.r[i]*X+v.u[i]*Y)/v.k);let best=null,near=1e9;
    for(let f=0;f<21;f++){const [lo,hi]=level(f);let a=0,z=1e9;for(let i=0;i<3;i++){const p=(lo[i]-v.pos[i])/d[i],q=(hi[i]-v.pos[i])/d[i];a=Math.max(a,Math.min(p,q));z=Math.min(z,Math.max(p,q))}if(a<=z&&a<near){near=a;best=f}}
    return best;
  }
  function band(){
    if(floor===null||t<.97||go>.01)return;const v=view(),b=fit(),[lo,hi]=level(floor),at=(X,Y,Z)=>project([X?hi[0]:lo[0],Y?hi[1]:lo[1],Z?hi[2]:lo[2]],v,b),s=canvas.width/canvas.clientWidth;
    const faces=[];if(v.pos[1]<lo[1])faces.push([0,0,1,0]);if(v.pos[0]>hi[0])faces.push([1,0,1,1]);if(v.pos[1]>hi[1])faces.push([1,1,0,1]);if(v.pos[0]<lo[0])faces.push([0,1,0,0]);
    for(const [a,b1,c,d] of faces)view_.face([at(a,b1,0),at(c,d,0),at(c,d,1),at(a,b1,1)].map(p=>p.map(n=>n*s)),1.5*s);
  }

  // ---- drawing
  let last=null,fade=1,before=null;
  const texture=k=>k&&(little.get(k)||big.get(k)),closest=(kind,at)=>{let best=null,g=1e9;for(const m of[little,big])for(const k of m.keys())if(k[0]===kind){const i=+k.slice(1),d=kind==='o'?round(i,at):Math.abs(i-at);if(d<g){g=d;best=k}}return best};
  function look(){                                    // everything the stage needs for this moment
    const q=now();let {a,b,p}=q;const f=b&&paths.get(a);
    if(b&&!(f&&view_.glides&&texture(a)&&texture(b))){a=texture(p<.5?a:b)||!texture(p<.5?b:a)?(p<.5?a:b):(p<.5?b:a);b=null;p=0}       // no motion known here: the nearer picture, never two at once
    if(!texture(a)){const k=closest(q.kind,q.at),gap=n=>q.kind==='o'?round(+n.slice(1),q.at):Math.abs(n.slice(1)-q.at);dirty=true;if(!k||!cut&&last?.kind===q.kind&&last.a!==k&&texture(last.a)&&gap(last.a)<=gap(k))return null;a=k;b=null;p=0}
    return{kind:q.kind,a,b,p,f:b?f:null};
  }
  const paint=(s,alpha)=>{const A=texture(s.a),B=texture(s.b);if(!A||s.b&&!B)return;const has=k=>k&&big.get(k)?.done&&big.get(k);view_.draw({A,B,p:s.p,f:s.f,FA:has(s.a),FB:has(s.b),sharp:sharp,alpha})};
  function draw(){
    if(dead||!view_||resting)return;if(!canvas.width)return size();const s=look();if(!s)return;
    if(last&&last.kind!==s.kind&&!calm&&!cut){before={...last};fade=0}cut=false;
    const b=fit(),k=canvas.width/canvas.clientWidth;view_.place(b.ox*k,b.oy*k,b.W*k,b.H*k);
    if(fade<1&&before)paint(before,1);paint(s,fade<1?soft(fade):1);last=s;drawn=s.b&&s.p>.5?s.b:s.a;if(pose){const T=texture(s.a),F=big.get(s.a)?.done&&big.get(s.a);view_.dim(pose.dim);for(const q of pose.quads)view_.quad(q,k,T,F||null,sharp)}else band();
    if(canvas.style.visibility)canvas.style.visibility='';
    if(!firstDone&&big.get(s.a)?.done){firstDone=true;sharp=1;dirty=true;gate();load()}
  }
  let cut=true,ease=1,heavy=0;      // ease: a weak graphics card draws fewer points while moving, and all of them at rest
  function size(){if(resting)return;const d=Math.min(devicePixelRatio||1,2,Math.max(1,(wide?.width||width)/(plain().W||1)))*(ease<1&&still<.2?ease:1),w=canvas.clientWidth*d|0,h=canvas.clientHeight*d|0;if(!w||!h)return;if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;if(drawn&&view_&&!dead)draw();dirty=true}}

  // ---- while a room is open the film gives its memory back: one sharp picture stays, so the visitor finds it again at once
  function rest(yes){
    if(yes===resting)return;resting=yes;
    if(yes){for(const c of jobs)c.stop();sort();for(let i=order.length-1;i>3;i--){const k=order[i][1],b=full.blob.get(k);if(b&&!full.packs){full.bytes-=b.byteLength;full.blob.delete(k);release(b)}}
      if(view_){for(const [k,s] of paths){view_.free(s);paths.delete(k)}unpack();view_.tidy?.()}canvas.width=canvas.height=2}
    else{size();dirty=true;load()}
  }

  // ---- the picture behind the canvas. It is only seen before the first drawing and when the graphics card lets go of the page
  function behind(k){const b=k&&(rough(k)||fine(k));if(!b||k===backKey)return;backKey=k;const old=back.src,u=URL.createObjectURL(new Blob([b],{type:'image/webp'}));back.onload=()=>{if(old.startsWith('blob:'))URL.revokeObjectURL(old)};back.src=u}
  function begin(){big.clear();little.clear();paths.clear();queue.splice(0).forEach(q=>{q.r.parts.forEach(p=>p.close?.())});opening.clear();view_=(stage!=='flat'&&glStage(canvas,stage==='gl'))||flatStage(canvas);if(!view_){dead=true;canvas.style.visibility='hidden'}dirty=true}
  const loose=e=>{e.preventDefault();dead=true;canvas.style.visibility='hidden';backKey='';behind(drawn)},again=()=>{dead=false;view_=null;begin()};
  canvas.style.visibility='hidden';begin();
  for(const e of['webglcontextlost','contextlost'])canvas.addEventListener(e,loose);for(const e of['webglcontextrestored','contextrestored'])canvas.addEventListener(e,again);
  new ResizeObserver(size).observe(canvas);size();for(const e of['focus','pageshow'])addEventListener(e,()=>{dirty=true});

  // ---- every screen refresh. Position follows the visitor like something with a little weight: it starts softly and never overshoots
  const spring=(x,v,to,w,dt)=>{const d=x-to,q=(v+w*d)*dt,e=Math.exp(-w*dt);return[to+(d+q)*e,(v-w*q)*e]};
  let time=0,ticks=0,told=-1;
  function tick(stamp){
    requestAnimationFrame(tick);const dt=clamp((stamp-time)/1000||.016,0,.1);time=stamp;if(document.hidden)return;
    if(!live){if(++ticks%30===0&&!dead){if(queue.length)hand();unpack()}return}ticks++;
    const away=end()&&side()>0,T=away&&goal<.985?.9851:goal,G=away?0:goGoal,was=[t,go,spin];      // a turned tower turns back first, then the film goes on
    if(calm){t=goal;go=t<.99?0:goGoal;spin=spinTo;vt=vg=vs=0}
    else{[t,vt]=spring(t,vt,T,10,dt);if(Math.abs(T-t)<2e-5&&Math.abs(vt)<1e-4){t=T;vt=0}
      if(t<.99){go=0;vg=0}else{[go,vg]=spring(go,vg,G,9,dt);if(Math.abs(G-go)<5e-5&&Math.abs(vg)<2e-4){go=G;vg=0}}go=clamp(go);
      if(zoom!==zoomTo||lift!==liftTo){[zoom,zv]=spring(zoom,zv,zoomTo,9,dt);[lift,lv]=spring(lift,lv,liftTo,12,dt);if(Math.abs(zoomTo-zoom)<4e-4&&Math.abs(liftTo-lift)<2e-4){zoom=zoomTo;lift=liftTo;zv=lv=0}dirty=true}
      [spin,vs]=spring(spin,vs,spinTo,12,dt);if(Math.abs(spinTo-spin)<2e-4&&Math.abs(vs)<2e-3){spin=spinTo;vs=0}}
    const moved=t!==was[0]||go!==was[1]||spin!==was[2];if(moved)ahead=t<was[0]||spin<was[2]||go<was[1]?-1:1;
    speed=where()[0]==='o'?vs/TAU*O:where()[0]==='e'?vg*(E-1):vt*(J-1);
    still=moved&&Math.abs(speed)>.8?0:still+dt;const s0=settle;settle=clamp(settle+(still>.12?dt/.45:-dt/.16));if(settle!==s0)dirty=true;
    if(fade<1){fade=Math.min(1,fade+dt/.18);dirty=true}
    if(!dead){hand();unpack();
      const q=now(),soon=pairAt(q.kind,q.at+speed*.09),has=k=>!k||big.get(k)?.done,any=x=>big.get(x.a)?.done||big.get(x.b)?.done,to=any(q)&&(Math.abs(speed)<6?has(q.p<.5?q.a:q.b):any(soon))?1:0,s=sharp;      // sharpness comes and goes quietly, and leaves before the full pictures run out
      if(!any(q))sharp=0;else sharp=clamp(sharp+(to?dt/.28:-dt/.09));if(sharp!==s)dirty=true}
    if(view_?.kind==='gl'&&Math.abs(speed)>1){heavy+=dt>.03?1:-.5;if(heavy<0)heavy=0;if(heavy>24&&ease>.5){ease=Math.max(.5,ease*.8);heavy=0}}if(ease<1)size();
    if(ticks%6===0)load();if(still>.5&&ticks%20===0)behind(drawn);if(dead)behind(now().a);
    if(moved||dirty){dirty=false;draw();const v=t+go;if(v!==told||floor!==null){told=v;tell(v)}}
  }
  load();timer=setInterval(()=>{if(opened_)clearInterval(timer);else gate()},500);tick(performance.now());
  const home=()=>{spinTo=Math.round(spinTo/TAU)*TAU;zoomTo=1;liftTo=0;if(calm)zoom=1,lift=0};
  return{
    opened,canTurn:O>0,canEnter:E>0,width,
    to:v=>{goal=clamp(v);goGoal=E?clamp(v-1):0;if(goGoal>0||goal<.985)home()},jump:v=>{goal=t=clamp(v);goGoal=go=E?clamp(v-1):0;vt=vg=vs=0;if(go>0||t<.985){home();spin=spinTo;zoom=1;lift=zv=lv=0}settle=1;still=1;cut=true;dirty=true;orderKey='';load()}, // 0 to 1 builds the tower, 1 to 2 flies into the lobby
    turn:a=>{if(O)spinTo+=a},face:home,zoom:k=>zoomBy(zoomTo*k),pan:px=>{if(zoomTo>1){zoomBy(zoomTo,liftTo+px/(plain().H*zoomTo));lift=liftTo;lv=0}},far:()=>zoomTo<=1,close:()=>zoomTo>=MOST-.001,atHome:()=>zoomTo<=1&&Math.abs(Math.sin(spinTo/2))<.004,angle:()=>spin,
    floor:f=>{if(f!==floor){floor=f;dirty=true;if(f!==null)nearer=1.9}},pick,anchor:f=>{const v=view(),b=fit(),[lo,hi]=level(f);return[[lo[0],lo[1]],[hi[0],lo[1]],[hi[0],hi[1]],[lo[0],hi[1]]].map(p=>project([...p,(lo[2]+hi[2])/2],v,b)).sort((a,b)=>b[0]-a[0])[0]},
    onDraw:f=>{tell=f;told=-1;dirty=true},live:v=>{live=v;dirty=true;if(v){rest(false);load()}},rest,
    // for journey.js: the camera, the place of the picture on the page, and moving it. pose: { box, dim, quads } or null
    view,box:plain,seen:()=>closer(),near:k=>{nearer=k},hold:()=>{if(O)spinTo=Math.round((spin+vs*.08)/TAU*O)/O*TAU},pose:p=>{pose=p;if(p&&live)draw();else dirty=true},
    state:()=>({t,go,spin,zoom,drawn,loaded:Math.max(small?.blob.size||0,full.blob.size),bits:big.size,failed,width,sharp,shown:Math.round(Math.max(little.get(drawn)?.w||0,(big.get(drawn)?.w||0)*(sharp>.5))),at:now(),near:little.size,paths:paths.size,stage:view_?.kind,workers:crew.length,packed:sets.reduce((n,s)=>n+s.bytes,0)/1e6,memory:megs+shell()+sets.reduce((n,s)=>n+s.bytes,0)/1e6+paths.size*.115,jobs:jobs.size}),
    _hold:(kind,at)=>{held=kind?[kind,at]:null;orderKey='';dirty=true}, // for tests: stand still between two pictures
    _put:async(k,b)=>{const a=b.arrayBuffer?await b.arrayBuffer():b;full.blob.set(k,a);full.bytes+=a.byteLength;dirty=true}
  };
}

// ====================================================================== stages: the graphics card, or a plain canvas where there is none
function glStage(canvas,force){
  const gl=canvas.getContext('webgl2',{alpha:false,antialias:false,depth:false,stencil:false,powerPreference:'high-performance',failIfMajorPerformanceCaveat:!force});if(!gl)return null;
  const program=(vs,fs)=>{const p=gl.createProgram();for(const [t,s] of[[gl.VERTEX_SHADER,vs],[gl.FRAGMENT_SHADER,fs]]){const h=gl.createShader(t);gl.shaderSource(h,'#version 300 es\nprecision highp float;\n'+s);gl.compileShader(h);gl.attachShader(p,h)}gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p)||'shader');
    const u={};for(let i=0,n=gl.getProgramParameter(p,gl.ACTIVE_UNIFORMS);i<n;i++){const a=gl.getActiveUniform(p,i).name;u[a.replace('[0]','')]=gl.getUniformLocation(p,a)}return{p,u}};
  let film,face,slab;
  try{
    film=program('uniform vec4 box;uniform vec2 screen;out vec2 at;void main(){vec2 c=vec2(gl_VertexID&1,gl_VertexID>>1);at=c;vec2 q=(box.xy+c*box.zw)/screen;gl_Position=vec4(q.x*2.-1.,1.-q.y*2.,0,1);}',
    `in vec2 at;out vec4 color;uniform sampler2D A,B,FA,FB,path;uniform float p,sharp,alpha;uniform ivec4 have;      // have: second picture, sharp first, sharp second
    float in_(vec2 v){vec2 s=step(vec2(0),v)*step(v,vec2(1));return s.x*s.y;}
    void main(){
      if(have.x==0){vec3 c=texture(A,at).rgb;if(have.y>0)c=mix(c,texture(FA,at).rgb,sharp);color=vec4(c,alpha);return;}
      vec3 m=texture(path,at).xyz;vec2 a=at-m.xy*p,b=at+m.xy*(1.-p);
      float w=mix(smoothstep(.44,.56,p),p,smoothstep(.15,.85,m.z)),ia=in_(a),ib=in_(b);      // where the way is not sure, the nearer picture instead of both
      if(ia<ib)w=1.;else if(ib<ia)w=0.;
      vec3 c=mix(texture(A,a).rgb,texture(B,b).rgb,w);
      if(have.y+have.z>0){float f=have.y>0&&have.z>0?w:float(have.z);c=mix(c,mix(texture(FA,a).rgb,texture(FB,b).rgb,f),sharp);}
      color=vec4(c,alpha);
    }`);
    face=program('uniform vec2 q[4],screen;void main(){vec2 lo=min(min(q[0],q[1]),min(q[2],q[3]))-4.,hi=max(max(q[0],q[1]),max(q[2],q[3]))+4.,p=mix(lo,hi,vec2(gl_VertexID&1,gl_VertexID>>1))/screen;gl_Position=vec4(p.x*2.-1.,1.-p.y*2.,0,1);}',
    `uniform vec2 q[4],screen;uniform float thick;uniform int line;out vec4 color;
    void main(){
      vec2 p=vec2(gl_FragCoord.x,screen.y-gl_FragCoord.y);float d=1e9,s=1e9,o=1e9;
      for(int i=0;i<4;i++){vec2 a=q[i],e=q[(i+1)%4]-a,v=p-a;d=min(d,length(v-e*clamp(dot(v,e)/max(dot(e,e),1e-6),0.,1.)));float c=(e.x*v.y-e.y*v.x)/max(length(e),1e-6);s=min(s,c);o=min(o,-c);}
      if(line==1){color=vec4(1.,.886,.698,.95*clamp(thick*.5+.5-d,0.,1.));return;}
      color=vec4(vec3(1.,.698,.337)*.34*clamp(max(s,o)+.5,0.,1.),1.);
    }`);
    slab=program('uniform vec3 P[4],T[4];uniform vec2 screen;out vec3 at;out vec2 st;void main(){vec3 p=P[gl_VertexID];at=T[gl_VertexID];st=vec2(gl_VertexID&1,gl_VertexID>>1);gl_Position=vec4(p.x*2./screen.x-p.z,p.z-p.y*2./screen.y,0,p.z);}',
    `in vec3 at;in vec2 st;out vec4 color;uniform sampler2D A,FA;uniform int kind;uniform float glow,shade,alpha,sharp;      // a side of a floor, cut out of the picture: every point looks up where it was
    void main(){
      vec2 e=min(st,1.-st)/max(fwidth(st),vec2(1e-6));float edge=min(e.x,e.y),line=1.-smoothstep(.5,2.,edge);vec3 lamp=vec3(1.,.72,.38),c;
      if(kind==0){vec2 uv=at.xy/at.z;c=mix(texture(A,uv).rgb,texture(FA,uv).rgb,sharp);float l=dot(c,vec3(.3,.59,.11));c=(c+lamp*glow*(.1+.75*smoothstep(.16,.62,l)))*shade;c=mix(c,vec3(1.,.9,.72),line*min(glow,1.)*.85);}
      else if(kind==1){float g=.5+.5*st.y;c=mix(vec3(.10,.095,.10),lamp*.34,.35*glow)*shade*g;c=mix(c,vec3(1.,.9,.72),line*.6);}
      else if(kind==2){c=vec3(.953,.941,.918);}
      else{c=mix(vec3(.025,.04,.065),lamp*.42,(1.-abs(st.y-.5)*2.)*.55*glow);}
      color=vec4(c,alpha*smoothstep(0.,1.,edge+.35));
    }`);
  }catch(e){console.warn('film: '+e.message);return null}
  const none=gl.createTexture(),night=gl.createTexture(),vao=gl.createVertexArray(),box=[0,0,1,1],spare=[];gl.bindVertexArray(vao);
  const bind=(i,t)=>{gl.activeTexture(gl.TEXTURE0+i);gl.bindTexture(gl.TEXTURE_2D,t||none)},setup=()=>{for(const [k,v] of[[gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]])gl.texParameteri(gl.TEXTURE_2D,k,v)};
  bind(7,none);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(4));setup();bind(7,night);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array([13,24,38,255]));setup();
  gl.useProgram(film.p);['A','B','FA','FB','path'].forEach((n,i)=>gl.uniform1i(film.u[n],i));gl.useProgram(slab.p);gl.uniform1i(slab.u.A,0);gl.uniform1i(slab.u.FA,2);
  return{
    kind:'gl',glides:true,strips:w=>w>2000?4:w>1200?2:1,
    slot(w,h){const i=spare.findIndex(s=>s.tw===w&&s.th===h);if(i>=0){const s=spare.splice(i,1)[0];return{t:s.t,tw:w,th:h}}while(spare.length)gl.deleteTexture(spare.pop().t);const t=gl.createTexture();bind(7,t);gl.texStorage2D(gl.TEXTURE_2D,1,gl.RGBA8,w,h);setup();return{t,tw:w,th:h}},
    put(s,r,i){bind(7,s.t);gl.texSubImage2D(gl.TEXTURE_2D,0,0,i*(r.step||0),gl.RGBA,gl.UNSIGNED_BYTE,r.parts[i]);r.parts[i].close()},
    path(data,[w,h]){const t=gl.createTexture();bind(7,t);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA16F,w,h,0,gl.RGBA,gl.HALF_FLOAT,data);setup();release(data.buffer);return{t}},
    free(s){if(!s?.t)return;if(s.tw>700&&spare.length<2)spare.push(s);else{gl.deleteTexture(s.t);gl.flush()}},
    place(...b){box.splice(0,4,...b);gl.viewport(0,0,canvas.width,canvas.height)},
    draw({A,B,p,f,FA,FB,sharp,alpha}){
      const u=film.u;gl.useProgram(film.p);if(alpha<1){gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA)}else gl.disable(gl.BLEND);
      bind(0,A.t);bind(1,B?.t);bind(2,FA?.t);bind(3,FB?.t);bind(4,f?.t);gl.uniform4f(u.box,...box);gl.uniform2f(u.screen,canvas.width,canvas.height);gl.uniform1f(u.p,p);gl.uniform1f(u.sharp,sharp);gl.uniform1f(u.alpha,alpha);gl.uniform4i(u.have,+!!B,+!!(FA&&sharp),+!!(FB&&sharp),0);gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
    },
    dim(a){if(a<=0)return;gl.useProgram(film.p);gl.enable(gl.BLEND);gl.blendColor(0,0,0,Math.min(1,a));gl.blendFunc(gl.CONSTANT_ALPHA,gl.ONE_MINUS_CONSTANT_ALPHA);bind(0,night);gl.uniform4f(film.u.box,0,0,canvas.width,canvas.height);gl.uniform2f(film.u.screen,canvas.width,canvas.height);gl.uniform1f(film.u.alpha,1);gl.uniform4i(film.u.have,0,0,0,0);gl.drawArrays(gl.TRIANGLE_STRIP,0,4)},
    quad({P,T,kind,glow=0,shade=1,alpha=1},k,A,FA,sharp){const u=slab.u;gl.useProgram(slab.p);gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);bind(0,A?.t);bind(2,FA?.t);gl.uniform3fv(u.P,P.flatMap(([x,y,z])=>[x*k,y*k,z]));gl.uniform3fv(u.T,T.flat());gl.uniform2f(u.screen,canvas.width,canvas.height);gl.uniform1i(u.kind,kind);gl.uniform1f(u.glow,glow);gl.uniform1f(u.shade,shade);gl.uniform1f(u.alpha,alpha);gl.uniform1f(u.sharp,FA?sharp:0);gl.drawArrays(gl.TRIANGLE_STRIP,0,4)},
    tidy(){while(spare.length)gl.deleteTexture(spare.pop().t);gl.flush()},
    face(q,thick){const u=face.u;gl.useProgram(face.p);gl.enable(gl.BLEND);gl.uniform2fv(u.q,q.flat());gl.uniform2f(u.screen,canvas.width,canvas.height);gl.uniform1f(u.thick,thick);gl.uniform1i(u.line,0);gl.blendFunc(gl.ONE_MINUS_DST_COLOR,gl.ONE);gl.drawArrays(gl.TRIANGLE_STRIP,0,4);gl.uniform1i(u.line,1);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);gl.drawArrays(gl.TRIANGLE_STRIP,0,4)}
  };
}
function flatStage(canvas){                             // no graphics card: whole pictures only, as before, but with the same loading and memory
  const x=canvas.getContext('2d',{alpha:true});let b=[0,0,1,1];if(!x)return null;
  return{
    kind:'flat',glides:false,strips:()=>1,slot:()=>({}),put(s,r){s.m=r.parts[0]},path:()=>({}),free(s){s?.m?.close?.()},place(...n){b=n;x.imageSmoothingQuality='high'},
    draw({A,B,p,FA,FB,sharp,alpha}){const n=B&&p>.5,s=n?FB:FA;x.globalAlpha=alpha;if(!s||sharp<1)x.drawImage((n?B:A).m,...b);if(s){x.globalAlpha=alpha*sharp;x.drawImage(s.m,...b)}x.globalAlpha=1},
    dim(a){if(a<=0)return;x.globalAlpha=Math.min(1,a);x.fillStyle='#0d1826';x.fillRect(0,0,canvas.width,canvas.height);x.globalAlpha=1},
    quad({P,kind,glow=0,shade=1,alpha=1},k){const p=[0,1,3,2].map(i=>[P[i][0]/P[i][2]*k,P[i][1]/P[i][2]*k]);x.beginPath();p.forEach((q,i)=>x[i?'lineTo':'moveTo'](...q));x.closePath();x.globalAlpha=alpha;      // without a graphics card the floor is a plain lit shape
      if(kind===0){x.globalAlpha=alpha*Math.min(1,glow)*.5;x.fillStyle='#ffc98a'}else x.fillStyle=kind===1?'#1c1a1c':kind===2?'#f3f0ea':'#0a121c';x.fill();x.globalAlpha=alpha*Math.min(1,glow);x.strokeStyle='#ffe2b2';x.lineWidth=1.5*k;if(kind<2)x.stroke();x.globalAlpha=1},
    face(q,thick){x.lineWidth=thick;x.lineJoin='round';x.beginPath();q.forEach((p,i)=>x[i?'lineTo':'moveTo'](...p));x.closePath();x.globalCompositeOperation='screen';x.fillStyle='rgba(255,178,86,.34)';x.fill();x.globalCompositeOperation='source-over';x.strokeStyle='rgba(255,226,178,.95)';x.stroke()}
  };
}
