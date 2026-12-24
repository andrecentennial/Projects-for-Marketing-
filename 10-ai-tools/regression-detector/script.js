const $ = (id) => document.getElementById(id);
const percent = (n, d = 0) => `${(n * 100).toFixed(d)}%`;
const signed = (n) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${percent(Math.abs(n), 1)}`;
const safe = (text) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const TITLES = { pass: 'Good to ship', warn: 'Look before you ship', fail: 'Don’t ship this' };

function show(name) {
  const run = DEMO[name], { overall } = run;
  document.querySelectorAll('[data-run]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.run === name)));
  $('verdict').className = run.verdict;
  $('verdict').innerHTML = `<strong>${TITLES[run.verdict]}</strong><p>Overall: ${percent(overall.before, 1)} before, ${percent(overall.after, 1)} after.</p><ul>${run.reasons.map((r) => `<li>${safe(r)}</li>`).join('')}</ul>`;
  $('grid-title').textContent = `${overall.cases} questions: ${overall.broke} broke, ${overall.fixed} got fixed`;
  $('grid').replaceChildren(...run.grid.map(([id, state]) => {
    const square = document.createElement(state === 'broke' ? 'button' : 'span');
    square.className = state;
    square.textContent = { broke: '×', fixed: '+', same: '' }[state];
    if (state === 'broke') {
      square.setAttribute('aria-label', `${id} broke`);
      square.addEventListener('click', () => answer(run, id, square));
    }
    return square;
  }));
  $('answer').innerHTML = '';
  const first = run.broken[0];
  if (first) answer(run, first.id, $('grid').querySelector(`[aria-label="${first.id} broke"]`));
  $('range').textContent = `The real change is probably between ${signed(run.low)} and ${signed(run.high)}. With this many questions, a drop smaller than about ${percent(run.visible)} could go unnoticed.`;
  $('groups').innerHTML = `<tr><th>Group</th><th>Cases</th><th>Before</th><th>After</th><th>p-value</th></tr>${run.groups.map((g) => `<tr><td>${g.name}</td><td>${g.cases}</td><td>${percent(g.before)}</td><td>${percent(g.after)}</td><td>${g.verdict === 'fail' ? `<b class="bad">${g.p < 0.001 ? 'under 0.1%' : percent(g.p, 1)}, a real drop</b>` : percent(g.p)}</td></tr>`).join('')}`;
}
function answer(run, id, square) {
  $('grid').querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b === square)));
  const [before, after] = run.examples[id], { critical, failed } = run.broken.find((b) => b.id === id);
  $('answer').innerHTML = `<p><b>${id}</b>${critical ? ' <b class="bad">must always pass</b>' : ''}, failed the “${failed.join(', ')}” check</p><div class="two"><div><b>Before</b><br>${safe(before)}</div><div><b>After</b><br>${safe(after)}</div></div>`;
}
document.querySelector('.picks').addEventListener('click', (e) => { if (e.target.dataset.run) show(e.target.dataset.run); });
show('after-upgrade');
