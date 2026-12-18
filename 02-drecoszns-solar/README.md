# 02 — Drecoszns ☀️ (Drecoseasons)

🌐 **Website:** [`website/index.html`](website/index.html) · live at https://andrecentennial.github.io/Projects-for-Marketing-/02-drecoszns-solar/website/ once GitHub Pages is on

Solar for every season. A phone app that tells homeowners in **Jamaica and Canada** how many panels they need, what it costs, and how fast it pays for itself — using the number on their electricity bill.

## Why two countries?
Same question, opposite climates. Jamaica has strong year-round sun and expensive power, so solar pays back fast. Canada has strong summers and weak winters, so sizing matters more. One app that handles both is the hook.

## Features
**Now (starter)**
- Pick country + city, enter monthly kWh → panels, kW, cost, savings, payback, CO₂
- Override the electricity rate with your own bill
- Tested calculator (`npm test`)

**Next**
- [ ] Monthly production chart (winter vs summer in Canada, hurricane-season tips in Jamaica)
- [ ] Battery backup sizing (outages after storms)
- [ ] Jamaica net-billing guide: steps to apply for the licence through the energy ministry, live export rate from OUR
- [ ] Canada: provincial rebate finder
- [ ] "Get 3 quotes" — send a lead to certified installers (this is how the app makes money)
- [ ] Save estimates to MongoDB so users can come back

## Run it
```bash
cd 02-drecoszns-solar
npm install
npm run setup
npm test        # runs the calculator tests
npx expo start  # scan with Expo Go
```

## How the math works
```
kWh per kW per year = peak sun hours × 365 × 0.8 (performance ratio)
system kW          = yearly use ÷ kWh per kW per year
panels             = system kW × 1000 ÷ 430 W, rounded up
savings            = self-used kWh × your rate + exported kWh × export rate
payback            = system cost ÷ yearly savings
```
All regional defaults live in `src/lib/regions.js` and are estimates to update with official numbers.
