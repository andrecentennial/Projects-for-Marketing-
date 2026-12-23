// Every language must cover every phrase the app shows, keep every {placeholder}, and the
// phone's language must map to one we speak (else English).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { FR } from '../src/lib/fr.js';
import { ES } from '../src/lib/lang/es.js';
import { ZH } from '../src/lib/lang/zh.js';
import { PA } from '../src/lib/lang/pa.js';
import { TL } from '../src/lib/lang/tl.js';
import { LANGUAGES, pickLanguage } from '../src/lib/languages.js';

const TABLES = { fr: FR, es: ES, zh: ZH, pa: PA, tl: TL };

// Every literal t('…') / t("…") in the app's screens and components.
function phrasesInApp() {
  const files = ['App.js', ...['src/screens', 'src/components', 'src/services', 'src/lib'].flatMap((d) =>
    readdirSync(d).filter((f) => f.endsWith('.js')).map((f) => `${d}/${f}`))];
  const out = new Set();
  for (const f of files) {
    const src = readFileSync(f, 'utf8');
    for (const m of src.matchAll(/\bt\(\s*(['"])((?:\\.|(?!\1).)+)\1/g)) out.add(m[2].replace(/\\(['"])/g, '$1'));
  }
  return [...out];
}
const holes = (s) => (s.match(/\{\w+\}/g) || []).sort().join(',');

test('every language in the picker has a table (English needs none)', () => {
  for (const l of LANGUAGES) if (l.code !== 'en') assert.ok(TABLES[l.code], l.code);
});

test('every phrase on screen is translated in every language', () => {
  const phrases = phrasesInApp();
  assert.ok(phrases.length > 100);
  for (const [code, table] of Object.entries(TABLES)) {
    const missing = phrases.filter((p) => !table[p]);
    assert.deepEqual(missing, [], `${code} is missing ${missing.length}`);
  }
});

test('translations keep every {placeholder} and are never blank', () => {
  for (const [code, table] of Object.entries(TABLES)) {
    for (const [en, tr] of Object.entries(table)) {
      assert.ok(tr.trim(), `${code}: blank for "${en}"`);
      assert.equal(holes(tr), holes(en), `${code}: "${en}" → "${tr}"`);
    }
  }
});

test('the phone language picks ours, else English', () => {
  assert.equal(pickLanguage(['fr']), 'fr');
  assert.equal(pickLanguage(['de', 'es']), 'es');
  assert.equal(pickLanguage(['fil']), 'tl');
  assert.equal(pickLanguage(['ZH']), 'zh');
  assert.equal(pickLanguage(['de', 'ja']), 'en');
  assert.equal(pickLanguage([]), 'en');
  assert.equal(pickLanguage([undefined, null]), 'en');
});
