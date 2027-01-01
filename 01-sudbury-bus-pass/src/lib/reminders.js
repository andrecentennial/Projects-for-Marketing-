// When to remind a rider that a day or monthly pass is about to end. No React or Expo here,
// so it's easy to test. Ride cards don't run out by date, so they get no reminder.

const DAY = 86_400_000;

// One reminder per pass that ends more than an hour from now: a day before it ends, or, if
// that has already passed, an hour before. Reminders that would land overnight (10 pm–8 am)
// move to 8 pm the evening before, so nobody is woken up.
export function remindersFor(passes, nowMs, { tzOffsetMin = new Date(nowMs).getTimezoneOffset() } = {}) {
  const out = [];
  for (const p of Array.isArray(passes) ? passes : []) {
    if (!p?.validUntil || p.validUntil - nowMs < 3_600_000) continue;
    let at = p.validUntil - DAY > nowMs + 60_000 ? p.validUntil - DAY : p.validUntil - 3_600_000;
    const localHour = new Date(at - tzOffsetMin * 60_000).getUTCHours();
    if (localHour >= 22 || localHour < 8) {
      const local = new Date(at - tzOffsetMin * 60_000);
      if (localHour < 8) local.setUTCDate(local.getUTCDate() - 1);
      local.setUTCHours(20, 0, 0, 0);
      const moved = local.getTime() + tzOffsetMin * 60_000;
      if (moved > nowMs + 60_000) at = moved;
    }
    if (at <= nowMs) continue;
    out.push({ passId: String(p.id), name: p.name, at, endsAt: p.validUntil });
  }
  return out.sort((a, b) => a.at - b.at).slice(0, 20); // phones cap scheduled alerts; 20 is plenty
}
