import { answer, MathError } from '../engine/router.js';

const chat = document.getElementById('chat');
const form = document.getElementById('ask');
const input = document.getElementById('input');
const practice = document.getElementById('practice');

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

const HOW = { arithmetic: 'using BEDMAS', equation: 'by doing the same thing to both sides', percent: 'step by step' };

// Anonymous practice tally, saved only when Mathbuddy runs on its own server.
// No names or problem text are sent, just the kind of problem.
function recordProgress(kind) {
  if (location.hostname.endsWith('github.io') || location.protocol === 'file:') return;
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
  // Practice mode: student predicts each step before revealing it
  const el = bubble('bot', `${intro}<div class="steps"></div>`);
  const list = el.querySelector('.steps');
  let i = 0;
  const btn = document.createElement('button');
  btn.className = 'next';
  const label = () => (btn.textContent = `Think about step ${i + 1}, then tap to check`);
  label();
  btn.onclick = () => {
    list.insertAdjacentHTML('beforeend', stepHtml(r.steps[i], i));
    i += 1;
    if (i === r.steps.length) {
      btn.remove();
      list.insertAdjacentHTML('beforeend', answerHtml(r));
      // Finishing every step in practice mode earns a small celebration.
      window.SC?.confetti(list.lastElementChild);
    } else label();
    el.scrollIntoView({ behavior: 'smooth', block: 'end' });
  };
  el.appendChild(btn);
}

async function askAi(question) {
  const thinking = bubble('bot', '…');
  try {
    const res = await fetch('/api/ask', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ question }),
    });
    const data = await res.json();
    // AI answers are labelled as AI (EU AI Act Article 50; also just honest).
    // Step-by-step solutions above come from the tested solver, not from AI.
    const label = data.reply ? '<div class="ai-tag">AI hint · can make mistakes, so check it against the steps</div>' : '';
    thinking.innerHTML = label + esc(data.reply || data.error || 'Sorry, I could not answer that.').replace(/\n/g, '<br>');
  } catch {
    thinking.innerHTML = "I can solve arithmetic like <code>12 ÷ (2 + 4)</code>, equations like <code>2x + 3 = 11</code> and percentages like <code>15% of 80</code>. For word problems, AI help needs the Mathbuddy server.";
  }
}

function handle(text) {
  if (!text.trim()) return;
  bubble('user', esc(text));
  try {
    const r = answer(text);
    if (!r) return askAi(text);
    showSolution(r);
  } catch (e) {
    if (e instanceof MathError) bubble('bot', `<span class="error">Hmm — ${esc(e.message)}</span>`);
    else throw e;
  }
}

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

bubble('bot', "Hi! I'm Mathbuddy 👋 Send me arithmetic, an equation like 2x + 3 = 11, or a percentage like 15% of 80, and I'll show every step. Turn on <b>Practice mode</b> to try each step yourself first.");
