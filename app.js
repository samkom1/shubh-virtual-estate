import {createFilm} from './film.js?v=26dec2330';import {cast,choose,host_} from './rahul.js';import {createWho} from './who.js';import {createAssistants} from './assistants.js';import {createParts} from './parts.js';import {createPlanViewer} from './plan-viewer.js';import {createGuide} from './guide.js';import {createStage} from './stage.js';import {createSound} from './sound.js';import {createLift} from './lift.js';import {loadSettings,applySettings,isSampleNumber} from './settings.js';import {loadUnits} from './units.js';import {createEnquiry} from './enquiry.js';import {openBrochure} from './brochure.js';import {showRera} from './rera.js';import {createAsk} from './ask.js';import {createPitch,RULES} from './pitch.js';import {createSaved} from './saved.js';import {createShortlist} from './shortlist.js';import {createJourney} from './journey.js';import {loadProject,showProject} from './project.js';import {addLead,addQuestion,onChange} from './demo.js';
const loadsFacts=loadProject(),settings=await loadSettings(),units=await loadUnits('units.json',{priceText:settings.prices.text}),clean=s=>String(s).replace(/[&<>]/g,c=>`&#${c.charCodeAt(0)};`);applySettings(settings);const demo=settings.demoDashboard===true&&units.sample;if(demo){if(/^(localhost|127\.0\.0\.1)$/.test(location.hostname))settings.enquiry.address='';let old=false;const fresh=()=>{if(old&&!document.hidden)location.reload()};onChange(k=>{if(k===''||k==='homes'||k==='project'){old=true;fresh()}});document.addEventListener('visibilitychange',fresh);document.querySelector('footer nav').insertAdjacentHTML('beforeend','<a href="dashboard.html">Builder dashboard (demo)</a>')}
showRera(document.querySelector('#rera'),settings,units.sample);
const saved=createSaved({known:id=>units.unit(id)?.id===id}),rooms=await fetch('assets/plans/homes.json').then(r=>r.json()).catch(()=>[]);
const q=(s,e=document)=>e.querySelector(s),qa=(s,e=document)=>[...e.querySelectorAll(s)],pad=n=>String(n).padStart(2,'0'),clamp=(v,a=0,b=1)=>Math.min(b,Math.max(a,v)),calm=matchMedia('(prefers-reduced-motion:reduce)').matches;
const film$=q('#film'),stick=q('.stick'),reel=q('#reel'),planBox=q('#plan'),roomBox=q('#room'),dialog=q('#floors'),BUILD=9,HOLD=1.1,FLY=4.6,REST=.6; // film section in screen heights: tower rises, stands still, camera flies in, lobby
let film,tour,t=0,floor=null,seen=-1,openFloor=1,unit=5,over=null,stop='',flat='F01-05',back=null,shine=0;
const ready=await fetch('assets/homes/index.json').then(r=>r.json()).catch(()=>({})); // homes with finished 360 pictures: plan room -> spot. Written by homes.py

// ---- homes. Sample data: [left, right, bedrooms] in metres from the middle of the tower
const LOW=[[-21,-11,2],[-11,-5,1],[-5,5,2],[5,11,1],[11,21,2],[-21,-11.5,2],[-11.5,-6.5,1],[.5,5.5,1],[5.5,11.5,1],[11.5,21,2]],HIGH=[[-21,-7,3],[-7,7,3],[7,21,3],[-21,-6.5,3],[.5,10.75,2],[10.75,21,2]];
const on=f=>f<8?LOW:HIGH,fronts=f=>f<8?5:3,type=n=>n+' BHK'+(n===3?' Premium':''),code=(f,u)=>f>18?'PH':`F${pad(f)}-${pad(u)}`,DRAWN={'F01-05':69.12,'F01-02':41.61,'F14-02':96.95},carpet=(f,u)=>{const [a,b]=on(f)[u-1];return DRAWN[code(f,u)]||(b-a)*8.75*.79},ft=m=>Math.round(m*10.76391).toLocaleString('en-IN');
const status=(f,u)=>units.word(code(f,u)),ask=id=>units.unit(id)?.status==='sold'?'Ask about a similar home':'Enquire';
const HOMES=[{id:'F01-02',name:'1 BHK',floors:'Floors 1 to 7',f:1,u:2},{id:'F01-05',name:'2 BHK',floors:'All floors up to 18',f:1,u:5},{id:'F14-02',name:'3 BHK Premium',floors:'Floors 8 to 18',f:14,u:2},{id:'PH',name:'Penthouse',floors:'Floors 19 and 20'}];
const about=f=>f===0?'Lobby':f>18?'Penthouse':`${on(f).length} homes`,label=f=>f===0?'Ground':'Floor '+f;
function plate(f,sel,tap){
  if(f>18)return'<div class="plate top"><div class="bay on" style="inset:0"><b>Penthouse</b>One home, two floors</div></div>';
  const cut=fronts(f);return`<div class="plate">${on(f).map(([a,b,n],i)=>{const s=`top:${i<cut?56.25:0}%;height:43.75%;left:${(a+21)/42*100}%;width:${(b-a)/42*100}%`,c=`<b>${pad(i+1)}</b>${n} BHK`,st=status(f,i+1),free=st==='Available';return tap?`<button class="bay${i+1===sel?' on':''}${free?'':' taken'}" data-go="u${i+1}" aria-pressed="${i+1===sel}" aria-label="Flat ${i+1}, ${n} BHK, ${st}" style="${s}">${c}${free?'':`<small>${st}</small>`}</button>`:`<div class="bay${i+1===sel?' on':''}" style="${s}">${c}</div>`}).join('')}<div class="core" style="left:${f<8?34.524:34.524}%;width:16.667%;height:43.75%">Lifts</div><div class="hall" style="top:43.75%;height:12.5%">Corridor</div></div>`;
}
const front='<div class="front"><span>This side faces the front</span><span>42 m wide</span></div>';
const viewer=createPlanViewer(q('#viewer'),{base:'assets/plans/',walkable:ready,onWalk:(h,v)=>room(h.startsWith('PH')?'PH':h,v)});
const offer=id=>(ready[id]?`<button class="primary" data-go="in-${id}">Walk inside</button><button class="link" data-go="enquire-${id}">${ask(id)}</button>`:`<button class="primary" data-go="enquire-${id}">${ask(id)}</button>`),paper=id=>`<button class="link plain" data-go="brochure-${id}">Download brochure</button><button class="link plain" data-save="${id}">Save</button>`;
function home(id,at){ // at: the flat the visitor came from, when the plan of a similar one is shown
  const h=HOMES.find(x=>x.id===id),f=at?.f??h.f,u=at?.u??h.u,c=h.u?code(f,u):id;qa('#rows button').forEach(b=>{const s=b.dataset.go==='h-'+id;b.setAttribute('aria-selected',s);b.tabIndex=s?0:-1});const shown=viewer.show(id);
  q('#where').innerHTML=plate(f||19,u)+`<p>${h.u?c===id?`Shown here: floor ${f}, flat ${pad(u)}. ${status(f,u)}.`:`Your choice: floor ${f}, flat ${pad(u)}. ${status(f,u)}. The plan shows a similar ${h.name}, floor ${h.f}, flat ${pad(h.u)}.`:'Floors 19 and 20, with a terrace and pool.'}</p>`;
  q('#offer').innerHTML=offer(c)+(c!==id&&ready[id]?`<button class="link" data-go="in-${id}">Walk through the similar home</button>`:'')+(h.u?`<button class="link" data-go="plan-${c}">See the whole floor</button>`:'<button class="link" data-go="penthouse">See the terrace</button>')+paper(c);saved.paint(q('#offer'));
  return shown;
}
q('#rows').innerHTML=HOMES.map(h=>`<button role="tab" aria-controls="paper" data-go="h-${h.id}"><b>${h.name}</b><span>${h.floors}</span></button>`).join('');
const firstPlan=home('F01-05'); // at once, so the sections below do not move later
q('#rows').addEventListener('keydown',e=>{const d={ArrowDown:1,ArrowRight:1,ArrowUp:-1,ArrowLeft:-1}[e.key];if(!d)return;e.preventDefault();const all=qa('#rows button'),n=all[(all.indexOf(document.activeElement)+d+all.length)%all.length];act(n.dataset.go);n.focus()});
const pickUnit=q('[name=unit]');pickUnit.innerHTML='<option>Any home</option>'+HOMES.map(h=>`<option value="${h.id}">${h.name}</option>`).join('');

// ---- Meera, the guide. Add a clip's name to `clips` when its video is in assets/guide
const SAYS={lobby:'Hello, and welcome to Shubh Virtual Estate. This is the lobby, with warm light and pale stone around you. Take a moment to look about. When you are ready, choose a floor, and I will show you a home.',
  flat05:[[1.7,'Come in, this is Flat 05.'],[5.6,'The living room opens to the balcony'],[7.5,'through a wall of glass.'],[9.7,'The kitchen is just behind you,'],[11.4,'by the front door.'],[13.5,'There are two bedrooms,'],[14.8,'and the main one looks out to the front.']].map(([t,text])=>({t,text})),
  '1bhk':'This is our one-bedroom home. You cook, eat and relax in one open space, so it feels easy to live in. The bedroom sits quietly at the front. And here, just off the living room, is a balcony for your morning tea.',
  '3bhk':'Here is the three-bedroom Premium home. The living and dining space runs from the front door to the balcony. Your main bedroom has its own wardrobe room, bathroom and balcony. The other two bedrooms sit together, down a short passage.',
  penthouse:'Welcome to the penthouse. It takes up two full floors. Down here, you have the living rooms, the kitchen, and a long pool on the terrace. Upstairs are four bedrooms and a family lounge. Walk around, and take your time.'};
const guide=createGuide(document.body,{captions:SAYS,clips:[],still:'assets/guide/meera.webp'}),met=new Set();let bye=0,near='',early=false;
// Meera inside the rooms: films in the exact frame of the 360 view. The view turns by itself from one to the next
const SCENES={'F01-02':[{clip:'1bhk-1',at:'living-1',yaw:2,pitch:-9,fov:66,lines:[[.75,'Come in, come in!'],[3.1,'Kitchen, dining, living, all in one open space.'],[6.3,'And this way? My favourite part.'],[8.4,'Come!']].map(([t,text])=>({t,text})),ask:{t:8.3,wait:true,items:[['next','Follow Meera'],['free','Look around myself']]},after:{yaw:158,pitch:-9,by:-204}},
  {clip:'1bhk-2',at:'living-1',yaw:158,pitch:-9,fov:66,lines:[[1.4,'There you are.'],[3,'See that balcony?'],[4.7,'Imagine your morning tea, right there.'],[7.5,'Honestly? This is my favourite spot.'],[10.1,'Go on, look around.']].map(([t,text])=>({t,text})),ask:{t:10,wait:true,items:[['round','Show me this home'],['free','Look around myself']]}}],
 'F01-05':[{clip:'2bhk-1',at:'dining-1',yaw:180,pitch:-9,fov:66,lines:[[.5,'Come in!'],[2.1,'Now, this is space.'],[4,'Just look at it! Glass, from wall to wall.'],[8.7,'Slow Sundays, family over, and still a room for guests.'],[12.1,'Go on, explore!']].map(([t,text])=>({t,text})),ask:{t:12,wait:true,items:[['round','Show me this home'],['free','Look around myself']]}}],
 'F14-02':[{clip:'3bhk-1',at:'dining-1',yaw:182,pitch:-9,fov:66,lines:[[2.7,'You came!'],[4.2,'Look at that. The whole city, at your feet.'],[7.9,'And your bedroom?'],[9,'Its own dressing room, its own bath, its own balcony.'],[12.1,'Can you find it?']].map(([t,text])=>({t,text})),ask:{t:12,wait:true,items:[['round','Show me the whole home'],['free','I will find it']]}}],
 PH:[{clip:'ph-1',at:'living-1',yaw:105,pitch:-9,fov:66,lines:[[2,'Shh... listen.'],[5,'Nothing above you. Only sky.'],[8.6,'And your pool, fourteen metres, right outside the window.'],[12.8,'Take your time.']].map(([t,text])=>({t,text})),ask:{t:12.7,wait:true,items:[['round','Show me the penthouse'],['free','Look around myself']]}}],
 LOBBY:[{clip:'lobby-1',at:'lobby-1',yaw:0,pitch:-9,fov:66,lines:[[3.8,'Oh, hello! You’re here!'],[6.9,'I’m Meera. Welcome to Shubh Virtual Estate!'],[9.7,'I have four homes to show you.'],[11.4,'And one of them, I think, is yours.'],[13.2,'Come, let’s go up!']].map(([t,text])=>({t,text})),ask:{t:13,wait:true,items:[['round','See the lobby on the way'],['up','Straight to the lift']]}}]};
// the attendant of the lobby, some moments after the tour has begun
const STAFF={clip:'staff-1',who:'The attendant',at:'lobby-1',yaw:310,pitch:-9,fov:66,lines:[[5.2,'Hello! Do you want something?'],[7.5,'Tea... coffee... or juice?']].map(([t,text])=>({t,text})),ask:{t:9.3,wait:true,items:[['go','Move forward']]}};
// after the lounge she takes the visitor by the hand to the lifts. The film begins in the lounge and ends in front of the lift doors
const FETCH={clip:'lift-1',at:'lounge-1',yaw:348,pitch:-9,fov:66,lines:[[3.5,'Oh! Come this way.'],[6.2,'']].map(([t,text])=>({t,text})),to:{t:10.6,at:'lifts-1',yaw:0}};
// the short films on the way round a home: Meera, the attendant, Meera. Written by films15.py from room_films.json
/*WALKS*/const WALKS={
 "F01-02":[
 {"clip":"room-1bhk-a","at":"kitchen-1","yaw":108,"pitch":-9,"fov":66,"lines":[{"t":0.9,"text":"Cook here!"},{"t":2.9,"text":"Eat there!"},{"t":4.0,"text":"And crash... here!"},{"t":6.6,"text":"One open room, seven metres long!"},{"t":9.7,"text":"So whoever cooks, never misses the gossip."},{"t":12.1,"text":"Bedroom is next. Come!"}]},
 {"clip":"room-1bhk-b","who":"The attendant","at":"bed-1","yaw":62,"pitch":-9,"fov":66,"lines":[{"t":2.5,"text":"Found you!"},{"t":6.3,"text":"Tea, coffee... or juice?"},{"t":10.0,"text":"And the bathroom? Just next door."}],"ask":{"t":11.6,"wait":true,"items":[["go","Move forward"]]}},
 {"clip":"room-1bhk-c","at":"balcony-1","yaw":92,"pitch":-18,"fov":66,"lines":[{"t":0.7,"text":"Slide this door, and the living room just keeps going, out here."},{"t":5.7,"text":"Morning coffee, trees in front..."},{"t":8.7,"text":"and this chair. Mine!"},{"t":11.0,"text":"Okay, okay... we can share."}]}],
 "F01-05":[
 {"clip":"room-2bhk-a","at":"window-1","yaw":62,"pitch":-12,"fov":66,"lines":[{"t":1.2,"text":"Six metres wide, this living room."},{"t":3.8,"text":"Books on that side, television there,"},{"t":6.2,"text":"and a balcony along the whole window."},{"t":8.5,"text":"And this corner? Taken."},{"t":10.8,"text":"I’m testing it... for you."}]},
 {"clip":"room-2bhk-b","who":"The attendant","at":"master-1","yaw":345,"pitch":-9,"fov":66,"lines":[{"t":1.9,"text":"Knock, knock!"},{"t":3.1,"text":"Your main bedroom!"},{"t":4.5,"text":"Four wardrobe doors, all yours."},{"t":6.9,"text":"A whole wall of window, right behind you."},{"t":9.4,"text":"Only one thing missing..."},{"t":10.8,"text":"tea, coffee or juice?"}],"ask":{"t":12.2,"wait":true,"items":[["go","Move forward"]]}},
 {"clip":"room-2bhk-c","at":"kitchen-1","yaw":40,"pitch":-9,"fov":66,"lines":[{"t":0.7,"text":"Your kitchen!"},{"t":1.9,"text":"Hob, sink, oven, all within reach."},{"t":5.0,"text":"And the dining table? Two steps away."},{"t":8.2,"text":"So dinner stays hot,"},{"t":9.4,"text":"and nobody sees your midnight snacks."},{"t":12.1,"text":"One bedroom left. Come!"}]}],
 "F14-02":[
 {"clip":"room-3bhk-a","at":"master-1","yaw":232,"pitch":-9,"fov":66,"lines":[{"t":1.9,"text":"You found it!"},{"t":2.9,"text":"Your main bedroom."},{"t":4.4,"text":"Your own balcony, with the whole city."},{"t":7.5,"text":"Your own dressing room, your own bathroom."},{"t":10.7,"text":"Honestly... would you ever leave?"}]},
 {"clip":"room-3bhk-b","who":"The attendant","at":"bed3-1","yaw":140,"pitch":-9,"fov":66,"lines":[{"t":2.6,"text":"Sorry! I dropped a spoon."},{"t":5.1,"text":"Bedroom three! For your guests, your children..."},{"t":8.3,"text":"or just for hiding."},{"t":9.8,"text":"City view included."},{"t":11.4,"text":"Tea, coffee or juice?"}],"ask":{"t":12.6,"wait":true,"items":[["go","Move forward"]]}},
 {"clip":"room-3bhk-c","at":"balcony-1","yaw":100,"pitch":-14,"fov":66,"lines":[{"t":2.4,"text":"Fourteen floors up!"},{"t":3.9,"text":"The city, the garden, the water below, all your view."},{"t":7.7,"text":"Your living room, just one step away."},{"t":10.0,"text":"And nobody finds me here."},{"t":11.8,"text":"Well... except you."}]}],
 "PH":[
 {"clip":"room-ph-a","at":"lounge-1","yaw":130,"pitch":-9,"fov":66,"lines":[{"t":1.0,"text":"Your family lounge, upstairs!"},{"t":3.0,"text":"Movie nights here, the whole city there,"},{"t":5.0,"text":"and your living room right below."},{"t":7.0,"text":"What’s missing?"},{"t":8.2,"text":"Music!"},{"t":11.3,"text":"Come on, dance with me!"}]},
 {"clip":"room-ph-b","who":"The attendant","at":"kitchen-1","yaw":5,"pitch":-9,"fov":66,"lines":[{"t":2.4,"text":"Finally!"},{"t":3.7,"text":"Your kitchen!"},{"t":6.3,"text":"Bigger than a whole one-bedroom flat."},{"t":8.4,"text":"Four seats, and the city for dinner."},{"t":10.6,"text":"I got lost twice!"},{"t":11.9,"text":"Tea, coffee or juice?"}],"ask":{"t":12.7,"wait":true,"items":[["go","Move forward"]]}},
 {"clip":"room-ph-c","at":"study-1","yaw":332,"pitch":-9,"fov":66,"lines":[{"t":3.0,"text":"Good evening."},{"t":4.2,"text":"Your study."},{"t":5.1,"text":"Glass on two sides, your own terrace outside."},{"t":7.5,"text":"Perfect for work..."},{"t":8.5,"text":"or for pretending."},{"t":10.1,"text":"Do you have an appointment?"},{"t":11.6,"text":"No?"},{"t":12.4,"text":"For you, I’ll make time."}]}]};/*END*/
const stage_=createStage({sound:{get enabled(){return sound.enabled},enable:()=>sound.enable(),duck:yes=>sound.duck(yes)},onStart:()=>pitch.hold(true,'film'),onEnd:()=>pitch.hold(false,'film'),onMenu:()=>act('parts')});
const host=Object.create(stage_,{play:{value:(t,r,l)=>stage_.play(t,r,l.map(cast))},load:{value:l=>stage_.load(l?.map(cast))}}); // the same scenes with the presenter whom the visitor has chosen: rahul.js
// her suggestions as films, by the names in pitch.js: 'to-2bhk', 'to-3bhk', 'to-penthouse', 'leave-number'. The card with the buttons follows when the film ends
const PITCHES={'to-2bhk':{clip:'to-2bhk',at:'living-1',yaw:2,pitch:-9,fov:66,lines:[[1,'So, can you see yourself here?'],[4.6,'Then there’s one more you have to see.'],[6.6,'Same floor, two bedrooms.'],[8.7,'And the balcony? More than twice as big.'],[11.1,'Come, I’ll show you!']].map(([t,text])=>({t,text})),ask:{t:11,items:[['yes','Come with Meera'],['later','Maybe later']]}},
 'to-3bhk':{clip:'to-3bhk',at:'window-1',yaw:345,pitch:-9,fov:66,lines:[[1.6,'I knew it! You like it here, don’t you?'],[4.3,'Now, imagine one more bedroom.'],[6.2,'And a balcony, just for yours.'],[8.6,'Three bedrooms, fourteen floors up.'],[11.4,'Trust me. Come and see!']].map(([t,text])=>({t,text})),ask:{t:11.3,items:[['yes','Take the lift to floor 14'],['later','Maybe later']]}},
 'to-penthouse':{clip:'to-penthouse',at:'living-1',yaw:20,pitch:-9,fov:66,lines:[[2.4,'Psst... one last secret.'],[6.6,'There is a home at the very top.'],[8.4,'Two floors, all yours.'],[10.3,'And a pool. Up there, in the sky!'],[13,'Come on, the lift is waiting.']].map(([t,text])=>({t,text})),ask:{t:12.9,items:[['yes','Take the lift to the top'],['later','Maybe later']]}},
 'leave-number':{clip:'leave-number',at:'terrace-1',yaw:88,pitch:-9,fov:66,lines:[[3.2,'Some evenings, I don’t want to leave.'],[6,'I can see it in your eyes.'],[7.6,'You don’t either.'],[10,'So leave me your number, and pick a time.'],[12.1,'We’ll call you.'],[13.4,'See you soon.']].map(([t,text])=>({t,text})),ask:{t:10,items:[['yes','Leave my number'],['later','Maybe later']]}}},FROM={'F01-02':'to-2bhk','F01-05':'to-3bhk','F14-02':'to-penthouse',PH:'leave-number'};
async function pitchFilm(s){const got=await host.play(tour,q('.tour'),[s]);if(got==='yes'||got==='later')q(got==='yes'?'.pitch-yes':'.pitch-later',pitch$)?.click()} // a button in her film is the button of the card
// ---- the tour with Meera: what happens after a button in her film, or after the button above the name of the room
async function chosen(got){
  if(got==='up')return goUp();if(got==='round')return void roundHere();if(got==='on')return void pitch.show(flat);if(got?.startsWith?.('to:')){const [v,y]=got.slice(3).split('@');return void tour.open(flat,v,y===undefined?undefined:+y)}
}
async function goUp(){ // through the lounge to the lifts, then the panel
  const here=()=>over==='room'&&flat==='LOBBY';for(const v of['lounge-1','lifts-1']){if(!here())return;if(stop==='lifts-1')break;if(stop!==v&&!await tour.open('LOBBY',v))return}
  if(!here())return;await new Promise(r=>setTimeout(r,calm?0:650));if(here()&&lift.state==='shut'){part();pitch.hold(true,'lift');lift.open()}
}
const level=id=>id==='LOBBY'?0:HOMES.find(h=>h.id===id)?.f||19;
async function next(id){ // from one home to the next: the lift, or on the same floor the next door
  if(over!=='room'||flat===id)return room(id);if(level(flat)!==level(id)){part();pitch.hold(true,'lift');return lift.ride(id,level(flat))}
  const pic=calm?null:tour.still?.();if(!pic)return room(id);pic.className='next-door';roomBox.before(pic);const door=journey.toRoom({x:innerWidth/2-20,y:innerHeight/2-34,w:40,h:68},null);if(door)sound.cue('door');
  try{await room(id)}finally{door?.opened();const off=()=>journey.busy?setTimeout(off,120):pic.remove();off()}
}
// ---- everything is seen first: the way round a home, place by place, and only then her film about the next one
const WALLS={
 'F01-02/bed-1':[[92,165]],'F01-02/balcony-1':[[232,305]],
 'F01-05/dining-1':[[14,134]],'F01-05/kitchen-1':[[118,240]],'F01-05/master-1':[[14,156]],'F01-05/master-2':[[78,166]],'F01-05/bath-1':[[104,208]],'F01-05/bed2-1':[[306,66]],
 'F14-02/kitchen-1':[[146,232]],'F14-02/master-1':[[84,164]],'F14-02/master-bath-1':[[143,195]],'F14-02/bed2-1':[[84,163]],
 'PH/study-1':[[92,148]],'PH/guest-1':[[278,30]],'PH/master-bath-1':[[119,234]]}; // bare walls: the turning view passes them quickly. home/place: [from, to] in degrees, clockwise
const PASS={'F01-05':['passage-1']},passes=(h,v)=>!!PASS[h]?.includes(v); // the tour only walks through these places. By hand and from the tour menu one can still stand there
const counts={'F01-02':5,'F01-05':8,'F14-02':9,PH:11,LOBBY:3},been={},EVE={'F01-02':'living-1','F01-05':'living-1','F14-02':'living-1'};let touring='',placeNow='',nightNow=false;
const see=(h,v)=>{if(passes(h,v))return;const s=been[h]??=new Set();if(s.has(v))return;s.add(v);if(over==='room'&&flat===h)step()};
let dwell=0,dwellAt='';setInterval(()=>{if(over!=='room'||!tour||touring||host.playing||tour.state.busy||document.hidden){dwell=0;return}const at=flat+'/'+stop;dwell=at===dwellAt?dwell+1:0;dwellAt=at;if(dwell===4)see(flat,stop)},1000); // four seconds in a place on one's own: seen
const rest_=h=>(tour?.state.places??[]).filter(p=>!been[h]?.has(p.id)&&!passes(h,p.id));
function after(h){h==='LOBBY'?goUp():pitch.show(h)}
async function roundHere(){
  if(touring||over!=='room'||!tour)return;const h=flat;part();for(let n=0;n<40&&tour.state.busy;n++)await new Promise(r=>setTimeout(r,80));if(over!=='room'||flat!==h)return;
  const tray=h==='LOBBY'&&!met.has('staff')&&!been.LOBBY?.has('lobby-1');if(tray)host.load([STAFF]);
  let led=false;const hand=h==='LOBBY'&&!met.has('fetch')&&!been.LOBBY?.has('lounge-1')?{'lounge-1':{yaw:348,run:async()=>{
    if(over!=='room'||flat!==h)return false;met.add('fetch');const got=await host.play(tour,q('.tour'),[FETCH]);led=got!==false&&over==='room'&&flat===h&&stop==='lifts-1';return false}}}:null;
  const films=(WALKS[h]??[]).filter(s=>!met.has(s.clip)),stops=Object.fromEntries(films.map(s=>[s.at,{yaw:cast(s).yaw,run:async()=>{if(over!=='room'||flat!==h)return false;met.add(s.clip);const got=await host.play(tour,q('.tour'),[s]);return got!==false&&over==='room'&&flat===h}}])),
    ahead=()=>{const s=films.find(s=>!met.has(s.clip));if(s)host.load([s])};ahead(); // the next film is fetched one place early
  touring=h;placeNow=stop;step();const all=await tour.round({breaks:films.length?stops:tray?{'lobby-1':{yaw:310,run:async()=>{if(over!=='room'||flat!==h)return false;met.add('staff');const got=await host.play(tour,q('.tour'),[STAFF]);return got!==false&&over==='room'&&flat===h}},...hand}:hand,seen:films.length?[...been[h]??[]].filter(v=>!stops[v]):been[h],evening:EVE[h],pass:PASS[h],onPlace:v=>{placeNow=v;ahead();if(h==='LOBBY'&&v==='lounge-1'&&hand)host.load([FETCH]);step()},onSeen:v=>{const s=films.find(s=>s.at===v);if(s)met.add(s.clip);see(h,v)},onEvening:y=>{nightNow=y;step()}});
  touring='';nightNow=false;if(over!=='room'||flat!==h)return;if(led){see(h,'lounge-1');see(h,'lifts-1');step();return void goUp()}step();if(all){await new Promise(r=>setTimeout(r,700));if(over==='room'&&flat===h&&!touring&&!host.playing&&!rest_(h).length)after(h)}
}
function step(){ // the tour bar above the name of the room
  let b=q('.tour-guide');if(!b){b=document.createElement('div');b.className='tour-guide';b.setAttribute('role','group');b.setAttribute('aria-label','The tour');q('.tour-low')?.prepend(b)}
  const all=(tour?.state.places??[]).filter(p=>!passes(flat,p.id)),left=rest_(flat).length,n=flat==='LOBBY'?null:pitch.next(flat),there=flat==='LOBBY'?'the lift':n?.type==='Penthouse'?'the penthouse':n?.type?`the ${n.type}`:'',skip=there?`Skip to ${there}`:'Leave your number',end=flat==='LOBBY'||n;
  RULES.rooms=RULES.roomsOnLeaving=left||touring?1e9:1; // she speaks about the next home only when this one has been seen
  const line=`<i class="tour-way" aria-hidden="true">${all.map(p=>`<u class="${been[flat]?.has(p.id)?'on':touring&&p.id===placeNow?'now':''}"></u>`).join('')}</i>`,at=all.findIndex(p=>p.id===placeNow),
    btn=(go,words,main)=>`<button type="button" data-go="${go}"${main?' class="tour-main"':''}>${words}</button>`,html=touring?`${line}<span>${nightNow?'The same room in the evening':`${all[at]?.room??'On the way'}, ${all.length-left+(been[flat]?.has(placeNow)?0:1)} of ${all.length}`}</span><div>${btn('onward','Next place')}${btn('halt','Pause')}${btn('parts','Tour menu')}${end?btn('skip',skip):''}</div>`
    :left?`${line}<span>${all.length-left?`${all.length-left} of ${all.length} places seen`:`${all.length} places to see`}</span><div>${btn('round',all.length-left?'Continue the tour':flat==='LOBBY'?'Show me the lobby':'Show me this home',true)}${btn('parts','Tour menu')}${end?btn('skip',skip):''}</div>`
    :end?`${line}<span>You have seen all of it</span><div>${btn('skip',flat==='LOBBY'?`Go up with ${host_()}`:n.type?`Next: ${there}, with ${host_()}`:'Leave your number',true)}${btn('parts','Tour menu')}</div>`:`${line}<span>You have seen all of it</span><div>${btn('parts','Tour menu',true)}</div>`;
  if(b.dataset.now!==html){b.dataset.now=html;b.innerHTML=html}
}
const meet=(name,force)=>{clearTimeout(bye);if(!force&&met.has(name))return;met.add(name);if(guide.play(name,{force}))pitch.hold(true)},part=()=>{clearTimeout(bye);host.stop();guide.hide()},TELLS={'F01-05':'flat05','F01-02':'1bhk','F14-02':'3bhk',PH:'penthouse',LOBBY:'lobby'};
guide.on('start',()=>{tour?.makeRoom(true);pitch.hold(true)});guide.on('hide',()=>{tour?.makeRoom(false);pitch.hold(false)}); // the small plan makes room while she speaks
guide.on('end',()=>{bye=setTimeout(part,3500)});

// ---- quiet sound, off until the visitor turns it on
const sound=createSound({onChange:on=>{qa('.hear').forEach(b=>{b.textContent=on?'Sound: on':'Sound: off';b.setAttribute('aria-pressed',on)});guide.sound(on);host.sound(on)}});
q('.guide-sound')?.addEventListener('click',()=>{const on=!q('.guide video').muted;if(on!==sound.enabled)on?sound.enable():sound.disable()}); // one switch for her voice and the room
function mood(){
  if(over==='room')return sound.scene(flat==='LOBBY'?'lobby':stop==='terrace-1'?'water':'home');const mid=innerHeight/2,in_=e=>{const r=e.getBoundingClientRect();return r.top<=mid&&r.bottom>mid};
  if(in_(film$))t<=1?sound.scene('site',t):sound.scene(t<1.55?'dusk':'lobby');else sound.scene(in_(q('#places'))?'water':in_(q('#enquire'))?'dusk':'home');
}

// ---- the film
const says=qa('.say').map(e=>[+e.dataset.from,e]),count=q('#stage-count'),tag=q('#tag');
q('#ladder').innerHTML=Array.from({length:21},(_,i)=>20-i).map(n=>`<button data-go="f${n}" data-floor="${n}" aria-label="${label(n)}, ${about(n)}">${n||'G'}</button>`).join('');
const span=()=>film$.offsetHeight-innerHeight,stage=y=>{const s=(y-topOf(film$))/innerHeight;return s<BUILD+HOLD?clamp(s/BUILD):1+clamp((s-BUILD-HOLD)/FLY)},spot=v=>topOf(film$)+innerHeight*(v<=1?v*BUILD:BUILD+HOLD+(v-1)*FLY),topOf=e=>e.getBoundingClientRect().top+scrollY;
function story(v){
  t=v;let i=says.length-1;while(says[i][0]>v)i--;
  if(i!==seen){seen=i;says.forEach(([,e],j)=>e.classList.toggle('on',j===i));stick.classList.toggle('done',says[i][1].id==='stand');stick.classList.toggle('fly',says[i][0]>1);stick.classList.toggle('intro',i===0);reel.classList.toggle('grab',says[i][1].id==='stand'&&film?.canTurn);if(says[i][1].id!=='stand')hover(null);else q('#penthouse img').loading='eager'}
  const n=clamp(Math.floor((v-.27)/.29*20)+1,1,20),lit=clamp(Math.round((v-.73)/.2*20),0,20),[a,b]=v<.27?['',''] :v<.56?[n,n===1?'floor standing':'floors standing']:v<.73?['20','floors standing']:[lit,lit===1?'floor lit':'floors lit'];
  if(q('b',count).textContent!==String(a)){q('b',count).textContent=a}if(q('span',count).textContent!==b)q('span',count).textContent=b;
  if(floor!==null)place();
  if(lit>shine&&lit%5===1)sound.cue('lights');if(shine<=20&&v>1.55)sound.cue('door');shine=v>1.55?99:lit;
  const here=!over&&v>1.93&&film$.getBoundingClientRect().bottom>innerHeight*.8?'lobby':'';if(here!==near){near=here;here||over||part()}if(v>1.05&&!early&&!met.has('lobby')){early=true;if(!navigator.connection?.saveData&&ready.LOBBY){host.load(SCENES.LOBBY);import('./tour.js');fetch('assets/homes/LOBBY/lobby-1_4k.bin',{priority:'low'}).then(r=>r.blob()).catch(()=>{})}}
}
function place(){const [x,y]=film.anchor(floor);tag.style.transform=`translate(${Math.min(x+30,innerWidth-tag.offsetWidth-150)}px,${y-tag.offsetHeight/2}px)`}
function hover(f){
  if(f===floor)return;floor=f;film?.floor(f);qa('#ladder .at').forEach(b=>b.classList.remove('at'));tag.classList.toggle('on',f!==null);reel.classList.toggle('point',f!==null);
  if(f===null)return;q(`#ladder [data-floor="${f}"]`).classList.add('at');q('b',tag).textContent=label(f);q('span',tag).textContent=about(f);place();
}
const still=()=>t>.985&&stick.classList.contains('done');
q('#ladder').addEventListener('pointerover',e=>{const b=e.target.closest('[data-floor]');if(b&&still())hover(+b.dataset.floor)});
q('#ladder').addEventListener('focusin',e=>{const b=e.target.closest('[data-floor]');if(b&&still())hover(+b.dataset.floor)});
q('#ladder').addEventListener('pointerleave',()=>hover(null));
let drag=null,gone=0;
reel.addEventListener('pointerdown',e=>{drag=[e.clientX,e.clientY];gone=0;if(film.canTurn&&still()&&e.pointerType==='mouse')reel.setPointerCapture(e.pointerId)});
reel.addEventListener('pointermove',e=>{if(drag){gone+=Math.abs(e.clientX-drag[0])+Math.abs(e.clientY-drag[1]);if(still()&&film.canTurn){film.turn(-(e.clientX-drag[0])*.0055);film.pan(e.clientY-drag[1]);aim();if(gone>6)hover(null)}drag=[e.clientX,e.clientY]}else if(e.pointerType==='mouse'&&still())hover(film.pick(e.offsetX,e.offsetY))});
reel.addEventListener('pointerup',e=>{const tap=drag&&gone<7;drag=null;if(tap&&still()){const f=film.pick(e.offsetX,e.offsetY);if(f!==null)act('f'+f)}});
reel.addEventListener('wheel',e=>{if(!e.ctrlKey||!still()||!film)return;e.preventDefault();film.zoom(Math.exp(-clamp(e.deltaY,-40,40)*.012));aim()},{passive:false}); // two fingers on a trackpad. The plain wheel still scrolls the page
function aim(){if(!film?.canTurn)return;q('#turn [data-go=farther]').disabled=film.far();q('#turn [data-go=closer]').disabled=film.close();q('#turn [data-go=reset]').disabled=film.atHome();stick.classList.toggle('near',!film.far())}
reel.addEventListener('pointercancel',()=>{drag=null});reel.addEventListener('pointerleave',()=>{if(!drag)hover(null)});

// ---- the door opens as you scroll
const inside=q('#inside'),door=q('.door'),glow=q('.glow'),words=q('.words'),enter=q('.enter');
function doorway(){
  const r=inside.getBoundingClientRect();if(r.bottom<0||r.top>innerHeight)return;const p=clamp(-r.top/(r.height-innerHeight)),k=clamp((p-.08)/.62),e=k*k*(3-2*k),n=innerWidth<=1000,w=innerWidth,h=innerHeight;
  const dh=h*(n?.5:.72),dw=Math.min(dh*.46,w*.5),l=n?(w-dw)/2:w*.73-dw/2,top=h*(n?.42:.18),s=[top,w-l-dw,h-top-dh,l].map(v=>v*(1-e)+'px').join(' ');
  door.style.clipPath=`inset(${s})`;glow.style.inset=s;glow.style.opacity=1-clamp((e-.75)/.25);words.style.opacity=1-clamp(k/.35);q('img',door).style.transform=`scale(${1.12-.12*e})`;
  const o=clamp((k-.86)/.14);enter.style.opacity=o;enter.style.visibility=o?'visible':'hidden';inside.style.setProperty('--in',o);
}
function onScroll(){film?.to(stage(scrollY));aim();q('#top').classList.toggle('solid',film$.getBoundingClientRect().bottom<90);film?.live((!over||journey.film)&&film$.getBoundingClientRect().bottom>0);doorway();mood();if(near&&film$.getBoundingClientRect().bottom<innerHeight*.8){near='';part()}}
// the visitor keeps the place in the page when the window changes its size, and after a reload
const facts=await loadsFacts;if(!showProject(q('#project'),facts,{settings,units,homes:HOMES.map(h=>[h.id,h.name])}))qa('[data-go=project]').forEach(b=>b.remove());
const PARTS=['film','homes','inside','places','project','enquire'].map(i=>q('#'+i)).filter(Boolean),reach=e=>e===film$||e===inside?e.offsetHeight-innerHeight:e.offsetHeight;let mark=[film$,0],sized=[innerWidth,innerHeight];
const keep=()=>{const e=PARTS.findLast(e=>e.getBoundingClientRect().top<=innerHeight/2)||film$;mark=[e,(scrollY-topOf(e))/reach(e)]},restore=()=>scrollTo(0,topOf(mark[0])+mark[1]*reach(mark[0]));
addEventListener('scroll',()=>{keep();onScroll()},{passive:true});
addEventListener('resize',()=>{if(innerWidth!==sized[0]||Math.abs(innerHeight-sized[1])>120){sized=[innerWidth,innerHeight];gliding++;restore();film?.jump(stage(scrollY))}onScroll()});
addEventListener('pagehide',()=>{try{sessionStorage.setItem('shubh-place',JSON.stringify([location.hash,mark[0].id,mark[1]]))}catch{}});
const again=()=>{try{const [h,id,k]=JSON.parse(sessionStorage.getItem('shubh-place'));if(over||h!==location.hash||performance.getEntriesByType('navigation')[0]?.type!=='reload')return;mark=[q('#'+id),k];restore()}catch{}};

// ---- moving through the page
let gliding=0;for(const e of['wheel','touchstart','keydown'])addEventListener(e,()=>gliding++,{passive:true});
function glide(y,fast){
  const from=scrollY,far=Math.abs(y-from),s=performance.now(),me=++gliding,crossing=from<topOf(film$)+span()&&y>from,ms=fast?0:Math.min(crossing?7500:1400,700+far*(crossing?1.1:.55));
  if(calm||!ms){scrollTo(0,y);return}const f=n=>{if(me!==gliding)return;const k=Math.min(1,(n-s)/ms);scrollTo(0,from+(y-from)*k*k*(3-2*k));if(k<1)requestAnimationFrame(f)};requestAnimationFrame(f);
}
function to(id,fast){
  const y=id==='start'||(!film&&id==='tower')?0:id==='tower'?spot(1)+innerHeight*HOLD*.5:id==='lobby'?spot(2)+innerHeight*REST*.4:id==='inside'?topOf(inside)+(fast?0:2):id==='inside-now'?topOf(inside)+(inside.offsetHeight-innerHeight)*.72:topOf(q(id==='enquire'&&innerWidth<=1000?'#enquire .panel':'#'+id))-((id==='enquire'&&innerWidth>1000)||id==='homes'||id==='project'?0:68);
  if((id==='tower'||id==='lobby')&&film)film.face();
  if(id==='lobby'&&!film?.canEnter)return to('tower',fast);
  if(id==='lobby'&&!fast&&(scrollY<spot(1)||scrollY>topOf(film$)+span())){film?.jump(1);scrollTo(0,spot(1)+innerHeight*HOLD);return glide(y)}
  if(film&&!['start','tower','lobby'].includes(id)&&scrollY<topOf(film$)+span()){film?.jump(stage(topOf(film$)+span()));scrollTo(0,topOf(film$)+span());glide(y,fast)}else glide(y,fast);if(!fast){const h=q({homes:'#homes-h',inside:'#inside-h',enquire:'#enquire-h',penthouse:'#penthouse h2',project:'#project-h'}[id]??'none');if(h){h.tabIndex=-1;h.focus({preventScroll:true})}} // do not replay the whole build on the way to a later section
}
const url=(h,swap)=>{try{if(location.hash!==h)history[swap?'replaceState':'pushState'](null,'',h)}catch{}named()};let under='#/'; // under: the address behind an overlay

// ---- overlays
let rest=0;const hand=matchMedia('(pointer:coarse)').matches||/Mac/.test(navigator.platform)&&navigator.maxTouchPoints>1,small_=matchMedia('(max-width:700px),(pointer:coarse) and (max-height:500px)'),lean=hand||(navigator.deviceMemory??8)<=4,memory=()=>hand?200:lean||film?.state().stage==='flat'?260:480; // MB of unpacked pictures for the whole page: a room uses what the film gives back. hand: a phone or a tablet. Safari does not tell its memory, so an iPhone was taken for a strong computer. small_: a phone, see phone.css
const journey=createJourney({film:()=>film,plan:planBox,room:roomBox,onEnd:()=>seal()}),seal=()=>{document.body.classList.toggle('locked',!!over);q('main').inert=q('#top').inert=q('footer').inert=!!over;onScroll();clearTimeout(rest);if(over==='room')rest=setTimeout(()=>{if(over==='room'&&!journey.busy)film?.rest(true)},40);else film?.rest(false)},there=()=>!!film&&still()&&film$.getBoundingClientRect().bottom>=innerHeight; // journey: the way from the tower into a home. there: the tower stands behind the page
function show(box,name,later){if(box?.hidden)box.classList.remove('j-still');if(box&&!over)under=/^#\/(plan|home)\//.test(location.hash)?'#/':location.hash||'#/';back??=document.activeElement;over=name;for(const b of[planBox,roomBox])b.hidden=b!==box;if(journey.kind==='room'&&box!==roomBox)journey.finish();if(!later)seal();if(!box){back?.focus?.({preventScroll:true});back=null}onScroll()}
function plan(f=openFloor,u=unit,swap){const go=(!over||journey.kind==='plan')&&there()&&!arriving;
  lost=false;openFloor=clamp(f,1,18);unit=clamp(u,1,on(openFloor).length);warm(code(openFloor,unit));const n=on(openFloor)[unit-1][2],m=carpet(openFloor,unit),id=code(openFloor,unit),sale=units.unit(id)?.saleable_sqft,rows=[['Home',type(n)],['Faces',unit<=fronts(openFloor)?'The front':'The back'],['Carpet area',`${m.toFixed(1)} m²<br>${ft(m)} sq ft`],...(sale?[['Saleable area',`${(sale/10.76391).toFixed(1)} m²<br>${sale.toLocaleString('en-IN')} sq ft`]]:[]),['Availability',status(openFloor,unit)]];
  planBox.innerHTML=`<div class="info"><button class="link flip" data-go="leave">Back</button><h2 tabindex="-1">Floor ${openFloor}, flat ${pad(unit)}</h2><dl>${rows.map(([a,b])=>`<div><dt>${a}</dt><dd>${b}</dd></div>`).join('')}</dl><p style="margin:0">${clean(units.unit(id)?.price??settings.prices.text)}. ${sale?'The saleable area adds walls and a share of the lifts, stairs and corridors to the carpet area. ':''}Areas and availability are samples.</p><div class="actions">${offer(id)}<button class="link" data-go="show-${n===1?'F01-02':n===2?'F01-05':'F14-02'}">See it furnished</button>${paper(id)}</div></div><div class="paper"><div class="head"><span>Select a flat</span><button class="link" data-go="floors">Change floor</button></div>${plate(openFloor,unit,true)}${front}</div>`;
  saved.paint(planBox);show(planBox,'plan',go);url('#/plan/'+id,swap);if(go){journey.toPlan(openFloor)?sound.cue('door'):seal()}
}
// a flat that does not exist, for example from a mistyped link: the floor opens, and nothing is chosen
function noFlat(f,u){
  openFloor=f;const n=on(f).length;
  planBox.innerHTML=`<div class="info"><button class="link flip" data-go="leave">Back</button><h2 tabindex="-1">Floor ${f}</h2><p style="font-size:18px">There is no flat ${u} on this floor. The flats here are 01 to ${pad(n)}.</p><p>Please choose one from the plan. Flats without a label are available.</p></div><div class="paper"><div class="head"><span>Select a flat</span><button class="link" data-go="floors">Change floor</button></div>${plate(f,0,true)}${front}</div>`;show(planBox,'plan');lost=true;
}
// the title of the tab follows the place, also with Back. Always after the address has changed, so that the history keeps the right names
let lost=false;function named(){
  const name=settings.project.name,[a]=location.hash.replace(/^#\/?/,'').split('/'),h=HOMES.find(x=>x.id===flat),spot=q('.tour-low h2')?.textContent.trim();
  const t=over==='plan'?lost?`Floor ${openFloor}`:`Floor ${openFloor}, flat ${pad(unit)}`:over==='room'?[spot,flat==='LOBBY'?'Lobby':h?.name].filter((x,i,l)=>x&&l.indexOf(x)===i).join(', '):{tower:'The tower',homes:'Homes',plan:'Homes',inside:'Flat 05',lobby:'Lobby',penthouse:'Penthouse',project:'The project',enquire:'Enquire'}[a];
  document.title=t?`${t} | ${name}`:name;
}
const warm=async id=>{if(!ready[id]||warm[id]||navigator.connection?.saveData)return;warm[id]=true;try{await new Promise(r=>setTimeout(r,calm?300:1900));if(over!=='plan')return void(warm[id]=false);import('./tour.js');const at='assets/homes/'+id+'/',m=await fetch(at+'manifest.json').then(r=>r.json());await fetch(at+m.viewpoints.find(v=>v.id===m.entry).small.replace(/\.jpg$/,m.packs?'.bin':'.jpg'),{priority:'low'}).then(r=>r.blob())}catch{warm[id]=false}}; // so the door does not have to wait
function arrived(h,v){
  const first=flat!==h||!stop;flat=h;stop=v;pitch.seen(h,v);if(PITCHES[FROM[h]]&&met.has(TELLS[h]))host.load([PITCHES[FROM[h]]]);const keep=q('.tour-tools [data-save]');if(keep){keep.dataset.save=h;saved.paint(roomBox)}if(!first)sound.cue('step');
  try{history.replaceState(null,'',`#/home/${h}/${v}`)}catch{}mood();step();if(host.going===v)return;named();
  const say=TELLS[h],entry=Object.values(ready[h]??{})[0]===v;if(SCENES[h]?.[0].at===v){const begin=()=>{if(over!=='room'||flat!==h||stop!==v||met.has(say))return;lift.state==='shut'&&!journey.busy?scenes(h):setTimeout(begin,200)};if(!met.has(say))setTimeout(begin,900);return}if(!entry||SCENES[h])part();else if(!met.has(say)){const begin=()=>over==='room'&&flat===h&&stop===v&&(journey.busy?setTimeout(begin,200):meet(say));setTimeout(begin,1400)}
}
let hello=null;const unmet=()=>{const h=hello?.h;hello=null;if(h&&!(host.state.scene===SCENES[h].length-1&&q('.stage-choices:not([hidden])')))met.delete(TELLS[h])}; // hello: the first welcome film of a home, while it runs. Who leaves the home before its end gets it again the next time
async function scenes(h){const mine=met.has(TELLS[h])?null:{h};met.add(TELLS[h]);guide.hide();if(tour.state.auto)return;hello=mine;const got=await host.play(tour,q('.tour'),SCENES[h]);if(hello===mine)hello=null;chosen(got)}
async function room(h='F01-05',v,yaw,swap){
  if(!ready[h]){home(HOMES.some(x=>x.id===h)?h:'F01-05');to('homes',true);return url('#/homes',swap)}
  if(over==='room'&&flat!==h)unmet();let door=null;if(over!=='room'){const from=arriving||lift.state!=='shut'||h==='LOBBY'&&near?null:gate(h),behind=over==='plan'?planBox:null;journey.finish();stop='';part();show(roomBox,'room');door=journey.toRoom(from,behind);if(door)sound.cue('door')}if(!location.hash.startsWith('#/home/'+h))url('#/home/'+h,swap);
  const box=q('#walk');if(!tour)box.classList.add('opening');
  try{
    if(!tour){const make=(await import('./tour.js')).createTour;tour??=make(box,{budget:()=>(memory()-Math.min(film?.state().memory??0,30))*1e6,homes:'assets/homes/',plans:'assets/plans/',fastOf:(h,v)=>WALLS[h+'/'+v],onArrive:arrived,onLeave:leave,onLift:()=>{part();pitch.hold(true,'lift');lift.open()},onLook:(h,v,y)=>{if(over==='room')try{history.replaceState(null,'',`#/home/${h}/${v}/${y}`)}catch{}}});
      if(small_.matches)q('.tour-fold[aria-expanded=true]',box)?.click(); // on a phone the plan is closed at first
      const tools=q('.tour-tools',box);if(!q('[data-go]',tools)){tools.insertAdjacentHTML('afterbegin',`<button type="button" data-go="meera">Hear ${host_()}</button><button type="button" data-go="ask">Ask Meera</button><button type="button" data-save="">Save</button>`);tools.insertAdjacentHTML('beforeend',`<button type="button" class="hear" data-go="sound" aria-pressed="${sound.enabled}">${sound.enabled?'Sound: on':'Sound: off'}</button><button type="button" data-go="enquire-here">Enquire</button>`)}}
    if(over!=='room')return;q('.tour',box).append(q('.guide'),q('#pitch')??pitch$);const first=SCENES[h]?.[0];if(first&&!met.has(TELLS[h])&&yaw===undefined&&(!v||v===first.at)){host.load(SCENES[h]);yaw=cast(first).yaw;v=first.at}await tour.open(h,v,yaw);door?.opened(); // inside the tour she stays visible in full screen and reachable by keyboard
  }catch(e){console.error(e);tour=undefined;if(over==='room'){leave();q('#offer').insertAdjacentHTML('beforeend','<p role="status">The rooms did not load. Please try again.</p>')}}finally{box.classList.remove('opening');door?.opened()}
}
const lit=(box,s=' .bay.on')=>{const r=q(box+s)?.getBoundingClientRect();return r&&r.width&&r.top>=0&&r.bottom<=innerHeight?{x:r.left,y:r.top,w:r.width,h:r.height}:null}; // the lit flat on the page, where the door is
const gate=h=>{const r=over==='plan'?lit('#plan'):h==='PH'&&lit('#penthouse',' img')||lit('#where');if(r)return r;const [x,y]=there()?film.anchor(h==='LOBBY'?0:HOMES.find(k=>k.id===h)?.f??19):[innerWidth/2,innerHeight/2];return{x:x-(there()?78:18),y:y-22,w:36,h:44}}; // no plan in sight: from its floor on the tower, or from the middle
async function swing(h,v){ // turn gently to the best view of the room she talks about
  const d=await fetch(`assets/homes/${h}/manifest.json`).then(r=>r.json()).catch(()=>null),to=d?.viewpoints.find(x=>x.id===v)?.startYaw;if(to===undefined)return;
  const from=tour.state.yaw,by=((to-from+180)%360+360)%360-180,s=performance.now(),ms=calm?0:Math.max(500,Math.abs(by)*11);
  await new Promise(done=>{const f=n=>{const k=ms?Math.min(1,(n-s)/ms):1;tour.face(from+by*k*k*(3-2*k));k<1&&over==='room'&&stop===v?requestAnimationFrame(f):done()};requestAnimationFrame(f)});
}
const shut=()=>{unmet();part();host.free();chat.close({focus:false});pitch.hide();tour?.close();document.body.append(q('.guide'),ask$,pitch$)},leave=quiet=>{const from=over,at=openFloor;if(quiet===true)journey.finish();const pic=quiet!==true&&from==='room'?quiet?.getContext?quiet:tour?.still?.():null;if(from==='room')shut();show(null,null);if(quiet!==true){if(from==='plan'){if(there())journey.fromPlan(at)}else if(from==='room'&&!journey.fromRoom(pic,there()?{floor:flat==='LOBBY'?0:HOMES.find(h=>h.id===flat)?.f||19}:{rect:flat==='PH'&&lit('#penthouse',' img')||lit('#where')}))journey.finish();if(quiet!=='back')url(under)}};
const lift=createLift(q('#lift'),{homes:HOMES.filter(h=>ready[h.id]).map(h=>({id:h.id,name:h.name,floor:h.f||19})),sound,onArrive:id=>{pitch.hold(false,'lift');return room(id)},onClose:()=>{pitch.hold(false,'lift');onScroll()}}); // the doors wait until the home is loaded
function enquire(id){if(over)leave(true);if(id&&id!=='LOBBY'){enquiry.setQuestion('');enquiry.setHome(id)}to('enquire');url('#/enquire')}
const enquiry=createEnquiry(q('form'),{settings,units,demo:demo?b=>addLead(b,Object.entries(been).map(([h,s])=>`${h==='LOBBY'?'Lobby':HOMES.find(x=>x.id===h)?.name}, ${s.size} of ${counts[h]??s.size} places`)):null,onSent:()=>pitch.sent()}),wa=q('#wa'),talk=()=>{wa.href=enquiry.whatsapp();wa.textContent='WhatsApp '+settings.contact.whatsapp+(isSampleNumber(settings.contact.whatsapp)?' (sample)':'')};talk();wa.addEventListener('pointerdown',talk);wa.addEventListener('focus',talk);

// ---- Ask Meera: written questions, answered from the lists of this site
const ask$=q('#ask'),chat=createAsk(ask$,{units,settings,facts,homes:rooms,walk:Object.keys(ready),passesQuestion:true,onUnknown:demo?addQuestion:undefined,saved,here:()=>over==='room'&&flat!=='LOBBY'?flat:over==='plan'?code(openFloor,unit):'',onOpen:()=>{host.playing?host.pause(true,'ask'):part();pitch.hold(true,'ask')},onClose:()=>{pitch.hold(false,'ask');host.pause(false,'ask')},onAction:({type,id,ids,question,visit})=>{
  chat.close({focus:false});if(type==='mine')return list.open();if(type==='compare')return list.compare(ids);
  if(type==='project'){if(over)leave(true);to('project');return url('#/project')}
  if(type==='enquire'){enquire(id);if(visit)enquiry.setVisit(visit);if(question)enquiry.setQuestion(question);return}
  if(type==='brochure')return act('brochure-'+id);
  if(type==='homes'){if(over)leave(true);home(id);to('homes');return url('#/homes')}
  if(over&&(type==='penthouse'||type==='lobby'))leave(true);
  act({plan:'plan-'+id,walk:'in-'+id}[type]??type)}});
// ---- Meera suggests the next home, and the homes the visitor has saved
const showPlan=id=>{if(over)leave(true);home(id);to('homes');url('#/homes')},pitch$=q('#pitch'),pitch=createPitch(pitch$,{units,homes:rooms,walk:Object.keys(ready),onYes:(id,{walk})=>walk?next(id):showPlan(id),onLater:(id,{leaving})=>{if(leaving)leave()},onEnquire:id=>enquire(id),onShow:step=>{const s=FROM[flat]===step&&PITCHES[step];if(s)pitchFilm(s);return!!s}});
q('#walk').addEventListener('click',e=>{if(e.target.closest('.tour-leave')&&pitch.leaving(flat)){e.preventDefault();e.stopPropagation()}},true); // before the tour closes itself
const list=createShortlist(q('#mine'),{saved,units,homes:rooms,settings,walk:Object.keys(ready),reload:()=>loadUnits('units.json',{priceText:settings.prices.text}),onOpen:()=>{if(!host.playing)part();pitch.hold(true,'list')},onClose:()=>pitch.hold(false,'list'),onAction:({type,id,ids,visit})=>{
  if(type==='enquire'){if(over)leave(true);enquiry.setHomes(ids);if(visit)enquiry.setVisit(visit);to('enquire');return url('#/enquire')}
  if(type==='walk')return room(id);id==='PH'?showPlan(id):act('plan-'+id)}});
const team=createAssistants(q('#assistants'),{duck:yes=>sound.duck(yes),onTalk:yes=>pitch.hold(yes,'team')}); // Meera and Rahul as AI assistants, in the page
const whoBox=createWho(q('#who'),{onPick:a=>act(a)}); // the choice Meera or Rahul before the tour
// ---- the tour menu: any part of the tour, and it goes on from there
const plans_={},way=async h=>plans_[h]??=fetch(`assets/homes/${h}/manifest.json`).then(r=>r.json()).then(m=>{ // the places in the order of the tour
  const by=Object.fromEntries(m.viewpoints.map(v=>[v.id,v])),out=[],go=id=>{if(out.includes(by[id]))return;out.push(by[id]);by[id].links.forEach(go)};go(m.entry);return out}).catch(()=>{delete plans_[h];return[]});
const filmAt=(h,v)=>h==='LOBBY'?{'lobby-1':'The attendant','lounge-1':host_()}[v]:(s=>s&&(s.who??host_()))((WALKS[h]??[]).find(s=>s.at===v));
const AFTER={'F01-02':'F01-05','F01-05':'F14-02','F14-02':'PH'};let wasOn=false;const partsBox=createParts(q('#parts'),{parts:()=>Promise.all(['LOBBY',...HOMES.map(h=>h.id)].filter(h=>ready[h]).map(async h=>{
  const p=await way(h),rooms=new Map(),n=HOMES.find(x=>x.id===AFTER[h]);for(const v of p)if(!rooms.has(v.room)||filmAt(h,v.id)&&!filmAt(h,rooms.get(v.room).id))rooms.set(v.room,v);
  const here=flat===h&&p.find(v=>v.id===stop)?.room;
  return{id:h,name:h==='LOBBY'?'Lobby':HOMES.find(x=>x.id===h).name,items:[{go:`${h}|start`,name:'Welcome',tag:`Film with ${host_()}`},...[...rooms.values()].map(v=>{const f=filmAt(h,v.id);return{go:`${h}|${v.id}`,name:h==='LOBBY'&&v.room==='Lobby'?'Reception':v.room,tag:f?`Film with ${f==='The attendant'?'the attendant':f}`:'',now:v.room===here}}),
    ...(FROM[h]?[{go:`${h}|end`,name:n?`Next: ${n.name}`:'Leave your number',tag:`Film with ${host_()}`}]:[])]}})),
  onClose:picked=>{if(!picked&&wasOn&&over==='room'&&!host.playing)roundHere();wasOn=false},onPick:go=>void goPart(...go.split('|'))});
async function goPart(h,v){
  if(h!==flat)unmet();part();tour?.halt();pitch.hide();for(let n=0;n<60&&(touring||tour?.state.busy);n++)await new Promise(r=>setTimeout(r,80));if(over!=='room')return;
  const p=await way(h),at=p.findIndex(x=>x.id===v),films=WALKS[h]??[];
  if(v==='start'){delete been[h];for(const s of films)met.delete(s.clip);if(h==='LOBBY'){met.delete('staff');met.delete('fetch')}if(flat===h)return void scenes(h);met.delete(TELLS[h]);return void room(h)}
  met.add(TELLS[h]);if(passes(h,v))return void room(h,v); // only to look round
  if(v==='end'){been[h]=new Set(p.map(x=>x.id));const s=PITCHES[FROM[h]];await room(h,s.at,cast(s).yaw);if(over!=='room'||flat!==h)return;step();const got=await host.play(tour,q('.tour'),[{...s,ask:{...s.ask,wait:true}}]);if(got==='yes')AFTER[h]?next(AFTER[h]):enquire(h);return}
  been[h]=new Set(p.slice(0,at).map(x=>x.id).filter(x=>!passes(h,x)));for(const s of films)if(p.findIndex(x=>x.id===s.at)>=at)met.delete(s.clip);if(h==='LOBBY'){if(v==='lobby-1')met.delete('staff');if(v!=='lifts-1')met.delete('fetch')}
  await room(h,v);if(over==='room'&&flat===h&&stop===v)roundHere();
}
function act(a){
  if(a==='parts'){wasOn=!!touring&&!host.playing;if(wasOn)tour.halt();return void partsBox.open()}
  if(a!=='sound')team?.hush();if(a==='who')return whoBox.open();
  if(a==='mine')return list.open();
  if(a==='ask'){(over==='room'?q('.tour'):document.body).append(ask$);return chat.toggle()}
  if(a==='floors'){dialog.innerHTML=`<button class="close" data-go="close" aria-label="Close">×</button><h2>Choose a floor</h2><div class="grid">${Array.from({length:21},(_,i)=>20-i).map(n=>`<button data-go="f${n}">${n===0?'Lobby':n}</button>`).join('')}</div><p>19 and 20 are the penthouse.</p>`;dialog.showModal();return}
  if(dialog.open)dialog.close();if(a==='close')return;
  if(/^f\d/.test(a)){const n=+a.slice(1);if(n===0||n>18){const near=!over&&there();if(over){journey.finish();leave(true)}if(near&&n>18&&journey.toPenthouse({picture:q('#penthouse img'),land:{top:()=>topOf(q('#penthouse'))-68,go:()=>{q('#places').dispatchEvent(new Event('m-there'));to('penthouse',true);to('penthouse')}}}))return url('#/penthouse');if(near&&n===0)journey.ground();to(n?'penthouse':'lobby');url(n?'#/penthouse':'#/lobby');return}return plan(n,n===openFloor?unit:n===1?5:1)}
  if(/^u\d/.test(a)){plan(openFloor,+a.slice(1));q(`#plan [data-go=${a}]`).focus({preventScroll:true});return}
  if(a.startsWith('h-'))return home(a.slice(2));
  if(a.startsWith('show-')){leave(true);home(a.slice(5),{f:openFloor,u:unit});to('homes');return url('#/homes')}
  if(a.startsWith('plan-')){const m=/F(\d+)-(\d+)/.exec(a);if(over==='room')shut();return plan(+m[1],+m[2])}
  if(a==='enquire-here')return enquire(flat);if(a.startsWith('enquire'))return enquire(a.slice(8));
  if(a.startsWith('brochure-'))return settings.preview?void note('The brochure opens on the finished website. This private preview blocks printing.'):void openBrochure(a.slice(9));
  if(a==='lift'){part();return lift.open()}
  if(a==='tour'||a==='tour-rahul'){const n=a==='tour'?'Meera':'Rahul';if(choose(n)){met.clear();for(const h in been)delete been[h];const b=q('.tour-tools [data-go=meera]');if(b)b.textContent='Hear '+n}sound.enable();met.delete('lobby');met.delete('staff');met.delete('fetch');for(const l of Object.values(WALKS))for(const s of l)met.delete(s.clip);return ready.LOBBY?room('LOBBY'):lift.open()}
  if(a==='round')return void roundHere();if(a==='onward')return tour.onward();if(a==='halt')return tour.halt();if(a==='skip'){tour.halt();return void setTimeout(()=>after(flat),60)}
  if(a==='sound')return sound.enabled?sound.disable():sound.enable();
  if(a.startsWith('in-'))return room(a.slice(3));
  if(a==='meera'){const say=TELLS[flat],entry=Object.values(ready[flat])[0];if(SCENES[flat])return void scenes(flat);pitch.hold(true);return void(stop===entry?meet(say,true):(met.add(say),tour.open(flat,entry).then(async ok=>{if(ok){await swing(flat,entry);if(over==='room')meet(say,true)}else pitch.hold(false)})))}
  if(a==='room')return room();if(a==='leave')return leave();
  if(a==='left'||a==='right'){film.turn(a==='left'?-Math.PI/4:Math.PI/4);return aim()}
  if(a==='closer'||a==='farther'||a==='reset'){hover(null);a==='reset'?film.face():film.zoom(a==='closer'?1.5:1/1.5);aim();const b=q(`#turn [data-go=${a}]`);if(b.disabled)q(`#turn [data-go=${a==='closer'?'farther':'closer'}]`).focus({preventScroll:true});return}
  if(over)leave(true);to(a);url(a==='start'?'#/':'#/'+a.replace('-now',''));
}
document.addEventListener('click',e=>{const b=e.target.closest('[data-go]');if(!b)return;e.preventDefault();sound.cue('select');act(b.dataset.go);if(over&&!roomBox.contains(document.activeElement)&&!planBox.contains(document.activeElement))q('h2',over==='plan'?planBox:roomBox)?.focus({preventScroll:true})});
dialog.addEventListener('click',e=>{if(e.target===dialog)dialog.close()});
addEventListener('keydown',e=>{if(q('dialog[open]')||e.target.matches('input,select'))return;if(e.key==='Escape'&&over)return leave();
  const k={ArrowLeft:[-.14,0],ArrowRight:[.14,0],ArrowUp:[0,.08],ArrowDown:[0,-.08]}[e.key];if(k&&k[0]&&!over&&still()&&!e.target.closest('#rows')){film.turn(k[0]*2.5);aim()}const z={'+':'closer','=':'closer','-':'farther','0':'reset'}[e.key];if(z&&!e.metaKey&&!e.ctrlKey&&!e.altKey&&!over&&still()&&film?.canTurn){act(z)}});
let arriving=true; // opened directly: then there is no journey
function route(){
  if(/^#\/?your-homes$/.test(location.hash)){history.replaceState(null,'','#/');return list.open()}
  const [a,b='',c,d]=location.hash.replace(/^#\/?/,'').split('/'),m=/^F(\d\d)-(\d\d)$/.exec(b);
  if(a==='plan'&&m&&+m[1]>0&&+m[1]<19){const pic=over==='room'?tour?.still?.():null;if(over==='room')shut();if(!units.unit(b))return noFlat(+m[1],m[2]);plan(+m[1],+m[2],true);if(pic)journey.fromRoom(pic,{rect:lit('#plan')});return}if(a==='home')return room(b||'F01-05',c,d===undefined?undefined:+d||0,true);
  const closing=!!over;if(over){if((location.hash||'#/')===under&&there())return leave('back');if(over==='room')shut();show(null,null)}
  if(a==='plan'&&/^(PH|F19|F20)/.test(b)){home('PH');return to('homes',true)}
  if(a==='plan'&&b){home('F01-05');to('homes',true);return note(m?`There is no floor ${+m[1]} with flats. Floors 1 to 18 have flats, 19 and 20 are the penthouse.`:'This address does not belong to a flat. Please choose a home here.')}
  if(closing&&(location.hash||'#/')===under)return; // Back only closed the overlay, stay where the visitor was
  if(a==='visit'){history.replaceState(null,'','#/enquire');enquire(units.unit(b)?b:'');return enquiry.setVisit({})} // #/visit/F01-05 from the home pages
  if(a==='enquire'&&units.unit(b)){history.replaceState(null,'','#/enquire');return enquire(b)}
  if(['tower','homes','inside','lobby','penthouse',...(facts?['project']:[]),'enquire'].includes(a))to(a,true);else if(!a)scrollTo(0,0);
}
addEventListener('popstate',()=>{route();named()});

let quiet=0;function note(t){const e=q('#note');e.textContent=t;e.classList.add('on');clearTimeout(quiet);quiet=setTimeout(()=>e.classList.remove('on'),5000)}
if(ready.PH){q('#penthouse p').textContent='Two floors, one home, a pool on the terrace.';q('#penthouse button').dataset.go='in-PH';q('#penthouse button').textContent='Walk through the penthouse'}
if(ready.LOBBY)q('#lobbytalk .actions').insertAdjacentHTML('beforeend','<button class="link" data-go="in-LOBBY">Look around the lobby</button>');
const wait=q('#wait');
try{
  const info=await fetch('assets/film/film.json').then(r=>r.json());
  film=createFilm({...(hand?{limit:250,packed:45}:lean?{limit:240}:{limit:660,packed:120,crew:4}),head:/^#?\/?(tower)?$/.test(location.hash)?48:0,canvas:reel,back:q('#back'),info,calm,onLoad:(all,open)=>{const p=q('progress');if(p)p.value=open}});film.onDraw(story);stick.classList.toggle('turns',film.canTurn);film$.style.height=(1+BUILD+HOLD+(film.canEnter?FLY+REST:0))*100+'vh';if(!film.canEnter)qa('[data-go=lobby]').forEach(b=>b.remove());
  if(film.canTurn)q('#standtext').textContent='Turn the tower or go closer, then choose any floor to open its plan.';
  if(!await film.opened)throw Error('no frames');
}catch(e){console.error(e);film?.onDraw(()=>{});film?.live(false);film=null;q('#back').src='assets/art/arrival.webp';film$.style.height='100vh';qa('[data-go=lobby]').forEach(b=>b.remove());stick.classList.remove('intro');stick.classList.add('done');says.forEach(([,e])=>e.classList.toggle('on',e.id==='stand'))}
history.scrollRestoration='manual';await Promise.race([firstPlan,new Promise(r=>setTimeout(r,1500))]);route();arriving=false;named();again();onScroll();if(film&&scrollY>0)film.jump(stage(scrollY));
wait.style.opacity=0;setTimeout(()=>wait.remove(),calm?0:800);
if(new URLSearchParams(location.search).has('test'))window.__t={film,journey,host,act,spot,tour:()=>tour,lift,guide,sound,state:()=>({t,floor,over,openFloor,unit,...film.state(),room:tour?.state})};
