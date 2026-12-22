// The roads, in the order they open. Every new player begins on the first, and beating Nico on one opens the next. name: its run file (run-<name>.js). word: how the page calls it
export const ROADS=[{name:'coast',word:'the coast'},{name:'canyon',word:'the canyon'}];
// what the browser keeps of a road (told in play.js): every road its own
export const keyOf=n=>'low-sun-best-2'+(n==='coast'?'':'-'+n);
const read=k=>{try{return JSON.parse(localStorage.getItem(k))}catch(e){return null}},PICK='low-sun-road';
// the roads open so far: the first, and each one after a road where Nico has been beaten (r, the ride one is on there, has gone past the first)
export const opened=()=>ROADS.filter((_,i)=>i===0||read(keyOf(ROADS[i-1].name))?.r>1);
// the road to load when the address names none: the one picked last, if it is open
export const chosen=()=>{const n=read(PICK);return opened().some(r=>r.name===n)?n:ROADS[0].name};
// to another road: it is kept, written into the address (that lasts where the browser keeps nothing) and loaded
export const go=n=>{try{localStorage.setItem(PICK,JSON.stringify(n))}catch(e){}const h=new URLSearchParams(location.hash.slice(1));h.set('run',n);location.hash=h.toString();location.reload()};
