(() => {
  const root=document.querySelector('#journey');
  const stage=root.querySelector('.journey-stage');
  const chapters=[...root.querySelector('.journey-chapters').children];
  const faces=[...root.querySelector('.lesson-faces').children];
  const steps=[...root.querySelectorAll('.journey-steps button')];
  const reduce=matchMedia('(prefers-reduced-motion:reduce)');
  const audio=root.querySelector('audio');
  const play=root.querySelector('.phrase-play');
  play.onclick=async()=>{
    if(!audio.paused) return audio.pause();
    try { await audio.play() }
    catch(error){ if(error.name!=='AbortError') play.textContent='Try again' }
  };
  audio.onplay=()=>{play.classList.add('playing');play.textContent='Pause'};
  audio.onpause=()=>{play.classList.remove('playing');play.textContent='Listen'};

  const questions=[
    ['How do you read 山?',['かわ','やま','した'],1],
    ['Which kanji means “river”?',['川','山','下'],0],
    ['山の下（　）川があります。',['を','で','に'],2]
  ];
  const quiz=faces[2];
  const kicker=quiz.querySelector('.lesson-kicker');
  const prompt=quiz.querySelector('.test-prompt');
  const options=quiz.querySelector('.test-options');
  const note=quiz.querySelector('.test-note');
  let score=0;
  function question(i,focus=false){
    options.replaceChildren();
    note.replaceChildren();
    if(i===0) score=0;
    if(i===questions.length){
      kicker.textContent='JLPT N5 · Practice';
      prompt.textContent=score===3?'Full marks! 3 / 3':score+' / 3 correct';
      const retry=document.createElement('button');
      retry.textContent='Try again';
      retry.onclick=()=>question(0,true);
      options.append(retry);
      retry.focus({preventScroll:true});
      return;
    }
    const [text,choices,answer]=questions[i];
    kicker.textContent='JLPT N5 · '+(i+1)+' / 3';
    prompt.textContent=text;
    choices.forEach((choice,j)=>{
      const button=document.createElement('button');
      button.textContent=choice;
      button.lang='ja';
      button.onclick=()=>{
        for(const b of options.children) b.disabled=true;
        options.children[answer].classList.add('correct');
        if(j===answer) score++;
        else button.classList.add('incorrect');
        note.textContent=j===answer?'Correct!':'Answer · '+choices[answer];
        const next=document.createElement('button');
        next.textContent=i===2?'See score':'Next question';
        next.onclick=()=>question(i+1,true);
        note.append(next);
        next.focus({preventScroll:true});
      };
      options.append(button);
    });
    if(focus) options.firstChild.focus({preventScroll:true});
  }
  question(0);

  const canvas=root.querySelector('canvas');
  const ctx=canvas.getContext('2d');
  const portrait=matchMedia('(max-aspect-ratio:11/10)');
  const clamp=x=>Math.max(0,Math.min(1,x));
  const smooth=x=>clamp(x)**2*(3-2*clamp(x));
  const mix=(a,b,t)=>a+(b-a)*t;
  let w,h,unit,cx,cy,travel,progress=0,goal=0,active=0,raf=0,visible=false,last=0;
  // A shared set of strands traces a voice, the slopes of Fuji and a brush circle.
  const strands=Array.from({length:65},(_,i)=>{
    const f=i/64, points=[];
    for(let j=0;j<=160;j++){
      const u=j/160, a=u*Math.PI*2, x=u*2-1;
      const slope=clamp((Math.abs(x)-.055)*1.48);
      const shoulder=Math.exp(-((Math.abs(x)-.46)**2)*35);
      const peak=.368*(1-slope)**1.9+.058*shoulder;
      const ridge=.21-peak*(1-f*.72)+f*.14+.009*Math.sin(23*x+f*4)+.004*Math.sin(61*x+f*2);
      const theta=a+f*.85+.52;
      const radius=.384+.087*f+.016*Math.sin(3*theta+f*5)+.009*Math.cos(5*theta+f*9);
      points.push({x,ridge,rx:radius*Math.cos(theta),ry:radius*Math.sin(theta),bell:Math.exp(-5*x*x)});
    }
    return {f,points};
  });
  function draw(time){
    const p=progress;
    const mountain=smooth((p-.13)/.32), circle=smooth((p-.55)/.32);
    const phase=reduce.matches?0:time*.0012;
    const amplitude=audio.paused?1:1.18+.14*Math.sin(time*.017);
    ctx.clearRect(0,0,w,h);
    ctx.save();
    ctx.translate(cx,cy);
    const sun=mountain*(1-circle);
    if(sun>.001){
      const r=unit*.137*sun;
      const y=unit*(-.1+.24*(1-sun));
      const tint=ctx.createLinearGradient(0,y-r,0,y+r);
      tint.addColorStop(0,'#ffab76'); tint.addColorStop(1,'#c7321d00');
      ctx.fillStyle=tint;
      ctx.beginPath(); ctx.arc(0,y,r,0,Math.PI*2); ctx.fill();
    }
    ctx.globalCompositeOperation='lighter';
    const ink=ctx.createLinearGradient(-.62*unit,0,.62*unit,0);
    ink.addColorStop(0,'#59100400');
    ink.addColorStop(.21,'#d53216'); ink.addColorStop(.52,'#ff7545');
    ink.addColorStop(.8,'#e03112'); ink.addColorStop(1,'#e8451100');
    ctx.strokeStyle=ink;
    ctx.lineWidth=Math.max(.7,unit*.00165);
    for(const {f,points} of strands){
      ctx.globalAlpha=.25+.4*(1-f);
      ctx.beginPath();
      for(const {x,ridge,rx,ry,bell} of points){
        const wave=.12+.016*Math.sin(x*6+phase+f*3)+amplitude*bell*(
          .19*Math.sin(8*x+phase+f*3.8)+.057*Math.cos(16*x-phase+f*4)+.19*(f-.5));
        const px=mix(x*.64,rx,circle);
        const py=mix(mix(wave,ridge,mountain),ry,circle);
        ctx.lineTo(px*unit,py*unit);
      }
      ctx.stroke();
    }
    ctx.restore();
  }
  function show(i){
    if(active===i) return;
    if(active===0) audio.pause();
    active=i;
    steps.forEach((step,j)=>{
      step.setAttribute('aria-pressed',i===j);
      chapters[j].hidden=faces[j].hidden=i!==j;
    });
  }
  function frame(now){
    raf=0;
    const dt=Math.min(64,now-last);
    last=now;
    progress=reduce.matches?goal:mix(progress,goal,1-Math.exp(-dt/70));
    if(Math.abs(progress-goal)<.0002) progress=goal;
    const i=progress<.29?0:progress<.71?1:2;
    show(i);
    // Pull each line through a mask as the drawing changes shape.
    const distance=i===0?progress:i===1?progress-.5:progress-1;
    const direction=Math.sign(distance);
    const amount=smooth((Math.abs(distance)-(i===1?.10:.16))/(i===1?.11:.13));
    for(const node of [chapters[i],faces[i]]){
      node.style.transform='translateY('+(-direction*amount*28)+'px)';
      node.style.clipPath=direction<0?'inset(0 -5% '+(amount*105-5)+'%)':'inset('+(amount*105-5)+'% -5% 0)';
    }
    draw(now);
    if(visible && (progress!==goal || (!reduce.matches && i===0))) wake();
  }
  function wake(){ if(!raf) raf=requestAnimationFrame(frame) }
  function update(){
    const rect=root.getBoundingClientRect();
    visible=rect.top<innerHeight && rect.bottom>0;
    if(!visible && !audio.paused) audio.pause();
    if(travel>0) goal=clamp(-rect.top/travel);
    if(!visible) progress=goal;
    if(visible) wake();
  }
  function resize(){
    w=stage.clientWidth; h=stage.clientHeight;
    const ratio=Math.min(devicePixelRatio,2);
    canvas.width=w*ratio; canvas.height=h*ratio;
    ctx.setTransform(ratio,0,0,ratio,0,0);
    unit=parseFloat(getComputedStyle(root.querySelector('.lesson-faces')).fontSize);
    cx=w*(portrait.matches?.5:.74);
    cy=h*(portrait.matches?.64:.48);
    travel=reduce.matches?0:root.offsetHeight-h;
    if(!travel) goal=active/2;
    update();
  }
  steps.forEach((step,i)=>step.onclick=()=>{
    if(travel>0){
      const top=scrollY+root.getBoundingClientRect().top+travel*[.05,.5,.95][i];
      window.scrollTo({top,behavior:'smooth'});
    } else { goal=i/2; wake() }
  });
  addEventListener('scroll',update,{passive:true});
  addEventListener('resize',resize);
  reduce.onchange=resize;
  document.addEventListener('visibilitychange',()=>{if(document.hidden) audio.pause()});
  resize();
})();
