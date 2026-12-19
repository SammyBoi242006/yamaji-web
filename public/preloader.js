(() => {
  const loader = document.querySelector('#preloader');
  const indicator = loader.querySelector('[role="progressbar"]');
  let artworkDone = 0, pageFraction = 0;
  function updateIndicator() {
    // The two loader images account for about 4% of a cold download.
    showProgress(Math.min(99, Math.floor(2 * artworkDone + 96 * pageFraction)));
  }
  function showProgress(percent) {
    indicator.textContent = percent + '%';
    indicator.setAttribute('aria-valuenow', percent);
  }
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const ctx = loader.querySelector('canvas').getContext('2d');
  const bridge = new Image(), sheet = new Image();
  let animation, ready = false, start, running = false;
  let x = 155, direction = 1, distance = 0, previous;

  function close() {
    clearTimeout(timeout);
    cancelAnimationFrame(animation);
    loader.close();
    loader.remove();
  }
  // A stalled request must never leave the page inaccessible.
  const timeout = setTimeout(close, 30000);
  loader.showModal();
  loader.addEventListener('cancel', event => event.preventDefault());
  bridge.src = 'bridge.webp';
  sheet.src = 'crossing.webp';

  function paint() {
    // The sheet holds six poses per gait, with the foreground rails between them.
    const pose = Math.floor(distance / (running ? 28 : 17)) % 6;
    const ground = 244 + .00035 * (x - 575) ** 2;
    ctx.drawImage(bridge, 0, 0);
    ctx.save();
    ctx.translate(Math.round(x), Math.round(ground));
    ctx.scale(direction, 1);
    ctx.fillStyle = 'rgba(56,42,30,.15)';
    ctx.beginPath();
    ctx.ellipse(0, 0, 51, 4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.drawImage(sheet, pose * 200, running ? 480 : 0, 200, 240, -100, -225, 200, 240);
    ctx.restore();
    ctx.drawImage(sheet, 0, 240, 1140, 240, 0, 125, 1140, 240);
  }

  function tick(now) {
    start ??= now;
    const elapsed = Math.min(80, now - (previous ?? now));
    previous = now;
    if (motion.matches) {
      x = 570;
      paint();
      if (ready) close();
      return;
    } else {
      if (!running && ready && now - start >= 450) {
        running = true;
        distance = 0;
      }
      const step = elapsed * (running ? .88 : .21);
      distance += step;
      x += step * direction;
      if (!running && ((x >= 850 && direction > 0) || (x <= 255 && direction < 0))) direction *= -1;
      if (running && (x >= 1020 || x <= 125)) {
        paint();
        loader.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 200, fill: 'forwards' })
          .finished.then(close, close);
        return;
      }
    }
    paint();
    animation = requestAnimationFrame(tick);
  }

  // Start reporting before deferred scripts and DOMContentLoaded. A failed
  // illustration still leaves the percentage available while the site loads.
  const artwork = Promise.allSettled([bridge, sheet].map(image =>
    image.decode().finally(() => {
      artworkDone++;
      updateIndicator();
    })
  )).then(results => {
    const available = results.every(result => result.status === 'fulfilled');
    if (available && loader.open) animation = requestAnimationFrame(tick);
    return available;
  });

  document.addEventListener('DOMContentLoaded', async () => {
    const images = Array.from(document.images, img => img.decode());
    const audio = ['n1','n2','n3','n4','n5'].flatMap(level =>
      ['.mp3','-speak.mp3'].map(suffix => fetch(level + suffix).then(r => r.blob()))
    );
    const tasks = [
      new Promise(resolve => window.addEventListener('load', resolve, { once: true })),
      window.pagodaReady, document.fonts.ready, ...images, ...audio
    ];
    const frames = window.pagodaLoad ?? { total: 0, completed: 0 };
    const total = tasks.length + frames.total;
    let completed = 0;
    function updateProgress() {
      pageFraction = (completed + frames.completed) / total;
      updateIndicator();
    }
    window.addEventListener('pagodaprogress', updateProgress);
    updateProgress();
    await Promise.allSettled(tasks.map(task => Promise.resolve(task).finally(() => {
      completed++;
      updateProgress();
    })));
    window.removeEventListener('pagodaprogress', updateProgress);
    const canAnimate = await artwork;
    showProgress(100);
    ready = true;
    if ((!canAnimate || motion.matches) && loader.open) close();
  }, { once: true });
})();
