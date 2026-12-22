// Films the canvas and the sound straight into an MP4, using the computer's own video encoder. The recorder built into the browser starves the first second of a clip:
// here the encoder is already running when the ride opens, and the frames before that are thrown away.
const u16=v=>[v>>>8&255,v&255],u32=v=>[v>>>24&255,v>>>16&255,v>>>8&255,v&255],str=s=>[...s].map(c=>c.charCodeAt(0)),zero=n=>new Array(n).fill(0);
const join=list=>{const o=new Uint8Array(list.reduce((n,x)=>n+x.length,0));let p=0;for(const x of list){o.set(x,p);p+=x.length}return o};
const box=(type,...parts)=>{const b=join(parts);return join([[...u32(b.length+8),...str(type)],b])},full=(type,version,flags,...parts)=>box(type,[version,...u32(flags).slice(1)],...parts);
const runs=a=>{const o=[];for(const v of a){const l=o[o.length-1];if(l&&l[1]===v)l[0]++;else o.push([1,v])}return o},table=(type,rows)=>full(type,0,0,u32(rows.length),new Uint8Array(rows.flat().flatMap(u32)));
const MATRIX=[...u32(65536),...zero(12),...u32(65536),...zero(12),...u32(0x40000000)],bytes=b=>b instanceof Uint8Array?b:ArrayBuffer.isView(b)?new Uint8Array(b.buffer,b.byteOffset,b.byteLength):new Uint8Array(b);

// video: {codec,w,h,desc,list:[{data,t,key}]} with t in seconds; audio: {codec,rate,channels,desc,list:[{data}],per} or null. returns the pieces of the file in order
export function mp4(video,audio){
  const V=90000,at=video.list.map(x=>Math.round(x.t*V)),dur=at.map((t,i)=>(i+1<at.length?at[i+1]:t+(at.length>1?at[at.length-1]-at[at.length-2]:3000))-t),total=dur.reduce((a,b)=>a+b,0)/V;
  const tracks=[{scale:V,dur,list:video.list,video:true}];if(audio&&audio.list.length){const n=Math.min(audio.list.length,Math.ceil(total*audio.rate/audio.per));tracks.push({scale:audio.rate,dur:zero(n).map(()=>audio.per),list:audio.list.slice(0,n)})}
  // half a second of picture, then half a second of sound, and so on
  const order=[];for(const t of tracks){let c=0,k=-1;t.chunks=[];for(let i=0;i<t.list.length;i++){const b=Math.floor(c/t.scale*2);if(b!==k){k=b;const ch={b,track:t,from:i,n:0,at:0};t.chunks.push(ch);order.push(ch)}t.chunks[t.chunks.length-1].n++;c+=t.dur[i]}t.len=c}
  order.sort((a,b)=>a.b-b.b||(a.track.video?-1:1));
  const ftyp=box('ftyp',str('isom'),u32(512),str('isomiso2avc1mp41'));
  const vEntry=()=>{const head=[...zero(6),...u16(1),...zero(16),...u16(video.w),...u16(video.h),...u32(0x480000),...u32(0x480000),...zero(4),...u16(1),...zero(32),...u16(24),255,255],colr=box('colr',str('nclx'),u16(1),u16(1),u16(1),[0]);
    return video.codec.startsWith('avc1')?box('avc1',head,box('avcC',bytes(video.desc)),colr):box('vp09',head,full('vpcC',1,0,[0,40,0x82,1,1,1,0,0]),colr)};
  const aEntry=()=>{const head=[...zero(6),...u16(1),...zero(8),...u16(audio.channels),...u16(16),...zero(4),...u32(audio.rate*65536)];if(!audio.codec.startsWith('mp4a'))return box('Opus',head,box('dOps',[0,audio.channels,...u16(312),...u32(audio.rate),0,0,0]));
    const asc=[...bytes(audio.desc)],d=(tag,b)=>[tag,b.length,...b];return box('mp4a',head,full('esds',0,0,d(3,[0,0,0,...d(4,[0x40,0x15,0,0,0,...u32(192000),...u32(192000),...d(5,asc)]),...d(6,[2])])))};
  const trak=(t,id)=>{const ms=Math.round(t.len/t.scale*1000),keys=t.video?t.list.flatMap((x,i)=>x.key?[i+1]:[]):null,per=[];t.chunks.forEach((c,i)=>{if(!per.length||per[per.length-1][1]!==c.n)per.push([i+1,c.n,1])});
    return box('trak',full('tkhd',0,3,zero(8),u32(id),zero(4),u32(ms),zero(8),zero(4),t.video?[0,0]:[1,0],[0,0],MATRIX,u32(t.video?video.w*65536:0),u32(t.video?video.h*65536:0)),
      box('mdia',full('mdhd',0,0,zero(8),u32(t.scale),u32(t.len),[0x55,0xc4,0,0]),full('hdlr',0,0,zero(4),str(t.video?'vide':'soun'),zero(12),str(t.video?'Picture':'Sound'),[0]),
        box('minf',t.video?full('vmhd',0,1,zero(8)):full('smhd',0,0,zero(4)),box('dinf',full('dref',0,0,u32(1),full('url ',0,1))),
          box('stbl',full('stsd',0,0,u32(1),t.video?vEntry():aEntry()),table('stts',runs(t.dur)),...(t.video?[table('stss',keys.map(k=>[k]))]:[]),table('stsc',per),full('stsz',0,0,u32(0),u32(t.list.length),new Uint8Array(t.list.flatMap(x=>u32(x.data.length)))),table('stco',t.chunks.map(c=>[c.at]))))))};
  const moov=()=>box('moov',full('mvhd',0,0,zero(8),u32(1000),u32(Math.round(total*1000)),u32(65536),[1,0],zero(10),MATRIX,zero(24),u32(tracks.length+1)),...tracks.map((t,i)=>trak(t,i+1)));
  let p=ftyp.length+moov().length+8;const data=[];for(const c of order){c.at=p;for(let i=c.from;i<c.from+c.n;i++){const d=c.track.list[i].data;data.push(d);p+=d.length}}
  const size=data.reduce((n,d)=>n+d.length,8);return[ftyp,moov(),new Uint8Array([...u32(size),...str('mdat')]),...data];
}

const first=async(kind,list)=>{for(const c of list)try{if((await kind.isConfigSupported(c)).supported)return c}catch(e){}return null};
// ready to film, or null where the browser can't. grab(dt) right after drawing a frame; roll() makes the next grabbed frame the first of the clip; stop() gives the finished file
export async function clip(cv,w,h,stream){
  if(typeof VideoEncoder==='undefined')return null;
  const base={width:w,height:h,bitrate:48e6,framerate:30},vc=await first(VideoEncoder,[...['avc1.640033','avc1.64002a','avc1.640028'].flatMap(codec=>[{codec,...base,latencyMode:'quality',bitrateMode:'variable',hardwareAcceleration:'prefer-hardware',avc:{format:'avc'}},{codec,...base,avc:{format:'avc'}}]),{codec:'vp09.00.40.08',...base}]);if(!vc)return null;
  const video={codec:vc.codec,w,h,desc:null,list:[]};let clock=0,from=Infinity,n=0,bad=null,open=false,key=false;const copy=c=>{const d=new Uint8Array(c.byteLength);c.copyTo(d);return d};
  const ve=new VideoEncoder({output:(c,m)=>{if(m?.decoderConfig?.description)video.desc=bytes(m.decoderConfig.description).slice();const t=c.timestamp/1e6;if(t>from-1e-4)video.list.push({data:copy(c),t:t-from,key:c.type==='key'})},error:e=>{bad=e}});ve.configure(vc);
  const track=stream?.getAudioTracks()[0];let audio=null,ae=null,reader=null;
  if(track&&typeof AudioEncoder!=='undefined'&&typeof MediaStreamTrackProcessor!=='undefined'){const s=track.getSettings(),rate=s.sampleRate||48000,k={sampleRate:rate,numberOfChannels:2,bitrate:192e3},ac=await first(AudioEncoder,[{codec:'mp4a.40.2',...k},{codec:'opus',...k}]);
    if(ac){audio={codec:ac.codec,rate,channels:2,desc:null,list:[],per:ac.codec==='opus'?rate/50:1024};ae=new AudioEncoder({output:(c,m)=>{if(m?.decoderConfig?.description)audio.desc=bytes(m.decoderConfig.description).slice();audio.list.push({data:copy(c)})},error:()=>{audio=null}});ae.configure(ac);
      reader=new MediaStreamTrackProcessor({track}).readable.getReader();(async()=>{for(;;){const{value,done}=await reader.read();if(done)return;if(open&&audio&&ae.state==='configured')ae.encode(value);value.close()}})().catch(()=>{})}}
  return{ext:'mp4',type:'video/mp4',
    grab(dt){if(bad||ve.state!=='configured')return;clock+=n?Math.max(1,Math.round(dt*120))/120:0; // whole screen refreshes, so the clip runs at an even 30 or 60
      const f=new VideoFrame(cv,{timestamp:Math.round(clock*1e6)});if(key){from=clock;open=true}ve.encode(f,{keyFrame:key||n%60===0});key=false;n++;f.close()},
    roll(){key=true},
    get seconds(){return clock-from},
    async stop(){open=false;try{await ve.flush();if(ae?.state==='configured')await ae.flush()}catch(e){bad=bad||e}reader?.cancel().catch(()=>{});for(const e of[ve,ae])if(e&&e.state!=='closed')e.close();if(!video.list.length)throw bad||Error('nothing was filmed');if(audio&&!audio.desc&&audio.codec!=='opus')audio=null;return new Blob(mp4(video,audio),{type:'video/mp4'})}};
}
