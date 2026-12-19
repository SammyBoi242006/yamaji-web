(() => {
  // Three core lessons per level, ordered by kanji, vocabulary and grammar.
  const core=[
    ['Mountains and rivers','山と川','山','やま · mountain','山 looks like three peaks. Pair it with 川 (かわ), river, to name two features of a landscape.','山の下に川があります。','There is a river at the foot of the mountain.'],
    ['Morning routines','朝の習慣','朝ご飯','あさごはん · breakfast','朝 means morning. ご飯 can mean cooked rice or a meal. Change 朝 to 昼 (ひる) for lunch.','朝ご飯を食べます。','I eat breakfast.'],
    ['Where things are','物の場所','にあります','is located at','Put に after a place to say where something is. Use あります for objects and います for people and animals.','本は机の上にあります。','The book is on the desk.'],
    ['At the station','駅の中','駅','えき · station','駅 appears at the end of station names. Add 前 (まえ), front, to talk about the area outside the station.','駅前で会いましょう。','Let’s meet in front of the station.'],
    ['Travel plans','旅の予定','予約','よやく · reservation','Add する to turn 予約 into a verb. You can use it to book a room or reserve a seat.','ホテルを予約しました。','I booked a hotel.'],
    ['Trying something new','初めてのこと','〜てみる','try doing something','Add みる to the て form of a verb when you want to try an action and see how it goes.','この靴を履いてみてもいいですか。','May I try these shoes on?'],
    ['The four levels','四季','季節','きせつ · season','季 appears in 四季 (しき), the four levels. 節 marks a division or turning point.','好きな季節は秋です。','My favorite season is autumn.'],
    ['Changing weather','天気の変化','急に','きゅうに · suddenly','急に describes an abrupt change. Put it before the action or change you want to describe.','急に雨が降り出した。','It suddenly started raining.'],
    ['Building habits','毎日の習慣','〜ようにする','make an effort to','Use a dictionary form or negative plain form before ようにする to describe a conscious effort.','毎日少し歩くようにしています。','I make a point of walking a little every day.'],
    ['News and society','社会と報道','報道','ほうどう · news coverage','報 also appears in 情報 (じょうほう), information. 報道 refers to reporting by the media.','地元の新聞がその事件を報道した。','A local newspaper reported the incident.'],
    ['Making decisions','意思決定','慎重に','しんちょうに · carefully','慎重に suggests deliberation, especially when a decision could have serious consequences.','条件を慎重に検討した。','I carefully considered the terms.'],
    ['Two sides of a story','二つの側面','〜一方で','いっぽうで · on the other hand','Use 一方で to connect two contrasting aspects of the same situation.','この町は便利な一方で、家賃が高い。','This town is convenient, but rents are high.'],
    ['Shades of meaning','言葉の機微','機微','きび · subtleties','機微 refers to delicate details that are easy to overlook, especially in human feelings and interactions.','彼女は人の心の機微に敏感だ。','She is sensitive to the nuances of human emotion.'],
    ['Reading between the lines','行間を読む','暗黙の了解','あんもくのりょうかい · tacit understanding','暗黙 describes what goes unspoken. 了解 adds the idea that everyone involved understands it.','それは私たちの間では暗黙の了解だった。','That was an unspoken understanding between us.'],
    ['Against the odds','困難を越えて','〜をものともせず','undaunted by','Follow a noun with をものともせず to emphasize that someone carried on despite a serious obstacle.','選手たちは強風をものともせず走り続けた。','Undeterred by the strong wind, the athletes kept running.']
  ];
  const subjects=['Kanji','Vocabulary','Grammar','Reading','Listening','Speaking','JLPT practice test'];
  const size=subjects.length;
  const level=i=>'N'+(5-Math.floor(i/size));
  const label=i=>'JLPT '+level(i)+' · '+subjects[i%size];
  const passages=[
    ['今日は日曜日です。友だちと山に行きます。','Where is the speaker going?','Today is Sunday. I’m going to the mountains with a friend.'],
    ['電車が遅れたので、駅からタクシーに乗った。','Why did the speaker take a taxi?','I took a taxi from the station because the train was late.'],
    ['雨がやむまで、図書館で本を読むことにした。','How long will the speaker stay in the library?','I decided to read in the library until the rain stops.'],
    ['駅に近いにもかかわらず、この辺りは夜になると静かだ。','What makes the quiet surprising?','Despite being near the station, this area is quiet at night.'],
    ['彼の沈黙は、賛成というより、むしろ反論を差し控えた結果と見るべきだ。','How does the writer interpret the silence?','His silence should be seen as a decision to refrain from objecting, rather than as agreement.']
  ];
  const lessons=passages.flatMap(([text,question,answer],n)=>{
    const group=core.slice(n*3,n*3+3);
    const hear=group[[0,0,1,1,1][n]], say=group[n===0?1:2];
    return [...group,
      ['Reading practice','読解','読解','Read for meaning',question,text,answer],
      ['Listening practice','聴解','聴解','Listen for the main idea','Play the sentence, then check what you heard.','',hear[5]+' — '+hear[6]],
      ['Speaking practice','会話','会話','Listen and repeat','Listen once. Repeat the sentence aloud, matching the rhythm and pauses.',say[5],say[6]],
      ['JLPT practice test','模擬試験','模擬試験','Three questions','Review kanji, vocabulary and grammar from this level.','','']
    ];
  });
  const colors=['#294c43','#a74a36','#496073','#95733c','#604958','#5b7050','#364559','#af6446','#305960','#776043','#85443e','#486551','#575168','#986334','#354a4d'];
  function bindBook(node,i){
    node.style.setProperty('--cloth',colors[i%colors.length]);
    node.style.setProperty('--landscape',i%2?'url(yamaji-dusk.webp)':'url(mountain-print.webp)');
    node.innerHTML='<span class="spine"><strong lang="ja">'+lessons[i][1]+'</strong><small lang="ja">山路</small></span>'+
      '<span class="cover"><b>YAMAJI</b><strong lang="ja">'+lessons[i][1]+'</strong><small>'+subjects[i%size]+'</small></span><b class="rank">'+level(i)+'</b>';
  }
  const section=document.querySelector('#books');
  const shelf=section.querySelector('.shelf');
  const modal=document.querySelector('#books-detail');
  const opener=section.querySelector('.open-book');
  const tabs=[...section.querySelectorAll('.levels button')];
  const media=matchMedia('(prefers-reduced-motion:reduce)');
  const mod=(n,k=lessons.length)=>(n%k+k)%k;
  let s=0,target=0,selected=-1,step,height,raf=0,last=0,drag=null,hover=null;
  let snap,glide=null;
  let tilt=0,lean=0,skipClick=false,ready=false,active;
  const items=Array.from({length:lessons.length*2},(_,v)=>{
    const i=v%lessons.length;
    const button=document.createElement('button');
    button.className='book';
    button.tabIndex=-1;
    button.setAttribute('aria-label',label(i)+", "+lessons[i][0]);
    button.hidden=true;
    bindBook(button,i);
    shelf.append(button);
    const item={i,v,button,lift:0};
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
    node.replaceChildren();
    if(old){
      old.getAnimations().forEach(a=>a.cancel());
      node.append(old);
    }
    const span=document.createElement('span');
    span.textContent=value;
    node.append(span);
    if(media.matches || !old){ old?.remove();return }
    const timing={duration:370,easing:'cubic-bezier(.2,.8,.2,1)'};
    old.style.position='absolute';
    old.style.width='100%';
    old.setAttribute('aria-hidden','true');
    old.animate([{transform:'translateY(0)'},{transform:'translateY('+(-direction*110)+'%)'}],timing).onfinish=()=>old.remove();
    span.animate([{transform:'translateY('+(direction*110)+'%)'},{transform:'none'}],timing);
  }
  function caption(i){
    const tab=tabs[Math.floor(i/size)];
    const indicator=section.querySelector('.levels i');
    indicator.style.width=tab.offsetWidth+'px';
    indicator.style.transform='translateX('+tab.offsetLeft+'px)';
    tabs.forEach(b=>b.setAttribute('aria-pressed',b===tab));
    if(selected===i) return;
    selected=i;
    const [name,jp]=lessons[i];
    const dir=target>=s?1:-1;
    animateText(section.querySelector('.books-name'),name,dir);
    animateText(section.querySelector('.books-reading'),label(i)+' · '+jp,dir);
    opener.setAttribute('aria-label','Open '+name+' lesson');
  }
  function wake(){ if(!raf && ready) raf=requestAnimationFrame(render) }
  function render(now){
    raf=0;
    const dt=Math.min(.05,(now-last)/1000);
    last=now;
    const spring=k=>media.matches?1:1-Math.exp(-k*dt);
    if(glide){
      glide.start??=now;
      const t=media.matches?1:Math.min(1,(now-glide.start)/glide.duration);
      glide.progress=t;
      s=glide.from+(target-glide.from)*t*t*(3-2*t);
      if(t===1) glide=null;
    } else s+=(target-s)*spring(drag?18:9);
    if(Math.abs(target-s)<.0001) s=target;
    if(!glide && Math.abs(s)>items.length){ const shift=Math.trunc(s/items.length)*items.length; s-=shift;target-=shift;if(drag)drag.start-=shift }
    const pointer=hover===active && !drag?lean:0;
    tilt+=(pointer-tilt)*spring(9);
    if(Math.abs(tilt-pointer)<.003) tilt=pointer;
    let moving=!!glide || s!==target || tilt!==pointer;
    const center=mod(Math.round(glide?target:s),items.length);
    const followFocus=active?.button===document.activeElement;
    active=items[center];
    if(selected!==active.i) caption(active.i);
    const edge=shelf.clientWidth/2+step*1.5;
    for(const item of items){
      const half=items.length/2;
      const r=item.r=mod(item.v-s+half,items.length)-half;
      const b=item.button;
      const visible=Math.abs(r*step)<edge;
      b.hidden=!visible;
      if(!visible) continue;
      // During a jump only the departing and arriving scrolls turn.
      let t=Math.max(0,1-Math.abs(r));
      if(glide){
        const arriving=item===active;
        const progress=arriving?glide.progress:1-glide.progress;
        t=Math.max(0,(progress-.55)/.45);
        if(arriving) t=item.startTurn+(1-item.startTurn)*t;
        else t*=item.startTurn;
      }
      item.turn=t;
      const open=t*t*(3-2*t);
      const x=r*step;
      b.style.setProperty('--turn-angle',open);
      const lift=hover===item && !drag && !glide && !media.matches?1:0;
      item.lift+=(lift-item.lift)*spring(13);
      if(Math.abs(item.lift-lift)<.002) item.lift=lift;
      else moving=true;
      b.style.transform='translate('+x+'px,'+(-height*(open*.035+item.lift*.045))+'px) rotate('+((-4+tilt*1.5)*open)+'deg) scale('+(1+open*.105)+')';
      b.setAttribute('aria-current',item===active);
      b.tabIndex=item===active?0:-1;

    }
    if(followFocus) active.button.focus({preventScroll:true});

    if(moving) wake();
  }
  function move(n,immediate=false){
    clearTimeout(snap);
    const distance=Math.abs(n-s);
    glide=!immediate && !media.matches && distance>.01
      ?{from:s,duration:Math.min(780,420+distance*32)}:null;
    if(glide) for(const item of items) item.startTurn=item.button.hidden?0:item.turn;
    target=n;
    wake();
  }
  function measure(){
    height=shelf.offsetHeight;
    step=height*.426;
    if(selected!==-1) caption(selected);
    wake();
  }
  new ResizeObserver(measure).observe(shelf);
  document.fonts.ready.then(measure);
  ready=true;
  measure();
  tabs.forEach((tab,i)=>tab.onclick=()=>{
    const first=i*size;
    move(first+Math.round((s-first)/lessons.length)*lessons.length);
  });
  function followLevel(){
    const tab=tabs.find(button=>'#'+button.id===location.hash);
    if(tab) tab.click();
  }
  window.addEventListener('hashchange',followLevel);
  followLevel();
  document.querySelectorAll('.footer a[href^="#jlpt-"]').forEach(link=>{
    link.addEventListener('click',()=>{if(link.hash===location.hash) followLevel()});
  });
  section.querySelector('.back-book').onclick=()=>move(Math.round(target)-1);
  section.querySelector('.next-book').onclick=()=>move(Math.round(target)+1);
  section.addEventListener('keydown',e=>{
    if(e.key==='ArrowRight' || e.key==='ArrowLeft'){
      e.preventDefault();
      move(Math.round(target)+(e.key==='ArrowRight'?1:-1));
    }
  });
  shelf.onpointerdown=e=>{
    if(!e.isPrimary || e.button!==0) return;
    clearTimeout(snap);
    glide=null;
    target=s;
    drag={start:target,x:e.clientX,id:e.pointerId};
    skipClick=false;
  };
  shelf.onpointermove=e=>{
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
  shelf.addEventListener('wheel',e=>{
    if(e.ctrlKey || (!e.shiftKey && Math.abs(e.deltaY)>=Math.abs(e.deltaX))) return;
    e.preventDefault();
    move(target+(e.deltaX || e.deltaY)*(e.deltaMode?16:1)/step*.55,true);
    clearTimeout(snap);
    snap=setTimeout(()=>move(Math.round(target)),160);
  },{passive:false});

  const art=modal.querySelector('.books-art');
  const translation=modal.querySelector('.example div');
  const toggle=modal.querySelector('.example button');
  let closing=false;
  function translate(show){
    translation.hidden=!show;
    toggle.textContent=(show?'Hide ':'Show ')+toggle.dataset.content;
    toggle.setAttribute('aria-expanded',show);
  }
  toggle.onclick=()=>translate(translation.hidden);

  const audio=modal.querySelector('audio');
  const test=modal.querySelector('.practice-test');
  const readings=[
    ['やま','かわ','そら'],['えき','みち','まち'],['きせつ','きおん','しき'],
    ['ほうどう','ほうこく','じょうほう'],['きび','きかい','びみ']
  ];
  function startTest(n){
    const group=core.slice(n*3,n*3+3);
    const questions=group.map((row,j)=>{
      const options=j===0?readings[n]:[0,1,2].map(k=>core[((n+k)%5)*3+j][3].split(' · ').pop());
      return [row[2],options];
    });
    let score=0;
    function show(q){
      test.replaceChildren();
      const prompt=document.createElement('p');
      test.append(prompt);
      if(q===questions.length){
        prompt.textContent='Score · '+score+' / 3';
        const retry=document.createElement('button');
        retry.textContent='Try again';
        retry.onclick=()=>startTest(n);
        test.append(retry);
        return;
      }
      const [word,options]=questions[q];
      prompt.textContent=(q+1)+' / 3 · '+(q?'What does ':'How do you read ')+word+(q?' mean?':'?');
      const correct=Math.floor(Math.random()*3);
      for(let j=0;j<3;j++){
        const answer=document.createElement('button');
        answer.textContent=options[(j-correct+3)%3];
        answer.onclick=()=>{
          if(j===correct) score++;
          for(const b of test.querySelectorAll('button')) b.disabled=true;
          const result=document.createElement('p');
          result.textContent=j===correct?'Correct!':'Correct answer · '+options[0];
          const next=document.createElement('button');
          next.textContent=q===2?'See score':'Next question';
          next.onclick=()=>show(q+1);
          test.append(result,next);
          next.focus({preventScroll:true});
        };
        test.append(answer);
      }
    }
    show(0);
  }
  function lesson(i,opening=false){
    const [,,term,reading,note,sentence,meaning]=lessons[i];
    const kind=i%size;
    audio.pause();
    audio.hidden=kind!==4 && kind!==5;
    if(!audio.hidden) audio.src=level(i).toLowerCase()+(kind===5?'-speak':'')+'.mp3';
    test.hidden=kind!==6;
    if(!test.hidden) startTest(Math.floor(i/size));
    modal.querySelector('.example').hidden=!test.hidden;
    modal.querySelector('.example p').hidden=kind===4;
    toggle.dataset.content=kind===4?'transcript and translation':'translation';
    translate(false);
    translation.textContent=meaning;
    const lines={
      '.label':label(i),
      '#books-title':term,
      '.pronunciation':reading,
      '.meaning':note,
      '.example h3':['Passage','Listen','Repeat aloud'][kind-3] || 'Example sentence',
      '.example p':sentence
    };
    Object.entries(lines).forEach(([selector,text],j)=>{
      const span=document.createElement('span');
      span.style.display='block';
      span.textContent=text;
      modal.querySelector(selector).replaceChildren(span);
      if(!opening && !media.matches) span.animate([{transform:'translateY(110%)'},{transform:'none'}],
        {duration:420,delay:35*j,fill:'backwards',easing:'cubic-bezier(.2,.8,.2,1)'});
    });
    bindBook(art,i);
    sheet.scrollTop=0;
    if(!opening && !media.matches) art.animate([{clipPath:'inset(0 100% 0 0)'},{clipPath:'inset(0)'}],
      {duration:520,fill:'backwards',easing:'cubic-bezier(.2,.8,.2,1)'});
  }
  const sheet=modal.querySelector('.books-sheet');
  const rolls=[...modal.querySelectorAll('.paper-roll')];
  const closeButton=modal.querySelector('.close-books');
  let flight=null;

  // The paper and its two rolled edges share a timeline. Reversing it
  // mid-opening returns the scroll from its current position.
  function paper(reverse){
    if(media.matches){
      if(reverse) finishClose();
      return;
    }
    const book=active.button;
    const source=book.getBoundingClientRect();
    const destination=art.getBoundingClientRect();
    const matrix=new DOMMatrix(getComputedStyle(book).transform);
    const angle=Math.atan2(matrix.b,matrix.a)*180/Math.PI;
    const scale=book.offsetHeight*Math.hypot(matrix.a,matrix.b)/destination.height;
    const cx=source.left+source.width/2, cy=source.top+source.height/2;
    const dx=cx-destination.left-destination.width/2;
    const dy=cy-destination.top-destination.height/2;
    const width=modal.clientWidth, height=modal.clientHeight;
    const cover=art.cloneNode(true);
    cover.classList.add('travelling');
    cover.style.left=destination.left+'px';
    cover.style.top=destination.top+'px';
    modal.append(cover);
    modal.classList.add('turning');
    book.classList.add('in-flight');

    const duration=960;
    const closingRate=-1.24;
    const animations=[];
    function play(node,frames){
      const a=node.animate(frames,{duration,fill:'both'});
      animations.push(a);
      return a;
    }
    const edges=[[],[]], mask=[], path=[];
    const smooth=x=>x<=0?0:x>=1?1:x*x*(3-2*x);
    const radius=rolls[0].offsetWidth/2;
    // Keep the paper seam and its shadow attached to each roller.
    // The cover follows a shallow arc and settles as the paper flattens.
    for(let j=0;j<=60;j++){
      const t=j/60;
      const spread=smooth((t-.10)/.74);
      const rise=smooth((t-.06)/.57);
      const travel=smooth((t-.16)/.72);
      const lift=smooth(t/.27)*(1-travel);
      const arc=Math.sin(Math.PI*travel);
      const x=dx*(1-travel);
      const y=dy*(1-travel)-Math.min(24,height*.027)*lift-height*.036*arc;
      const rotation=angle*(1-smooth(t/.52))+1.3*arc;
      const zoom=scale+(1-scale)*travel+.075*scale*lift+.028*arc;
      path.push({transform:'translate('+x+'px,'+y+'px) rotate('+rotation+'deg) scale('+zoom+')'});

      const left=cx-(cx+radius*5)*spread;
      const right=cx+(width-cx+radius*5)*spread;
      const top=(cy-source.height*.42)*(1-rise)-height*.025*rise;
      const bottom=(height-cy-source.height*.42)*(1-rise)-height*.025*rise;
      mask.push({clipPath:'inset('+[top,width-right,bottom,left].join('px ')+'px round 4px)'});
      [left,right].forEach((edge,k)=>{
        const sy=(height-top-bottom)/height;
        const sx=Math.sqrt(1-.74*spread)*(k?-1:1);
        edges[k].push({transform:'translate('+(edge-radius)+'px,'+(top-bottom)/2+'px) scale('+sx+','+sy+')'});
      });
    }
    const main=play(sheet,mask);
    play(modal,[{backgroundColor:'transparent'},{offset:.42,backgroundColor:'#26180936'},{backgroundColor:'#26180936'}]);
    rolls.forEach((roll,k)=>play(roll,edges[k]));
    play(cover,path);
    play(closeButton,[{scale:'0'},{scale:'0',offset:.72,easing:'ease-out'},{scale:'1'}]);
    // Give headings, body copy and controls the same reversible clock.
    const rows=modal.querySelectorAll('.books-copy > :not([hidden])');
    rows.forEach((row,i)=>{
      if(row.matches('.another')){
        play(row,[{scale:'0'},{scale:'0',offset:.75,easing:'cubic-bezier(.22,.85,.35,1)'},{scale:'1'}]);
        return;
      }
      const start=.48+.038*i;
      const hidden={clipPath:'inset(0 0 100% 0)',transform:'translateY(16px)'};
      const shown={clipPath:'inset(-8px)',transform:'translateY(0)'};
      play(row,[hidden,{...hidden,offset:start,easing:'cubic-bezier(.2,.7,.3,1)'},
        {...shown,offset:start+.32},shown]);
    });
    flight=()=>{
      animations.forEach(a=>{
        if(a.currentTime===0) a.currentTime=1;
        a.playbackRate=closingRate;
      });
    };
    main.onfinish=()=>{
      animations.forEach(a=>a.cancel());
      cover.remove();
      book.classList.remove('in-flight');
      modal.classList.remove('turning');
      flight=null;
      if(closing) finishClose();
    };
    if(reverse){
      animations.forEach(a=>a.currentTime=duration);
      flight();
    }
  }
  function openDetail(){
    if(!active || modal.open) return;
    s=glide?target:Math.round(s);
    move(s);
    if(raf) cancelAnimationFrame(raf);
    render(performance.now());
    modal.showModal();
    lesson(active.i,true);
    paper(false);
  }
  function finishClose(){
    modal.close();
    closing=false;
  }
  function closeDetail(){
    if(closing) return;
    closing=true;
    audio.pause();
    if(flight){
      flight();
    } else {
      sheet.getAnimations({subtree:true}).forEach(a=>a.cancel());
      paper(true);
    }
  }
  opener.onclick=openDetail;
  modal.querySelector('.close-books').onclick=closeDetail;
  modal.oncancel=e=>{e.preventDefault();closeDetail()};
  modal.querySelector('.another').onclick=()=>{
    if(closing || flight) return;
    s=Math.round(target)+1;
    move(s);
    lesson(mod(s));
  };
})();
