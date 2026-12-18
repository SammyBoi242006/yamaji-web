const quiz = document.querySelector('dialog');
const cards = [
  ['山', 'やま', 'Mountain', 'River', 'Tree'],
  ['川', 'かわ', 'River', 'Moon', 'Mountain'],
  ['木', 'き', 'Tree', 'River', 'Sun']
];
const question = document.querySelector('#question');
const answers = document.querySelector('#answers');
const feedback = quiz.querySelector('[role=status]');
const next = document.querySelector('#next');
let index;
let score;

function showCard() {
  const [symbol, reading, meaning, ...others] = cards[index];
  document.querySelector('#step').textContent = 'N5 Kanji · ' + (index + 1) + ' / ' + cards.length;
  question.textContent = 'What does this kanji mean?';
  question.focus();
  document.querySelector('#character').textContent = symbol;
  feedback.textContent = '';
  answers.replaceChildren();
  next.hidden = true;
  next.textContent = index === cards.length - 1 ? 'See results' : 'Next';
  others.splice((index + 1) % 3, 0, meaning);
  for (const word of others) {
    const option = document.createElement('button');
    option.textContent = word;
    answers.append(option);
    option.onclick = () => {
      const correct = word === meaning;
      if (correct) score++;
      for (const item of answers.children) {
        item.disabled = true;
        if (item.textContent === meaning) item.className = 'correct';
      }
      if (!correct) option.className = 'miss';
      feedback.textContent = (correct ? 'Correct! ' : 'Review this one. ') + symbol + ' (' + reading + ') means “' + meaning.toLowerCase() + '”.';
      next.hidden = false;
      next.focus();
    };
  }
}

function start() {
  index = score = 0;
  quiz.showModal();
  showCard();
}

document.querySelector('#try').onclick = start;
document.querySelector('#sample').onclick = start;
document.querySelector('#practice').onclick = start;
document.querySelector('#footer-lesson').onclick = start;

next.onclick = () => {
  index++;
  if (index < cards.length) return showCard();
  if (index > cards.length) return quiz.close();
  question.textContent = score + ' of ' + cards.length + ' correct';
  question.focus();
  document.querySelector('#step').textContent = 'Lesson complete';
  document.querySelector('#character').textContent = '';
  answers.replaceChildren();
  feedback.textContent = cards.map(([symbol, reading, meaning]) => symbol + '   ' + reading + '   ' + meaning).join('\n');
  next.textContent = 'Done';
};

const choices = document.querySelectorAll('#choices button');
choices.forEach((choice, position) => {
  choice.onclick = () => {
    const [symbol, reading, meaning] = cards[position];
    document.querySelector('#glyph').textContent = symbol;
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
      document.querySelector('#glyph').animate([
        { opacity: 0, transform: 'translateY(8px)' },
        { opacity: 1, transform: 'none' }
      ], { duration: 280, easing: 'ease-out' });
    }
    document.querySelector('#reading').textContent = reading + ' · ' + meaning;
    for (const item of choices) item.setAttribute('aria-pressed', item === choice);
  };
});
