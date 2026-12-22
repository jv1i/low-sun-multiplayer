// undoes build/squeeze.py: puts the columns of every array back in their places. u8: the whole file, changed in place. plan: [offset, records, bytes a record, [[place, bytes, k or null, guess]...]]
export function unpack(u8,plan){const F=new Float32Array(u8.buffer),U=new Uint32Array(u8.buffer),H=new Uint16Array(u8.buffer);
  for(const[off,n,stride,cols]of plan){const b=u8.slice(off,off+n*stride),x=new Int32Array(n);let p=0;
    for(const[at,w,k,g]of cols){
      if(w===4){const p1=p+n,p2=p1+n,p3=p2+n;for(let i=0;i<n;i++)x[i]=b[p+i]|b[p1+i]<<8|b[p2+i]<<16|b[p3+i]<<24}else if(w===2){const p1=p+n;for(let i=0;i<n;i++)x[i]=b[p+i]|b[p1+i]<<8}else for(let i=0;i<n;i++)x[i]=b[p+i];
      p+=w*n;
      if(g){for(let i=0;i<n;i++)x[i]=(x[i]>>>1)^-(x[i]&1);   // the differences, then the values
        if(g>0)for(let i=g;i<n;i++)x[i]+=x[i-g];else{const c=-g;for(let i=1;i<c;i++)x[i]+=x[i-1];for(let i=c;i<n;i++)x[i]+=i%c?x[i-1]+x[i-c]-x[i-c-1]:x[i-c]}}
      const a=off+at;if(w===4){const q=a>>2,s=stride>>2;if(k===null)for(let i=0;i<n;i++)U[q+i*s]=x[i];else{const m=2**-k;for(let i=0;i<n;i++)F[q+i*s]=x[i]*m}}
      else if(w===2){const q=a>>1,s=stride>>1;for(let i=0;i<n;i++)H[q+i*s]=x[i]}else for(let i=0,q=a;i<n;i++,q+=stride)u8[q]=x[i]}}
  return u8}
