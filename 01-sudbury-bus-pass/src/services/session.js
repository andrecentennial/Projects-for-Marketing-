import * as SecureStore from 'expo-secure-store';

// Stored in iOS Keychain / Android Keystore. We keep ONLY a session token and
// display info here — never card numbers (Stripe holds those).
const KEY = 'rideeasy.session.v1';

export async function saveSession(session) {
  await SecureStore.setItemAsync(KEY, JSON.stringify(session));
}

export async function getSession() {
  const raw = await SecureStore.getItemAsync(KEY);
  return raw ? JSON.parse(raw) : null;
}

export async function clearSession() {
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
  const raw = await SecureStore.getItemAsync(PASSES_KEY);
  return raw ? JSON.parse(raw) : null;
}

export async function clearSavedPasses() {
  await SecureStore.deleteItemAsync(PASSES_KEY);
}
