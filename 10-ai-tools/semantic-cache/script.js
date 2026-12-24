const $ = (id) => document.getElementById(id);
const percent = (n, d = 0) => `${(n * 100).toFixed(d)}%`;
const STARTERS = ['How do I cancel my subscription?', 'I want to change the email on my account', 'How long does shipping take?', 'Do you ship to Canada?', 'How do I enable dark mode?', 'How do I reset my password?', 'How do I export my data?', 'What is the return window for 30 day trials?'];
for (const text of STARTERS) $('question').add(new Option(text, DEMO.questions.indexOf(text)));

function drawNear() {
  const asked = Number($('question').value), cut = $('cut').value / 100;
  $('cut-out').textContent = cut.toFixed(2);
  let wrong = 0, right = 0;
  $('near').innerHTML = DEMO.near[asked].map(([score, other, conflict]) => {
    const same = DEMO.owner[asked] === DEMO.owner[other], reused = score >= cut;
    if (reused) { if (same) right++; else wrong++; }
    const result = reused ? (same ? '<b class="good">✓ Reused, and right</b>' : '<b class="bad">✗ Reused, but wrong</b>') : same ? 'Not reused, though it could be' : 'Not reused, correctly';
    return `<li><span>${DEMO.questions[other]}</span><span>${score.toFixed(2)}</span><span class="track"><i style="width:${Math.max(0, score) * 100}%"></i><b style="left:${cut * 100}%"></b></span><span class="why">${result}${conflict && !same ? `. This cache would block it: ${conflict}.` : ''}</span></li>`;
  }).join('');
  const run = DEMO.fixed.find((r) => Math.abs(r.threshold - cut) < 0.001);
  $('score').innerHTML = `Of these five, it would reuse ${right + wrong}${wrong ? `, and <b class="bad">${wrong} would be wrong</b>` : ''}. Over ${DEMO.requests.toLocaleString()} questions, ${cut.toFixed(2)} answers ${percent(run.hit_rate)} from the cache and gets ${percent(run.wrong, 1)} wrong.`;
  drawChart(cut);
}

function drawChart(cut) {
  const W = Math.max(320, $('chart').clientWidth), H = 330, left = 48, right = 20, top = 16, bottom = 46;
  const x = (v) => left + (v - 0.3) / 0.7 * (W - left - right), y = (v) => top + (1 - v / 0.29) * (H - top - bottom);
  const line = DEMO.fixed.map((r) => `${x(r.hit_rate)} ${y(r.wrong)}`).join('L');
  $('chart').innerHTML = `<svg width="${W}" height="${H}" role="img" aria-label="Chart of share answered from cache against wrong answers. The numbers are in the table below.">
    ${[0, 0.05, 0.1, 0.15, 0.2].map((v) => `<path d="M${left} ${y(v)}H${W - right}" stroke="var(--line)"/><text x="${left - 8}" y="${y(v) + 5}" text-anchor="end">${percent(v)}</text>`).join('')}
    ${[0.4, 0.6, 0.8, 1].map((v) => `<text x="${x(v)}" y="${H - 24}" text-anchor="middle">${percent(v)}</text>`).join('')}
    <text x="${left}" y="${H - 4}">Answered from cache</text>
    <path d="M${line}" fill="none" stroke="#8b93a1" stroke-width="2"/>
    ${DEMO.fixed.map((r) => { const on = Math.abs(r.threshold - cut) < 0.001; return `<circle cx="${x(r.hit_rate)}" cy="${y(r.wrong)}" r="${on ? 9 : 5}" fill="${on ? 'var(--ink)' : '#8b93a1'}" stroke="var(--bg)" stroke-width="2"><title>Cut-off ${r.threshold}: ${percent(r.hit_rate)} reused, ${percent(r.wrong, 1)} wrong</title></circle>`; }).join('')}
    ${DEMO.verified.map((r) => `<circle cx="${x(r.hit_rate)}" cy="${y(r.wrong)}" r="7" fill="var(--tone)" stroke="var(--bg)" stroke-width="2"><title>This cache, ${percent(r.max_error)} limit: ${percent(r.hit_rate)} reused, ${percent(r.wrong, 1)} wrong</title></circle>`).join('')}
    <circle cx="${left + 12}" cy="${top + 8}" r="6" fill="#8b93a1"/><text class="strong" x="${left + 26}" y="${top + 13}">One fixed cut-off</text>
    <circle cx="${left + 12}" cy="${top + 32}" r="6" fill="var(--tone)"/><text class="strong" x="${left + 26}" y="${top + 37}">This cache, three limits</text></svg>`;
}

$('table').innerHTML = `<tr><th>Method</th><th>From cache</th><th>Wrong</th></tr>${DEMO.fixed.map((r) => `<tr><td>Cut-off ${r.threshold.toFixed(2)}</td><td>${percent(r.hit_rate, 1)}</td><td>${percent(r.wrong, 2)}</td></tr>`).join('')}${DEMO.verified.map((r) => `<tr><td><b>This cache, ${percent(r.max_error)} limit</b></td><td>${percent(r.hit_rate, 1)}</td><td>${percent(r.wrong, 2)}</td></tr>`).join('')}`;

function drawTrust() {
  const [n, chance] = DEMO.learning.find(([k]) => k === Number($('seen').value));
  $('seen-out').textContent = n;
  $('trust').innerHTML = `It asks the model anyway <b>${percent(chance)}</b> of the time, and reuses the answer the other ${percent(1 - chance)}. (For questions 0.80 alike, with a 2% error limit.)`;
}
$('question').addEventListener('change', drawNear);
$('cut').addEventListener('input', drawNear);
$('seen').addEventListener('input', drawTrust);
addEventListener('resize', drawNear);
drawNear(); drawTrust();
