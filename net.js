// The race's connection: WebRTC between players, set up through PeerJS and its free cloud broker. One page hosts the room, the others connect to it, and the host passes each player's word on to everyone else.
// Every player keeps one presence object up to date (presence()), and sees the newest one of everybody else (peers()).
const LIB='vendor/peerjs-1.5.5.min.js',PRE='low-sun-',WAIT=15000,QUIET=6000,BEAT=1000,MAX=8,FAST=5;   // ms to connect before calling it blocked. ms of silence after which a player is gone. ms between keepalives. players per room. id of our own data channel
// STUN finds the direct way between two players. Where a network blocks that, only a TURN server relaying the data helps: add one here, {urls:'turn:host:3478',username,credential}
const ICE=[{urls:'stun:stun.l.google.com:19302'}];
const now=()=>performance.now(),parse=s=>{try{return JSON.parse(s)}catch(e){return null}};
let lib=null;
const load=()=>lib??=new Promise((ok,no)=>{const s=document.createElement('script');s.src=LIB;s.onload=()=>ok(globalThis.peerjs);s.onerror=()=>{lib=null;no()};document.head.append(s)});
// four letters, none that look like a digit or each other (i, l, o)
export const newCode=()=>[...crypto.getRandomValues(new Uint8Array(4))].map(b=>'abcdefghjkmnpqrstuvwxyz'[b%23]).join('');
export const isCode=c=>/^[a-z]{4}$/.test(c||'');

// state: connecting, open, gone (the host left), missing (no room with that code), blocked (the network let no connection through), server (the broker can't be reached), closed
export class Room{
  constructor(code,host){this.code=code;this.host=host;this.me=null;this.mine={};this.seq=0;this.sent=0;this.t0=now();this.state='connecting';this.why='';this.blocked=false;this.links=new Map();this.others=new Map();this.fns=[];
    if(globalThis.peerjs)this.start(globalThis.peerjs);else load().then(L=>this.start(L),()=>this.close('server','PeerJS did not load'));this.timer=setInterval(()=>this.beat(),BEAT/4)}
  start({Peer}){if(this.dead)return;const p=this.peer=new Peer(this.host?PRE+this.code:undefined,{config:{iceServers:ICE},debug:0});
    p.on('open',id=>{if(this.state!=='connecting'||this.me)return;this.me=id;if(this.host)this.state='open';else this.wire(p.connect(PRE+this.code,{reliable:true,serialization:'json'}));this.tell()});
    p.on('connection',c=>{if(!this.host||this.links.size>=MAX-1)return c.close();this.wire(c)});
    p.on('disconnected',()=>{if(this.state==='open')setTimeout(()=>p.destroyed||p.reconnect(),2000)});   // only the broker is gone: open connections stay, and new players can come once it is back
    p.on('error',e=>{const t=e?.type||'error';if(t==='unavailable-id'&&this.host&&!this.me){p.destroy();this.code=newCode();return this.start(globalThis.peerjs)}   // somebody has that code already
    if(t==='peer-unavailable')this.close('missing');else if(!this.me)this.close('server',t)})}
  // one connection: PeerJS's reliable channel, and beside it our own channel that never resends nor waits for order
  wire(c){const id=c.peer,l={c,fast:null,open:false,t0:now()};this.links.get(id)?.c.close();this.links.set(id,l);
    c.on('open',()=>{l.open=true;try{l.fast=c.peerConnection.createDataChannel('fast',{negotiated:true,id:FAST,ordered:false,maxRetransmits:0});l.fast.onmessage=e=>typeof e.data==='string'&&e.data.length<4096&&this.got(l,parse(e.data),false)}catch(e){}
      if(!this.host)this.state='open';this.send(l,this.word(),true);if(this.host)for(const[f,o]of this.others)if(f!==id)this.send(l,{f,s:o.s,p:o.p},true);this.tell()});
    c.on('data',m=>this.got(l,m,true));c.on('close',()=>this.drop(l));
    c.on('error',()=>{if(!l.open)this.refused(l)})}
  refused(l){if(this.links.get(l.c.peer)!==l)return;this.drop(l);if(this.host){this.blocked=true;this.tell()}else this.close('blocked')}
  // m: {f: who said it, s: his count, p: his presence} or {f, bye}. from somebody else's browser, so checked
  got(l,m,sure){if(!m||typeof m!=='object'||typeof m.f!=='string'||m.f.length>64||m.f===this.me)return;if(this.host&&m.f!==l.c.peer)return;   // to the host, everybody speaks only for himself
    if(m.bye===true){if(!this.host){this.others.delete(m.f);this.tell()}return}
    if(!Number.isFinite(m.s)||!m.p||typeof m.p!=='object')return;const o=this.others.get(m.f);if(o&&m.s<=o.s)return;   // older than what is known: it came the slow way
    this.others.set(m.f,{s:m.s,p:m.p,at:now()});if(this.host)for(const x of this.links.values())if(x!==l)this.send(x,{f:m.f,s:m.s,p:m.p},sure);this.tell()}
  drop(l){const id=l.c.peer;if(this.links.get(id)!==l)return;this.links.delete(id);try{l.fast?.close()}catch(e){}
    if(this.host){this.others.delete(id);for(const x of this.links.values())this.send(x,{f:id,bye:true},true)}else{this.others.clear();if(this.state==='open')this.state='gone'}this.tell()}
  send(l,m,sure){if(!l.open)return;try{if(!sure&&l.fast?.readyState==='open')l.fast.send(JSON.stringify(m));else l.c.send(m)}catch(e){}}
  word(){return{f:this.me,s:this.seq,p:this.mine}}
  beat(){const t=now();if(this.dead)return;if(!this.me&&this.state==='connecting'&&t-this.t0>WAIT)return this.close('server','no answer');
    for(const l of[...this.links.values()])if(!l.open&&t-l.t0>WAIT){l.c.close();this.refused(l)}
    if(this.links.size&&t-this.sent>BEAT){this.sent=t;this.seq++;for(const l of this.links.values())this.send(l,this.word(),false)}}
  tell(){const peers=this.peers();for(const f of this.fns)f({peers})}
  // ---------- what the race uses
  // sure: it must arrive (a change of phase, ready, start, finish). otherwise it may get lost, a newer word comes soon
  presence(p,sure=false){this.mine=p;this.seq++;this.sent=now();const m=this.word();for(const l of this.links.values())this.send(l,m,sure)}
  peers(){const t=now(),l=this.me?[{peer:this.me,sameTab:true,kind:'viewer',presence:this.mine}]:[];for(const[peer,o]of this.others)if(t-o.at<QUIET)l.push({peer,sameTab:false,kind:'viewer',presence:o.p});return l}
  onPeers(f){this.fns.push(f)}
  get hostId(){return PRE+this.code}
  close(state='closed',why=''){if(this.dead)return;this.dead=true;this.state=state;this.why=why;clearInterval(this.timer);this.links.clear();this.others.clear();try{this.peer?.destroy()}catch(e){}this.tell()}
}
