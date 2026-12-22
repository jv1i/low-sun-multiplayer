// The sound of the ride, played from recordings in assets/ (see sources.txt). Silent until the first key or click.
// If any recording marked "need" does not load, the whole sound is made from filtered noise instead (class Synth, at the end).
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x)),mix=(a,b,t)=>a+(b-a)*t,sst=(a,b,x)=>{x=clamp((x-a)/(b-a),0,1);return x*x*(3-2*x)};
// loop: played round and round, the seam faded over `x` seconds. shot: played once. rms/peak: the level every file is brought to, so a new take needs no new mix.
// from/to cut a piece out of a file, in seconds
const FILES={
  roll_a:{f:'roll_a.mp3',loop:1,x:.6,rms:.12,need:1},roll_b:{f:'roll_b.mp3',loop:1,x:.6,rms:.12,need:1},   // urethane wheels on coarse asphalt
  wind_a:{f:'wind_a.mp3',loop:1,x:1.5,rms:.12,need:1},wind_b:{f:'wind_b.mp3',loop:1,x:1.5,rms:.12,need:1}, // wind over a microphone
  slide_a:{f:'slide_a.mp3',loop:1,x:.15,rms:.14,need:1},slide_b:{f:'slide_b.mp3',loop:1,x:.15,rms:.14,need:1}, // wheels sliding sideways
  puck:{f:'puck.mp3',loop:1,x:.15,rms:.10},cloth:{f:'cloth.mp3',loop:1,x:.5,rms:.08},sea:{f:'sea.mp3',loop:1,x:2,rms:.08},
  pass_a:{f:'pass_a.mp3',peak:.7,need:1},pass_b:{f:'pass_b.mp3',peak:.7},pass_c:{f:'pass_c.mp3',peak:.7},     // one car going by, loudest moment found by itself
  horn:{f:'horn.mp3',peak:.6},gull_a:{f:'gull_a.mp3',peak:.6},gull_b:{f:'gull_b.mp3',peak:.6},
  drag_a:{f:'drag_a.mp3',loop:1,x:.3,rms:.12},drag_b:{f:'drag_b.mp3',loop:1,x:.3,rms:.12},brake:{f:'brake.mp3',loop:1,x:.3,rms:.12}};   // cloth and gloves dragging over asphalt, and over grass and gravel. brake: the tyres of a car that brakes hard
// a crash: every file is one blow that begins at once (build/sound/falls.py). what strikes, on what: the recordings that take turns
const BLOWS={trunk:{road:['fall_a','fall_b','fall_c'],earth:['dirt_a','dirt_b','dirt_c'],car:['car_b'],wood:['wood'],post:['post'],rock:['fall_b','fall_a']},head:{road:['helm_a','helm_b'],earth:['dirt_a','dirt_b'],car:['helm_b','car_b'],wood:['helm_a','helm_b'],post:['helm_a','helm_b'],rock:['helm_a','helm_b']},
  limb:{road:['limb_a','limb_b','limb_c','limb_d'],earth:['dirt_a','dirt_b'],car:['limb_a','limb_c'],wood:['wood'],post:['post'],rock:['limb_a','limb_d']},board:{road:['board_a','board_b','board_c','board_d'],earth:['board_b','board_d'],car:['board_a','board_c'],wood:['board_a','board_d'],post:['board_c','board_a'],rock:['rock','board_c']},first:{car:['car_a'],side:['car_a'],rock:['rock'],edge:['dig']}};
// what else is struck on a ride, a file for each blow as well: stones on earth and on asphalt, a cone, a pebble under a wheel, a wheel over a joint in the road
const KNOCKS={earth:['stone_a','stone_b'],road:['stone_c','stone_d'],cone:['cone_a','cone_b'],pebble:['pebble_a','pebble_b'],joint:['joint_a','joint_b']};
for(const f of new Set([...Object.values(KNOCKS).flat(),...Object.values(BLOWS).flatMap(q=>Object.values(q).flat())]))FILES[f]={f:f+'.mp3',peak:.8,hit:1};
// what of a fall can be heard. parts that strike together make one sound, that of the heaviest, with the helmet's knock on top when it is among them; the board has its own. small touches, and those a harder blow has just covered, stay silent
// how hard a blow is, by what strikes: the only place that knows what an entry of blows (fall.js) says about it. gives {what, k: 0 to 1, which makes it deeper and brighter, vol}, or nothing when it is too small to be heard
const PART={h:'trunk',s:'trunk',n:'trunk',d:'head',k:'limb',a:'limb',b:'limb',e:'limb',w:'limb',t:'limb'},LEAST={trunk:2.1,head:2.3,limb:3.4,board:2.4},FULL={trunk:7,head:7.5,limb:11,board:10},WEIGHT={trunk:1,head:.62,limb:.42,board:.5},ONE=.07,LOUD=1.55,SCUFF=.9;   // speeds in metres a second. ONE: closer together than this, two blows are one
const force=b=>{const what=b.n==='board'?'board':PART[b.n[0]],v=b.v;if(!(v>=LEAST[what]))return null;const k=clamp((v-LEAST[what])/(FULL[what]-LEAST[what]),0,1);return{what,k,vol:WEIGHT[what]*mix(.12,1,Math.pow(k,.8))}};// a fall knocks against the ground twenty times and more. two to five of those are the blows that it is made of, and they are heard one by one; all the others are scuffs, a swell in the dragging. BAR: how loud a blow has to be to stand by itself after none, one, two... others, for the body and for the board
const BAR={body:[.12,.26,.42,.82,1.2,1.8],deck:[.40,1.4]};
export class Ear{
  constructor(){this.body={t:-9,k:0,n:0};this.deck={t:-9,k:0,n:0};this.scuff={road:0,earth:0}}
  // how loud and from which side something at x is heard: the ear is where the camera is
  place(g,x){const c=g.cam?.at,P=g.fall?.P;if(!c||!P)return{far:1,pan:0};const dx=x[0]-c[0],dy=x[1]-c[1],fx=P[0]-c[0],fy=P[1]-c[1],l=Math.hypot(fx,fy)||1,d=Math.hypot(dx,dy);return{far:1/(1+(d/13)**2),pan:clamp((dx*fy-dy*fx)/l/(3+d*.6),-.7,.7)}}
  // right after a blow only a harder one is heard by itself. the longer it has been still, the less it takes
  due(q,t,k,bar){const ago=t-q.t;return ago<ONE?k>q.k*1.6:k>Math.max(bar[Math.min(q.n,bar.length-1)]*(.5+.5*Math.exp(-ago/.6)),q.k*.95*Math.exp(-ago/.28))}
  // t: the sound's own clock. gives back what to play: {what,on,k: how hard 0 to 1,vol,pan,over: takes the place of the one just begun}
  blows(g,t){const l=g.fall?.sim?.blows?.splice(0);if(!l?.length)return[];const top={},o=[],late=l.at(-1).t-.15;
    for(const b of l){if(b.t<late)continue;const f=force(b);if(!f)continue;const{what,k,vol}=f,on=/^(road|earth|car|rock)$/.test(b.on)?b.on:/^(sign|chev)/.test(b.on)?'post':/^boul/.test(b.on)?'rock':'wood';if(!(top[what]?.vol>=vol))top[what]={what,on,k,vol,x:b.x}}
    const rub=b=>{const c=this.scuff,q=b.on==='earth'||b.on==='rock'?'earth':'road';c[q]=Math.max(c[q],Math.min(.5,b.vol)*(b.what==='board'?.5:1)*this.place(g,b.x).far)},go=(q,list,bar)=>{const m=Math.max(...list.map(b=>b.vol));if(!this.due(q,t,m,bar)){list.forEach(rub);return}const over=t-q.t<ONE;if(!over)q.n++;q.t=t;q.k=m;for(const b of list){const p=this.place(g,b.x);o.push({...b,vol:b.vol*p.far,pan:p.pan,over})}};
    const b=(top.trunk?.vol||0)>=(top.limb?.vol||0)?top.trunk:top.limb,h=top.head;if(b||h)go(this.body,[b,h&&(!b||h.vol>b.vol*.35)?h:null].filter(Boolean),BAR.body);if(top.board)go(this.deck,[top.board],BAR.deck);return o}
  // how much of the small knocks can still be heard, for one picture
  scuffs(dt){const c=this.scuff,o={road:c.road,earth:c.earth},k=Math.exp(-dt/.06);c.road*=k;c.earth*=k;return o}
  // what drags: how much of his weight lies on asphalt and on earth, 0 to 1, how fast it slides there, and how fast the board rolls on its wheels, already as loud as it is far
  drag(g){const F=g.fall?.sim,o={road:0,earth:0,v:0,pan:0,wheels:0,wpan:0};if(!F)return o;let m=0,all=0;for(const n in F.N){const p=F.N[n];all+=p.m;if(!p.on||!p.g)continue;const s=Math.hypot(...p.v);m+=p.m;o.v+=p.m*s;o[p.g.soft?'earth':'road']+=p.m}
    if(m){o.v/=m;const w=Math.pow(Math.min(1,m/all*2.6),.6)/m,p=this.place(g,g.fall.P||[0,0,0]);o.road*=w*p.far;o.earth*=w*p.far}
    const B=F.B,on=B.slice(0,4).filter(p=>p.on&&p.g&&!p.g.soft);if(on.length>1){const p=this.place(g,B[0].x);o.wheels=on.length/4*p.far*clamp(Math.hypot(...B[0].v)/16,0,1)**1.3;o.wpan=p.pan}return o}
  // the ride has just ended in something: that sound covers what follows at once
  first(t){this.body={t,k:1,n:1};this.deck={t,k:.5,n:0}}}
// how he began to fall: into a car's front or its flank, over a stone, or off the edge. fast: 0 to 1
const began=(f)=>{const c=f.car||[0,0,0],v=Math.hypot(...f.v.map((x,i)=>x-c[i]));return{on:f.by?(Math.abs(f.by.s-f.s)>1.5?'car':'side'):f.rock?'rock':'edge',fast:clamp(v/(f.by?34:24),.35,1)}};
// what the wheels pass over, where roadAt (shaders.js) draws it: [place, from u, to u, how clearly it can be seen, 0 to 1]. JOINTS: across the road near every 13.7 m, 0 to 9, on the left and on the right (build/sound/joints.py). h21: the dice of the shaders, for the repairs, whose two ends count and which cover the joint that lies under them
const JOINTS='9910770033341188009900990099008800444430880087009900990024221286008800980099006601215620990087009900990024111386228700860098333301107800990098009900990034112487',AXLES=.35;   // AXLES: how far the wheels are from the middle of the board
const h21=(x,y)=>{const f=Math.fround,p=v=>f(v-Math.floor(v)),a=p(f(f(x)*f(123.34))),b=p(f(f(y)*f(456.21))),d=f(f(a*f(a+f(45.32)))+f(b*f(b+f(45.32))));return p(f(f(a+d)*f(b+d)))};
const MARKS=[...JOINTS].map((q,i)=>[((i>>1)+.5)*13.7,i&1?0:-4,i&1?4:0,q/9]);for(let i=0;i<58;i++)if(h21(i,3.1)<.55){const m=(i+.32+.36*h21(i,7.7))*19,l=1.6+4.2*h21(i,9.1),u=h21(i,5.3)>.5?1.95:-1.95,w=1.05+.75*h21(i,1.9);for(const q of MARKS.slice(0,JOINTS.length))if(Math.abs(q[0]-m)<l&&q[1]<u&&q[2]>u)q[3]=0;MARKS.push([m-l,u-w,u+w,.8],[m+l,u-w,u+w,.8])}
const RATE=48000,CLOSE=26;   // closing speed, m/s, that the car recordings are taken to be made at

// one file, ready to play: brought to its level, and for a loop with its end faded into its start at equal power
async function load(k,o){
  const r=await fetch('assets/'+o.f);if(!r.ok)throw Error(o.f+' '+r.status);const O=window.OfflineAudioContext||window.webkitOfflineAudioContext;
  const c=new O(2,1,RATE),d=await r.arrayBuffer(),b=await new Promise((ok,no)=>{const p=c.decodeAudioData(d,ok,no);p?.catch?.(no)}),sr=b.sampleRate;
  let a=Math.floor((o.from||0)*sr);if(o.hit){const s=b.getChannelData(0);let m=0;for(const v of s)m=Math.max(m,Math.abs(v));while(a<s.length&&Math.abs(s[a])<m*.02)a++;a=Math.max(0,a-Math.round(.001*sr))}   // decoders leave a little silence before the first sound, each its own
  const e=Math.min(b.length,o.to?Math.floor(o.to*sr):b.length),x=o.loop?Math.min(Math.floor(o.x*sr),(e-a)>>2):0,n=e-a-x,out=c.createBuffer(2,n,sr);
  let sum=0,top=0;for(let ch=0;ch<2;ch++){const s=b.getChannelData(Math.min(ch,b.numberOfChannels-1)),q=out.getChannelData(ch);for(let i=0;i<n;i++){let v=s[a+i];if(i<x){const t=i/x*Math.PI/2;v=v*Math.sin(t)+s[a+n+i]*Math.cos(t)}q[i]=v;sum+=v*v;top=Math.max(top,Math.abs(v))}}
  const g=o.loop?o.rms/Math.sqrt(sum/(2*n)||1):o.peak/(top||1);const r0=o.hit?Math.round(.001*sr):0,r1=o.hit?Math.round(.008*sr):0;for(let ch=0;ch<2;ch++){const q=out.getChannelData(ch);for(let i=0;i<n;i++)q[i]*=g*(i<r0?i/r0:1)*(n-1-i<r1?(n-1-i)/r1:1)}
  // where a passing car is loudest: the middle of the loudest 80 ms
  let at=0,best=0;if(!o.loop){const w=Math.floor(.08*sr),l=out.getChannelData(0),m=out.getChannelData(1);let p=0;for(let i=0;i<n;i++){p+=l[i]*l[i]+m[i]*m[i];if(i>=w)p-=l[i-w]**2+m[i-w]**2;if(p>best){best=p;at=(i-w/2)/sr}}}
  return[k,{b:out,at:Math.max(0,at),len:n/sr}]}

export class Sound{
  constructor(){this.a=null;this.off=false;this.syn=null;this.rec=null;this.on=false;this.wait=null;
    // files are fetched and decoded before the first key, so that nothing arrives late in a clip. makes no sound
    this.ready=Promise.all(Object.entries(FILES).map(([k,o])=>load(k,o).catch(e=>{if(o.need)throw e;return null}))).then(l=>{this.rec=Object.fromEntries(l.filter(Boolean));if(this.a)this.swap()},()=>{this.rec=null})}
  get mode(){return this.on?'recordings':this.syn?'synthetic':'silent'}
  wake(){if(this.a){if(this.a.state==='suspended'&&!this.still)this.a.resume();return}const C=window.AudioContext||window.webkitAudioContext;if(!C)return;const a=this.a=new C();
    this.master=a.createGain();this.master.connect(a.destination);
    if(this.rec){this.master.gain.value=0;this.master.gain.setTargetAtTime(this.off?0:1,a.currentTime,.25);this.build()}else{this.master.gain.value=this.off?0:1;this.syn=new Synth();this.syn.wake(a,this.master)}}
  // the recordings came after the first key: change over from the noise
  swap(){this.build();const s=this.syn;if(s){s.out.gain.setTargetAtTime(0,this.a.currentTime,.12);setTimeout(()=>{s.stop();this.syn=null},900)}}
  build(){const a=this.a,R=this.rec,G=v=>{const g=a.createGain();g.gain.value=v;return g},F=(type,f,q=.7)=>{const b=a.createBiquadFilter();b.type=type;b.frequency.value=f;b.Q.value=q;return b},line=(...x)=>{for(let i=0;i<x.length-1;i++)x[i].connect(x[i+1])};
    this.G=G;this.F=F;this.line=line;
    // everything -> glue (slow, gentle) -> limiter (fast) -> out. bed: what makes way for the slide and the cars
    const glue=a.createDynamicsCompressor(),lim=a.createDynamicsCompressor(),up=G(1);Object.entries({threshold:-14,knee:10,ratio:1.8,attack:.03,release:.3}).forEach(([k,v])=>glue[k].value=v);Object.entries({threshold:-5,knee:0,ratio:20,attack:.002,release:.09}).forEach(([k,v])=>lim[k].value=v);
    this.sum=G(1);line(this.sum,glue,up,lim,G(.5),this.master);this.bed=G(1);this.bed.connect(this.sum);
    const loop=(k,to,...via)=>{const r=R[k];if(!r)return null;const s=a.createBufferSource(),g=G(0);s.buffer=r.b;s.loop=true;s.start(0,Math.random()*r.len);line(s,...via,g,to);return{s,g:g.gain,r:s.playbackRate}};
    this.rollF=F('lowpass',4000,.5);this.rollA=loop('roll_a',this.bed,this.rollF);this.rollB=loop('roll_b',this.bed);
    this.windF=F('lowpass',2500,.4);this.windA=loop('wind_a',this.bed,this.windF);this.windB=loop('wind_b',this.bed);this.cloth=loop('cloth',this.bed);this.sea=loop('sea',this.bed,F('lowpass',2200,.5));
    this.slideBus=G(1);line(this.slideBus,F('highpass',140,.7),this.sum);this.slA=loop('slide_a',this.slideBus);this.slB=loop('slide_b',this.slideBus);this.puck=loop('puck',this.slideBus,F('highpass',500,.7));this.skipG=G(0);this.skipG.connect(this.slideBus);this.skipR=loop('slide_b',this.skipG,F('highpass',320,.7));
    // the other rider: his wheels and his slides, from where he is
    this.hisP=a.createStereoPanner();this.hisP.connect(this.sum);this.hisR=loop('roll_a',this.hisP,F('highpass',160,.6));this.hisS=loop('slide_b',this.hisP,F('highpass',220,.7));
    // a crash: everything that strikes and drags runs through one gate, which shuts when the next ride begins
    this.falls=G(1);this.falls.connect(this.sum);this.dragF=F('lowpass',3000,.5);this.dragP=a.createStereoPanner();line(this.dragF,this.dragP,this.falls);this.dragA=loop('drag_a',this.dragF);this.dragB=loop('drag_b',this.dragF);this.runP=a.createStereoPanner();this.runP.connect(this.falls);this.runs=loop('roll_b',this.runP,F('highpass',260,.7));this.skidP=a.createStereoPanner();this.skidP.connect(this.sum);this.skid=loop('brake',this.skidP);this.ear=new Ear();this.vox=[];this.turn={};this.blown=0;
    this.passes=new Map();this.nextPass=0;this.gullIn=2;this.w0=0;this.horns=0;this.on=true}
  // the same sound as a stream, for filming
  stream(){if(!this.a)return null;const d=this.a.createMediaStreamDestination();this.master.connect(d);return d.stream}
  // held: the game is paused. away: nobody looks at the page. the sound dies away before it stops, and comes back the same way
  rest(on){this.held=on;this.hush()}
  leave(on){this.away=on;this.hush()}
  get still(){return !!(this.held||this.away)}
  level(s){this.master?.gain.setTargetAtTime(this.off||this.still?0:1,this.a.currentTime,s)}
  hush(){const a=this.a;clearTimeout(this.nap);if(!a)return;if(!this.still)a.resume();this.level(this.still?.02:.07);if(this.still)this.nap=setTimeout(()=>this.still&&a.suspend(),130)}
  mute(){this.off=!this.off;if(this.a)this.level(.08)}
  shot(k,to,vol,rate=1,pan=0,from=0,wait=0){const a=this.a,s=a.createBufferSource(),g=this.G(vol),p=a.createStereoPanner();s.buffer=this.rec[k].b;s.playbackRate.value=rate;p.pan.value=clamp(pan,-1,1);this.line(s,g,p,to);s.start(a.currentTime+wait,from);return{s,g:g.gain,p:p.pan,r:s.playbackRate}}
  // a passing car's horn, sliding down in pitch as it goes by. every close pass earns one, but never two within three seconds
  horn(side,k){const a=this.a;if(!a)return;if(!this.on)return this.syn?.horn(side,k);if(!this.rec.horn)return this.spare().horn(side,k);const t=a.currentTime;if(t-this.horns<3&&this.horns)return;this.horns=t;
    const h=this.shot('horn',this.sum,.55*Math.min(1,.5+.5*k),1.06,.5*side);h.r.setValueAtTime(1.06,t);h.r.exponentialRampToValueAtTime(.89,t+.3);h.g.setTargetAtTime(0,t+.35,.22);h.s.stop(t+1.6)}
  // the recordings of one kind take turns
  next(kind){const l=(KNOCKS[kind]||[]).filter(q=>this.rec[q]);this.turn[kind]=(this.turn[kind]??(Math.random()*l.length|0))+1;return l[this.turn[kind]%l.length]}
  // a pebble under a wheel: v is how hard
  pebble(v=1){const a=this.a;if(!a)return;if(!this.on)return this.syn?.thud(v);const n=this.next('pebble');n?this.shot(n,this.sum,1.1*v,.92+.2*Math.random(),.3*(Math.random()-.5)):this.spare().thud(v)}
  // the moment the ride ends: what he ran into
  crash(f){const a=this.a;if(!a)return;if(!this.on)return this.syn?.crash(f);const q=began(f),t=a.currentTime;this.ear=new Ear();if(q.on!=='edge')this.ear.first(t);this.met=f.by||null;
    this.blow({what:'first',on:q.on,k:q.fast,vol:q.on==='edge'?.55*q.fast:q.on==='side'?1.6*q.fast:1.8*q.fast,pan:0})}
  // one blow of a crash. the harder, the deeper, the louder and the brighter. never the same recording twice running at the same pitch
  blow(b){const a=this.a,t=a.currentTime,l=(BLOWS[b.what][b.on]||[]).filter(q=>this.rec[q]);if(!l.length)return this.spare().hit(b);const T=this.turn[b.what+b.on]??={i:Math.random()*l.length|0,r:0};T.i++;const name=l[T.i%l.length],soft=b.on==='earth',small=b.what==='limb'&&(soft||b.on==='car');
    let r=(small?1.28:1.07)-.15*b.k+.12*(Math.random()-.5);if(Math.abs(r-(T[name]||0))<.035)r+=r<T[name]?-.05:.05;T[name]=r;
    const s=a.createBufferSource(),f=this.F('lowpass',(soft?b.what==='board'?1100:2600:b.what==='trunk'?5200:9000)*mix(.35,1,b.k),.5),g=this.G(LOUD*b.vol*(soft?b.what==='board'?.6:1.1:1)),p=a.createStereoPanner();s.buffer=this.rec[name].b;s.playbackRate.value=r;p.pan.value=clamp(b.pan||0,-1,1);this.line(s,f,g,p,this.falls);
    const cut=q=>{q.g.setTargetAtTime(0,t,.008);q.s.stop(t+.06);q.off=1};this.vox=this.vox.filter(q=>!q.off&&t<q.end);if(b.over)for(const q of this.vox)if(q.t>t-ONE&&(q.what==='board')===(b.what==='board')&&q.t<t)cut(q);while(this.vox.length>5)cut(this.vox.shift());
    s.start(t);this.vox.push({s,g:g.gain,t,what:b.what,end:t+this.rec[name].len/r});if(b.what!=='board')this.dip=Math.max(this.dip||0,Math.min(1,b.vol));this.heard?.push({t,name,...b})}
  // a stone on the slope or on the road, some way off: big ones are low and heavy, on asphalt they crack as well
  stone(h,g){const a=this.a;if(!a)return;const t=a.currentTime;if(t-(this.stoneAt||0)<.03)return;const d=Math.hypot(h.s-g.s,h.u-g.u),v=clamp(h.k*1.5,.1,1.3)/(1+(d/15)**1.5);if(v<.015)return;this.stoneAt=t;if(!this.on)return this.syn?.thud(v);
    const n=this.next(h.road?'road':'earth');if(n)this.shot(n,this.sum,v*(h.road?1.1:1.3),clamp(1.25-h.r*.9,.55,1.15)*(.92+.16*Math.random()),clamp((h.u-g.u)/(3+Math.abs(h.s-g.s)*.4),-.8,.8));else this.spare().thud(v)}
  // gulls startled off the road
  birds(){if(!this.a||!this.on)return;const l=['gull_a','gull_b'].filter(q=>this.rec[q]);l.forEach((k,i)=>setTimeout(()=>this.a&&this.shot(k,this.sum,.34-.1*i,1.04+.1*i,-.45+.25*i),i*260))}
  // a plastic cone struck by a board
  cone(){const a=this.a;if(!a)return;if(!this.on)return this.syn?.thud(.4);const n=this.next('cone');n?this.shot(n,this.sum,.9,.94+.12*Math.random(),.1):this.spare().thud(.4)}
  // the made horn or thud, for when only that recording is missing
  spare(){if(!this.sp){const s=this.sp=new Synth(),n=this.a.sampleRate;s.a=this.a;s.out=this.G(.8);s.out.connect(this.sum);s.noise=this.a.createBuffer(1,n*2,n);const d=s.noise.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1}return this.sp}
  // slow: how fast the world runs, 1 is real time. at the end of a ride it drops, and every sound sinks with it
  set(g,dt,slow=1){const a=this.a;if(!a){g.fall?.sim?.blows?.splice(0);return}if(!this.on)return this.syn?.set(g,dt);
    const t=a.currentTime,v=this.vs=g.crash?mix(this.vs??g.v,g.v,1-Math.exp(-dt/.16)):g.v,low=.55+.45*slow,k=clamp(v/29*Math.sqrt(slow),0,1.2),d=g.crash?0:clamp(g.slideW,0,1),on=g.crash?0:1,S=(p,x,s=.06)=>p?.setTargetAtTime(x,t,s),wave=(...f)=>f.reduce((s,q,i)=>s+Math.sin(t*q+i*2.1),0)/f.length;
    // gusts: slow swells that never line up, and the two winds swell at different times
    const g1=1+.45*wave(.61,1.13,2.7),g2=1+.45*wave(.47,1.71,3.3),air=k*k;
    S(this.windA.g,.88*air*g1,.12);S(this.windB.g,.62*air*k*g2+(on?0:.085*g2*sst(.5,3,g.crash)*(1-clamp(k*3,0,1))),.12);S(this.windF.frequency,900+3200*k,.2);S(this.windA.r,low*(.92+.14*k),.3);S(this.windB.r,low*(.9+.2*k),.3);S(this.cloth?.g,.55*air*k*clamp(g1*g2-.35,0,1.6),.05);S(this.cloth?.r,low*(.8+.35*k),.2);
    // wheels: pitch and level follow the speed; lifted off a little while they slide
    S(this.rollA.g,on*.80*Math.pow(k,1.5)*(1-.45*d),on?.06:.025);S(this.rollB.g,on*.62*Math.pow(k,2)*(1-.45*d),on?.06:.025);S(this.rollA.r,low*(.62+.5*k),.1);S(this.rollB.r,low*(.55+.55*k),.1);S(this.rollF.frequency,1200+5200*k,.1);
    // joints and repairs in the road, each at its place: first the front wheels, then the back ones, together when the board stands across
    {const a=this.s0+AXLES,b=g.s+AXLES;this.s0=g.s;let seen=.15;if(on&&v>4&&b-a<4)for(const q of MARKS)if(q[0]>a&&q[0]<=b&&g.u>q[1]&&g.u<=q[2])seen=Math.max(seen,q[3]);const c=seen>.15&&this.next('joint');if(c)for(const i of[0,1])this.shot(c,this.bed,(i?.26:.32)*(.3+.7*seen)*k*(1-.6*d),(i?.9:1)+.1*Math.random(),0,0,i*2*AXLES*(1-d)/v)}
    // the slide: bites as the board comes round, then follows how far sideways it is and how fast it still goes
    const hard=clamp(v/24,0,1.15),bite=clamp((d-this.w0)/Math.max(dt,.008)/6,0,1);this.w0=d;const s=Math.pow(d,1.3)*Math.pow(hard,1.7)*(1+.5*bite);
    S(this.slA.g,1.35*s*(1+.18*wave(5.3,8.9)),.03);S(this.slB.g,1.0*s*d*(1+.3*wave(3.7,7.1)),.03);S(this.slA.r,.74+.3*hard+.05*bite,.05);S(this.slB.r,.70+.34*hard,.05);S(this.puck?.g,1.1*sst(.35,.9,d)*hard*(1+.25*wave(6.1,11.3)),.03);S(this.puck?.r,.7+.35*hard,.05);
    // folded up in a bend that asks for too much: the wheels skip over the road, a few hard short bites a second that come closer together, before anything is lost
    {const q=on?(g.strain||0)*(1-d):0;S(this.skipG?.gain,q*hard,.04);S(this.skipR?.g,1.5*Math.pow(clamp(.5+.5*Math.sin(t*35.2)+.35*wave(51,83),0,1.4),2),.010);S(this.skipR?.r,.95+.35*q,.05);if(q>.15&&(this.skipIn=(this.skipIn||0)-dt)<0){this.skipIn=mix(.24,.09,q)*(.75+.5*Math.random());const c=this.next('joint');if(c)this.shot(c,this.bed,.42*q*hard,1.25+.35*Math.random(),0)}}
    {const m=g.mate,e=m?m.gap:99,h=m&&Math.abs(e)<45?1/(1+(e/7)**2):0,r=m?.r,q=clamp((r?.v||0)/29,0,1.2),sl=r?clamp(r.slideW,0,1):0;S(this.hisR?.g,.55*h*Math.pow(q,1.4)*(1-.5*sl),.08);S(this.hisR?.r,low*(.68+.5*q),.1);S(this.hisS?.g,1.15*h*Math.pow(sl,1.3)*Math.pow(q,1.5)*(1+.2*wave(4.1,7.7)),.05);S(this.hisS?.r,.78+.3*q,.05);if(r)S(this.hisP.pan,clamp((r.u-g.u)/(2.5+Math.abs(e)*.35),-.8,.8),.06)}
    // off the board: a sound for every blow that can be seen (fall.js, blows), and between them what drags over the ground, as long as it touches it and as fast as it slides. the small knocks are in that
    if(!on){this.blown=1;for(const b of this.ear.blows(g,t))this.blow(b);const q=this.ear.drag(g),c=this.ear.scuffs(dt),h=clamp(q.v/15,0,1.2),l=q.v>.5?Math.pow(h,.9):0;S(this.dragA?.g,.95*(q.road*l+SCUFF*c.road),c.road>.08?.012:.03);S(this.dragB?.g,1.05*(q.earth*l+SCUFF*c.earth),c.earth>.08?.012:.03);S(this.dragA?.r,.74+.34*h,.08);S(this.dragB?.r,.76+.30*h,.08);S(this.dragF.frequency,900+5200*h,.05);S(this.runs?.g,.55*q.wheels,.05);S(this.runs?.r,.62+.3*q.wheels,.1);S(this.runP.pan,q.wpan,.08)}
    else if(this.blown){this.blown=0;this.met=null;this.ear=new Ear();for(const q of this.vox){q.g.setTargetAtTime(0,t,.03);q.s.stop(t+.25)}this.vox=[];for(const q of[this.dragA,this.dragB,this.runs])S(q?.g,0,.03)}
    // cars: each gets one recording of a car going by, started so that its loudest moment meets the car beside the rider, and held to it on the way
    let near=0;const list=(g.traffic?.list||[]).filter(q=>!q.parked&&!(g.crash&&q===this.met)),names=['pass_a','pass_b','pass_c'].filter(q=>this.rec[q]);
    for(const q of list){const ds=q.s-g.s,rel=v-q.v*q.dir,left=ds/Math.max(rel,1);near=Math.max(near,(on?1:sst(0,8,q.v))/(1+(ds/9)**2));let c=this.passes.get(q);
      if(!c){if(ds<0)continue;const name=names[this.nextPass%names.length],r=this.rec[name],base=clamp(rel/CLOSE,.62,1.25);if(left>r.at/base)continue;this.nextPass++;c=this.shot(name,this.sum,0,base,0,Math.max(0,r.at-left*base));c.at=r.at;c.pos=Math.max(0,r.at-left*base);c.rate=base;c.vol=2.4*clamp(.55+rel/80,.5,1);this.passes.set(q,c);S(c.g,c.vol,.05)}
      else{c.pos+=c.rate*dt;if(ds>0&&left>.08){c.rate=clamp((c.at-c.pos)/left,.55,1.4);S(c.r,c.rate,.04)}}
      if(!on)S(c.g,c.vol*(q.stop?sst(0,12,q.v):1),.08);S(c.p,clamp((q.u-g.u)/(2+Math.abs(ds)*.3),-.85,.85),.04)}
    for(const[q,c]of this.passes)if(!list.includes(q)){S(c.g,0,q===this.met?.02:.25);c.s.stop(t+1.5);this.passes.delete(q)}
    // a car that brakes because somebody lies in the road: its tyres, as long as it moves
    {let m=0,c=null;if(!on)for(const q of g.traffic?.list||[])if(q.stop&&!q.parked&&q.v>.1){const l=sst(0,5,q.v)*Math.pow(clamp(q.v/18,0,1.2),.6)/(1+((q.s-g.s)/12)**2);if(l>m){m=l;c=q}}S(this.skid?.g,.5*m*(1-.6*(this.dip||0)),g.crash<.4?.12:.04);if(c){S(this.skid?.r,.72+.36*clamp(c.v/20,0,1.2),.06);S(this.skidP.pan,clamp((c.u-g.u)/(2+Math.abs(c.s-g.s)*.3),-.8,.8),.05)}}
    // the sea and gulls are always there but only heard when little else is going on
    const calm=1-Math.max(d,near);S(this.sea?.g,.20+.25*calm*(1-.5*k),.4);if((this.gullIn-=dt)<0&&calm>.8){this.gullIn=5+7*Math.random();const l=['gull_a','gull_b'].filter(q=>this.rec[q]);if(l.length)this.shot(l[Math.random()*l.length|0],this.sum,.05+.05*Math.random(),.92+.14*Math.random(),1.4*Math.random()-.7)}
    // room for what matters
    this.dip=(on?0:this.dip||0)*Math.exp(-dt/.2);S(this.bed.gain,(1-.42*Math.max(d*hard,near))*(1-.5*this.dip),on?.09:.03)}
}

// ---------- the sound made from filtered noise, used only when the recordings can't be had
class Synth{
  constructor(){this.a=null;this.all=[];this.ear=new Ear()}
  stop(){for(const s of this.all)s.stop();this.master.disconnect()}
  wake(a,to){this.a=a;const n=a.sampleRate*4,mk=kind=>{const b=a.createBuffer(2,n,a.sampleRate);for(let c=0;c<2;c++){const d=b.getChannelData(c);let p=0,q=0,r=0;for(let i=0;i<n;i++){const w=Math.random()*2-1;if(kind==='white')d[i]=w;else if(kind==='pink'){p=.997*p+.029591*w;q=.985*q+.032534*w;r=.95*r+.048056*w;d[i]=(p+q+r+w*.02)*2.6}else{p=(p+.02*w)/1.02;d[i]=p*3.4}}const f=2400;for(let i=0;i<f;i++){const t=i/f;d[i]=d[i]*t+d[n-f+i]*(1-t)}}return b};
    const src=(b,rate=1)=>{const s=a.createBufferSource();s.buffer=b;s.loop=true;s.loopEnd=(n-2400)/a.sampleRate;s.playbackRate.value=rate;s.start(0,Math.random()*2);this.all.push(s);return s},filt=(type,f,q=.7)=>{const b=a.createBiquadFilter();b.type=type;b.frequency.value=f;b.Q.value=q;return b},gain=v=>{const g=a.createGain();g.gain.value=v;return g},line=(...x)=>{for(let i=0;i<x.length-1;i++)x[i].connect(x[i+1]);return x};
    const W=this.noise=mk('white'),P=mk('pink'),B=mk('brown');this.out=gain(0);const comp=a.createDynamicsCompressor();comp.threshold.value=-14;comp.ratio.value=3;const end=this.master=gain(.6);line(this.out,comp,end,to);
    this.windF=filt('bandpass',500,.55);this.windG=gain(0);line(src(P),this.windF,this.windG,this.out);this.airF=filt('highpass',2600,.4);this.airG=gain(0);line(src(P,1.3),this.airF,this.airG,this.out);
    this.rollF=filt('lowpass',260,.9);this.rollG=gain(0);line(src(B),this.rollF,this.rollG,this.out);this.humF=filt('bandpass',210,5);this.humG=gain(0);line(src(W,.7),this.humF,this.humG,this.out);
    this.scrF=filt('bandpass',1500,.7);this.scrG=gain(0);line(src(W),this.scrF,this.scrG,this.out);this.sqF=filt('bandpass',860,9);this.sqG=gain(0);line(src(P,.8),this.sqF,this.sqG,this.out);this.pkF=filt('bandpass',4300,1.1);this.pkG=gain(0);line(src(W,1.2),this.pkF,this.pkG,this.out);
    this.carP=a.createStereoPanner();this.carF=filt('lowpass',420,.8);this.carG=gain(0);line(src(B,1.6),this.carF,this.carG,this.carP,this.out);this.tyreF=filt('bandpass',1100,.6);this.tyreG=gain(0);line(src(P,1.1),this.tyreF,this.tyreG,this.carP);this.eng=a.createOscillator();this.eng.type='sawtooth';this.eng.frequency.value=88;this.eng.start();this.all.push(this.eng);this.engF=filt('lowpass',340,1.2);this.engG=gain(0);line(this.eng,this.engF,this.engG,this.carP);
    this.dragF=filt('bandpass',900,.5);this.dragG=gain(0);line(src(P,.9),this.dragF,this.dragG,this.out);this.seaF=filt('lowpass',420,.5);this.seaG=gain(0);line(src(P,.45),this.seaF,this.seaG,this.out);this.out.gain.setTargetAtTime(.8,a.currentTime,.5)}
  // a passing car's horn, sliding down in pitch as it goes by
  horn(side,k){const a=this.a;if(!a)return;const t=a.currentTime,g=a.createGain(),f=a.createBiquadFilter(),p=a.createStereoPanner();f.type='bandpass';f.frequency.value=1100;f.Q.value=.5;p.pan.setValueAtTime(.55*side,t);g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(.13*Math.min(1,k),t+.02);g.gain.setValueAtTime(.13*Math.min(1,k),t+.26);g.gain.exponentialRampToValueAtTime(.0005,t+.75);for(const q of[392,494]){const o=a.createOscillator();o.type='sawtooth';o.frequency.setValueAtTime(q*1.06,t);o.frequency.exponentialRampToValueAtTime(q*.88,t+.22);o.connect(f);o.start(t);o.stop(t+.8)}f.connect(g);g.connect(p);p.connect(this.out)}
  thud(v=1){const a=this.a;if(!a)return;const t=a.currentTime,o=a.createOscillator(),g=a.createGain();o.frequency.setValueAtTime(130,t);o.frequency.exponentialRampToValueAtTime(34,t+.18);g.gain.setValueAtTime(1.1*v,t);g.gain.exponentialRampToValueAtTime(.001,t+.42);o.connect(g);g.connect(this.out);o.start(t);o.stop(t+.45);const n=a.createBufferSource(),h=a.createGain();n.buffer=this.noise;h.gain.setValueAtTime(.7*v,t);h.gain.exponentialRampToValueAtTime(.001,t+.25);n.connect(h);h.connect(this.out);n.start(t,Math.random());n.stop(t+.3)}
  crash(f){if(!this.a)return;const q=began(f);this.ear=new Ear();if(q.on!=='edge')this.ear.first(this.a.currentTime);this.hit({what:q.on==='rock'?'board':q.on==='edge'?'limb':'trunk',on:q.on==='edge'?'earth':q.on==='side'?'car':q.on,k:q.fast,vol:q.on==='edge'?.4:1.1*q.fast,pan:0})}
  // one blow: a falling tone for the weight, a puff of noise for the surface, and for sheet metal and posts a few short clanks. [from Hz, to Hz, seconds, how much noise]
  hit(b){const a=this.a;if(!a)return;const t=a.currentTime,[f0,f1,d,n]={trunk:[130,40,.20,.5],head:[620,330,.05,.7],limb:[230,110,.07,.7],board:[520,300,.06,.9]}[b.what]||[130,40,.2,.6],soft=b.on==='earth',p=a.createStereoPanner(),v=.6*b.vol;p.pan.value=b.pan||0;p.connect(this.out);
    const env=(x,l,s)=>{x.gain.setValueAtTime(0,t);x.gain.linearRampToValueAtTime(l,t+.002);x.gain.exponentialRampToValueAtTime(.0005,t+s*2.2);return x},o=a.createOscillator(),g=env(a.createGain(),v,d);o.frequency.setValueAtTime(f0,t);o.frequency.exponentialRampToValueAtTime(f1,t+d);o.connect(g);g.connect(p);o.start(t);o.stop(t+d*2.4);
    const s=a.createBufferSource(),q=a.createBiquadFilter(),h=env(a.createGain(),v*n*(soft?.8:1),d*.6);s.buffer=this.noise;q.type='lowpass';q.frequency.value=(soft?700:4200)*(.4+.6*b.k);s.connect(q);q.connect(h);h.connect(p);s.start(t,Math.random());s.stop(t+d*1.5);
    if(b.on==='car'||b.on==='post')for(const f of b.on==='car'?[211,437,842,1190]:[410,1130,2215]){const c=a.createOscillator(),e=env(a.createGain(),v*.22,.09);c.frequency.value=f*(.96+.08*Math.random());c.connect(e);e.connect(p);c.start(t);c.stop(t+.25)}}
  set(g,dt){const a=this.a;if(!a)return;const t=a.currentTime,on=g.crash?0:1,k=clamp(g.v/28,0,1.25),d=on*clamp(g.slideW,0,1),S=(p,v,s=.06)=>p.setTargetAtTime(v,t,s),gu=1+.22*Math.sin(t*1.7)+.16*Math.sin(t*3.9+1),r=Math.random();
    S(this.windG.gain,.55*k*k*gu);S(this.windF.frequency,300+620*k+60*Math.sin(t*2.3));S(this.airG.gain,.20*k*k*k*gu);S(this.rollG.gain,.55*on*k*(1-.35*d));S(this.rollF.frequency,140+240*k);S(this.humG.gain,.30*on*k*(1-.6*d));S(this.humF.frequency,90+g.v*7.2);
    const s=d*clamp(g.v/20,0,1.1);S(this.scrG.gain,.42*s*(.85+.3*r),.03);S(this.scrF.frequency,1150+38*g.v+160*r,.05);S(this.sqG.gain,.95*s*(.6+.5*Math.sin(t*23)+.3*r)+.30*on*(g.strain||0)*Math.max(0,Math.sin(t*35.2)),.015);S(this.sqF.frequency,640+13*g.v+90*Math.sin(t*5.1),.05);S(this.pkG.gain,.10*s*(.7+.6*r),.03);S(this.seaG.gain,.13);
    if(!on)for(const b of this.ear.blows(g,t))this.hit(b);const q=on?null:this.ear.drag(g),c0=on?null:this.ear.scuffs(dt),rub=q&&q.v>.5?Math.pow(clamp(q.v/15,0,1.2),.9):0;S(this.dragG.gain,q?.55*(rub*(q.road+q.earth)+SCUFF*(c0.road+c0.earth)):0,.02);if(rub)S(this.dragF.frequency,(q.road>q.earth?1500:520)*(.6+.5*rub),.05);
    // the nearest car: louder as it comes, its pitch drops as it goes past
    let c=null,m=1e9;for(const q of g.traffic?.list||[]){if(q.parked)continue;const e=Math.abs(q.s-g.s);if(e<m){m=e;c=q}}const l=c?(on?1:sst(0,9,c.v))/(1+(m/7)**2):0,skid=!on&&c?.stop?sst(0,5,c.v):0,ds=c?c.s-g.s:0,rel=c?(g.v-c.v*c.dir)*Math.sign(ds)*Math.min(1,Math.abs(ds)/3):0,dop=343/(343-clamp(rel,-60,60));
    S(this.carG.gain,1.5*l,.04);S(this.tyreG.gain,.8*l*(1+skid),.04);S(this.engG.gain,.10*l*(1-skid),.04);if(c){S(this.eng.frequency,(58+c.v*2.6)*dop,.03);S(this.carF.frequency,420*dop*dop,.03);S(this.tyreF.frequency,1100*dop*dop,.03);S(this.carP.pan,clamp((c.u-g.u)/(2+m*.35),-.8,.8),.04)}}
}
