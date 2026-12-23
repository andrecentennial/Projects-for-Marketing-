// "Choose a new password" page that the reset email links to. The secret is in the part of
// the address after "#", which the browser never sends to a server. It's read once, then
// removed from the address bar so it isn't left in history or shared by accident.
(() => {
  const $ = (id) => document.getElementById(id);
  const token = new URLSearchParams(location.hash.slice(1)).get('t') || '';
  if (location.hash) history.replaceState(null, '', location.pathname);

  if (!/^[A-Za-z0-9_-]{20,100}$/.test(token)) {
    $('form').hidden = true;
    $('nolink').hidden = false;
    $('title').textContent = 'Link missing';
    return;
  }

  const show = $('show');
  show.addEventListener('click', () => {
    const hidden = $('pw').type === 'password';
    $('pw').type = $('pw2').type = hidden ? 'text' : 'password';
    show.textContent = hidden ? 'Hide' : 'Show';
  });

  const say = (text) => { $('msg').textContent = text; $('msg').hidden = !text; };

  $('form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const pw = $('pw').value;
    if (pw.length < 8) return say('Use at least 8 characters for your password.');
    if (pw !== $('pw2').value) return say("The two passwords don't match.");
    say('');
    const save = $('save');
    save.disabled = true;
    save.textContent = 'Saving…';
    try {
      const r = await fetch('/api/password/reset', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, newPassword: pw }),
      });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(data.error || 'Something went wrong. Try again.');
      $('form').hidden = true;
      $('done').hidden = false;
      $('title').textContent = 'All set';
    } catch (err) {
      say(err instanceof TypeError ? 'No connection. Check your signal and try again.' : err.message);
      save.disabled = false;
      save.textContent = 'Save new password';
    }
  });
})();
