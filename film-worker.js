// Helper for film.js: loads and unpacks away from the page, so scrolling never waits for it.
// film.js also imports these functions directly. Where a host forbids workers, the same code runs in the page.
const WEBP={type:'image/webp'};
export const release=b=>{try{b.transfer?.(0)}catch{}};      // give the memory back now, not when the browser tidies up

// ---- loading. `give` receives [name, ArrayBuffer] pairs as they arrive
export async function bring({url,as,name,items=[],part,high},give,signal){
  const from=items[0]?.[1]??0,last=items.at(-1),r=await fetch(url,{signal,priority:high?'high':'auto',headers:part?{Range:`bytes=${from}-${last[1]+last[2]-1}`}:{}});
  if(!r.ok)throw Error(r.status+' '+url);
  if(as==='file'){give([[name,await r.arrayBuffer()]]);return}
  if(as==='json'){give(Object.entries(await r.json()).map(([k,b])=>[k,Uint8Array.from(atob(b),c=>c.charCodeAt(0)).buffer]));return}
  // Binary bundle. A host that ignores the range sends the whole file (200): then every picture in it is used as it streams in.
  const some=r.status===206,list=some?items:part?.all??items,base=some?from:0;let have=[],size=0,start=base,n=0;const reader=r.body.getReader();
  for(;;){
    const {done,value}=await reader.read();if(value){have.push(value);size+=value.length}
    const out=[];
    while(n<list.length&&list[n][1]+list[n][2]<=start+size){
      if(have.length>1){const all=new Uint8Array(size);let o=0;for(const c of have){all.set(c,o);o+=c.length}have=[all]}
      const [k,at,len]=list[n++];out.push([k,have[0].slice(at-start,at-start+len).buffer]);
      if(n===list.length||list[n][1]+list[n][2]>start+size){const cut=at+len-start;have=[have[0].slice(cut)];start+=cut;size-=cut}
    }
    if(out.length)give(out,!some&&!!part);if(done)break;
  }
  if(n<list.length)throw Error('short '+url);
}

// ---- unpacking a picture, already in the size of the screen and in strips, so each hand-over to the graphics card is short
export async function open({data,width,strips=1}){
  let m,d,frame;const o={premultiplyAlpha:'none'},size=width?{...o,resizeWidth:width,resizeHeight:Math.round(width*9/16),resizeQuality:'high'}:o;
  if(0)try{d=new ImageDecoder({data,...WEBP});frame=(await d.decode()).image;m=await createImageBitmap(frame,size)}catch{}finally{frame?.close();d?.close()}
  if(!m){const blob=new Blob([data],WEBP);try{m=await createImageBitmap(blob,size)}catch{m=await createImageBitmap(blob)}}
  const w=m.width,h=m.height;if(strips<2)return{w,h,parts:[m]};
  const step=Math.ceil(h/strips),parts=await Promise.all(Array.from({length:strips},(_,i)=>createImageBitmap(m,0,i*step,w,Math.min(step,h-i*step),o)));m.close();return{w,h,step,parts};
}

// half floats: two bytes per number are plenty here
const F=new Float32Array(1),I=new Uint32Array(F.buffer),half=v=>{F[0]=v;const b=I[0],e=(b>>>23&255)-112,m=b>>>13&1023,s=b>>>16&32768;return e<1?e<-10?s:s|(m|1024)>>1-e:s|e<<10|m};
// ---- unpacking one motion field: three planes of differences, see make_motion.py
export async function field({data,grid:[w,h]}){
  const top=new DataView(data).getFloat32(0,true),raw=new Uint8Array(await new Response(new Response(new Uint8Array(data,4)).body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()),n=w*h,out=new Uint16Array(n*4);
  for(let c=0;c<3;c++)for(let y=0,i=0,first=0;y<h;y++){let v=0;for(let x=0;x<w;x++,i++){const d=raw[c*n+i];v=x?v+d&255:first=first+d&255;const q=v>127?v-256:v;out[i*4+c]=half(c===2?v/120:Math.sign(q)*(q/127)**2*top/(c?1440:2560))}}
  release(raw.buffer);  return{out};
}

if(typeof WorkerGlobalScope!=='undefined'&&self instanceof WorkerGlobalScope){
  const stops=new Map();
  onmessage=async({data:{id,op,arg}})=>{
    if(op==='stop')return stops.get(arg)?.abort();
    try{
      if(op==='bring'){const c=new AbortController();stops.set(id,c);try{await bring(arg,(items,whole)=>postMessage({id,items,whole},items.map(i=>i[1])),c.signal)}finally{stops.delete(id)}postMessage({id,done:true})}
      else if(op==='open'){const done=await open(arg);release(arg.data);postMessage({id,done},done.parts)}
      else{const done=await field(arg);release(arg.data);postMessage({id,done},[done.out.buffer])}
    }catch(e){postMessage({id,wrong:String(e)})}
  };
  postMessage({ready:true});
}
