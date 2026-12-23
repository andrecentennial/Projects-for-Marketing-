// The person's profile: only a first name, kept on this phone (never sent anywhere).
// Drecoszns is a calculator with no accounts on a server, so there is no password to forget
// and nothing to leak. Apple also rejects apps that force a login they don't need (5.1.1).
export const PROFILE_KEY = 'drecoszns.profile.v1';

/** Strip control and direction-flipping characters and angle brackets; max 40 characters. */
export function cleanName(raw) {
  return String(raw ?? '')
    .replace(/[\u0000-\u001F\u007F-\u009F\u200B-\u200F\u202A-\u202E\u2066-\u2069<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 40);
}

/** First word of the name for "Hi Andre"; empty when there is no usable name. */
export function firstName(name) {
  const first = cleanName(name).split(' ')[0] || '';
  return /\p{L}/u.test(first) ? first.slice(0, 20) : '';
}

/** Turn whatever was saved (string, object, garbage) into a safe profile. */
export function restoreProfile(raw) {
  let saved = raw;
  if (typeof raw === 'string') { try { saved = JSON.parse(raw); } catch { saved = null; } }
  if (!saved || typeof saved !== 'object' || Array.isArray(saved)) return { name: '', welcomed: false };
  return { name: typeof saved.name === 'string' ? cleanName(saved.name) : '', welcomed: saved.welcomed === true };
}
