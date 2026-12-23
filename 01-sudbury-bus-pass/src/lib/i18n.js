import { getLocales } from 'expo-localization';
import { FR } from './fr';

// English or Canadian French, from the phone's language (Settings → NorthRoute → Language on
// iOS 13+ and Android 13+ lets riders pick just for this app).
let lang = 'en';
try { lang = getLocales()[0]?.languageCode === 'fr' ? 'fr' : 'en'; } catch { /* keep English */ }
export const locale = lang === 'fr' ? 'fr-CA' : 'en-CA';

const fill = (s, vars) => (vars ? s.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : s);

/** Translate an English phrase; anything without a translation stays in English. */
export const t = (s, vars) => fill((lang === 'fr' && FR[s]) || s, vars);

export const money = (cents) => {
  try { return new Intl.NumberFormat(locale, { style: 'currency', currency: 'CAD' }).format(cents / 100); }
  catch { return `$${(cents / 100).toFixed(2)}`; }
};
export const day = (ms) => {
  try { return new Date(ms).toLocaleDateString(locale, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }); }
  catch { return new Date(ms).toDateString(); }
};
export const when = (ms) => { try { return new Date(ms).toLocaleString(locale); } catch { return new Date(ms).toString(); } };
export const clock = (d) => { try { return d.toLocaleTimeString(locale); } catch { return d.toTimeString().slice(0, 8); } };

/** "Student (pending verification)" → "Étudiant (vérification en attente)" */
export const fare = (f = '') => {
  const m = /^(.*) \(pending verification\)$/.exec(f);
  return m ? t('{fare} (pending verification)', { fare: t(m[1]) }) : t(f);
};
