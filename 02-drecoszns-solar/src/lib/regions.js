// Starting assumptions. EVERY value here is an estimate — the app lets users
// overwrite rates with the numbers on their own bill. Update these from:
//   Jamaica: OUR monthly net-billing notices, JPS tariff schedule
//   Canada:  NRCan photovoltaic potential maps, provincial utility rates
// latitude (degrees north) sets the suggested panel tilt.
export const REGIONS = {
  // Jamaica — strong year-round sun
  'JM-Kingston': { latitude: 18.0, country: 'JM', label: 'Kingston, Jamaica', peakSunHours: 5.4, currency: 'JMD', ratePerKwh: 60, exportRatePerKwh: 20, costPerWatt: 300 },
  'JM-MoBay': { latitude: 18.5, country: 'JM', label: 'Montego Bay, Jamaica', peakSunHours: 5.3, currency: 'JMD', ratePerKwh: 60, exportRatePerKwh: 20, costPerWatt: 300 },
  'JM-Mandeville': { latitude: 18.0, country: 'JM', label: 'Mandeville, Jamaica', peakSunHours: 5.0, currency: 'JMD', ratePerKwh: 60, exportRatePerKwh: 20, costPerWatt: 300 },
  // Canada — strong summers, weak winters (annual average shown)
  'CA-Sudbury': { latitude: 46.5, country: 'CA', label: 'Sudbury, ON', peakSunHours: 3.5, currency: 'CAD', ratePerKwh: 0.16, exportRatePerKwh: 0.16, costPerWatt: 2.75 },
  'CA-Toronto': { latitude: 43.7, country: 'CA', label: 'Toronto, ON', peakSunHours: 3.6, currency: 'CAD', ratePerKwh: 0.16, exportRatePerKwh: 0.16, costPerWatt: 2.75 },
  'CA-Calgary': { latitude: 51.0, country: 'CA', label: 'Calgary, AB', peakSunHours: 4.0, currency: 'CAD', ratePerKwh: 0.20, exportRatePerKwh: 0.20, costPerWatt: 2.6 },
  'CA-Regina': { latitude: 50.4, country: 'CA', label: 'Regina, SK', peakSunHours: 4.2, currency: 'CAD', ratePerKwh: 0.19, exportRatePerKwh: 0.075, costPerWatt: 2.6 },
  'CA-Montreal': { latitude: 45.5, country: 'CA', label: 'Montréal, QC', peakSunHours: 3.5, currency: 'CAD', ratePerKwh: 0.08, exportRatePerKwh: 0.08, costPerWatt: 2.8 },
  'CA-Vancouver': { latitude: 49.3, country: 'CA', label: 'Vancouver, BC', peakSunHours: 3.1, currency: 'CAD', ratePerKwh: 0.13, exportRatePerKwh: 0.10, costPerWatt: 2.9 },
  'CA-Halifax': { latitude: 44.6, country: 'CA', label: 'Halifax, NS', peakSunHours: 3.4, currency: 'CAD', ratePerKwh: 0.19, exportRatePerKwh: 0.19, costPerWatt: 2.8 },
};
