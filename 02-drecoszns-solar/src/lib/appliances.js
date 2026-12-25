// "What should stay on when the power goes?" Pick real appliances instead of guessing a number
// of kilowatts. Gives the energy a battery must hold and the power the inverter must deliver.
//
// run:   watts while it is running. start: watts for the second a motor starts.
// share: part of the time it is really running. A fridge cycles on and off, so it uses about a
//        third of the hours it is plugged in (Penn State, EGEE 102). Things used now and then are
//        given the share of an outage they are typically on; that part is a planning guess.
//
// Watts marked H are from Honda's Generator Wattage Estimation Guide, P from Penn State's table of
// home appliances, T is a typical label value. The nameplate on the appliance always wins.
export const APPLIANCES = {
  fridge:  { label: 'Fridge or freezer', run: 190, start: 1200, share: 1 / 3 },   // H: 132–192 / 1200
  lights:  { label: 'LED lights (5 bulbs)', run: 50, start: 50, share: 0.5 },     // T: 10 W each
  wifi:    { label: 'Wi-Fi router', run: 15, start: 15, share: 1 },               // T
  phones:  { label: 'Phone charging (2)', run: 40, start: 40, share: 0.25 },      // T
  fan:     { label: 'Standing fan', run: 60, start: 120, share: 0.6 },            // H 40 / P 55 and up
  ceiling: { label: 'Ceiling fan', run: 75, start: 100, share: 0.6 },             // P: 65–175
  tv:      { label: 'TV', run: 120, start: 190, share: 0.3 },                     // H: 120–190
  laptop:  { label: 'Laptop', run: 65, start: 65, share: 0.4 },                   // T: a 65 W charger
  microwave: { label: 'Microwave', run: 1300, start: 1300, share: 0.02 },         // H: 800 W cooking power
  pump:    { label: 'Water pump', run: 800, start: 1300, share: 0.08 },           // H: 1/3 hp
  furnace: { label: 'Furnace fan', run: 600, start: 1000, share: 0.5 },           // H: 1/4 hp
  ac:      { label: 'Window AC (10,000 BTU)', run: 1500, start: 2200, share: 0.5 }, // H
};
export const MAX_EACH = 9;
export const APPLIANCE_SOURCES = "Honda's wattage guide and Penn State's appliance table";

/** Keep only known appliances and sensible counts, whatever was saved or passed in. */
export function cleanLoad(load) {
  const out = {};
  if (!load || typeof load !== 'object' || Array.isArray(load)) return out;
  for (const id of Object.keys(APPLIANCES)) {
    const n = Math.floor(Number(load[id]));
    if (n > 0) out[id] = Math.min(MAX_EACH, n);
  }
  return out;
}

/**
 * Add the appliances up. Returns null when nothing is picked.
 * averageKw: energy per hour, for sizing the battery.
 * runningW:  everything on at once.  startingW: that, plus the biggest motor starting last.
 */
export function backupLoad(load) {
  const picked = Object.entries(cleanLoad(load));
  if (!picked.length) return null;
  let average = 0, running = 0, surge = 0;
  for (const [id, n] of picked) {
    const a = APPLIANCES[id];
    average += a.run * a.share * n;
    running += a.run * n;
    surge = Math.max(surge, a.start - a.run);
  }
  return {
    averageKw: Math.round(average) / 1000,
    runningW: running,
    startingW: running + surge,
    items: picked.map(([id, n]) => ({ id, count: n, label: APPLIANCES[id].label })),
  };
}

/** "Fridge or freezer, 2 × Standing fan" */
export const loadText = (items) => items.map((i) => (i.count > 1 ? `${i.count} × ${i.label}` : i.label)).join(', ');
