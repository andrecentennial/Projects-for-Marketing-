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
