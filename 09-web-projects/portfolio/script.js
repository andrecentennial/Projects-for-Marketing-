// To add a project, add a stop here. The map, filters and card all come from this list.
const SITE = 'https://andrecentennial.github.io/Projects-for-Marketing-/';
const LINES = [
  { name: 'Getting around', colour: '#0b57d0', stops: [
    { name: 'NorthRoute Sudbury', about: 'Buy and show a transit pass in two taps, with Face ID and a card you enter once. Payments run in demo mode.', skills: ['React Native', 'JavaScript', 'Node', 'MongoDB'], url: '01-sudbury-bus-pass/website/' },
  ] },
  { name: 'Energy', colour: '#ffb800', on: '#10182f', stops: [
    { name: 'Drecoszns', about: 'Works out solar panels, cost, payback, battery backup and tilt for homes in Jamaica and Canada.', skills: ['React Native', 'JavaScript', 'Expo'], url: '02-drecoszns-solar/website/' },
  ] },
  { name: 'Running a gym', colour: '#0a7a4b', stops: [
    { name: 'BreakBoard', about: 'Places every staff break from a schedule export so no area is left uncovered.', skills: ['Python', 'JavaScript'], url: '03-gym-scheduler/web/' },
    { name: 'CourtCommand', about: 'One-tap gym setup that moves dividers, nets and curtains one at a time, safely. This is the simulator.', skills: ['Python', 'JavaScript'], url: '04-gym-automation/website/' },
  ] },
  { name: 'Play', colour: '#c2255c', stops: [
    { name: 'Bandit Breaker', about: 'An anime-style Roblox RPG where combat rewards skill instead of fast clicking.', skills: ['Luau', 'Rojo'], url: '05-roblox-games/website/' },
  ] },
  { name: 'Running AI', colour: '#0f7c8a', stops: [
    { name: 'AI tools', about: 'Five Python tools for AI in production: a semantic cache, a cost autopilot, a regression detector, failure forensics and self-healing docs.', skills: ['Python', 'JavaScript'], url: '10-ai-tools/' },
  ] },
  { name: 'School and sharing', colour: '#6b3fd4', stops: [
    { name: 'Quotie', about: 'Step-by-step help for high-school math: arithmetic, equations and percentages.', skills: ['JavaScript', 'Node'], url: '06-math-tutor-chatbot/website/' },
    { name: 'Creator Toolkit', about: 'Installable web apps for planning posts and tracking which ones work.', skills: ['JavaScript'], url: '08-creator-toolkit/' },
    { name: 'Web projects', about: 'Fifteen small sites and games in plain HTML, CSS and JavaScript, from a survey to a chess game.', skills: ['JavaScript', 'HTML', 'CSS'], url: '09-web-projects/' },
  ] },
];

const map = document.getElementById('map');
const card = document.getElementById('card');
const buttons = [];

for (const line of LINES) {
  const section = document.createElement('section');
  section.className = 'line';
  section.style.setProperty('--line', line.colour);
  if (line.on) section.style.setProperty('--on', line.on);
  section.innerHTML = `<h2>${line.name}</h2><ol></ol>`;
  for (const stop of line.stops) {
    const li = document.createElement('li');
    const button = document.createElement('button');
    button.className = 'stop';
    button.textContent = stop.name;
    button.addEventListener('click', () => { open(stop, line, button); bringCardIntoView(); });
    buttons.push({ button, stop, line });
    li.append(button);
    section.querySelector('ol').append(li);
  }
  map.append(section);
}

function open(stop, line, button) {
  buttons.forEach((b) => b.button.removeAttribute('aria-current'));
  button.setAttribute('aria-current', 'true');
  card.style.setProperty('--line', line.colour);
  card.innerHTML = `<h2>${stop.name}</h2><p>${stop.about}</p><ul aria-label="Built with">${stop.skills.map((s) => `<li>${s}</li>`).join('')}</ul><a class="btn" href="${SITE}${stop.url}">Visit ${stop.name}</a>`;
}

// On a phone the card sits below the map, so take people to it.
function bringCardIntoView() {
  if (card.getBoundingClientRect().top > innerHeight * 0.7) card.scrollIntoView({ block: 'center' });
}

document.querySelector('.filters').addEventListener('click', (e) => {
  const { skill } = e.target.dataset;
  if (skill === undefined) return;
  document.querySelectorAll('[data-skill]').forEach((b) => b.setAttribute('aria-pressed', String(b === e.target)));
  buttons.forEach((b) => b.button.classList.toggle('off', Boolean(skill) && !b.stop.skills.includes(skill)));
  const first = buttons.find((b) => !skill || b.stop.skills.includes(skill));
  open(first.stop, first.line, first.button);
});

open(buttons[0].stop, buttons[0].line, buttons[0].button);
