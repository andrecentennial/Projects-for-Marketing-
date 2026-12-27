// Jamaica's 14 parishes, each matched to the nearest place the app has sun data for.
// Portland and St. Mary are rainier, so they use the lower, more cautious Mandeville figure.
export const PARISHES = {
  kingston:     { label: 'Kingston', town: 'Downtown Kingston', regionId: 'JM-Kingston' },
  standrew:     { label: 'St. Andrew', town: 'Half Way Tree', regionId: 'JM-Kingston' },
  stcatherine:  { label: 'St. Catherine', town: 'Spanish Town, Portmore', regionId: 'JM-Kingston' },
  stthomas:     { label: 'St. Thomas', town: 'Morant Bay', regionId: 'JM-Kingston' },
  portland:     { label: 'Portland', town: 'Port Antonio', regionId: 'JM-Mandeville' },
  stmary:       { label: 'St. Mary', town: 'Port Maria', regionId: 'JM-Mandeville' },
  stann:        { label: 'St. Ann', town: "St. Ann's Bay, Ocho Rios", regionId: 'JM-MoBay' },
  trelawny:     { label: 'Trelawny', town: 'Falmouth', regionId: 'JM-MoBay' },
  stjames:      { label: 'St. James', town: 'Montego Bay', regionId: 'JM-MoBay' },
  hanover:      { label: 'Hanover', town: 'Lucea', regionId: 'JM-MoBay' },
  westmoreland: { label: 'Westmoreland', town: 'Savanna-la-Mar, Negril', regionId: 'JM-MoBay' },
  stelizabeth:  { label: 'St. Elizabeth', town: 'Black River', regionId: 'JM-Mandeville' },
  manchester:   { label: 'Manchester', town: 'Mandeville', regionId: 'JM-Mandeville' },
  clarendon:    { label: 'Clarendon', town: 'May Pen', regionId: 'JM-Mandeville' },
};

// The parish to show for a saved city, when no parish was saved yet.
export const parishFor = (regionId) => ({ 'JM-Kingston': 'kingston', 'JM-MoBay': 'stjames', 'JM-Mandeville': 'manchester' }[regionId] ?? 'kingston');
