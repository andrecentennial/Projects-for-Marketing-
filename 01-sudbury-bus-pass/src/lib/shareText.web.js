// Browser version: the share sheet where the browser has one (most phones), otherwise
// the text is saved as a file in Downloads.
export async function shareText({ title, message, filename = 'northroute.txt' }) {
  if (navigator.share) {
    try { await navigator.share(title ? { title, text: message } : { text: message }); return; }
    catch (e) { if (e?.name === 'AbortError') return; /* closed by the rider */ }
  }
  const url = URL.createObjectURL(new Blob([message], { type: 'text/plain;charset=utf-8' }));
  const a = Object.assign(document.createElement('a'), { href: url, download: filename });
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
