import * as SecureStore from './store'; // the phone's secure storage; this browser's storage on the web
import { LANGUAGE_KEY } from '../lib/languages';

// Stored in iOS Keychain / Android Keystore. We keep ONLY a session token and
// display info here — never card numbers (Stripe holds those).
const KEY = 'rideeasy.session.v1';

export async function saveSession(session) {
  await SecureStore.setItemAsync(KEY, JSON.stringify(session));
}

// Corrupt or unreadable saved data counts as "nothing saved", never a crash at launch.
const readJson = async (key) => {
  try {
    const raw = await SecureStore.getItemAsync(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};

export async function getSession() {
  const s = await readJson(KEY);
  return s && typeof s.token === 'string' ? s : null;
}

export async function clearSession() {
  await clearActiveCode(); // the next person on this phone must not see it
  await SecureStore.deleteItemAsync(KEY);
}

// Last known passes, so the wallet still opens with no signal (bus shelters, basements,
// a dead data plan). Small: id, name, rides left and expiry only.
const PASSES_KEY = 'rideeasy.passes.v1';

export async function savePasses(passes) {
  const slim = passes.slice(0, 10).map(({ id, name, ridesLeft, validUntil }) => ({ id, name, ridesLeft, validUntil }));
  await SecureStore.setItemAsync(PASSES_KEY, JSON.stringify({ savedAt: Date.now(), passes: slim }));
}

export async function getSavedPasses() {
  const saved = await readJson(PASSES_KEY);
  return saved && Array.isArray(saved.passes) && Number.isFinite(saved.savedAt) ? saved : null;
}

export async function clearSavedPasses() {
  await SecureStore.deleteItemAsync(PASSES_KEY);
}

// The boarding code on screen, so it survives leaving the wallet or closing the app.
const ACTIVE_KEY = 'rideeasy.activeCode.v1';
export async function saveActiveCode(code) {
  try { await SecureStore.setItemAsync(ACTIVE_KEY, JSON.stringify(code)); } catch { /* still on screen, and the server has it too */ }
}
export const getActiveCode = () => readJson(ACTIVE_KEY);
export async function clearActiveCode() {
  await SecureStore.deleteItemAsync(ACTIVE_KEY).catch(() => {});
}

// Stops the rider starred. Only stop IDs, only on this phone.
const STOPS_KEY = 'rideeasy.stops.v1';
export const getSavedStops = () => readJson(STOPS_KEY);
export async function saveStops(ids) {
  try { await SecureStore.setItemAsync(STOPS_KEY, JSON.stringify(ids)); } catch { /* still works this session */ }
}

// Save is lost: the recovery code is shown once. Keep it (in the keychain) until the rider
// confirms they've saved it, so closing the app, a crash or the back button can't lose it.
const CODE_KEY = 'rideeasy.pendingCode.v1';
export async function savePendingCode(code) {
  await SecureStore.setItemAsync(CODE_KEY, code);
}
export async function getPendingCode() {
  try { return (await SecureStore.getItemAsync(CODE_KEY)) || null; } catch { return null; }
}
export async function clearPendingCode() {
  await SecureStore.deleteItemAsync(CODE_KEY).catch(() => {});
}

// The rider's chosen language. Not secret, but kept with the rest so one store holds it all.
export async function getSavedLanguage() {
  try { return (await SecureStore.getItemAsync(LANGUAGE_KEY)) || null; } catch { return null; }
}
export async function saveLanguage(code) {
  try { await SecureStore.setItemAsync(LANGUAGE_KEY, code); } catch { /* still works this session */ }
}

// Pass reminders on or off (off until the rider turns them on).
const REMINDERS_KEY = 'northroute.reminders';
export async function getRemindersOn() {
  try { return (await SecureStore.getItemAsync(REMINDERS_KEY)) === 'on'; } catch { return false; }
}
export async function setRemindersOn(on) {
  try { await SecureStore.setItemAsync(REMINDERS_KEY, on ? 'on' : 'off'); } catch { /* this session only */ }
}
