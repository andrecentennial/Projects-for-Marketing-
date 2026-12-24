// A front-end practice form. A real site would send the password over HTTPS to a server
// that stores only a salted hash (scrypt, bcrypt or Argon2), never the password itself.
const $ = (id) => document.getElementById(id);
let signingUp = false;

const COMMON = ['password', 'qwerty', '12345678', '123456789', 'letmein', 'iloveyou'];

// Length counts most, because long passwords are what's hard to guess.
function strength(password) {
  if (password.length < 8) return { bars: password ? 1 : 0, text: password ? `${8 - password.length} more characters needed` : '' };
  if (COMMON.some((word) => password.toLowerCase().includes(word)) || /^(.)\1+$/.test(password)) return { bars: 1, text: 'Too easy to guess' };
  const kinds = [/[a-z]/, /[A-Z]/, /\d/, /[^\w]/].filter((r) => r.test(password)).length;
  if (password.length >= 16 || (password.length >= 12 && kinds >= 3)) return { bars: 4, text: 'Strong' };
  if (password.length >= 12 || kinds >= 3) return { bars: 3, text: 'Good. A few more words would make it strong' };
  return { bars: 2, text: 'Okay. Try making it longer' };
}

const checks = {
  name: (v) => (!signingUp || v.trim() ? '' : 'Enter your name.'),
  email: (v) => (/^\S+@\S+\.\S+$/.test(v.trim()) ? '' : 'Enter an email like sam@example.com.'),
  password: (v) => {
    if (!v) return 'Enter a password.';
    if (signingUp && strength(v).bars < 2) return 'Use at least 8 characters, and avoid common passwords.';
    return '';
  },
};

function check(id) {
  const message = checks[id]($(id).value);
  $(`${id}-error`).textContent = message;
  $(id).setAttribute('aria-invalid', String(Boolean(message)));
  return !message;
}

function drawMeter() {
  const { bars, text } = strength($('password').value);
  $('meter').hidden = !signingUp;
  $('strength').textContent = signingUp ? text : '';
  [...$('meter').children].forEach((bar, i) => bar.classList.toggle('on', i < bars));
}

function setMode(up) {
  signingUp = up;
  $('heading').textContent = up ? 'Make an account' : 'Welcome back';
  $('submit').textContent = up ? 'Create account' : 'Sign in';
  $('swap-text').textContent = up ? 'Already have one?' : 'New here?';
  $('swap').textContent = up ? 'Sign in instead' : 'Create an account';
  $('name-field').hidden = !up;
  $('password').autocomplete = up ? 'new-password' : 'current-password'; // helps password managers
  for (const id of Object.keys(checks)) { $(`${id}-error`).textContent = ''; $(id).removeAttribute('aria-invalid'); }
  $('result').textContent = '';
  document.body.classList.remove('unlocked');
  drawMeter();
}

$('peek').addEventListener('click', () => {
  const show = $('password').type === 'password';
  $('password').type = show ? 'text' : 'password';
  $('peek').textContent = show ? 'Hide' : 'Show';
  $('peek').setAttribute('aria-label', show ? 'Hide password' : 'Show password');
  $('peek').setAttribute('aria-pressed', String(show));
});
$('swap').addEventListener('click', () => { setMode(!signingUp); (signingUp ? $('name') : $('email')).focus(); });
$('form').addEventListener('input', (e) => {
  if (e.target.id === 'password') drawMeter();
  if ($(`${e.target.id}-error`)?.textContent) check(e.target.id);
});
$('form').addEventListener('submit', (e) => {
  e.preventDefault();
  const bad = Object.keys(checks).filter((id) => !check(id));
  document.body.classList.toggle('unlocked', bad.length === 0);
  $('result').textContent = '';
  if (bad.length) { $(bad[0]).focus(); return; }
  $('result').textContent = signingUp ? 'All good. On a real site, your account would be created now.' : 'All good. On a real site, you would be signed in now.';
  if (window.SC) $('result').insertAdjacentHTML('afterbegin', SC.check());
  $('password').value = '';
  drawMeter();
});
setMode(false);
