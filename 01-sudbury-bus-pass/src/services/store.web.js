// Browser version of the phone's secure storage: this site's local storage, which only
// pages from this address can read. Signing out clears it. If storage is blocked (some
// private windows), values last until the tab closes.
const memory = new Map();
const PREFIX = 'northroute:';
const ls = () => { try { return window.localStorage; } catch { return null; } };

export async function getItemAsync(key) {
  try { const v = ls()?.getItem(PREFIX + key); if (v !== null && v !== undefined) return v; } catch { /* fall through */ }
  return memory.has(key) ? memory.get(key) : null;
}
export async function setItemAsync(key, value) {
  memory.set(key, String(value));
  try { ls()?.setItem(PREFIX + key, String(value)); } catch { /* memory only */ }
}
export async function deleteItemAsync(key) {
  memory.delete(key);
  try { ls()?.removeItem(PREFIX + key); } catch { /* nothing to do */ }
}
