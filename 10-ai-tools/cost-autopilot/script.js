const $ = (id) => document.getElementById(id);
const percent = (n, d = 0) => `${(n * 100).toFixed(d)}%`;
const money = (n) => `$${n.toFixed(2)}`;
const TARGETS = [80, 85, 90, 95, 97, 99];
const NAMES = { 'sort-ticket': 'Sort a support ticket', 'extract-invoice': 'Pull details from an invoice', 'summarise-call': 'Summarise a call', 'write-sql': 'Write a database query' };
const opus = DEMO.plans['Always Opus'];

function draw() {
  const target = TARGETS[$('target').value], run = DEMO.targets[target];
  $('target-out').textContent = `${target}%`;
  $('target').setAttribute('aria-valuetext', `${target}%`);
  const saved = `${percent(1 - run.cost / opus.cost)} saved`;
  if (window.SC) SC.tick($('saved'), saved, 450); else $('saved').textContent = saved; // the number rolls to its new value
  $('detail').textContent = `${money(run.cost)} instead of ${money(opus.cost)} for 10,000 simulated requests, with ${percent(run.good, 1)} good answers (${percent(opus.good, 1)} on Opus alone).`;
  $('mix').innerHTML = Object.entries(run.mix).map(([task, counts]) => {
    const total = Object.values(counts).reduce((a, b) => a + b), [h, s, o] = Object.values(counts).map((n) => n / total);
    const say = `${percent(h)} Haiku, ${percent(s)} Sonnet, ${percent(o)} Opus`;
    return `<div><b>${NAMES[task]}</b><br>${say}<div class="bar" role="img" aria-label="${say}">${[['h', h], ['s', s], ['o', o]].filter(([, v]) => v > 0.002).map(([c, v]) => `<i class="${c}" style="flex:${v}"></i>`).join('')}</div></div>`;
  }).join('');
  chart(run);
}

function chart(run) {
  const W = Math.max(320, $('chart').clientWidth), H = 320, left = 46, right = 132, top = 14, bottom = 34;
  const x = (i) => left + (i / 50) * (W - left - right), y = (v) => top + (1 - v / 140) * (H - top - bottom);
  const lines = [['Always Opus', opus, '#8b93a1'], ['Always Sonnet', DEMO.plans['Always Sonnet'], '#a3a9b5'], ['Always Haiku', DEMO.plans['Always Haiku'], '#a3a9b5'], ['Autopilot', run, 'var(--tone)']];
  const ends = lines.map(([name, r]) => ({ name, y: y(r.line.at(-1)) })).sort((a, b) => a.y - b.y);
  ends.forEach((e, i) => { if (i && e.y - ends[i - 1].y < 20) e.y = ends[i - 1].y + 20; }); // keep labels apart
  $('chart').innerHTML = `<svg width="${W}" height="${H}" role="img" aria-label="Line chart of total cost over 10,000 requests. Final costs are in the table below.">
    ${[0, 40, 80, 120].map((v) => `<path d="M${left} ${y(v)}H${W - right}" stroke="var(--line)"/><text x="${left - 8}" y="${y(v) + 5}" text-anchor="end">$${v}</text>`).join('')}
    ${[0, 5000, 10000].map((v) => `<text x="${x(v / 200)}" y="${H - 8}" text-anchor="${v ? 'middle' : 'start'}">${v.toLocaleString()}</text>`).join('')}
    ${lines.map(([name, r, colour]) => `<path d="M${[0, ...r.line].map((v, i) => `${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join('L')}" fill="none" stroke="${colour}" stroke-width="${name === 'Autopilot' ? 4 : 2}" stroke-linejoin="round"/>`).join('')}
    ${ends.map((e) => `<text class="${e.name === 'Autopilot' ? 'strong' : ''}" x="${W - right + 8}" y="${e.y + 5}">${e.name}</text>`).join('')}</svg>`;
  $('table').innerHTML = `<tr><th>Plan</th><th>Cost</th><th>Good answers</th></tr>${lines.map(([name, r]) => `<tr><td>${name === 'Autopilot' ? `<b>${name}</b>` : name}</td><td>${money(r.cost)}</td><td>${percent(r.good, 1)}</td></tr>`).join('')}`;
}
$('honest').innerHTML = `The prices are real, from <a href="${DEMO.source}">Anthropic’s price list</a> on ${DEMO.checked}. How often each model gets each task right is invented for this simulation and says nothing about the real models. Your own checks on your own requests are what decide.`;
$('target').addEventListener('input', draw);
addEventListener('resize', draw);
draw();
