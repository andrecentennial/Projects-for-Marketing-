import { answer, MathError } from '../engine/router.js';
import { checkAnswer } from '../engine/check.js';
import { needsSupport, SUPPORT } from '../engine/safety.js';
import { TOPICS, LEVELS, makeSet, recordSet, setMessage } from '../engine/practice.js';

const chat = document.getElementById('chat');
const form = document.getElementById('ask');
const input = document.getElementById('input');
const practice = document.getElementById('practice');
// Try it first is on unless the student switched it off before.
try { practice.checked = localStorage.getItem('mb-try-first') !== 'off'; } catch { practice.checked = true; }
practice.addEventListener('change', () => { try { localStorage.setItem('mb-try-first', practice.checked ? 'on' : 'off'); } catch {} });

const ENCOURAGE = ['Nice one!', 'You got this 💪', 'Great question!', "Let's break it down."];
const pick = (a) => a[Math.floor(Math.random() * a.length)];

function bubble(who, html) {
  const el = document.createElement('div');
  el.className = `msg ${who}`;
  el.innerHTML = html;
  chat.appendChild(el);
  el.scrollIntoView({ behavior: 'smooth', block: 'end' });
  return el;
}

const esc = (s) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

function stepHtml(step, i) {
  const body = step.work != null
    ? `<div class="calc"><b>${esc(step.work)}</b></div>` // equations and percentages
    : `<div class="calc">${esc(step.before)} = <b>${esc(step.after)}</b></div>
    <div class="calc">→ ${esc(step.expression)}</div>`;
  return `<div class="step"><div class="rule">Step ${i + 1}: ${esc(step.rule)}</div>${body}</div>`;
}

const HOW = { arithmetic: 'using BEDMAS', equation: 'by doing the same thing to both sides', percent: 'step by step', quadratic: 'step by step' };

// Anonymous practice tally, saved only when Quotie runs on its own server.
// No names or problem text are sent, just the kind of problem.
// Only when the server says saving is switched on (it isn't without a database), so the
// page never sends requests that are bound to fail.
let saving = null;
function savingOn() {
  if (location.hostname.endsWith('github.io') || location.protocol === 'file:') return Promise.resolve(false);
  saving ||= fetch('/api/health').then((r) => r.json()).then((h) => h.progress === true).catch(() => false);
  return saving;
}
async function recordProgress(kind) {
  if (!(await savingOn())) return;
  let id = null;
  try { id = localStorage.getItem('mb-device') || crypto.randomUUID(); localStorage.setItem('mb-device', id); } catch { return; }
  fetch('/api/progress', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ deviceId: id, kind }) }).catch(() => {});
}

function answerHtml(r) {
  return `<div class="answer">Answer: ${esc(r.answer.replace('-', '−'))}${r.decimal ? ` ≈ ${esc(r.decimal)}` : ''}</div>${r.note ? `<div class="rule">${esc(r.note)}</div>` : ''}`;
}

function showSolution(r) {
  const intro = `${pick(ENCOURAGE)} Let's solve <b>${esc(r.problem)}</b> ${HOW[r.kind] || ''}:`;
  recordProgress(r.kind);
  if (!practice.checked) {
    bubble('bot', intro + r.steps.map(stepHtml).join('') + answerHtml(r));
    return;
  }
  tryItFirst(r);
}

// Try it first: the student answers before seeing any working. Hints come as a ladder
// (first what to do, then the working for that step), and the full solution is one tap
// away only after a real attempt, so Quotie teaches instead of handing out answers.
function tryItFirst(r, { onDone, label } = {}) {
  const el = bubble('bot', `${label ? `<div class="rule">${esc(label)}</div>` : ''}Your turn: what's <b>${esc(r.problem)}</b>? Have a go first.
    <form class="try"><input aria-label="Your answer to ${esc(r.problem)}" autocomplete="off" inputmode="text" placeholder="Your answer">
    <button>Check</button></form>
    <div class="try-feedback" aria-live="polite"></div><div class="steps"></div>
    <div class="try-actions"><button type="button" class="ghost hint">Hint</button><button type="button" class="ghost show" hidden>Show me the full working</button></div>`);
  const form = el.querySelector('.try'), box = form.querySelector('input'), feedback = el.querySelector('.try-feedback');
  const list = el.querySelector('.steps'), hintBtn = el.querySelector('.hint'), showBtn = el.querySelector('.show');
  let rung = 0, attempts = 0, done = false; // rung 2k = rule of step k shown, 2k+1 = its working shown

  const finish = (celebrate, correct = false) => {
    done = true;
    list.innerHTML = r.steps.map(stepHtml).join('') + answerHtml(r);
    form.querySelector('button').disabled = box.disabled = true;
    hintBtn.hidden = showBtn.hidden = true;
    if (celebrate) window.SC?.confetti(list.lastElementChild);
    el.scrollIntoView({ behavior: 'smooth', block: 'end' });
    onDone?.(correct);
  };

  hintBtn.onclick = () => {
    const k = Math.floor(rung / 2);
    if (rung % 2 === 0) list.insertAdjacentHTML('beforeend', `<div class="step"><div class="rule">Hint ${k + 1}: ${esc(r.steps[k].rule)}</div></div>`);
    else list.lastElementChild.outerHTML = stepHtml(r.steps[k], k);
    rung += 1;
    showBtn.hidden = false;
    if (rung >= r.steps.length * 2) { hintBtn.hidden = true; feedback.textContent = 'That was the last hint. What do you get?'; }
    else hintBtn.textContent = rung % 2 ? 'Show this step' : 'Next hint';
    box.focus();
  };
  showBtn.onclick = () => finish(false);

  form.onsubmit = (e) => {
    e.preventDefault();
    if (done) return;
    const verdict = checkAnswer(box.value, r);
    if (verdict === 'unreadable') { feedback.innerHTML = 'Type just your answer, like <code>4</code>, <code>1/2</code> or <code>x = 3</code>.'; return; }
    attempts += 1;
    if (verdict === 'right') {
      feedback.innerHTML = `<span class="ok">✓ ${pick(['That’s it!', 'Spot on!', 'Correct, nice work!'])}</span> Here's the full working to check your method:`;
      recordProgress(`${r.kind}-solo`);
      finish(rung === 0, true); // confetti only when solved without hints
    } else if (verdict === 'partial') {
      feedback.innerHTML = 'Yes, that’s one of the two answers! What’s the other? Type both, like <code>2 or 5</code>.';
      showBtn.hidden = false;
    } else if (verdict === 'close') {
      feedback.innerHTML = 'Very close! That’s a rounded decimal. Can you give the exact answer (a fraction works)?';
      showBtn.hidden = false;
    } else {
      feedback.innerHTML = attempts === 1 ? 'Not yet. Check your working, or take a hint.' : 'Still not it. A hint might help, or see the full working.';
      showBtn.hidden = false;
      box.select();
    }
  };
  box.focus();
}

async function askAi(question) {
  const thinking = bubble('bot', '…');
  try {
    const res = await fetch('/api/ask', {
      signal: AbortSignal.timeout ? AbortSignal.timeout(20000) : undefined,
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ question }),
    });
    const data = await res.json();
    if (data.support) { thinking.remove(); return showSupport(); }
    // AI answers are labelled as AI (EU AI Act Article 50; also just honest).
    // Step-by-step solutions above come from the tested solver, not from AI.
    const label = data.reply ? '<div class="ai-tag">AI hint · can make mistakes, so check it against the steps</div>' : '';
    thinking.innerHTML = label + esc(data.reply || data.error || 'Sorry, I could not answer that.').replace(/\n/g, '<br>');
  } catch {
    thinking.innerHTML = "I can solve arithmetic like <code>12 ÷ (2 + 4)</code>, equations like <code>2x + 3 = 11</code> or <code>x² + 5x + 6 = 0</code> and percentages like <code>15% of 80</code>. For word problems, AI help needs the Quotie server.";
  }
}

// A student who may be at risk gets people to talk to, straight away: no math, no AI.
function showSupport() {
  const lines = SUPPORT.lines.map((l) => {
    const call = `<a href="tel:${l.tel}">Call</a>`;
    const text = l.sms ? ` · <a href="sms:${l.sms}">Text</a>` : '';
    return `<li><b>${esc(l.place)}:</b> ${esc(l.text)}<br>${call}${text}</li>`;
  }).join('');
  const b = bubble('bot', `<div class="support" role="alert"><p>${esc(SUPPORT.intro)}</p><ul>${lines}</ul><p>${esc(SUPPORT.outro)}</p></div>`);
  b.querySelector('a')?.focus();
}

function handle(text) {
  if (!text.trim()) return;
  bubble('user', esc(text));
  if (needsSupport(text)) return showSupport();
  try {
    const r = answer(text);
    if (!r) return askAi(text);
    showSolution(r);
  } catch (e) {
    if (e instanceof MathError) bubble('bot', `<span class="error">Hmm — ${esc(e.message)}</span>`);
    else bubble('bot', '<span class="error">Sorry, something went wrong with that one. Try writing it a different way.</span>');
  }
}

// Practice sets: five questions on one topic, one at a time, answered before any working.
// The score and day streak stay on this device only.
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
let practiceState = null;
try { practiceState = JSON.parse(localStorage.getItem('quotie-practice') || 'null'); } catch {}
function startSet(topic, level) {
  const set = makeSet(topic, level);
  let right = 0;
  bubble('bot', `<b>Practice: ${esc(TOPICS[topic])}</b> · ${esc(LEVELS[level])}. Five questions; answer each before you see the working.`);
  const ask = (i) => {
    if (i === set.questions.length) {
      practiceState = recordSet(practiceState, { right, total: set.questions.length, today: today() });
      try { localStorage.setItem('quotie-practice', JSON.stringify(practiceState)); } catch {}
      const streak = practiceState.streak > 1 ? ` 🔥 ${practiceState.streak}-day streak.` : '';
      const end = bubble('bot', `<b>${esc(setMessage(right, set.questions.length))}</b>${streak}`);
      if (right === set.questions.length) window.SC?.confetti(end);
      recordProgress(`practice-${topic}-${level}`);
      return;
    }
    const q = set.questions[i];
    tryItFirst({ ...q.solution, problem: q.solution.problem || q.question }, {
      label: `Question ${i + 1} of ${set.questions.length}`,
      onDone: (correct) => { if (correct) right += 1; setTimeout(() => ask(i + 1), 700); },
    });
  };
  ask(0);
}
document.querySelectorAll('[data-topic]').forEach((b) => b.addEventListener('click', () => startSet(b.dataset.topic, Number(document.getElementById('level').value) || 1)));

document.getElementById('talk')?.addEventListener('click', showSupport);

form.addEventListener('submit', (e) => {
  e.preventDefault();
  handle(input.value);
  input.value = '';
  input.focus();
});
document.querySelectorAll('[data-q]').forEach((b) => b.addEventListener('click', () => handle(b.dataset.q)));
document.querySelectorAll('[data-k]').forEach((b) =>
  b.addEventListener('click', () => {
    input.setRangeText(b.dataset.k, input.selectionStart, input.selectionEnd, 'end');
    input.focus();
  }),
);

bubble('bot', "Hi! I'm Quotie 👋 Send me arithmetic, an equation like 2x + 3 = 11 or x² + 5x + 6 = 0, or a percentage like 15% of 80, and I'll show every step. With <b>Try it first</b> on, you answer before I show the working, and hints come one at a time.");
