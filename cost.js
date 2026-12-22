// What each part of the picture costs on this computer. Open the page with #cost at the end of the address, press K: every line leaves one part out, or draws one kind of surface as plain grey, and times the rest.
// nothing here is loaded in normal play
const FLAT=(n,z='1.')=>`if(F.dbg.x==${n}.){var f_:FO;f_.c=vec4f(.2,.19,.17,1.);f_.v=vel(o,${z},0.);return f_;}`;
const swap=(src,a,b)=>{if(!src.includes(a))throw Error('cost test: not found '+a.slice(0,60));return src.replace(a,()=>b)};
const after=(src,mark,add)=>{const i=src.indexOf(mark);if(i<0)throw Error('cost test: not found '+mark.slice(0,60));return src.slice(0,i+mark.length)+add+src.slice(i+mark.length)};
export const world=s=>{
  s=after(s,'@fragment fn fsRoad(o:VO)->FO{',FLAT(20,'0.'));
  s=swap(s,'let n=select(1,2,ml>foot*.6);','var n=select(1,2,ml>foot*.6);if(F.dbg.x==21.){n=1;}if(F.dbg.x==22.){n=n+2;}');
  s=swap(s,'s=shadowF(Sp,N0,j2,2,o.l.w,hF);if(s>0.){','if(F.dbg.x!=23.){s=shadowF(Sp,N0,j2,2,o.l.w,hF);}if(s>0.&&F.dbg.x!=23.){');
  s=after(s,'@fragment fn fsTerr(o:VO)->FO{',FLAT(24));s=after(s,'@fragment fn fsLeaf(o:VO)->FO{',FLAT(25));
  s=after(s,'@fragment fn fsTree(o:VO)->FO{',FLAT(26));s=after(s,'<.06+.88*noiseT(o.p.xy)){discard;}',FLAT(26));
  s=after(s,'fn prop(o:VO,ff:bool,plant:bool)->FO{',FLAT(27));s=after(s,'@fragment fn fsCliff(o:VO)->FO{',FLAT(27));
  s=after(s,'@fragment fn fsSea(o:VO)->FO{',FLAT(28));s=after(s,'@fragment fn fsFar(o:VO)->FO{',FLAT(28));return s};
export const common=s=>{const k='if(F.dbg.x==29.){return vec3f(.08,0.,0.);}';s=after(s,'fn edgeF(P:vec3f,N:vec3f,j:f32)->vec3f{',k);return after(s,'fn edgeN(P:vec3f,N:vec3f,j:f32)->vec3f{',k)};
export async function run({g,frame,stats,D,setSize,cut,autopilot,show,warm=4,count=12,places=[210,430,640,700,850]}){
  const T=[['everything'],['no rider','RIDER'],['rider, all triangles','FEWER'],['no second rider','MATE'],['no cliffs','CLIFF'],['no rocks, stones','^(rock|stone|boul)'],['no broken rocks','^(crag|bit)'],['no grass','^g[A-E]$'],['no shrubs, bushes','^(shrub|bush)'],['no trees','^tree'],['no far plants','^far_'],['no ground','^terr'],['no road','^road$'],['no sea, no hills','^(sea|far)$'],['no sky','SKY'],['no haze','HAZE'],['no corner shade','CORNERS'],['no steadying','STEADY'],['no speed blur','BLUR'],['no glow','GLOW'],['shade maps stand still','MAPS'],
    ['everything again'],['built up to 2880 x 1620',0,0,[2880,1620,2/3]],['built up, no second rider','MATE',0,[2880,1620,2/3]],['road grey',0,20],['road, shade 1 step','',21],['road, shade 2 more','',22],['road without shade','',23],['ground grey','',24],['grass grey','',25],['trees grey','',26],['rocks, cliffs grey','',27],['sea, hills grey','',28],['one width of shade edge','',29],['everything, last']];
  const rows=[];const head=`Milliseconds a picture, 1920 x 1080\n${''.padEnd(26)}${places.map(p=>(p+' m').padStart(7)).join('')}   mean`;
  let sz='';
  for(const[name,no,dbg,size=[1920,1080,1]]of T){if(sz!==size.join()){setSize(...size);sz=size.join()}stats.no=no?RegExp(no):null;stats.dbg=dbg||0;const ms=[];
    for(const s of places){g.reset(s,21);cut();const go=async n=>{for(let i=0;i<n;i++){g.step(1/60,autopilot(g));frame(g.view(),1/60,g.time)}await D.queue.onSubmittedWorkDone()};await go(warm);let best=1e9;for(let r=0;r<2;r++){const t0=performance.now();await go(count);best=Math.min(best,(performance.now()-t0)/count)}ms.push(best);await new Promise(r=>setTimeout(r,0))}
    rows.push(name.padEnd(26)+ms.map(x=>x.toFixed(1).padStart(7)).join('')+(ms.reduce((a,b)=>a+b)/ms.length).toFixed(1).padStart(7));show([head,...rows,'running'].join('\n'))}
  stats.no=null;stats.dbg=undefined;show([head,...rows,'cost test done'].join('\n'));window.COST=rows}
