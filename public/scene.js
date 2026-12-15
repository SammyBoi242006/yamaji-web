const landscape = document.querySelector('.landscape');
for (let i = 0; i < 36; i++) {
  const light = document.createElement('i');
  light.style.left = Math.random() * 100 + '%';
  light.style.bottom = Math.random() * 44 + '%';
  light.style.animationDelay = -Math.random() * 12 + 's';
  light.style.animationDuration = 6 + Math.random() * 7 + 's';
  landscape.append(light);
}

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
