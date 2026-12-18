(() => {
  const teas = [
    ['Sakura black tea','桜の紅茶','さくらのこうちゃ','Sakura no kōcha','桜 means cherry blossom. 紅茶 literally means “red tea,” the Japanese name for black tea.'],
    ['White peach sencha','白桃煎茶','はくとうせんちゃ','Hakutō sencha','白 means white and 桃 means peach. Together they form 白桃, read hakutō.'],
    ['Deep-steamed sencha','深蒸し煎茶','ふかむしせんちゃ','Fukamushi sencha','深 means deep. 蒸し comes from 蒸す, the verb “to steam.”'],
    ['Yuzu sencha','柚子煎茶','ゆずせんちゃ','Yuzu sencha','柚子 is yuzu, a fragrant citrus fruit. Look for these two characters on drinks and desserts.'],
    ['Jasmine tea','茉莉花茶','ジャスミンちゃ','Jasumincha','茉莉花 is jasmine. In Japanese shops you’ll also see this tea written ジャスミン茶.'],
    ['Matcha','抹茶','まっちゃ','Matcha','The small っ signals a short pause before ちゃ. Listen for that extra beat when you say matcha.'],
    ['Roasted green tea','ほうじ茶','ほうじちゃ','Hōjicha','ほうじ comes from 焙じる, “to roast.” The last character, 茶, means tea.'],
    ['Brown rice tea','玄米茶','げんまいちゃ','Genmaicha','玄米 means brown rice. Add 茶 for the tea made with roasted rice.'],
    ['Plum hōjicha','梅ほうじ茶','うめほうじちゃ','Ume hōjicha','梅 is the Japanese plum. Here it comes before ほうじ茶 to tell you the flavor.'],
    ['Roasted rice blend','ほうじ玄米','ほうじげんまい','Hōji genmai','ほうじ means roasted and 玄米 means brown rice. 米 is the character for rice.'],
    ['Japanese black tea','和紅茶','わこうちゃ','Wakōcha','和 means Japanese here. You’ll also find it in 和食, Japanese food, and 和菓子, Japanese sweets.'],
    ['Oriental Beauty tea','東方美人','とうほうびじん','Tōhō bijin','東方 means the East and 美人 means a beautiful person. Together they name this Taiwanese oolong.']
  ];
  const section=document.querySelector('#tea');
  const shelf=section.querySelector('.shelf');
  const modal=document.querySelector('#tea-detail');
  const opener=section.querySelector('.open-tin');
  const tabs=[...section.querySelectorAll('.seasons button')];
  const media=matchMedia('(prefers-reduced-motion:reduce)');
  const sheets=['spines','covers'].map(name=>{
    const img=new Image();
    img.src=name+'.webp';
    return img;
  });
  function crop(i,front){
    if(front) return [[48,392,736,1080][i%4],[36,712,1388][Math.floor(i/4)],i%4===3?232:236,i<8?596:608];
    return [[124,492,860,1224,1592,1960][i%6],i<6?128:912,i%6===0 || i%6===2?256:260,i<6?708:700];
  }

  // Orthographic cylinder projection. Each visible facet samples a
  // sine-mapped strip of the appropriate side of the label.
  function paint(item,angle){
    if(item.angle===angle) return;
    item.angle=angle;
    const {ctx,i}=item;
    const {width:w,height:h}=ctx.canvas;
    ctx.clearRect(0,0,w,h);
    const half=Math.PI/24;
    for(let n=0;n<24;n++){
      const phi=(n%12-5.5)*half*2;
      const a=phi+(n>=12?Math.PI:0)+angle;
      if(Math.cos(a)<=0) continue;
      const [x,y,cw,ch]=crop(i,n>=12);
      const left=(Math.sin(phi-half)+1)/2;
      const span=Math.cos(phi)*Math.sin(half);
      const dx=(Math.sin(a-half)+1)*w/2;
      const dw=Math.cos(a)*Math.sin(half)*w;
      ctx.drawImage(sheets[+(n>=12)],x+left*cw,y,cw*span,ch,dx,0,dw+1,h);
    }
    ctx.globalCompositeOperation='source-atop';
    ctx.fillStyle=item.light;
    ctx.fillRect(0,0,w,h);
    ctx.globalCompositeOperation='source-over';
  }
  const mod=(n,k=12)=>(n%k+k)%k;
  let s=6,target=6,selected=-1,step,height,raf=0,last=0,drag=null,hover=null;
  let tilt=0,lean=0,skipClick=false,ready=false,active;
  const items=Array.from({length:36},(_,v)=>{
    const i=v%12;
    const button=document.createElement('button');
    button.className='tin';
    button.tabIndex=-1;
    button.setAttribute('aria-label',teas[i][0]);
    const canvas=document.createElement('canvas');
    canvas.width=246;
    canvas.height=648;
    const ctx=canvas.getContext('2d');
    const light=ctx.createLinearGradient(0,0,canvas.width,0);
    light.addColorStop(0,'#30180038');
    light.addColorStop(.25,'#fff4d410');
    light.addColorStop(.52,'#24170500');
    light.addColorStop(.86,'#271b0e28');
    light.addColorStop(1,'#24170565');
    button.hidden=true;
    button.append(canvas);
    shelf.append(button);
    const item={i,v,button,ctx,light,lift:0};
    button.onpointerenter=()=>{hover=item;wake()};
    button.onpointerleave=()=>{hover=null;lean=0;wake()};
    button.onclick=()=>{
      if(skipClick) return;
      if(item===active) openDetail();
      else move(Math.round(s+item.r));
    };
    return item;
  });

  function animateText(node,value,direction){
    const old=node.lastElementChild;
    const span=document.createElement('span');
    span.textContent=value;
    node.append(span);
    if(media.matches || !old){ old?.remove();return }
    const timing={duration:510,easing:'cubic-bezier(.2,.8,.2,1)'};
    old.style.position='absolute';
    old.style.width='100%';
    old.setAttribute('aria-hidden','true');
    old.animate([{transform:'translateY(0)'},{transform:'translateY('+(-direction*110)+'%)'}],timing).onfinish=()=>old.remove();
    span.animate([{transform:'translateY('+(direction*110)+'%)'},{transform:'none'}],timing);
  }
  function caption(i){
    const tab=tabs[Math.floor(i/3)];
    const indicator=section.querySelector('.seasons i');
    indicator.style.width=tab.offsetWidth+'px';
    indicator.style.transform='translateX('+tab.offsetLeft+'px)';
    tabs.forEach(b=>b.setAttribute('aria-pressed',b===tab));
    if(selected===i) return;
    selected=i;
    const [name,jp,,reading]=teas[i];
    const dir=target>=s?1:-1;
    animateText(section.querySelector('.tea-name'),name,dir);
    animateText(section.querySelector('.tea-reading'),reading+' / '+jp,dir);
    opener.setAttribute('aria-label','Open '+name+' lesson');
  }
  function wake(){ if(!raf && ready) raf=requestAnimationFrame(render) }
  function render(now){
    raf=0;
    const dt=Math.min(.05,(now-last)/1000);
    last=now;
    const spring=k=>media.matches?1:1-Math.exp(-k*dt);
    s+=(target-s)*spring(drag?18:6.8);
    if(Math.abs(target-s)<.0001) s=target;
    if(Math.abs(s)>48){ const shift=Math.trunc(s/36)*36; s-=shift;target-=shift;if(drag)drag.start-=shift }
    const pointer=hover===active && !drag?lean:0;
    tilt+=(pointer-tilt)*spring(9);
    if(Math.abs(tilt-pointer)<.003) tilt=pointer;
    let moving=s!==target || tilt!==pointer;
    const center=mod(Math.round(s),36);
    const followFocus=active?.button===document.activeElement;
    active=items[center];
    caption(active.i);
    const edge=shelf.clientWidth/2+step*1.5;
    for(const item of items){
      const r=item.r=mod(item.v-s+18,36)-18;
      const b=item.button;
      const visible=Math.abs(r*step)<edge;
      b.hidden=!visible;
      if(!visible) continue;
      const x=r*step+height*.22*(Math.abs(r)<1?(r+Math.sin(Math.PI*r)/Math.PI)/2:Math.sign(r)*.5);
      const t=Math.max(0,1-Math.abs(r));
      const open=t*t*(3-2*t);
      const lift=hover===item && !drag && item!==active?1:0;
      item.lift+=(lift-item.lift)*spring(13);
      if(Math.abs(item.lift-lift)<.002) item.lift=lift;
      else moving=true;
      b.style.transform='translate('+x+'px,'+(-height*(open*.035+item.lift*.045))+'px) rotate('+(-4.5*open)+'deg) scale('+(1+open*.105)+')';
      b.setAttribute('aria-current',item===active);
      b.tabIndex=item===active?0:-1;
      paint(item,(-Math.PI+tilt*.15)*open);
    }
    if(followFocus) active.button.focus({preventScroll:true});
    opener.style.scale=Math.max(0,1-Math.abs(target-s)*3);
    if(moving) wake();
  }
  function move(n){clearTimeout(snap);target=n;wake()}
  function measure(){
    height=shelf.offsetHeight;
    step=height*.41;
    if(selected!==-1) caption(selected);
    wake();
  }
  new ResizeObserver(measure).observe(shelf);
  document.fonts.ready.then(measure);
  Promise.all(sheets.map(img=>img.decode())).then(()=>{ready=true;measure()});
  tabs.forEach((tab,i)=>tab.onclick=()=>move(target+mod(i*3-target+6)-6));
  section.querySelector('.back-tin').onclick=()=>move(Math.round(target)-1);
  section.querySelector('.next-tin').onclick=()=>move(Math.round(target)+1);
  section.addEventListener('keydown',e=>{
    if(e.key==='ArrowRight' || e.key==='ArrowLeft'){
      e.preventDefault();
      move(Math.round(target)+(e.key==='ArrowRight'?1:-1));
    }
  });
  const cursor=section.querySelector('.tea-cursor');
  function trackCursor(e){
    cursor.style.left=e.clientX+'px';
    cursor.style.top=e.clientY+'px';
  }
  shelf.onpointerenter=trackCursor;
  shelf.onpointerdown=e=>{
    if(!e.isPrimary || e.button!==0) return;
    clearTimeout(snap);
    drag={start:target,x:e.clientX,id:e.pointerId};
    skipClick=false;
  };
  shelf.onpointermove=e=>{
    trackCursor(e);
    lean=media.matches?0:Math.max(-1,Math.min(1,(e.clientX-innerWidth/2)/(.5*step)));
    if(drag && e.pointerId===drag.id){
      const dx=e.clientX-drag.x;
      if(Math.abs(dx)>5) {
        skipClick=true;
        shelf.setPointerCapture(e.pointerId);
      }
      if(skipClick) target=drag.start-dx/step;
    }
    wake();
  };
  function release(e){
    if(!drag || e.pointerId!==drag.id) return;
    drag=null;
    move(Math.round(target));
    setTimeout(()=>skipClick=false,0);
  }
  window.addEventListener('pointerup',release);
  window.addEventListener('pointercancel',release);
  let snap;
  shelf.addEventListener('wheel',e=>{
    if(e.ctrlKey || (!e.shiftKey && Math.abs(e.deltaY)>=Math.abs(e.deltaX))) return;
    e.preventDefault();
    move(target+(e.deltaX || e.deltaY)*(e.deltaMode?16:1)/step*.55);
    clearTimeout(snap);
    snap=setTimeout(()=>move(Math.round(target)),160);
  },{passive:false});

  const art=modal.querySelector('.tea-art image');
  const blots=[...modal.querySelectorAll('circle')];
  const translation=modal.querySelector('.order div');
  const toggle=modal.querySelector('.order button');
  let closing=false;
  function translate(show){
    translation.hidden=!show;
    toggle.textContent=show?'Hide translation':'Show translation';
    toggle.setAttribute('aria-expanded',show);
  }
  toggle.onclick=()=>translate(translation.hidden);

  function lesson(i,delay){
    const [name,jp,kana,reading,note]=teas[i];
    translate(false);
    translation.textContent=reading+' o ippai kudasai. — One cup of '+name.toLowerCase()+', please.';
    const lines={
      '.label':'Reading practice',
      '#tea-title':jp,
      '.pronunciation':kana+' · '+reading+' · '+name,
      '.meaning':note,
      '.order h3':'At the tea house',
      '.order p':jp+'を一杯ください。'
    };
    Object.entries(lines).forEach(([selector,text],j)=>{
      const span=document.createElement('span');
      span.style.display='block';
      span.textContent=text;
      modal.querySelector(selector).replaceChildren(span);
      if(!media.matches) span.animate([{transform:'translateY(110%)'},{transform:'none'}],
        {duration:900,delay:delay+75*j,fill:'backwards',easing:'cubic-bezier(.2,.8,.2,1)'});
    });
    const [x,y,w,h]=crop(i,true);
    art.setAttribute('x',-x*474/w);
    art.setAttribute('y',-y*1247/h);
    art.setAttribute('width',1360*474/w);
    art.setAttribute('height',2048*1247/h);
    modal.scrollTop=0;
    const group=modal.querySelector('#ink g');
    group.removeAttribute('filter');
    blots.forEach(circle=>circle.setAttribute('r',998));
    if(media.matches) return;
    group.setAttribute('filter','url(#ink-edge)');
    const times=[0,120,220,300,360,420,180];
    blots.forEach((circle,j)=>{
      circle.getAnimations().forEach(a=>a.cancel());
      const animation=circle.animate([{r:'0px'},{r:'998px'}],
        {duration:1250,delay:Math.max(0,delay-100)+times[j],fill:'backwards',easing:'cubic-bezier(.33,1,.67,1)'});
      if(j===5) animation.onfinish=()=>group.removeAttribute('filter');
    });
  }
  function paper(reverse){
    const r=active.button.getBoundingClientRect();
    modal.style.transformOrigin=(r.left+r.width/2)+'px '+(r.top+r.height/2)+'px';
    const edges=[r.top,innerWidth-r.right,innerHeight-r.bottom,r.left];
    return modal.animate([
      {clipPath:'inset('+edges.join('px ')+'px round 3px)',transform:'rotate(-4.5deg)'},
      {clipPath:'inset(0 round 0px)',transform:'rotate(0deg)'}
    ],{direction:reverse?'reverse':'normal',duration:media.matches?1:reverse?850:1050,easing:'cubic-bezier(.76,0,.18,1)'});
  }
  function openDetail(){
    if(!active || modal.open) return;
    move(Math.round(s));
    modal.showModal();
    lesson(active.i,620);
    paper(false);
  }
  function closeDetail(){
    if(closing) return;
    closing=true;
    modal.getAnimations({subtree:true}).forEach(a=>a.cancel());
    paper(true).onfinish=()=>{
      modal.close();
      closing=false;
    };
  }
  opener.onclick=openDetail;
  modal.querySelector('.close-tea').onclick=closeDetail;
  modal.oncancel=e=>{e.preventDefault();closeDetail()};
  modal.querySelector('.another').onclick=()=>{
    if(closing) return;
    s=Math.round(target)+1;
    move(s);
    lesson(mod(s),0);
  };
})();
