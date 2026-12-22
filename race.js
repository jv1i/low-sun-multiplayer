// Two people on the same road at the same time. Everything goes through a room (net.js) as presence: each side keeps telling where its rider is, and the newest word counts.
// Each rider belongs to the page he is steered on. The other page moves a copy of him, runs the same moves on it, and puts it where he must be by now. Nobody can bump anybody.
import {Ride,START,timeWorth} from './game.js';
import {FINISH,RUN,clamp,mix,sst} from './world.js';
import {ROADS} from './roads.js';
import {Room,newCode,isCode} from './net.js';
const $=id=>document.getElementById(id),ease=(x,to,rate,dt)=>to+(x-to)*Math.exp(-rate*dt),num=x=>Number.isFinite(x)?x:0,r3=x=>Math.round(x*1000)/1000,now_=()=>performance.now();
const COUNT=4000,SEND=40,LOST=4000,FAR=6;   // ms from both being ready to the start. ms between two words. ms of silence after which somebody is gone. metres off after which the copy jumps instead of gliding
// a room that stopped working: what to tell, back on the screen where one starts or joins a race
const FAIL={missing:c=>`No race with code ${c}. Check the letters with your friend.`,gone:()=>'Your friend closed the race.',
  blocked:()=>'Couldn\'t connect to your friend. A network or firewall is blocking it, which is common on work, school and some mobile networks.',server:(c,why)=>`Can't reach the connection server${why?` (${why})`:''}. Check your internet connection.`};

// ---------- the friend's rider, as this page shows him. stands where Nico stands in the game (g.mate) and answers the same questions
export class Friend{
  constructor(g){this.g=g;this.r=new Ride(g.path,true);this.clear()}
  clear(){this.r.reset(...START);this.q=null;this.age=0;this.down=false;this.block=false;this.last=-1e9;this.r.events.length=0}
  reset(){}
  // q: [s,u,v,vu,acc,held,up,slip,crash,done]. age: how long ago that was true, in seconds
  hear(q,age){const back=this.down&&!q[8];this.q=q;this.age=clamp(age,0,1);this.down=!!q[8];this.last=now_();if(back||!this.near())this.jump()}
  aim(){const q=this.q,a=Math.min(this.age,.5);return[clamp(q[0]+q[2]*a,2,this.g.path.len-4),clamp(q[1]+q[3]*Math.min(a,.15),-4.2,4.2)]}
  near(){const[s,u]=this.aim();return Math.abs(s-this.r.s)<FAR&&Math.abs(u-this.r.u)<3}
  jump(){[this.r.s,this.r.u]=this.aim()}
  get gap(){return this.r.s-this.g.s}
  get fresh(){return !!this.q&&now_()-this.last<2000}
  step(dt){const r=this.r,q=this.q;if(!q||!(dt>0))return;this.age+=dt;const P=r.path;r.time+=dt;r.ps=r.s;
    if(this.age<.5)r.s+=q[2]*dt;const[s,u]=this.aim();r.s=clamp(ease(r.s,s,7,dt),2,P.len-4);r.u=ease(r.u,u,9,dt);
    r.v=ease(r.v,q[2],12,dt);r.vu=q[3];r.acc=q[4];r.slip=ease(r.slip,q[7],14,dt);r.done=q[9]?{t:0}:null;
    const up=q[6]>.5?1:0,held=q[5];r.tuck=ease(r.tuck,held||up?0:1,up?3.4:4.5,dt);r.moves.step(dt,held,held?0:up,!!r.done);r.slideW=r.moves.depth;
    const p=P.at(r.s);r.gaze=ease(r.gaze,clamp((P.at(Math.min(r.s+24,P.len-2)).h-p.h)*.55-r.slip,-.42,.42),3.2,dt);r.feel.step(dt,r)}
  // not drawn while he lies beside the road, nor where he would stand between the camera and one's own rider
  get seen(){const g=this.g,d=this.gap;if(!this.fresh||this.down||!(d>-6&&d<140))return this.block=false;
    const B=Math.max(2,g.s-g.cam.s),off=Math.abs(this.r.u-mix(g.u,g.cam.u,clamp(-d/B,0,1)));this.block=d<-.5&&off<(this.block?1.35:1.1);return!this.block}
  view(){const r=this.r;return{t:r.time+60,r:r.root(),cur:r.moves.cursors(),life:r.life(),lean:r.feel.bank.x,v:r.v,s:r.s,grit:0,depth:r.slideW,side:r.moves.clip?-1:1}}
}

// ---------- what the other page says, checked: it comes from somebody else's browser
export const clean=x=>typeof x==='string'?x.replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g,'').trim().slice(0,16):'';   // a name: no control or direction characters, short
const read=p=>{const d=p?.presence?.duo;if(!d||typeof d!=='object'||d.v!==1)return null;const list=(a,n)=>Array.isArray(a)&&a.length>=n&&a.slice(0,n).every(Number.isFinite)?a.slice(0,n):null,o=d.go;
  return{nm:clean(d.nm),road:String(d.road),ph:String(d.ph),rdy:d.rdy===true,vs:typeof d.vs==='string'?d.vs:null,sy:d.sy===true,hid:d.hid===true,n:num(d.n),c:list(d.c,3),q:list(d.q,11),end:num(d.end),go:o&&[o.n,o.at,o.salt,o.ride].every(Number.isFinite)?{n:o.n,at:o.at,salt:clamp(Math.floor(o.salt),0,1e6),ride:clamp(Math.floor(o.ride),1,50)}:null}};

// ---------- the race: lobby, count, ride, end. h: what play.js lends (g, pop, can, enter, leave, start)
export class Race{
  constructor(h){this.h=h;this.g=h.g;this.nico=h.g.mate;this.friend=null;this.on=false;this.ph='lobby';this.room=null;this.peers=[];this.me=null;this.with=null;this.n=0;this.shown='';this.tickAt=0;this.forget();
    const q=new URLSearchParams(location.search.slice(1)+'&'+location.hash.slice(1));this.auto=!!q.get('race');
    const on=(id,f)=>{const e=$(id);if(e)e.onclick=()=>{e.blur();f()}};on('duo',()=>this.enter());on('d_ready',()=>this.ready());on('d_leave',()=>this.leave());on('d_out',()=>this.leave());on('d_make',()=>this.open(newCode(),true));
    on('d_copy',()=>{const ok=x=>{this.put('d_copy',x);setTimeout(()=>this.put('d_copy','Copy link'),1500)};(navigator.clipboard?navigator.clipboard.writeText(this.link):Promise.reject()).then(()=>ok('Copied'),()=>ok('Couldn\'t copy'))});
    // a code joins as soon as its fourth letter is in
    const code=$('d_code');if(code)code.oninput=()=>{const v=code.value.toLowerCase().replace(/[^a-z]/g,'').slice(0,4);code.value=v.toUpperCase();if(v.length===4){code.value='';code.blur?.();this.open(v,false)}};
    // a race link pasted over this page only changes the hash, and the browser doesn't load it again: done here, so the road and room in it count
    addEventListener('hashchange',()=>{const c=new URLSearchParams(location.hash.slice(1)).get('room');if(isCode(c)&&c!==this.room?.code)location.reload()});
        // one's own name, kept apart from everything else the browser keeps
    try{this.name=clean(localStorage.getItem('low-sun-name'))}catch(e){this.name=''}const nm=$('d_name');if(nm){nm.value=this.name;nm.oninput=()=>{this.name=clean(nm.value);try{localStorage.setItem('low-sun-name',this.name)}catch(e){}}}
    this.beat=-1e9;setInterval(()=>this.say(),SEND)}
  // the friend as words: a name, or what stands for one
  them(x='Your friend'){return this.d?.nm||x}
  get riding(){return this.on&&this.ph==='ride'}
  get lobby(){return this.on&&(this.ph==='lobby'||this.ph==='count')}
  forget(){this.rtts=[];this.off=null;this.heard=null;this.d=null;this.at=0}
  // host: this page opens the room with that code, otherwise it joins it
  open(code,host){if(!this.on)return;this.drop();this.err='';this.room=new Room(code,host);this.room.onPeers(p=>this.look(p.peers));this.draw()}
  drop(){this.room?.close();this.room=null;this.peers=[];this.with=null;this.left=false;this.rdy=false;this.forget()}
  // what the host sends a friend: this road, this room, straight into the lobby. whatever else the address says stays
  get link(){const x=new URLSearchParams(location.hash.slice(1));x.set('run',RUN.name);x.set('room',this.room.code);x.set('race','1');return location.origin+location.pathname+location.search+'#'+x}
  // ---------- who is here, and who rides against whom: those who wait on the same road are paired in the order of their labels, and a pair stays one until somebody leaves
  look(peers){this.peers=peers;const mine=peers.find(p=>p.sameTab);if(mine)this.me=mine.peer;if(!this.on)return;
    const all=peers.filter(p=>!p.sameTab&&p.kind==='viewer').map(p=>[p.peer,read(p)]).filter(q=>q[1]);
    if(this.ph==='lobby'&&this.me){const here=all.filter(([,d])=>d.road===RUN.name),free=[this.me,...here.filter(([,d])=>!d.vs||d.vs===this.me).map(q=>q[0])].sort(),i=free.indexOf(this.me)^1,w=free[i]||null;
      if(w!==this.with){this.left=!w&&!!this.with;this.with=w;this.rdy=false;this.forget()}
      // the friend goes to the host's road: this page is loaded again on it, straight back into the room
      const h=!w&&!this.room.host&&all.find(([id])=>id===this.room.hostId)?.[1];if(h&&h.road!==RUN.name&&ROADS.some(r=>r.name===h.road))this.ride(h.road)}
    const d=all.find(q=>q[0]===this.with)?.[1];this.there=!!d;this.idle=peers.filter(p=>!p.sameTab&&p.kind==='viewer').length;if(d)this.hear(d)}
  ride(road){const x=new URLSearchParams(location.hash.slice(1));if(x.get('run')===road)return;x.set('run',road);x.set('room',this.room.code);x.set('race','1');location.hash=x.toString();location.reload()}
  // the two clocks: each side says when it spoke, what it heard last and how long ago. the quickest round trip tells best how far apart they are
  hear(d){const t=now_();this.d=d;if(d.c&&d.c[0]!==this.heard?.[0]){this.at=t;const[said,echo,held]=d.c;this.heard=[said,t];
      if(echo>0){const trip=t-echo-held;if(trip>=0&&trip<3000){this.rtts.push([trip,said+trip/2-t]);if(this.rtts.length>60)this.rtts.shift();if(this.rtts.length>=4)this.off=this.rtts.reduce((a,b)=>b[0]<a[0]?b:a)[1]}}}
    if(d.go&&d.go.n!==this.n&&this.lead===-1&&this.rdy&&this.off!==null&&(this.ph==='lobby'||this.ph==='end')){const T=d.go.at-this.off;if(T>t-1500&&T<t+COUNT+2000)this.count({...d.go,T})}
    if(this.friend&&d.n===this.n&&(this.ph==='ride'||this.ph==='end')){if(d.q&&this.off!==null&&d.q[0]!==this.qt){this.qt=d.q[0];const was=this.friend.down;this.friend.hear(d.q.slice(1),(t-(d.q[0]-this.off))/1000);if(this.friend.down&&!was&&this.ph==='ride')this.h.pop(`${this.them('Friend')} crashed`,'')}
      if(d.end>0&&!this.their){this.their=d.end;if(this.ph==='ride')this.h.pop(`${this.them('Friend')} has finished`,'keep going',1500,1)}}}
  // 1: this page names the start, -1: the other one does
  get lead(){return this.with&&this.me?this.me<this.with?1:-1:0}
  say(){if(!this.on||!this.room)return;const t=now_(),g=this.g;try{this.look(this.room.peers())}catch(e){}if(this.ph==='lobby'&&t-this.beat<150)return;this.beat=t;
    // both are ready and both clocks are known: the start is in four seconds
    if(this.lead===1&&this.rdy&&this.d?.rdy&&this.d.vs===this.me&&this.d.sy&&!this.d.hid&&!document.hidden&&this.off!==null&&t-this.at<1500&&(this.ph==='lobby'||this.ph==='end'))this.count(this.go={n:1+Math.floor(Math.random()*1e9),at:Math.round(t+COUNT),salt:Math.floor(Math.random()*1e5),ride:2+Math.floor(Math.random()*8),T:t+COUNT});
    let q=null;if(this.friend&&(this.ph==='ride'||this.ph==='end')){let v=g.v;if(g.done){const l=this.l;v=l&&t>l[0]?clamp((g.s-l[1])/(t-l[0])*1000,0,60):0;this.l=[t,g.s]}
      const k=this.stamp??t;q=[k,g.s,g.u,v,g.vu,g.acc||0,g.crash?0:g.held||0,g.moves.key,g.slip,g.crash?1:0,g.done?1:0].map(r3)}
    const go_=this.go&&{n:this.go.n,at:this.go.at,salt:this.go.salt,ride:this.go.ride};
    const duo={v:1,nm:this.name,road:RUN.name,ph:this.ph,rdy:!!this.rdy,vs:this.with,sy:this.off!==null,hid:document.hidden,n:this.n,c:[r3(t),this.heard?this.heard[0]:0,this.heard?r3(t-this.heard[1]):0],go:go_||null,q,end:this.mine||0};
    // ready, start and finish must arrive: sent the sure way whenever one of them changes. where the rider is goes the fast way, a newer word comes soon
    const k=JSON.stringify([duo.nm,duo.road,duo.ph,duo.rdy,duo.vs,duo.sy,duo.hid,duo.n,go_?.n,duo.end]);this.room.presence({duo},k!==this.sk);this.sk=k}
  // ---------- from one part to the next
  enter(){if(this.on||!this.h.can())return;this.on=true;this.ph='lobby';this.go=null;this.err='';this.drop();this.h.enter();
    const c=new URLSearchParams(location.hash.slice(1)).get('room');if(isCode(c))this.open(c,false);else this.draw()}   // a race link names the room
  leave(){if(!this.on)return;this.on=false;this.ph='lobby';this.with=null;this.go=null;this.rdy=false;this.g.mate=this.nico;this.g.aside=null;this.sk=null;this.drop();this.forgetLink();this.h.leave();this.draw()}
  ready(){if(!this.on||this.ph==='ride'||this.ph==='count')return;if(this.ph==='end'&&!this.here){this.back();return}if(!this.with)return;this.rdy=!this.rdy||this.ph==='end';this.draw()}
  // the friend is gone: wait for him, or for somebody else, in the lobby
  forgetLink(){try{const x=new URLSearchParams(location.hash.slice(1));if(x.has('race')||x.has('room')){x.delete('race');x.delete('room');history.replaceState(null,'','#'+x)}}catch(e){}}
  back(){this.ph='lobby';this.with=null;this.left=true;this.rdy=false;this.go=null;this.forget();this.g.mate=this.nico;this.g.aside=null;this.h.enter();this.look(this.peers)}
  get here(){return !!this.with&&this.there&&(this.ph==='lobby'||now_()-this.at<LOST)}
  count(o){this.n=o.n;this.mine=0;this.T=o.T;this.o=o;this.ph='count';this.draw()}
  begin(now){const g=this.g;this.ph='ride';this.rdy=false;this.mine=0;this.their=0;this.won=null;this.quit=false;this.l=null;this.qt=null;this.gapAt=0;if(!this.friend)this.friend=new Friend(g);this.friend.clear();g.mate=this.friend;const o=this.lead;g.aside=x=>x+o*.6;
    this.h.start(clamp((now-this.T)/1000,0,.5),this.o.ride,this.o.salt,o*.65);this.draw()}
  // up again after a fall, a little way on if stones or cones lie there. time and points go on
  respawn(){const g=this.g,f=g.fall,w=g.now?.site,past=[];let s=f?f.s:g.s;if(w&&/^(rocks|works)$/.test(g.now.kind)&&s>w.at-12&&s<w.at+(w.len||9)+10)s=w.at+(w.len||9)+12;s=Math.min(s,FINISH-6);
    const keep={};for(const k of['time','score','slideM','slides','passes','close','top','mine'])keep[k]=g[k];const gone=g.parts.filter(p=>p.past||p.site&&s>p.site.at+(p.site.len||9)).map(p=>p.kind);
    g.reset(s,11,0);Object.assign(g,keep);for(const p of g.parts)if(gone.includes(p.kind))p.past=true;g.chain=0;g.chainT=-9;g.tuck=0;g.moves.up=g.moves.key=g.moves.from=1;g.events.length=0}
  finish(){const g=this.g,t=now_();g.score=Math.round(g.slides)+g.passes+timeWorth(g.done.t);this.mine=Math.max(1,Math.round(t-this.T-(g.time-g.done.t)*1000));this.ph='end';this.rdy=false;this.panel()}
  // ---------- every picture
  tick(now){this.stamp=now;if(this.auto&&this.h.can()){this.auto=false;this.enter()}
    if(!this.on)return;
    if(this.ph==='count'){if(!this.here||this.lead===1&&this.T-now<1200&&this.d?.n!==this.n)this.back();else if(now>=this.T)this.begin(now)}
    if(this.riding){const g=this.g,f=this.friend;if(!this.here&&!this.quit&&!this.their){this.quit=true;this.h.pop(`${this.them()} left`,'',1800,1)}
      if(now-this.gapAt>200){this.gapAt=now;const d=Math.round(f.gap*3.28084);$('clock').lastChild.textContent=this.their?`${this.them('friend')} has finished`:!f.fresh?this.quit?`${this.them('friend')} left`:'waiting for signal':d?`${this.them('friend')} ${Math.abs(d)} ft ${d>0?'ahead':'behind'}`:'side by side'}}
    if(now-this.tickAt>100){this.tickAt=now;if(this.ph==='end')this.panel();this.draw()}}
  // the friend's name over his head, where this picture's camera sees it. v: what play.js draws
  tag(v){const m=this.riding||this.ph==='end'?v.mate:null;let x=0,y=0,z=0;
    // a little over his head: he leans into a bend, so the head is off the line straight up from the board
    if(m){const c=v.c,{P,up,r}=m.r,a=Math.cos(m.lean)*1.8,b=Math.sin(m.lean)*1.8,d=[0,1,2].map(i=>P[i]+up[i]*a+r[i]*b-c.c[i]),dot=a=>a[0]*d[0]+a[1]*d[1]+a[2]*d[2],f=1/Math.tan(c.fov*Math.PI/360);z=dot(c.F);if(z>1){x=(1+dot(c.R)/z*f)/2*innerWidth;y=(1-dot(c.U)/z*f*innerWidth/innerHeight)/2*innerHeight}}
    this.hide('tag',!(z>1));if(z>1){this.put('tag',this.them('Friend'));$('tag').style.transform=`translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-100%)`}}
  put(id,x){const e=$(id);if(e&&e.textContent!==x)e.textContent=x}
  hide(id,x){const e=$(id);if(e&&e.hidden!==x)e.hidden=x}
  draw(){const l=this.lobby;this.hide('duel',!l);this.hide('d_out',!(this.on&&this.ph==='end'));if(!l)return;const c=this.ph==='count',left=Math.ceil((this.T-now_())/1000);
    if(this.ph==='lobby'&&FAIL[this.room?.state]){const R=this.room;this.err=FAIL[R.state](R.code.toUpperCase(),R.why);this.drop();this.forgetLink()}
    const R=this.room,st=R?.state,host=R?.host,w=this.with&&this.here,pick=!c&&!R,show=!c&&host&&st==='open'&&!w;
    this.put('d_big',c?left>3?'Get ready':String(Math.max(1,left)):'Race a friend');this.put('d_room',show?R.code.toUpperCase():'');this.hide('d_room',!show);
    this.put('d_say',c?'':pick?this.err||'Start a race and tell your friend the code, or type theirs.'
      :st==='connecting'?host?'Setting up your race...':`Joining race ${R.code.toUpperCase()}...`
      :!w?host?(this.idle?'Your friend is connected but hasn\'t pressed Race a friend yet.':(this.left?'Your friend left. Waiting for someone to join with this code.':'Tell your friend this code. They press Race a friend and type it in.'))+(R.blocked?'\nSomebody tried to join, but a network blocked the connection.':'')
        :this.left?'Your friend left the lobby. Waiting for them to come back.':'Connected. Waiting for your friend.'
      :this.d?.hid?'Connected, but the other game is in the background.\nBoth have to be visible: use two windows side by side, not two tabs.':this.rdy&&!this.d?.rdy?`You are ready. Waiting for ${this.them('your friend')}.`:this.d?.rdy&&!this.rdy?`${this.them()} is ready.`:this.rdy?'Both ready.':`${this.them()} is here. First to the bottom wins.`);
    const was=$('d_pick')?.hidden;this.hide('d_pick',!pick);if(pick&&was)$('d_code')?.focus?.();
    this.hide('d_me',c);this.hide('d_ready',c||!w);this.put('d_ready',this.rdy?'Not ready':'Ready');this.hide('d_copy',!show);this.hide('d_leave',c)}
  panel(){const g=this.g,m=this.mine,o=this.their,win=!o||m<=o,by=o?Math.abs(m-o)/1000:0,sec=x=>`${(x/1000).toFixed(1)} s`;
    this.put('e_who',o&&m===o?'Dead heat':win?'You win':`${this.them()} wins`);this.put('e_by',o?`by ${by<.1?Math.max(.01,by).toFixed(2):by.toFixed(1)} s`:this.here?'your friend is still on the way':'your friend left');
    this.put('e_t',sec(m));this.put('e_t_','your time');this.put('e_a',o?sec(o):'...');this.put('e_a_',this.them('your friend'));this.put('e_b',`${Math.round(g.top*2.23694)} mph`);this.put('e_b_','top speed');
    this.put('e_do',!this.here?'back to waiting':this.rdy?'pressed, waiting for your friend':this.d?.rdy?'your friend wants another race':'race again');this.hide('e_next',true);$('e_go').style.visibility='';for(const k of['e_t_','e_a_'])$(k).classList.remove('new')}
  // keys that mean something else in a race. true: taken
  key(e){const c=e.code,hit=c==='Space'||c==='Enter';if(!this.on){if(c==='Digit2'&&!e.repeat&&$('fps').hidden&&this.h.can()){this.enter();return true}return false}
    if(c==='Escape'){if(!e.repeat)this.leave();return true}if(e.target?.tagName==='INPUT'){if(c==='Enter')e.target.blur();return true}   // typing a code or a nameif(/^Key[HFMXQ]$/.test(c))return false;
    if(this.lobby){if(hit||/^Arrow/.test(c))e.preventDefault();if(hit&&!e.repeat)this.ready();return true}
    return/^Key[PTCONK]$/.test(c)}
}
