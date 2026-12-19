(() => {
  const library = document.querySelector('#library');
  const stage = library.querySelector('.library-stage');
  const landscape = library.querySelector('.library-landscape');
  const topics = [...library.querySelectorAll('.library-topics button')];
  const explanation = library.querySelector('.library-index p');
  const example = library.querySelector('.library-example');
  const [ink, reading, meaning] = example.children;
  const controls = library.querySelector('.library-controls');
  const [previous, next] = controls.querySelectorAll('button');
  const position = controls.querySelector('span');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');

  // Each set follows the same radical from a single character to a sentence.
  const sets = [
    [
      ['木', 'き', 'Tree', 'See the branches and roots in 木? This radical often appears in kanji related to trees or wood.'],
      ['林', 'はやし', 'Grove', 'Put two trees together and you get 林, a grove. The tree on the left is the radical.'],
      ['林道', 'りんどう', 'Forest road', 'Pair 林 with 道 (road) to make 林道. The reading of 林 changes from はやし to りん.'],
      ['林道を歩く', 'りんどうをあるく', 'Walk along a forest road', 'The particle を marks the route you take. Put it after 林道 and add 歩く (to walk).']
    ],
    [
      ['水', 'みず', 'Water', 'On the left of a kanji, 水 often looks like three drops, 氵. Can you find them in the next character?'],
      ['海', 'うみ', 'Sea', 'The three drops on the left of 海 are the water radical. They give you a clue to the meaning.'],
      ['海辺', 'うみべ', 'Seaside', 'Combine 海 (sea) with 辺 (area) to describe the land beside the water.'],
      ['海辺を歩く', 'うみべをあるく', 'Walk along the shore', 'Use を to mark the path you follow. Here, 海辺 tells us where the walk takes place.']
    ],
    [
      ['火', 'ひ', 'Fire', 'The radical 火 looks like a flame. Look for it in characters connected with heat or light.'],
      ['灯', 'ひ', 'Light', 'See 火 on the left of 灯? The fire radical hints at the light of a lamp or a flame.'],
      ['灯台', 'とうだい', 'Lighthouse', 'Put 灯 (light) together with 台 (stand) to make 灯台. In this word, 灯 is read とう.'],
      ['灯台まで歩く', 'とうだいまであるく', 'Walk to the lighthouse', 'Place まで after a destination to say how far you go. Here the walk ends at the lighthouse.']
    ]
  ];

  let topic = 0;
  let set = 0;
  let distance = 0;
  let animations = [];
  function render(direction = 0) {
    const [symbol, kana, english, description] = sets[set][topic];
    topics.forEach((button,i) => button.setAttribute('aria-pressed', i === topic));
    position.textContent = 'Example ' + (set + 1) + ' of ' + sets.length;
    example.dataset.kind = ['radical', 'kanji', 'word', 'sentence'][topic];
    ink.style.setProperty('--scale', Math.min(.45, .88 / symbol.length));
    ink.textContent = symbol;
    reading.textContent = kana;
    meaning.textContent = english;
    explanation.textContent = description;
    animations.forEach(animation => animation.cancel());
    if (!direction || reduced.matches) return;
    const from = direction > 0 ? 'inset(0 0 100% 0)' : 'inset(100% 0 0 0)';
    animations = [ink, reading, meaning, explanation].map((node,i) => node.animate([
      {opacity:0, transform:'translateY(' + direction * (i ? 16 : 32) + 'px)', clipPath:from},
      {opacity:1, transform:'translateY(0)', clipPath:'inset(0)'}
    ], {duration:i ? 460 : 620, delay:[0,130,190,0][i], easing:'cubic-bezier(.2,.75,.22,1)', fill:'backwards'}));
  }

  function sync() {
    if (!distance) return;
    const {top,bottom} = library.getBoundingClientRect();
    if (bottom < 0 || top > innerHeight) return;
    const fraction = Math.min(1, Math.max(0, -top / distance));
    landscape.style.setProperty('--drift', (1 - 2*fraction)*5 + '%');
    const index = Math.min(topics.length - 1, Math.floor(fraction * topics.length));
    if (index !== topic) {
      const direction = Math.sign(index - topic);
      topic = index;
      render(direction);
    }
  }

  function resize() {
    const pin = !reduced.matches && stage.offsetHeight <= innerHeight + 1;
    library.classList.toggle('is-pinned', pin);
    distance = pin ? library.offsetHeight - stage.offsetHeight : 0;
    if (!pin) landscape.style.removeProperty('--drift');
    sync();
  }

  topics.forEach((button,i) => {
    button.onclick = () => {
      if (distance) {
        const top = scrollY + library.getBoundingClientRect().top;
        window.scrollTo({top:top + distance * (i + .5) / topics.length, behavior:'instant'});
        sync();
      } else {
        const direction = Math.sign(i - topic);
        topic = i;
        render(direction);
      }
    };
  });
  function switchExample(step) {
    set = (set + step + sets.length) % sets.length;
    render(step);
  }
  previous.onclick = () => switchExample(-1);
  next.onclick = () => switchExample(1);
  controls.onkeydown = event => {
    if (event.key === 'ArrowRight') switchExample(1);
    if (event.key === 'ArrowLeft') switchExample(-1);
  };
  render();
  resize();
  new ResizeObserver(resize).observe(stage);
  reduced.addEventListener('change', resize);
  addEventListener('resize', resize);
  addEventListener('scroll', sync, {passive:true});
})();
