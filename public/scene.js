const select = selector => document.querySelector(selector);
const menu = select('#menu');
function openMenu(open) {
  select('header').classList.toggle('open', open);
  menu.setAttribute('aria-expanded', open);
}
menu.onclick = () => openMenu(menu.getAttribute('aria-expanded') !== 'true');
document.addEventListener('click', e => { if (!menu.contains(e.target)) openMenu(false) });
document.addEventListener('keydown', e => { if (e.key === 'Escape') openMenu(false) });

// Fine paper grain and misty, layered ridges. Keep the same terrain on every redraw.
let seed = 214;
function random() {
  seed = seed * 16807 % 2147483647;
  return seed / 2147483647;
}
function paintLandscape() {
  const paper = select('#grain').getContext('2d');
  const pixels = paper.createImageData(1900,1100);
  for (let i=0; i<pixels.data.length; i+=4) pixels.data[i+3] = random()*255;
  paper.putImageData(pixels,0,0);
  const ctx = select('#hills').getContext('2d');
  for (let layer=0; layer<4; layer++) {
    const heights = new Float32Array(2201);
    for (let size=320; size>=1; size/=2) {
      let a=random();
      for (let x=0; x<2201; x+=size) {
        const b=random();
        for (let j=0;j<size;j++) heights[x+j] += (a+(b-a)*j/size-.5)*size**.78*1.9;
        a=b;
      }
    }
    for (let x=0;x<=2200;x++) {
      const y=heights[x]+120+layer*92+220*Math.sin(x/2200*Math.PI);
      const wash=ctx.createLinearGradient(0,y,0,y+125);
      wash.addColorStop(0,'rgba(77,81,75,'+(.10+layer*.048+random()*.018)+')');
      wash.addColorStop(1,'rgba(120,120,110,0)');
      ctx.fillStyle=wash;
      ctx.fillRect(x,y,1,126);
    }
  }
}
paintLandscape();

const hero = select('.hero');
const track = select('#top');
const canvas = select('#pagoda');
const ctx = canvas.getContext('2d');

const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const portrait = matchMedia('(orientation:portrait), (max-width:600px)');
const notes=[...document.querySelectorAll('.annotations article')];
const svg=select('.leaders');
const sun=select('.sun'), hills=select('#hills'), tower=select('.tower');
const title=select('.display'), intro=select('.intro'), signature=select('.signature');
const clamp=x=>Math.max(0,Math.min(1,x));
const ease=x=>clamp(x)**2*(3-2*clamp(x));
let position=0,target=0,pending=0,direction=1,wanted=0,shown=-1;

// Keep compressed sources for reverse playback, with a small window of
// decoded frames. Prioritize the new location immediately after a jump.
const cache=new Map(), sources=new Map(), busy=new Set(), failed=new Set();
const decoder=new Worker('frames.js');
const pins=[];
let decoding=0;
let finishPreload;
window.pagodaReady=new Promise(resolve=>{ finishPreload=resolve });
decoder.onerror=()=>finishPreload();
const pagodaLoad = { total: reduced.matches ? 1 : 121, completed: 0 };
window.pagodaLoad = pagodaLoad;
let groupsStarted = false;
function draw() {
  let best=-1;
  for(const n of cache.keys()) {
    if(best<0 || Math.abs(n-wanted)<Math.abs(best-wanted)) best=n;
  }
  if(best===shown || best<0) return;
  ctx.clearRect(0,0,canvas.width,canvas.height);
  ctx.drawImage(cache.get(best),0,0);
  shown=best;
}
async function requestFrameData(file) {
  const response=await fetch('frames/'+file);
  if(!response.ok) throw Error(response.status);
  return response.arrayBuffer();
}

function received(n,blob) {
  if(blob) sources.set(n,blob);
  else failed.add(n);
  pagodaLoad.completed++;
  window.dispatchEvent(new Event('pagodaprogress'));
  fill();
}

async function original(n) {
  let blob;
  try {
    const data=await requestFrameData(String(n+1).padStart(3,'0')+'.jpg');
    blob=new Blob([data],{type:'image/jpeg'});
  } catch { /* Keep the nearest available frame on screen. */ }
  received(n,blob);
}

async function downloadGroup(start) {
  const frames=[];
  try {
    const data=await requestFrameData('group-'+start+'.bin');
    const view=new DataView(data);
    // A WebP's RIFF length excludes the first eight bytes.
    let offset=0;
    for(let i=0;i<10;i++) {
      const size=view.getUint32(offset+4,true)+8;
      if(size<12 || offset+size>data.byteLength || view.getUint32(offset)!==0x52494646)
        throw Error('Invalid WebP group');
      frames.push(new Blob([new Uint8Array(data,offset,size)],{type:'image/webp'}));
      offset+=size;
    }
  } catch {
    for(let n=start;n<start+10;n++) await original(n);
    return;
  }
  frames.forEach((blob,i)=>received(start+i,blob));
}

function loadSequence() {
  if(reduced.matches || groupsStarted) return;
  groupsStarted=true;
  for(let start=1;start<=120;start+=10) downloadGroup(start);
}

function fill() {
  if(pagodaLoad.completed>=pagodaLoad.total && (shown>=0 || failed.has(wanted))) finishPreload();
  const queue=[wanted];
  if(!reduced.matches) {
    for(let i=1;i<=12;i++){
      queue.push(wanted+i*direction);
      if(i<=4) queue.push(wanted-i*direction);
    }
  }
  for(const n of queue) {
    if(n<0 || n>120 || cache.has(n) || busy.has(n) || failed.has(n)) continue;
    if(sources.has(n)){
      if(decoding>=2) continue;
      busy.add(n);
      decoding++;
      decoder.postMessage({n,blob:sources.get(n)});
    }
  }
}
decoder.onmessage=({data:{n,frame,markers}})=>{
  busy.delete(n);
  decoding--;
  if(frame) {
    cache.set(n,frame);
    pins[n]=markers;
  }
  else { sources.delete(n); failed.add(n); }
  if(cache.size>22) {
    const farthest=[...cache.keys()].sort((a,b)=>Math.abs(b-wanted)-Math.abs(a-wanted))[0];
    cache.get(farthest).close();
    cache.delete(farthest);
  }
  draw();
  annotate(position);
  fill();
};

// Each marker follows the rendered canvas, including its parallax and zoom.
const trails=notes.map(()=>{
  const group=document.createElementNS(svg.namespaceURI,'g');
  group.innerHTML='<path pathLength="1"/><circle r="5"/>';
  svg.append(group);
  return group;
});
function annotate(p) {
  const box=canvas.getBoundingClientRect();
  const origin=svg.getBoundingClientRect().top;
  const mobile=portrait.matches;
  notes.forEach((note,i)=>{
    const side=i%2;
    const pair=Math.floor(i/2);
    const start=mobile?[.10,.25,.40,.55,.70,.85][i]:[.105,.42,.72][pair]+side*.038;
    const end=mobile?(i===5?1.15:start+.15):[.41,.71,1.15][pair];
    const amount=pins[shown]?ease((p-start)/(mobile?.043:.068))*ease((end-p)/(mobile?.026:.045)):0;
    const group=trails[i];
    group.style.display=amount?'':'none';
    note.style.visibility=amount?'visible':'hidden';
    if(!amount) return;
    const [ax,ay]=pins[shown][i];
    const x=box.left+box.width*ax/1000, y=box.top-origin+box.height*ay/720;
    note.style.opacity=clamp((amount-.35)*1.6);
    note.style.transform='translateY('+(1-amount)*12+'px)';
    const r=note.getBoundingClientRect();
    const endX=mobile?r.left+r.width*.5:side?r.left:r.right;
    const endY=r.top-origin-(mobile?10:16);
    const elbow=mobile?(side?.92:.08)*hero.clientWidth:x+(endX-x)*.62;
    const path=group.firstElementChild;
    path.setAttribute('d',mobile
      ?'M'+x+' '+y+' L'+elbow+' '+(y+20)+' V'+endY+' H'+endX
      :'M'+x+' '+y+' L'+elbow+' '+endY+' H'+(side?r.right:r.left));
    path.style.strokeDashoffset=1-amount;
    const dot=group.lastElementChild;
    dot.setAttribute('cx',x);
    dot.setAttribute('cy',y);
    group.style.opacity=clamp(amount*3);
  });
}
const distance=()=>Math.max(1,track.offsetHeight-hero.offsetHeight);
function render(){
  pending=0;
  const delta=target-position;
  if(delta) direction=Math.sign(delta);
  position+=delta*.105;
  if(Math.abs(delta)<.00025) position=target;
  const p=position;
  // Shorten the nearly static final section of the source.
  wanted=Math.round(p<.88?p*110:96.8+(p-.88)*23.2/.12);
  fill();
  draw();
  const reveal=ease((p-.015)/.125);
  title.style.transform='translateY('+(-46*reveal)+'%) scale('+(1+.1*reveal)+')';
  title.style.opacity=1-reveal;
  title.style.filter='blur('+8*reveal+'px)';
  intro.style.opacity=signature.style.opacity=1-reveal;
  intro.inert=reveal>.8;
  intro.style.transform='translateY('+(-34*reveal)+'px)';
  sun.style.transform='translateY('+p*29+'%) scale('+(1-.32*p)+')';
  sun.style.opacity=1-.66*reveal;
  hills.style.transform='translate('+(-4*p)+'%,'+(-13*p)+'%)';
  const zoom=portrait.matches?1-.08*p:1-.22*p+.08*Math.sin(p*2*Math.PI);
  tower.style.transform='translateY('+(-3*p)+'%) scale('+zoom+')';
  // After unpinning, lift the foreground faster than the background.
  const exit=reduced.matches?0:clamp((scrollY-distance())/hero.offsetHeight);
  tower.style.translate='-50% '+(-50-exit*32)+'%';
  sun.style.translate='-50% '+(-50+exit*32)+'%';
  hero.style.setProperty('--lift',(-exit*12)+'svh');
  annotate(p);
  if(position!==target) pending=requestAnimationFrame(render);
}
function update(){
  target=reduced.matches?0:clamp(scrollY/distance());
  if(!pending) pending=requestAnimationFrame(render);
}
function resize(){
  for(const word of title.children) {
    const width=title.offsetWidth*(portrait.matches?.48:.43);
    word.style.transform='scaleX('+width/word.offsetWidth+')';
  }
  update();
}
document.addEventListener('scroll',update,{passive:true});
window.addEventListener('resize',resize);
reduced.onchange=()=>{ position=0; loadSequence(); resize() };
requestFrameData('first.webp').then(data=>received(0,new Blob([data],{type:'image/webp'})),()=>original(0));
loadSequence();
document.fonts.ready.then(resize);
resize();
