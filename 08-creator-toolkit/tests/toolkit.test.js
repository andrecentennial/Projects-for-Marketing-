import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PROJECTS } from '../lib/projects.js';
import { PLATFORMS, PLATFORM_IDS } from '../lib/platforms.js';
import { buildPost, fitCaption } from '../lib/scripts.js';
import { suggestPlan, toIcs } from '../lib/calendar.js';
import { summarize, weekly, insights, engagementRate, toCsv, fromCsv } from '../lib/metrics.js';
import { withUtm, carryUtm } from '../lib/utm.js';

const contentOf = (p) => JSON.parse(readFileSync(new URL(`../../${p.folder}/website/content.json`, import.meta.url)));

test('every project and platform makes a post that fits the platform limits', () => {
  for (const project of PROJECTS) {
    const content = contentOf(project);
    for (const platform of PLATFORM_IDS) {
      for (const angle of [0, 1, 2, 5]) {
        const post = buildPost({ project, content, platform, angle });
        const lim = PLATFORMS[platform];
        assert.ok(post.caption.length <= lim.captionMax, `${project.id}/${platform} caption ${post.caption.length}`);
        if (lim.titleMax) assert.ok(post.title.length <= lim.titleMax);
        assert.ok(post.hashtags.length <= lim.hashtagMax);
        assert.ok(post.script.length >= 3);
        assert.match(post.link, /utm_source=/);
      }
    }
  }
});

test('scripts use the sourced fact and name its source', () => {
  const p = PROJECTS.find((x) => x.id === 'mathbuddy');
  const post = buildPost({ project: p, content: contentOf(p), platform: 'tiktok' });
  assert.match(post.script[0].say, /59%/);
  assert.match(post.caption, /Source:/);
});

test('works with no content at all (offline)', () => {
  const post = buildPost({ project: PROJECTS[0], content: null, platform: 'x' });
  assert.ok(post.caption.length <= 280);
});

test('caption trimming keeps hashtags', () => {
  const out = fitCaption('a'.repeat(400), '#one #two', 280);
  assert.equal(out.length <= 280, true);
  assert.ok(out.endsWith('#one #two'));
});

test('plan: 4 posts a week, rotating projects, starting next Monday', () => {
  const plan = suggestPlan({ start: new Date('2026-12-18T10:00:00'), weeks: 2, projectIds: ['a', 'b', 'c'] });
  assert.equal(plan.length, 8);
  assert.equal(plan[0].date, '2026-12-21');
  assert.deepEqual(plan.slice(0, 3).map((p) => p.projectId), ['a', 'b', 'c']);
  assert.equal(plan.filter((p) => p.platform === 'linkedin').length, 2);
});

test('calendar export is valid iCalendar', () => {
  const ics = toIcs([{ id: 'x1', date: '2026-12-31', title: 'Post, with comma' }], { now: new Date('2026-12-18T00:00:00Z') });
  assert.match(ics, /^BEGIN:VCALENDAR\r\n/);
  assert.match(ics, /DTSTART;VALUE=DATE:20261231/);
  assert.match(ics, /DTEND;VALUE=DATE:20270101/);
  assert.match(ics, /SUMMARY:Post\\, with comma/);
});

test('metrics: engagement, grouping, weeks and insights', () => {
  const e = [
    { date: '2026-12-01', platform: 'tiktok', projectId: 'a', views: 1000, likes: 50, comments: 5, shares: 5, clicks: 10, leads: 1 },
    { date: '2026-12-03', platform: 'tiktok', projectId: 'b', views: 2000, likes: 40 },
    { date: '2026-12-08', platform: 'reels', projectId: 'a', views: 300, likes: 30 },
    { date: '2026-12-09', platform: 'reels', projectId: 'b', views: 'oops', likes: -3 },
  ];
  assert.equal(engagementRate(e[0]), 0.06);
  const byP = summarize(e, 'platform');
  assert.equal(byP[0].key, 'tiktok');
  assert.equal(byP[0].views, 3000);
  assert.deepEqual(weekly(e).map((w) => w.week), ['2026-11-30', '2026-12-07']);
  assert.ok(insights(e).some((s) => s.startsWith('tiktok gets the most views')));
  assert.deepEqual(insights(e.slice(0, 1)), ['Log at least 3 posts to see what\'s working.']);
});

test('CSV round trip keeps commas, quotes and new lines', () => {
  const rows = [{ date: '2026-12-01', title: 'Hook, "quoted"\nline 2', views: '10' }];
  assert.deepEqual(fromCsv(toCsv(rows, ['date', 'title', 'views'])), rows);
});

test('UTM tagging and carry-over', () => {
  const u = withUtm('https://example.com/a?x=1', { source: 'tiktok', campaign: 'rideeasy' });
  assert.match(u, /x=1&utm_source=tiktok&utm_medium=social&utm_campaign=rideeasy/);
  assert.match(carryUtm('?utm_source=tiktok&other=1', 'https://example.com/'), /utm_source=tiktok/);
  assert.doesNotMatch(carryUtm('?other=1', 'https://example.com/'), /other/);
});

test('captions lead with the search phrase; AI use adds a disclosure', () => {
  const p = PROJECTS.find((x) => x.id === 'rideeasy');
  const post = buildPost({ project: p, content: contentOf(p), platform: 'tiktok' });
  assert.match(post.caption, /^Sudbury bus pass app: /);
  assert.ok(post.shots[0].includes('Sudbury bus pass app'));
  assert.doesNotMatch(post.caption, /Made with help from AI/);
  const ai = buildPost({ project: p, content: contentOf(p), platform: 'tiktok', usesAi: true });
  assert.match(ai.caption, /Made with help from AI/);
  assert.match(buildPost({ project: p, content: contentOf(p), platform: 'shorts' }).title, /Sudbury bus pass app/);
  for (const proj of PROJECTS) assert.ok(proj.search, `${proj.id} needs a search phrase`);
});

test('link hub: one pinned link, a short list, the rest under More', async () => {
  const { arrangeLinks } = await import('../lib/links.js');
  const L = (n, extra = {}) => ({ label: `L${n}`, url: `https://example.com/${n}`, ...extra });
  const r = arrangeLinks([L(1), L(2, { pinned: true }), L(3, { pinned: true }), L(4), L(5), L(6)], { maxLinks: 3 });
  assert.equal(r.pinned.label, 'L2');
  assert.deepEqual(r.visible.map((l) => l.label), ['L1', 'L3', 'L4']);
  assert.deepEqual(r.more.map((l) => l.label), ['L5', 'L6']);
});

test('link hub: scheduled links appear and disappear on time; unsafe links are dropped', async () => {
  const { arrangeLinks } = await import('../lib/links.js');
  const now = Date.parse('2027-01-10T12:00:00Z');
  const links = [
    { label: 'early', url: 'https://a.example', start: '2027-01-11' },
    { label: 'live', url: 'https://b.example', start: '2027-01-01', end: '2027-01-31' },
    { label: 'over', url: 'https://c.example', end: '2027-01-10T11:00:00Z' },
    { label: 'http', url: 'http://d.example' },
    { label: 'js', url: 'javascript:alert(1)' },
  ];
  assert.deepEqual(arrangeLinks(links, { now }).visible.map((l) => l.label), ['live']);
});

test('script in name: CSV export defuses spreadsheet formulas but keeps numbers', async () => {
  const { toCsv, fromCsv } = await import('../lib/metrics.js');
  const csv = toCsv([{ title: '=HYPERLINK("http://evil","click")', views: 5, note: '-12', other: '@SUM(A1)' }], ['title', 'views', 'note', 'other']);
  assert.match(csv, /'=HYPERLINK/);
  assert.match(csv, /'@SUM/);
  assert.match(csv, /,-12,/); // a negative number is still a number
  assert.equal(fromCsv(csv)[0].title, `'=HYPERLINK("http://evil","click")`);
});
