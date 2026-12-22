// Leaves out of a picture, or of a shadow map, what lies wholly outside it. Nothing that could show is ever left out: every thing counts as a ball around its largest shape, wind and lean included.
const CAP=48000,{hypot,max,min,abs,floor}=Math;
export class See{
  constructor(D,BU){this.D=D;this.vb=D.createBuffer({size:CAP*28,usage:BU.VERTEX|BU.COPY_DST});this.out=new Uint32Array(CAP*7);this.n=0;this.P=new Float32Array(20)}
  // ---------- what is looked at: five planes, a point is inside where x*a + y*b + z*c + d is above zero
  camera({c,R,U,F},fx,fy,h){const P=this.P,far=1.5/h; // far: how much a pixel is worth at a metre's distance, as spare room for the half pixel by which each picture is shifted
    const pl=(i,a,k)=>{const l=1/hypot(1,k),v=[0,1,2].map(j=>(a[j]+F[j]*(k+far))*l);P.set([...v,-(v[0]*c[0]+v[1]*c[1]+v[2]*c[2])],i*4)};
    pl(1,R,1/fx);pl(2,R.map(x=>-x),1/fx);pl(3,U,1/fy);pl(4,U.map(x=>-x),1/fy);P.set([...F,-(F[0]*c[0]+F[1]*c[1]+F[2]*c[2])],0)}
  light(m){const P=this.P;[[0,1],[0,-1],[1,1],[1,-1],[2,-1]].forEach(([r,s],i)=>{const l=1/hypot(m[r],m[4+r],m[8+r]);P.set([m[r]*s*l,m[4+r]*s*l,m[8+r]*s*l,(m[12+r]*s+1)*l],i*4)})}
  ball(x,y,z,r){const P=this.P;for(let i=0;i<20;i+=4)if(P[i]*x+P[i+1]*y+P[i+2]*z+P[i+3]<-r)return false;return true}
  // ---------- things that stand in many places
  // f: seven numbers for each, x y z size, then turn, lean and light. shapes: the points of its versions, from near to far, ten numbers each
  static balls(f,shapes,grass){const n=f.length/7,b=new Uint8Array(f.buffer,f.byteOffset,f.byteLength),o=new Float32Array(n*4);let r=0,lo=0,hi=0;for(const v of shapes)for(let i=0;i<v.length;i+=10){r=max(r,hypot(v[i],v[i+1],0));lo=min(lo,v[i+2]);hi=max(hi,v[i+2])}
    for(let i=0;i<n;i++){const s=f[i*7+3],w=grass?1.36:1,t=hi*s*w,l=lo*s*w,k=max(t,0),lean=abs(b[i*28+19]/255-.50196)*k*(.6+.05*k)*.95,R=r*s*(grass?1.32:1)+lean+k*.02+(grass?k*(.8+.2*k)+.05:.02)+(grass===0?s*.2:0);o[i*4]=f[i*7];o[i*4+1]=f[i*7+1];o[i*4+2]=f[i*7+2]+(t+l)/2;o[i*4+3]=hypot(R,(t-l)/2)}return o}
  // copies those between the places i and j in the list that can be seen, in the same order. they lie from .at on, and as many as it answers
  pick(raw,B,i,j){const P=this.P,o=this.out;this.at=this.n;if(this.n+j-i>CAP)return -1;
    const a0=P[0],a1=P[1],a2=P[2],a3=P[3],b0=P[4],b1=P[5],b2=P[6],b3=P[7],c0=P[8],c1=P[9],c2=P[10],c3=P[11],d0=P[12],d1=P[13],d2=P[14],d3=P[15],e0=P[16],e1=P[17],e2=P[18],e3=P[19];let n=this.n*7;
    for(let k=i;k<j;k++){const q=k*4,x=B[q],y=B[q+1],z=B[q+2],r=-B[q+3];if(a0*x+a1*y+a2*z+a3<r||b0*x+b1*y+b2*z+b3<r||c0*x+c1*y+c2*z+c3<r||d0*x+d1*y+d2*z+d3<r||e0*x+e1*y+e2*z+e3<r)continue;
      const s=k*7;o[n]=raw[s];o[n+1]=raw[s+1];o[n+2]=raw[s+2];o[n+3]=raw[s+3];o[n+4]=raw[s+4];o[n+5]=raw[s+5];o[n+6]=raw[s+6];n+=7}
    this.n=n/7;return this.n-this.at}
  // far things, too many to go through one by one and too small to be worth copying: put in order by compass direction as seen from the middle of the course (RUN.MIDDLE), so that those in view lie side by side in the list
  static round(raw,x0,y0){const n=raw.length/7,f=new Float32Array(raw.buffer,raw.byteOffset,raw.length),A=Float64Array.from({length:n},(_,i)=>Math.atan2(f[i*7+1]-y0,f[i*7]-x0)),o=new Uint32Array(raw.length);Array.from({length:n},(_,i)=>i).sort((a,b)=>A[a]-A[b]).forEach((q,i)=>o.set(raw.subarray(q*7,q*7+7),i*7));return new Float32Array(o.buffer)}
  // the stretches of the list with something in view
  runs(B,n,draw){const C=32;let a=-1,b=0;for(let q=0;q<n;q+=C){const e=min(n,q+C);let i=q;while(i<e&&!this.ball(B[i*4],B[i*4+1],B[i*4+2],B[i*4+3]))i++;if(i===e)continue;if(a<0)a=q;else if(q-b>C){draw(a,b);a=q}b=e}if(a>=0)draw(a,b)}
  send(){if(this.n)this.D.queue.writeBuffer(this.vb,0,this.out,0,this.n*7);this.n=0}
}
// ---------- ground laid out in rows and columns: the same triangles, sorted into blocks of ROW rows and COL columns, each with a ball around it
const ROW=8,COL=14;
export class Sheet{
  constructor({rows,cols,flip},V){this.rows=rows-1;const nc=cols-1,nb=Math.ceil(this.rows/ROW),wide=max(1,Math.round(nc/COL)),ed=Array.from({length:wide+1},(_,i)=>Math.round(nc*i/wide)),I=this.index=new Uint32Array(this.rows*nc*6);this.wide=wide;this.w=ed.slice(1).map((x,i)=>(x-ed[i])*6);this.off=ed.slice(0,-1).map(x=>x*6);this.step=nc*6;this.B=new Float32Array(nb*wide*4);let k=0;
    for(let b=0;b<nb;b++){const r0=b*ROW,r1=min(this.rows,r0+ROW);for(let c=0;c<wide;c++){const lo=[1e9,1e9,1e9],hi=[-1e9,-1e9,-1e9];
      for(let j=r0;j<=r1;j++)for(let i=ed[c];i<=ed[c+1];i++)for(let a=0;a<3;a++){const v=V[(j*cols+i)*12+a];if(v<lo[a])lo[a]=v;if(v>hi[a])hi[a]=v}
      for(let j=r0;j<r1;j++)for(let i=ed[c];i<ed[c+1];i++,k+=6){const a=j*cols+i,b=a+1,e=a+cols,d=e+1;if(flip){I[k]=a;I[k+1]=d;I[k+2]=b;I[k+3]=a;I[k+4]=e;I[k+5]=d}else{I[k]=a;I[k+1]=b;I[k+2]=d;I[k+3]=a;I[k+4]=d;I[k+5]=e}}
      this.B.set([(lo[0]+hi[0])/2,(lo[1]+hi[1])/2,(lo[2]+hi[2])/2,hypot(hi[0]-lo[0],hi[1]-lo[1],hi[2]-lo[2])/2+.05],(b*wide+c)*4)}}}
  // the rows from r0 up to r1, as runs of the index list
  draw(k,see,r0,r1){r0=max(0,r0);r1=min(this.rows,r1);let a=0,b=0,n=0;const B=this.B;for(let q=floor(r0/ROW);q*ROW<r1;q++){const s=q*ROW,h=min(this.rows,s+ROW)-s,f=max(0,r0-s),t=min(h,r1-s);
      for(let c=0;c<this.wide;c++){const o=(q*this.wide+c)*4;if(!see.ball(B[o],B[o+1],B[o+2],B[o+3]))continue;const at=s*this.step+this.off[c]*h,x=at+f*this.w[c],y=at+t*this.w[c];if(x===b){b=y;continue}if(b>a){k.drawIndexed(b-a,1,a);n+=b-a}a=x;b=y}}
    if(b>a){k.drawIndexed(b-a,1,a);n+=b-a}return n/3}
}
// ---------- a loose heap of triangles, the far hills: sorted by place into bunches
const BUNCH=1536;
export class Heap{
  constructor(I,V,st,[mx,my]){const n=I.length/3,key=new Float64Array(n);let x0=1e9,x1=-1e9,y0=1e9,y1=-1e9;const cx=new Float32Array(n),cy=new Float32Array(n);
    for(let t=0;t<n;t++){const a=I[t*3]*st,b=I[t*3+1]*st,c=I[t*3+2]*st,x=(V[a]+V[b]+V[c])/3,y=(V[a+1]+V[b+1]+V[c+1])/3;cx[t]=x;cy[t]=y}
    // near ground has small triangles and far ground large ones, so places are counted on a scale that shrinks with distance
    const m=x=>Math.asinh((x-mx)/150),w=y=>Math.asinh((y-my)/150);for(let t=0;t<n;t++){const x=cx[t]=m(cx[t]),y=cy[t]=w(cy[t]);x0=min(x0,x);x1=max(x1,x);y0=min(y0,y);y1=max(y1,y)}
    const part=x=>{x=(x|x<<8)&0xff00ff;x=(x|x<<4)&0xf0f0f0f;x=(x|x<<2)&0x33333333;return(x|x<<1)&0x55555555};
    for(let t=0;t<n;t++){const x=min(1023,(cx[t]-x0)/(x1-x0)*1024|0),y=min(1023,(cy[t]-y0)/(y1-y0)*1024|0);key[t]=(part(x)|part(y)<<1)*1048576+t}key.sort();
    const o=this.index=new Uint32Array(n*3);for(let t=0;t<n;t++){const q=key[t]%1048576;o[t*3]=I[q*3];o[t*3+1]=I[q*3+1];o[t*3+2]=I[q*3+2]}
    const nb=this.nb=Math.ceil(n*3/BUNCH);this.B=new Float32Array(nb*4);for(let b=0;b<nb;b++){const lo=[1e9,1e9,1e9],hi=[-1e9,-1e9,-1e9];for(let i=b*BUNCH;i<min(n*3,(b+1)*BUNCH);i++)for(let a=0;a<3;a++){const v=V[o[i]*st+a];if(v<lo[a])lo[a]=v;if(v>hi[a])hi[a]=v}this.B.set([(lo[0]+hi[0])/2,(lo[1]+hi[1])/2,(lo[2]+hi[2])/2,hypot(hi[0]-lo[0],hi[1]-lo[1],hi[2]-lo[2])/2*1.0001+.05],b*4)}}
  draw(k,see){const B=this.B,N=this.index.length;let a=0,b=0,n=0;for(let q=0;q<this.nb;q++){const o=q*4;if(!see.ball(B[o],B[o+1],B[o+2],B[o+3]))continue;const x=q*BUNCH,y=min(N,x+BUNCH);if(x===b){b=y;continue}if(b>a){k.drawIndexed(b-a,1,a);n+=b-a}a=x;b=y}if(b>a){k.drawIndexed(b-a,1,a);n+=b-a}return n/3}
}
