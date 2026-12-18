const sound = document.querySelector('#sound');
let audio;
let timer;
let note = 0;
function chime() {
  const melody = [294, 440, 587, 494, 330, 392, 294, 330];
  const fundamental = melody[note++ % melody.length];
  for (const ratio of [1, 2, 3]) {
    const tone = audio.createOscillator();
    const envelope = audio.createGain();
    const time = audio.currentTime;
    tone.frequency.value = fundamental * ratio;
    envelope.gain.setValueAtTime(0, time);
    envelope.gain.linearRampToValueAtTime(0.055 / ratio, time + 0.08);
    envelope.gain.exponentialRampToValueAtTime(0.0001, time + 6 / ratio);
    tone.connect(envelope).connect(audio.destination);
    tone.start();
    tone.stop(time + 6);
  }
  timer = setTimeout(chime, 1600 + Math.random() * 2600);
}

function mute() {
  clearTimeout(timer);
  audio?.close();
  audio = null;
  sound.lastChild.textContent = 'Sound off';
  sound.setAttribute('aria-pressed', 'false');
}

sound.onclick = () => {
  if (audio) return mute();
  audio = new AudioContext();
  chime();
  sound.lastChild.textContent = 'Sound on';
  sound.setAttribute('aria-pressed', 'true');
};
document.addEventListener('visibilitychange', () => {
  if (document.hidden) mute();
});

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
function fill() {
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
    } else if(busy.size-decoding<5) {
      busy.add(n);
      fetch('frames/'+String(n+1).padStart(3,'0')+'.jpg')
        .then(response=>{
          if(!response.ok) throw Error(response.status);
          return response.blob();
        })
        .then(blob=>sources.set(n,blob))
        .catch(()=>failed.add(n))
        .finally(()=>{busy.delete(n);fill()});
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
  else failed.add(n);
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
    const x=box.left+box.width*ax/1000, y=box.top+box.height*ay/720;
    note.style.opacity=clamp((amount-.35)*1.6);
    note.style.transform='translateY('+(1-amount)*12+'px)';
    const r=note.getBoundingClientRect();
    const endX=mobile?r.left+r.width*.5:side?r.left:r.right;
    const endY=mobile?r.top-10:r.top-16;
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
const stops=[0,.29,.65,1];
const phoneStops=[0,.18,.32,.48,.63,.78,1];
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
  annotate(p);
  const count=portrait.matches?phoneStops.length:stops.length;
  const current=portrait.matches?1+Math.max(0,Math.floor((p-.10)/.15)+1):(p<.13?1:p<.41?2:p<.71?3:4);
  select('#current').textContent='0'+Math.min(current,count);
  hero.style.setProperty('--progress',(1+p*(count-1))*100/count+'%');
  if(position!==target) pending=requestAnimationFrame(render);
}
function update(){
  target=reduced.matches?0:clamp(scrollY/distance());
  if(!pending) pending=requestAnimationFrame(render);
}
function resize(){
  select('#total').textContent=portrait.matches?'07':'04';
  for(const word of title.children) {
    const width=title.offsetWidth*(portrait.matches?.48:.43);
    word.style.transform='scaleX('+width/word.offsetWidth+')';
  }
  update();
}
select('.explore').onclick=()=>{
  if(reduced.matches) return select('#library').scrollIntoView();
  const list=portrait.matches?phoneStops:stops;
  const next=list.find(n=>n>target+.01);
  if(next===undefined) return select('#library').scrollIntoView();
  scrollTo(0,next*distance());
};
document.addEventListener('scroll',update,{passive:true});
window.addEventListener('resize',resize);
reduced.onchange=()=>{ position=0; resize() };
document.fonts.ready.then(resize);
resize();
