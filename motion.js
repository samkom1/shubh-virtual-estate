// The page between the film and the rooms: how each part arrives. It works from outside and only looks for the ids and classes that are there.
//   import { createMotion } from './motion.js'; createMotion();
// Everything runs once, on its way in. Nothing takes over the scrolling. With reduced motion this file does nothing at all.
const EASE='cubic-bezier(.2,.7,.2,1)',GLIDE='cubic-bezier(.3,.05,.15,1)';

export function createMotion({root=document,calm=matchMedia('(prefers-reduced-motion:reduce)').matches}={}){
  const html=document.documentElement,q=(s,e=root)=>e.querySelector(s),qa=(s,e=root)=>[...e.querySelectorAll(s)],stop=new AbortController(),undo=[],on=(t,type,f,o)=>t?.addEventListener(type,f,{signal:stop.signal,...o});
  if(calm||!Element.prototype.animate||!('IntersectionObserver'in window))return{destroy(){}};
  html.classList.add('m-on');
  const native=CSS.supports('animation-timeline','view()')&&CSS.supports('animation-range','exit 0% exit 100%'),running=new Set();
  const move=(e,frames,ms,delay=0,easing=EASE)=>{const a=e.animate(frames,{duration:ms,delay,easing,fill:'backwards'});running.add(a);a.finished.catch(()=>{}).finally(()=>running.delete(a));return a};

  // ---- arriving. A part waits unseen, and starts when a good piece of it is on the screen
  const waiting=new Map(),share=new Map(),seen=new IntersectionObserver(list=>{
    for(const {target:e,isIntersecting:in_,intersectionRatio:k,boundingClientRect:r} of list){const go=waiting.get(e),yes=in_&&k>=(share.get(e)||0);if(!go||!yes&&r.bottom>=0)continue;if(!yes&&!r.height&&!r.width)continue;arrive(e,yes)}      // already passed on the way down: simply there
  },{rootMargin:'0px 0px -14% 0px',threshold:[0,.5]});
  function arrive(e,show){const go=waiting.get(e);if(!go)return;waiting.delete(e);seen.unobserve(e);e.classList.remove('m-wait');if(show)go()}
  const part=(e,go,much)=>{if(!e)return;if(much)share.set(e,much);e.classList.add('m-wait');waiting.set(e,go);seen.observe(e);undo.push(()=>e.classList.remove('m-wait'))};
  on(root,'m-there',({target:t})=>{for(const e of[...waiting.keys()])if(t.contains(e))arrive(e,false)},{capture:true});      // the page got there in another way: simply there
  on(root,'focusin',({target:t})=>{for(const e of waiting.keys())if(e.contains(t))arrive(e,false)});      // the keyboard never lands on something unseen

  // ---- 1. from the lobby to the homes: the lift doors close
  const stick=q('#film>.stick');
  if(stick){
    const doors=document.createElement('div');doors.className='m-doors';doors.setAttribute('aria-hidden','true');doors.innerHTML='<i><b></b></i><i><b></b></i>';stick.append(doors);undo.push(()=>doors.remove());
    if(!native){                                      // older browsers: the same doors, moved from here
      const film=q('#film'),[l,r]=doors.children;let due=0;
      const f=()=>{due=0;const h=innerHeight,p=(h-film.getBoundingClientRect().bottom)/h,k=Math.min(1,Math.max(0,(p+.3)/.76)),x=(1-k*k*(3-2*k))*102,far=p>1.05;doors.style.visibility=k>0&&!far?'visible':'hidden';l.style.transform=`translateX(${-x}%)`;r.style.transform=`translateX(${x}%)`;l.firstChild.style.opacity=r.firstChild.style.opacity=1-Math.min(1,Math.max(0,(p-.44)/.34))};
      on(window,'scroll',()=>{due||=requestAnimationFrame(f)},{passive:true});on(window,'resize',f);f();
    }
  }

  // ---- 2. the homes. The headline rises like the floors of the tower, line after line
  function words(h){
    const text=h.textContent,list=text.trim().split(/\s+/);h.setAttribute('aria-label',text);
    h.innerHTML=list.map(w=>`<span class="m-word" aria-hidden="true"><span>${w.replace(/[&<]/g,c=>({'&':'&amp;','<':'&lt;'}[c]))}</span></span>`).join(' ');
    const lines=[];for(const w of h.children){const y=Math.round(w.getBoundingClientRect().top);let i=lines.findIndex(l=>Math.abs(l-y)<8);if(i<0)i=lines.push(y)-1;w.line=i}
    const back=()=>{h.removeAttribute('aria-label');h.textContent=text};undo.push(()=>{if(h.querySelector('.m-word'))back()});
    return Promise.allSettled([...h.children].map((w,i)=>move(w.firstChild,[{transform:'translateY(118%)'},{transform:'none'}],1000,w.line*130+i*22,GLIDE).finished)).then(back);
  }
  const homes=q('#homes');let sheet=null;      // the paper has to lie there before anything is drawn on it
  if(homes){
    part(q('.lead h2',homes),()=>words(q('.lead h2',homes)));
    part(q('.lead p',homes),()=>move(q('.lead p',homes),[{opacity:0},{opacity:1}],900,420,'linear'));
    // the rows are written from left to right, one below the other
    part(q('#rows'),()=>qa('#rows button').forEach((b,i)=>move(b,[{clipPath:'inset(-2px 100% -2px 0)'},{clipPath:'inset(-2px 0 -2px 0)'}],950,i*120,GLIDE)));
    part(q('#where'),()=>{move(q('#where'),[{opacity:0},{opacity:1}],700,150,'linear');const flat=q('#where .bay.on');if(flat)move(flat,[{transform:'scaleY(0)',transformOrigin:'50% 100%'},{transform:'none',transformOrigin:'50% 100%'}],700,600)});      // the chosen flat fills last
    // the sheet of paper unrolls
    part(q('#paper'),()=>{sheet=move(q('#paper'),[{clipPath:'inset(0 0 100% 0)'},{clipPath:'inset(0)'}],820,40,'cubic-bezier(.35,.1,.2,1)').finished.catch(()=>{})});
    plans(q('#viewer'));
  }

  // ---- 3. plans are drawn: walls one by one from the front door, then doors and windows, furniture, names
  function plans(viewer){
    if(!viewer)return;const drawn=new WeakSet();let there=false,now=null,first=true;viewer.classList.add('m-blank');undo.push(()=>viewer.classList.remove('m-blank'));
    const try_=()=>{const svg=q('.pv-sheet.pv-on svg',viewer);if(!there||!svg||drawn.has(svg))return;now?.();drawn.add(svg);viewer.classList.remove('m-blank');now=draw(svg,first?0:280);first=false};
    const eye=new IntersectionObserver(l=>{const r=l.at(-1);if(r.isIntersecting||r.boundingClientRect.bottom<0){eye.disconnect();there=true;if(r.isIntersecting)Promise.all([sheet,new Promise(f=>setTimeout(f,120))]).then(try_);else{const s=q('.pv-sheet.pv-on svg',viewer);if(s)drawn.add(s);viewer.classList.remove('m-blank')}}},{threshold:.12});
    const sheets=new MutationObserver(()=>{if(there&&!viewer.classList.contains('m-blank'))try_()});sheets.observe(viewer,{subtree:true,childList:true,attributes:true,attributeFilter:['class']});undo.push(()=>{eye.disconnect();sheets.disconnect();now?.()});
    eye.observe(viewer);for(const e of['pointerdown','wheel','keydown'])on(viewer,e,()=>now?.(),{passive:true});on(viewer,'focusin',()=>{if(viewer.classList.contains('m-blank')){there=true;try_();now?.()}});
  }
  function pieces(path){                              // cut the walls, one closed shape, into the straight strokes a pen would make
    const d=path.getAttribute('d')||'',p=(d.match(/-?[\d.]+/g)||[]).map(Number);if(!p.length||/[ACQSTHVacqsthvlm]/.test(d))return[];
    const uniq=a=>[...new Set(a)].sort((x,y)=>x-y),X=uniq(p.filter((_,i)=>i%2===0)),Y=uniq(p.filter((_,i)=>i%2)),shape=new Path2D(d),c=document.createElement('canvas').getContext('2d'),w=X.length-1,h=Y.length-1,full=[];
    for(let y=0;y<h;y++)for(let x=0;x<w;x++)full.push(c.isPointInPath(shape,(X[x]+X[x+1])/2,(Y[y]+Y[y+1])/2,'evenodd'));
    const out=[],free=(x,y)=>x>=0&&y>=0&&x<w&&y<h&&full[y*w+x];
    for(let guard=0;guard<240;guard++){let best=null,most=0;      // the longest stroke first
      for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(free(x,y)){let a=x;while(free(a+1,y))a++;let b=y;while(free(x,b+1))b++;for(const [x1,y1] of[[a,y],[x,b]]){const l=Math.max(X[x1+1]-X[x],Y[y1+1]-Y[y]);if(l>most){most=l;best=[x,y,x1,y1]}}}
      if(!best)break;let [x,y,a,b]=best;const wide=X[a+1]-X[x]>=Y[b+1]-Y[y],row=(j)=>{for(let i=x;i<=a;i++)if(!free(i,j))return false;return j>=0},col=i=>{for(let j=y;j<=b;j++)if(!free(i,j))return false;return i>=0};      // as thick as the wall is
      if(wide){while(row(b+1)&&Y[b+2]-Y[y]<=45)b++;while(y>0&&row(y-1)&&Y[b+1]-Y[y-1]<=45)y--}else{while(col(a+1)&&X[a+2]-X[x]<=45)a++;while(x>0&&col(x-1)&&X[a+1]-X[x-1]<=45)x--}
      for(let j=y;j<=b;j++)for(let i=x;i<=a;i++)full[j*w+i]=false;out.push([X[x],Y[y],X[a+1]-X[x],Y[b+1]-Y[y]])}
    return out;
  }
  function draw(svg,lead){
    const layer=n=>q(`[data-layer=${n}]`,svg),walls=layer('walls'),wall=walls&&q('path',walls),list=wall?pieces(wall):[],all=[];let over=false,pen;
    const end=()=>{if(over)return;over=true;all.forEach(a=>a.cancel());pen?.remove();svg.classList.remove('m-drawing')};
    if(list.length){
      pen=document.createElementNS('http://www.w3.org/2000/svg','g');pen.setAttribute('class','m-pen');
      let at=[list.reduce((m,r)=>Math.min(m,r[0]),1e9)+400,-1e3],left=[...list],t=0;const total=list.reduce((s,r)=>s+Math.max(r[2],r[3]),0);
      while(left.length){                             // the pen goes on with the stroke that begins nearest to where it is
        let best=null,g=1e9;for(const r of left)for(const far of[0,1]){const wide=r[2]>=r[3],s=wide?[r[0]+far*r[2],r[1]+r[3]/2]:[r[0]+r[2]/2,r[1]+far*r[3]],d=Math.hypot(s[0]-at[0],s[1]-at[1]);if(d<g){g=d;best=[r,far,wide]}}
        const [r,far,wide]=best;left.splice(left.indexOf(r),1);at=wide?[r[0]+(1-far)*r[2],r[1]+r[3]/2]:[r[0]+r[2]/2,r[1]+(1-far)*r[3]];
        const e=document.createElementNS('http://www.w3.org/2000/svg','rect');['x','y','width','height'].forEach((k,i)=>e.setAttribute(k,r[i]));e.style.transformOrigin=wide?(far?'100% 50%':'0 50%'):(far?'50% 100%':'50% 0');pen.append(e);
        const long=Math.max(r[2],r[3]),ms=140+long/total*1500;all.push(move(e,[{transform:wide?'scaleX(0)':'scaleY(0)'},{transform:'none'}],ms*1.5,lead+t,'cubic-bezier(.4,0,.3,1)'));t+=long/total*820;
      }
      walls.append(pen);svg.classList.add('m-drawing');
    }
    const show=(n,start,span)=>{const l=layer(n);if(!l)return;const kids=[...l.children];kids.forEach((k,i)=>all.push(move(k,[{opacity:0},{opacity:getComputedStyle(k).opacity}],360,lead+start+span*i/Math.max(1,kids.length),'linear')))};
    show('openings',760,260);show('furniture',900,520);const names=layer('labels');if(names)all.push(move(names,[{opacity:0},{opacity:1}],450,lead+1350,'linear'));
    Promise.allSettled(all.map(a=>a.finished)).then(end);return end;
  }

  // ---- 4. the open door: its light falls on the words, from the side where the door is
  const inside=q('#inside .words');
  if(inside){const h=q('h2',inside),p=q('p',inside);part(h,()=>move(h,[{clipPath:'inset(-10% 0 -25% 100%)'},{clipPath:'inset(-10% -5% -25% -5%)'}],1300,80,GLIDE));part(p,()=>move(p,[{opacity:0},{opacity:1}],900,700,'linear'))}

  // ---- 5. the penthouse. The picture opens at its horizon, the words come down from the sky
  const pent=q('#penthouse figcaption');
  if(pent){[...pent.children].forEach((e,i)=>part(e,()=>move(e,[{opacity:0,transform:`translateY(${-34+i*8}px)`},{opacity:1,transform:'none'}],1100,i*110)));
const m=q('#penthouse img');part(m,()=>move(m,[{clipPath:'inset(58.4% 100% 41.2% 0)',easing:'cubic-bezier(.5,0,.3,1)'},{clipPath:'inset(58.4% 0 41.2% 0)',offset:.3,easing:GLIDE},{clipPath:'inset(0)'}],1900,0,'linear'),.5)}      // first a line of light along the horizon

  // ---- 6. asking about a home: the card is handed over
  const card=q('#enquire .panel');if(card)part(card,()=>move(card,[{opacity:0,transform:'translateX(64px)'},{opacity:1,transform:'none'}],1000,60));

  // ---- answers to the pointer: light spreads from the point where it enters
  on(root,'pointerover',e=>{
    const b=e.target.closest?.('.primary,#rows button');if(!b||b.contains(e.relatedTarget)||e.pointerType==='touch')return;const r=b.getBoundingClientRect(),x=e.clientX-r.left,y=e.clientY-r.top;
    b.style.setProperty('--x',x+'px');b.style.setProperty('--y',y+'px');b.style.setProperty('--far',Math.hypot(Math.max(x,r.width-x),Math.max(y,r.height-y))+2+'px');
  });
  on(root,'pointerout',e=>{const b=e.target.closest?.('.primary,#rows button');if(!b||b.contains(e.relatedTarget))return;const r=b.getBoundingClientRect();b.style.setProperty('--x',Math.min(r.width,Math.max(0,e.clientX-r.left))+'px');b.style.setProperty('--y',Math.min(r.height,Math.max(0,e.clientY-r.top))+'px')});

  return{native,destroy(){stop.abort();seen.disconnect();running.forEach(a=>a.cancel());undo.reverse().forEach(f=>f());waiting.clear();html.classList.remove('m-on')}};
}
