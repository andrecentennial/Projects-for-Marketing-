// The first answer in each list is the correct one. The order is shuffled on screen.
const QUESTIONS = [
  ['HTML', 'Which element holds the main content of a page?', ['<main>', '<section>', '<header>', '<content>'], '<main> marks the one main area, so screen readers can jump straight to it.'],
  ['HTML', 'What does the alt attribute on an image do?', ['Describes the image in words', 'Sets the image size', 'Adds a caption below it', 'Loads a backup image'], 'Screen readers read it aloud, and it shows if the image fails to load.'],
  ['HTML', 'How do you connect a label to an input?', ["Match the label's for to the input's id", 'Give both the same class', 'Put the label after the input', "Match the label's name to the input's type"], 'Once they are connected, tapping the label focuses the input.'],
  ['CSS', 'Which property adds space inside an element’s border?', ['padding', 'margin', 'gap', 'border-spacing'], 'Padding is inside the border. Margin is outside it.'],
  ['CSS', 'Which selector is the most specific?', ['#menu', '.menu', 'nav', '*'], 'An id outranks a class, a class outranks an element, and * counts for nothing.'],
  ['CSS', 'In a row flexbox, which property centres items left to right?', ['justify-content', 'align-items', 'text-align', 'vertical-align'], 'justify-content works along the row. align-items works across it.'],
  ['CSS', 'What is 2rem if the root font size is 16px?', ['32px', '18px', '8px', '2px'], 'rem multiplies the root font size, so 2 × 16 = 32.'],
  ['JavaScript', 'What does [1, 2, 3].map(n => n * 2) return?', ['[2, 4, 6]', '[1, 2, 3]', '12', '6'], 'map builds a new array by running the function on each item.'],
  ['JavaScript', "What is the value of '5' + 3?", ["'53'", '8', 'NaN', 'An error'], 'With a string on one side, + joins text instead of adding.'],
  ['JavaScript', 'Which keyword makes a variable you can’t reassign?', ['const', 'let', 'var', 'static'], 'const blocks reassignment, though the contents of an object can still change.'],
];
const SECONDS = 20;
const $ = (id) => document.getElementById(id);
const shuffle = (list) => {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
};

let deck, index, score, log, deadline, ticking;

const getBest = () => { try { return Number(localStorage.getItem('quiz-best')) || 0; } catch { return 0; } };
const setBest = (n) => { try { localStorage.setItem('quiz-best', n); } catch { /* storage is off */ } };
const showBest = () => { $('best').textContent = getBest() ? `Your best so far: ${getBest()} out of ${QUESTIONS.length}.` : ''; };

function open(id) { ['start', 'play', 'end'].forEach((s) => { $(s).hidden = s !== id; }); }

function begin() {
  deck = shuffle(QUESTIONS); index = 0; score = 0; log = [];
  open('play');
  ask();
}

function ask() {
  const [topic, question, answers] = deck[index];
  document.body.dataset.topic = topic;
  $('where').textContent = `${topic}, ${index + 1} of ${deck.length}`;
  $('score').textContent = `Score ${score}`;
  $('question').textContent = question;
  $('feedback').textContent = '';
  $('next').hidden = true;
  $('answers').replaceChildren(...shuffle(answers).map((text) => {
    const button = document.createElement('button');
    button.textContent = text; // textContent, so "<main>" shows as text
    button.dataset.answer = text;
    button.addEventListener('click', () => settle(text));
    return button;
  }));
  $('question').focus();
  deadline = performance.now() + SECONDS * 1000;
  cancelAnimationFrame(ticking);
  tick();
}

function tick() {
  const left = Math.max(0, deadline - performance.now());
  $('time').style.transform = `scaleX(${left / (SECONDS * 1000)})`;
  if (left === 0) settle(null);
  else ticking = requestAnimationFrame(tick);
}

function settle(choice) {
  cancelAnimationFrame(ticking);
  const [, question, [right], why] = deck[index];
  const correct = choice === right;
  if (correct) score++;
  log.push({ question, choice, right, correct });
  for (const button of $('answers').children) {
    button.disabled = true;
    const mark = button.dataset.answer === right ? 'right' : button.dataset.answer === choice ? 'wrong' : '';
    if (!mark) continue;
    button.classList.add(mark);
    const note = document.createElement('b');
    note.textContent = mark === 'right' ? '✓ Correct' : '✗ Your pick';
    button.append(note);
  }
  $('score').textContent = `Score ${score}`;
  $('feedback').textContent = `${correct ? 'Yes.' : choice === null ? 'Time’s up.' : 'Not this time.'} ${why}`;
  $('next').textContent = index === deck.length - 1 ? 'See my score' : 'Next question';
  $('next').hidden = false;
  $('next').focus();
}

function finish() {
  open('end');
  document.body.dataset.topic = 'JavaScript';
  const best = getBest();
  if (score > best) setBest(score);
  if (window.SC && (score === deck.length || (best && score > best))) SC.confetti();
  $('result').textContent = `${score} out of ${deck.length}`;
  $('remark').textContent = score === deck.length ? 'A perfect round.' : score > best ? 'That’s your new best.' : 'Read the ones you missed below, then go again.';
  $('review').replaceChildren(...log.map((entry) => {
    const li = document.createElement('li');
    const title = document.createElement('strong');
    title.textContent = entry.question;
    li.append(title, entry.correct ? `✓ ${entry.right}` : `✗ You said ${entry.choice ?? 'nothing'}. The answer is ${entry.right}`);
    return li;
  }));
  $('result').focus();
}

$('begin').addEventListener('click', begin);
$('again').addEventListener('click', begin);
$('next').addEventListener('click', () => { index++; if (index < deck.length) ask(); else finish(); });
showBest();
