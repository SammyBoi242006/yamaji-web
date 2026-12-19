(() => {
  const section = document.querySelector('#journey');
  const stage = section.querySelector('.journey-stage');
  const chapters = [...section.querySelectorAll('.chapter')];
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const deck = section.querySelector('.screens');
  const screens = [...deck.children];
  const [back, forward] = section.querySelectorAll('.tour-nav button');
  const caption = section.querySelector('.tour-position span');
  const progress = section.querySelector('.tour-progress');
  const labels = ['Kanji recognition', 'Stroke order', 'Sentence building', 'Reading in context', 'Listening practice'];
  const count = chapters.length;
  let current = 0;
  let travel = 0;
  let arrived = false;

  // Each strip carries the outgoing and incoming words through the same mask.
  function reveal(previous, chapter, direction) {
    const heading = chapter.querySelector('h2');
    const mask = document.createElement('div');
    mask.className = 'reveal';
    mask.setAttribute('aria-hidden', 'true');
    heading.before(mask);
    const animations = [];
    for (let i = 0; i < 25; i++) {
      const delay = Math.random() * 115 + i * 4;
      function slide(source, from, to) {
        const strip = source.cloneNode(true);
        strip.style.clipPath = 'inset(0 ' + (96 - i*4) + '% 0 ' + i*4 + '%)';
        mask.append(strip);
        animations.push(strip.animate([
          {transform:'translateY(' + from + '%)'},
          {transform:'translateY(' + to + '%)'}
        ], {duration:520, delay, fill:'both', easing:'cubic-bezier(.65,0,.2,1)'}).finished);
      }
      if (previous) slide(previous, 0, -direction*105);
      slide(heading, direction*105, 0);
    }
    Promise.allSettled(animations).then(() => mask.remove());
    chapter.querySelectorAll('.label,p').forEach((node, i) => {
      node.animate([{opacity:0, transform:'translateY('+direction*16+'px)'}, {opacity:1, transform:'none'}],
        {duration:410, delay:i*75, fill:'backwards', easing:'ease-out'});
    });
  }

  function show(index, direction = 1, intro = false) {
    section.querySelector('.reveal')?.remove();
    const previous = chapters[current].querySelector('h2');
    current = index;
    chapters.forEach((chapter,i) => chapter.setAttribute('aria-hidden', i !== index));
    screens.forEach((screen,i) => {
      const slot = (i - index + count + 2) % count - 2;
      screen.dataset.slot = slot;
      screen.setAttribute('aria-hidden', slot !== 0);
    });
    caption.textContent = labels[index];
    progress.style.setProperty('--step', index);
    if (arrived && !reduce.matches) reveal(intro ? null : previous, chapters[index], direction);
  }

  // Keep native scrolling. The first and last screens each have room to settle.
  function sync() {
    const {top, bottom} = section.getBoundingClientRect();
    if (bottom <= 0 || top >= innerHeight) return;
    if (travel) {
      const fraction = Math.max(0, Math.min(1, -top / travel));
      const index = Math.min(count - 1, Math.floor(fraction * count));
      if (index !== current) show(index, Math.sign(index - current));
    }
    if (!arrived && top < innerHeight * .73) {
      arrived = true;
      section.classList.add('arriving');
      show(current, 1, true);
    }
  }
  function resize() {
    // Keep the whole lesson reachable when text zoom makes it taller than the window.
    section.classList.toggle('pinned', !reduce.matches && stage.offsetHeight <= innerHeight + 1);
    travel = section.classList.contains('pinned') ? section.offsetHeight - stage.offsetHeight : 0;
    sync();
  }
  show(0);
  resize();
  new ResizeObserver(resize).observe(stage);
  addEventListener('resize', resize);
  reduce.addEventListener('change', resize);
  addEventListener('scroll', sync, {passive:true});

  function move(step) {
    const index = (current + step + count) % count;
    if (travel) {
      const top = scrollY + section.getBoundingClientRect().top;
      window.scrollTo({top:top + travel * (index + .5) / count, behavior:'instant'});
    }
    show(index, Math.sign(step));
  }
  back.onclick = () => move(-1);
  forward.onclick = () => move(1);
  section.querySelector('.tour').onkeydown = event => {
    if (event.key === 'ArrowLeft') move(-1);
    if (event.key === 'ArrowRight') move(1);
  };
  let startX;
  deck.onpointerdown = event => {
    startX = event.clientX;
    deck.setPointerCapture(event.pointerId);
  };
  deck.onpointerup = event => {
    const dx = event.clientX - startX;
    if (Math.abs(dx) > 36) move(-Math.sign(dx));
    else {
      const side = document.elementFromPoint(event.clientX,event.clientY)?.closest('[data-slot]');
      if (side) move(Number(side.dataset.slot));
    }
  };

  const root = document.querySelector('#journey-lesson');
  document.querySelector('#listen-practice').onclick = () => {
    question(0);
    root.showModal();
  };
  root.onclose = () => {
    audio.pause();
    audio.currentTime = 0;
  };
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
  const quiz=root.querySelector('.journey-test');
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

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) audio.pause();
  });
})();
