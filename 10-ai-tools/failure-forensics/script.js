const $ = (id) => document.getElementById(id);
const safe = (text) => String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;');
const plain = (value) => (typeof value === 'string' ? value : JSON.stringify(value));
const LABELS = { read_request: 'Read the request', find_policy: 'Search the policy', get_order: 'Look up the order', decide: 'Decide', write_reply: 'Write the reply' };
const label = (id) => { const [name, n] = id.split('#'); return LABELS[name] + (n > 1 ? `, try ${n}` : ''); };
const score = { right: 0, total: 0 }, done = new Set();
let current;

DEMO.cases.forEach((c, i) => $('case').add(new Option(`Case ${i + 1}`, i)));

function open(index) {
  current = DEMO.cases[index];
  const { trace } = current;
  $('asked').textContent = trace.request;
  $('said').textContent = trace.output ?? 'Nothing. It crashed.';
  $('finding').innerHTML = '';
  $('steps').replaceChildren(...trace.steps.map((step) => {
    const li = document.createElement('li');
    li.dataset.step = step.id;
    li.innerHTML = `<button>${label(step.id)}</button><dl><dt>Was given</dt><dd class="mono">${safe(Object.values(step.input).map(plain).join(' + '))}</dd><dt>${step.error ? 'Crashed with' : 'Produced'}</dt><dd class="mono">${safe(step.error ?? plain(step.output))}${step.tries > 1 ? ` (after ${step.tries} tries)` : ''}</dd></dl>`;
    li.querySelector('button').addEventListener('click', () => accuse(step.id));
    return li;
  }));
}

function accuse(id) {
  const { verdict, fixed, about } = current, { cause } = verdict;
  if (!done.has(current)) {
    done.add(current);
    score.total++;
    if (id === cause.step) score.right++;
  }
  for (const li of $('steps').children) {
    const step = li.dataset.step, isCause = step === cause.step, onPath = verdict.spoiled.includes(step);
    li.className = isCause ? 'cause' : onPath ? 'path' : '';
    li.querySelector('button').innerHTML = `${label(step)}<span>${isCause ? 'The cause' : onPath ? 'Spoiled by it' : verdict.harmless.some((f) => f.step === step) ? 'Failed, but did no harm' : 'Fine'}</span>`;
  }
  $('finding').innerHTML = `<strong>${id === cause.step ? 'You got it.' : `It was “${label(cause.step)}”.`} ${cause.kind[0].toUpperCase()}${cause.kind.slice(1)}.</strong><p>${about}</p><p>Evidence: ${safe(cause.evidence)}</p><p>To prevent it: ${verdict.try_this}</p><button id="replay">Replay with that step corrected</button><p id="replayed"></p>`;
  $('replay').addEventListener('click', () => { $('replayed').innerHTML = `The assistant now says: <b>“${safe(fixed)}”</b>`; });
  $('tally').textContent = `You’ve solved ${score.right} of ${score.total}. ${score.total < DEMO.cases.length ? 'Pick another case above.' : 'That’s every case.'}`;
}
$('case').addEventListener('change', () => open($('case').value));
open(0);
