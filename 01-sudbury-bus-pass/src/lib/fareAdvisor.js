// "Which pass saves you money?" Riders who pay ride by ride often spend more than a pass would
// cost without knowing it. From how many days a week someone rides and how many rides a day,
// this works out what each pass would cost over 31 days and picks the cheapest.
//
// Plain JavaScript (no React Native), so it runs in tests and on any phone. Works with whatever
// passes the agency sells: each pass is either a number of rides or a number of days.

export const PERIOD_DAYS = 31;

// Older servers send only id, name and price; fill in what the four standard passes cover.
const KNOWN = { single: { rides: 1 }, six: { rides: 6 }, day: { days: 1 }, month: { days: 31 } };
const cover = (p) => ({ rides: p.rides ?? KNOWN[p.id]?.rides ?? null, days: p.days ?? KNOWN[p.id]?.days ?? null });

/**
 * @param {Array<{id,name,priceCents,rides?,days?}>} products
 * @param {{ daysPerWeek: number, ridesPerDay: number }} habit
 * @returns {{ options: Array<{id,name,count,costCents,parts:Array<{id,name,count}>}>, best, single, savingCents, ridesPerPeriod }}
 */
export function adviseFare(products, { daysPerWeek, ridesPerDay }) {
  const dpw = Math.min(7, Math.max(0, Math.round(Number(daysPerWeek) || 0)));
  const rpd = Math.min(10, Math.max(0, Math.round(Number(ridesPerDay) || 0)));
  const ridingDays = Math.round((dpw * PERIOD_DAYS) / 7);
  const rides = ridingDays * rpd;
  const valid = (products || []).filter((p) => p.priceCents > 0 && (cover(p).rides || cover(p).days));
  const singleP = valid.find((p) => cover(p).rides === 1);
  const options = [];
  const add = (p, count, parts = [{ id: p.id, name: p.name, count }]) =>
    options.push({ id: p.id, name: p.name, count, parts, costCents: parts.reduce((t, x) => t + x.count * valid.find((v) => v.id === x.id).priceCents, 0) });
  for (const p of valid) {
    const c = cover(p);
    if (c.rides) {
      add(p, Math.ceil(rides / c.rides)); // enough cards for every ride
      // A mix is often cheaper: whole cards, then single fares for the rides left over.
      if (c.rides > 1 && singleP && rides % c.rides && rides > c.rides) {
        const cards = Math.floor(rides / c.rides); // at least 1 here: a "mix" of 0 cards is just singles
        const parts = [{ id: p.id, name: p.name, count: cards }, { id: singleP.id, name: singleP.name, count: rides % c.rides }].filter((x) => x.count);
        add(p, cards, parts);
      }
    } else if (c.days >= PERIOD_DAYS) add(p, rides > 0 ? Math.ceil(PERIOD_DAYS / c.days) : 0); // monthly pass
    else add(p, rpd > 0 ? Math.ceil(ridingDays / c.days) : 0); // a day pass each riding day
  }
  options.sort((a, b) => a.costCents - b.costCents || a.parts.length - b.parts.length || a.count - b.count);
  const best = options[0] || null;
  const single = singleP ? options.find((o) => o.id === singleP.id && o.parts.length === 1) : null;
  return {
    options,
    best,
    single,
    ridesPerPeriod: rides,
    savingCents: best && single ? Math.max(0, single.costCents - best.costCents) : 0,
  };
}
