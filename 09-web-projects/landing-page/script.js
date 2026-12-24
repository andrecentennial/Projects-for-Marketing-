const $ = (id) => document.getElementById(id);

// ---------- The box opens and hands you a code ----------
$('box').addEventListener('click', () => {
  const open = $('box').classList.toggle('open');
  if (open) {
    const code = String(Math.floor(1000 + Math.random() * 9000));
    $('code').textContent = [...code].join(' ');
    $('box-help').textContent = `Your code would be ${code}. Show it at the counter and the parcel is yours.`;
  } else {
    $('box-help').textContent = 'Tap the box to see how pickup works.';
  }
});

// ---------- Tabs, with arrow keys as people expect ----------
const tabs = [...document.querySelectorAll('[role=tab]')];
function select(tab) {
  for (const t of tabs) {
    const on = t === tab;
    t.setAttribute('aria-selected', String(on));
    t.tabIndex = on ? 0 : -1;
    $(t.getAttribute('aria-controls')).hidden = !on;
  }
}
tabs.forEach((tab, i) => {
  tab.addEventListener('click', () => select(tab));
  tab.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    const next = tabs[(i + 1) % tabs.length];
    select(next);
    next.focus();
  });
});

// ---------- Waiting list ----------
// Accepts "m1g3t8", "M1G 3T8" or "M1G-3T8" and tidies it, instead of rejecting it.
function tidyPostal(text) {
  const clean = text.toUpperCase().replace(/[^A-Z0-9]/g, '');
  return /^[ABCEGHJ-NPRSTVXY]\d[A-Z]\d[A-Z]\d$/.test(clean) ? `${clean.slice(0, 3)} ${clean.slice(3)}` : null;
}
document.querySelector('form').addEventListener('submit', (e) => {
  e.preventDefault();
  const { email, postal } = e.target.elements;
  const say = (text, field) => { $('joined').textContent = text; field?.focus(); };
  if (!/^\S+@\S+\.\S+$/.test(email.value.trim())) return say('Enter an email like sam@example.com.', email);
  const code = tidyPostal(postal.value);
  if (!code) return say('Enter a Canadian postal code like M1G 3T8.', postal);
  postal.value = code;
  say(`Looks good. A live version would add ${code} to the map. Nothing was sent.`);
  if (window.SC) $('joined').insertAdjacentHTML('afterbegin', SC.check());
});
