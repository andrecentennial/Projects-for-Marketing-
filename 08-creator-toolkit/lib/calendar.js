// Posting plan helpers: suggest a schedule and export it to any calendar app (.ics).

// Suggest `weeks` of posts: 3 short videos a week (Mon/Wed/Fri) rotating projects,
// plus one LinkedIn post on Tuesday. Consistency beats volume.
export function suggestPlan({ start, weeks = 4, projectIds, platforms = ['tiktok', 'shorts', 'reels'] }) {
  const out = [];
  const monday = new Date(start);
  monday.setHours(12, 0, 0, 0);
  monday.setDate(monday.getDate() + ((8 - monday.getDay()) % 7 || 7) - 0); // next Monday
  let n = 0;
  for (let w = 0; w < weeks; w++) {
    for (const [offset, kind] of [[0, 'short'], [1, 'linkedin'], [2, 'short'], [4, 'short']]) {
      const d = new Date(monday);
      d.setDate(monday.getDate() + w * 7 + offset);
      const projectId = projectIds[n % projectIds.length];
      out.push({
        id: `${d.toISOString().slice(0, 10)}-${kind}-${projectId}`,
        date: d.toISOString().slice(0, 10),
        platform: kind === 'short' ? platforms[n % platforms.length] : 'linkedin',
        projectId,
        angle: Math.floor(n / projectIds.length),
        status: 'idea',
      });
      n++;
    }
  }
  return out;
}

const esc = (s) => String(s).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');

export function toIcs(items, { titleFor = (i) => i.title || i.id, now = new Date() } = {}) {
  const stamp = now.toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Andre Blake//Creator Toolkit//EN', 'CALSCALE:GREGORIAN'];
  for (const i of items) {
    const day = i.date.replace(/-/g, '');
    const next = new Date(`${i.date}T12:00:00Z`);
    next.setUTCDate(next.getUTCDate() + 1);
    lines.push('BEGIN:VEVENT', `UID:${esc(i.id)}@creator-toolkit`, `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${day}`, `DTEND;VALUE=DATE:${next.toISOString().slice(0, 10).replace(/-/g, '')}`,
      `SUMMARY:${esc(titleFor(i))}`, `DESCRIPTION:${esc(i.notes || 'Planned in Content Studio')}`, 'END:VEVENT');
  }
  lines.push('END:VCALENDAR');
  return lines.join('\r\n') + '\r\n';
}
