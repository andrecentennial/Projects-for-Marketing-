// A short plain-text summary of the results, for WhatsApp or a text message.
export const money = (n, currency) => (currency === 'JMD' ? `J$${Math.round(n).toLocaleString('en-US')}` : `${currency} ${Math.round(n).toLocaleString('en-US')}`);

export function summaryText(result, { place, name } = {}) {
  if (!result) return '';
  const lines = [
    `☀ Drecoszns solar estimate${place ? ` for ${place}` : ''}${name ? ` (${name})` : ''}`,
    `${result.panels} panels · ${result.systemKw} kW`,
    `Covers about ${result.billCoveredPercent}% of the bill`,
    `Saves about ${money(result.annualSavings, result.currency)} a year`,
    `Estimated cost: ${money(result.systemCost, result.currency)}`,
    `Pays for itself in about ${result.paybackYears} years`,
    'An estimate to compare installer quotes with, not a quote.',
    'https://dreco-projects.vercel.app/02-drecoszns-solar/website/',
  ];
  return lines.join('\n');
}

// WhatsApp's own share link: opens the app if it's installed, or WhatsApp Web if not.
export const whatsappLink = (text) => `https://wa.me/?text=${encodeURIComponent(text)}`;
