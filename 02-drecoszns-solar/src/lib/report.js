// A one-page report a homeowner can save, print or hand to installers, so every quote starts
// from the same numbers. Rival apps put this behind a subscription. Plain HTML, used by both the
// phone app (saved as a PDF) and the website (printed or saved as a PDF).
import { loadText, APPLIANCE_SOURCES } from './appliances.js';

const esc = (v) => String(v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

export const INSTALLER_QUESTIONS = [
  'What exact panel, inverter and battery models are in this price, and what are their warranties?',
  'How many kWh will it make in year one, and how did you allow for my shade and roof direction?',
  'Will my home have power in an outage? Which circuits are on the backup panel?',
  'Who handles the permit, the inspection and the utility connection, and is that in the price?',
  'Are you licensed and insured? Can I see the licence and two recent local jobs?',
  'What will I pay to fix a leak or a failed inverter in year three?',
];

/**
 * @param {object} p
 * @param {object} p.result      from estimate()
 * @param {number} p.monthlyKwh
 * @param {string} p.facing      roof direction in words
 * @param {string} p.shade       shade in words
 * @param {object} [p.load]      from backupLoad(), when appliances were picked
 * @param {string} [p.name]      shown only if the person typed one
 * @param {string} p.date        already formatted
 */
export function reportHtml({ result: r, monthlyKwh, facing, shade, load = null, name = '', date }) {
  const cur = r.currency === 'JMD' ? 'J$' : `${r.currency} `; // Jamaicans write J$
  const money = (n) => `${cur}${Math.round(n).toLocaleString('en-CA')}`;
  const num = (n) => Number(n).toLocaleString('en-CA');
  const a = r.assumptions;
  const rows = (list) => list.filter(Boolean).map(([k, v]) => `<tr><th scope="row">${esc(k)}</th><td>${esc(v)}</td></tr>`).join('');
  const b = r.battery;
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Drecoszns solar report</title>
<style>
@page { size: letter; margin: 16mm; }
* { box-sizing: border-box; }
body { font: 11pt/1.4 -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif; color: #13201A; margin: 0; }
@media screen { body { padding: 24px; max-width: 760px; margin: 0 auto; } }
header { border-bottom: 3px solid #12704A; padding-bottom: 8px; margin-bottom: 14px; }
h1 { font-size: 20pt; margin: 0; color: #0B3B2E; } h2 { font-size: 12.5pt; margin: 16px 0 4px; color: #12704A; }
p { margin: 4px 0; } .soft { color: #555C56; }
.main { font-size: 15pt; font-weight: 700; margin: 0 0 4px; }
table { width: 100%; border-collapse: collapse; } th, td { text-align: left; padding: 4px 0; border-bottom: 1px solid #E7DFCC; vertical-align: top; font-weight: 400; }
td { text-align: right; font-weight: 700; padding-left: 16px; }
ol { margin: 4px 0; padding-left: 20px; } li { margin-bottom: 3px; }
h2, tr, li { break-inside: avoid; } h2 { break-after: avoid; }
</style></head><body>
<header><h1>Solar report${name ? ` for ${esc(name)}` : ''}</h1><p class="soft">${esc(r.region)} · ${esc(date)} · made with Drecoszns</p></header>
<p class="main">${esc(r.panels)} panels, ${esc(r.systemKw)} kW</p>
<p>Covers about ${esc(r.billCoveredPercent)}% of a home using ${num(monthlyKwh)} kWh a month.</p>
<h2>Money</h2><table>${rows([
    ['Estimated cost, installed', `${money(r.range.costLow)} to ${money(r.range.costHigh)}`],
    ['Savings a year', `${money(r.range.savingsLow)} to ${money(r.range.savingsHigh)}`],
    r.range.paybackLow != null && ['Pays for itself in', `${r.range.paybackLow} to ${r.range.paybackHigh} years`],
  ])}</table>
<h2>System</h2><table>${rows([
    ['Power made in a year', `${num(r.annualProductionKwh)} kWh`],
    ['Inverter', `${r.inverterKw} kW`],
    ['Roof space', `about ${num(r.roofAreaSqFt)} sq ft (${r.roofAreaM2} m²)`],
    ['Roof faces, shade', `${facing}, ${shade.toLowerCase()}`],
    r.nightBattery && ['Battery for nights (in the cost)', `${r.nightBattery.totalKwh} kWh`],
    r.wind && ['Wind turbine (in the cost)', r.wind.label],
  ])}</table>
${b ? `<h2>Backup for power cuts (not in the cost above)</h2><table>${rows([
    ['Battery', `${b.modules} × ${b.moduleKwh} kWh, for ${b.hours} hours`],
    load && ['Keeps running', loadText(load.items)],
    load && ['Backup inverter must deliver', `${num(load.runningW)} W running, ${num(load.startingW)} W for a moment when motors start`],
  ])}</table>` : ''}
<h2>Ask every installer</h2><ol>${INSTALLER_QUESTIONS.map((q) => `<li>${esc(q)}</li>`).join('')}</ol>
<h2>How this was worked out</h2>
<p class="soft">${esc(a.peakSunHours)} peak sun hours a day, ${esc(Math.round(a.performanceRatio * 100))}% left after heat, wiring and inverter losses, ${esc(Math.round(r.siteFactor * 100))}% after shade and roof direction, ${esc(a.panelWatts)} W panels, ${esc(cur)}${esc(a.costPerWatt)} per watt installed, ${esc(cur)}${esc(a.ratePerKwh)} per kWh from the utility and ${esc(cur)}${esc(a.exportRatePerKwh)} for power sent back.${load ? ` Appliance watts are typical values based on ${esc(APPLIANCE_SOURCES)}; check the label on yours.` : ''}</p>
<p class="soft">This is an estimate to plan with, not a quote. A certified installer must check the roof, wiring and local rules.</p>
</body></html>`;
}
