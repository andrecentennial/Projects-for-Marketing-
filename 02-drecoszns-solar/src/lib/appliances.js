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
  // Phones and devices
  phones:  { group: 'devices', label: 'Phone charging (2)', run: 40, start: 40, share: 0.25 },      // T
  tablet:  { group: 'devices', label: 'Tablet charging', run: 15, start: 15, share: 0.25 },         // T: 10–20 W charger
  powerbank: { group: 'devices', label: 'Power bank charging', run: 20, start: 20, share: 0.3 },    // T: 18–20 W fast charger
  wifi:    { group: 'devices', label: 'Wi-Fi router', run: 15, start: 15, share: 1 },               // T
  hotspot: { group: 'devices', label: '4G hotspot (MiFi)', run: 5, start: 5, share: 1 },            // T: 3–6 W
  laptop:  { group: 'devices', label: 'Laptop', run: 65, start: 65, share: 0.4 },                   // T: a 65 W charger
  desktop: { group: 'devices', label: 'Desktop computer + screen', run: 200, start: 200, share: 0.3 }, // T: 150–250 W
  speaker: { group: 'devices', label: 'Radio or Bluetooth speaker', run: 10, start: 10, share: 0.4 }, // T
  console: { group: 'devices', label: 'Games console', run: 150, start: 150, share: 0.2 },          // T: 100–200 W while playing
  cctv:    { group: 'devices', label: 'Security cameras (4)', run: 40, start: 40, share: 1 },       // T: about 5–10 W each with the recorder
  // Fans and cooling
  fan:     { group: 'cooling', label: 'Standing fan', run: 60, start: 120, share: 0.6 },            // H 40 / P 55 and up
  ceiling: { group: 'cooling', label: 'Ceiling fan', run: 75, start: 100, share: 0.6 },             // P: 65–175
  ac:      { group: 'cooling', label: 'Window AC (10,000 BTU)', run: 1500, start: 2200, share: 0.5 }, // H
  minisplit: { group: 'cooling', label: 'Mini-split AC (12,000 BTU)', run: 1100, start: 1100, share: 0.5 }, // T: inverter units start softly
  furnace: { group: 'cooling', label: 'Furnace fan', run: 600, start: 1000, share: 0.5 },           // H: 1/4 hp
  // Kitchen
  fridge:  { group: 'kitchen', label: 'Fridge', run: 190, start: 1200, share: 1 / 3 },              // H: 132–192 / 1200
  freezer: { group: 'kitchen', label: 'Chest or deep freezer', run: 150, start: 800, share: 0.4 },  // T: 100–200 W
  microwave: { group: 'kitchen', label: 'Microwave', run: 1300, start: 1300, share: 0.02 },         // H: 800 W cooking power
  kettle:  { group: 'kitchen', label: 'Electric kettle', run: 1500, start: 1500, share: 0.02 },     // T: 1,200–1,800 W
  ricecooker: { group: 'kitchen', label: 'Rice cooker', run: 700, start: 700, share: 0.03 },        // T: 500–900 W
  blender: { group: 'kitchen', label: 'Blender', run: 400, start: 700, share: 0.01 },               // T: 300–600 W
  // Around the house
  lights:  { group: 'home', label: 'LED lights (5 bulbs)', run: 50, start: 50, share: 0.5 },        // T: 10 W each
  tv:      { group: 'home', label: 'TV', run: 120, start: 190, share: 0.3 },                        // H: 120–190
  pump:    { group: 'home', label: 'Water pump', run: 800, start: 1300, share: 0.08 },              // H: 1/3 hp
  washer:  { group: 'home', label: 'Washing machine', run: 1150, start: 2250, share: 0.03 },        // H
  iron:    { group: 'home', label: 'Clothes iron', run: 1200, start: 1200, share: 0.02 },           // T: 1,000–1,500 W
  shower:  { group: 'home', label: 'Instant shower heater', run: 3500, start: 3500, share: 0.02 },  // T: 3–5 kW, a few minutes a day
  cpap:    { group: 'home', label: 'CPAP or medical device', run: 40, start: 40, share: 0.35 },     // T: 30–60 W; check the device's own label
};
// Headings for the list, in this order.
export const APPLIANCE_GROUPS = [['devices', 'Phones and devices'], ['cooling', 'Fans and cooling'], ['kitchen', 'Kitchen'], ['home', 'Around the house']];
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

/** "2 × Standing fan, Fridge" (in list order) */
export const loadText = (items) => items.map((i) => (i.count > 1 ? `${i.count} × ${i.label}` : i.label)).join(', ');
