# 02 — Drecoszns ☀️ (Drecoseasons)

🌐 **Website:** [`website/index.html`](website/index.html) · live at https://andrecentennial.github.io/Projects-for-Marketing-/02-drecoszns-solar/website/ once GitHub Pages is on

Solar for every season. A phone app that tells homeowners in **Jamaica and Canada** how many panels they need, what it costs, and how fast it pays for itself — using the number on their electricity bill.

## Why two countries?
Same question, opposite climates. Jamaica has strong year-round sun and expensive power, so solar pays back fast. Canada has strong summers and weak winters, so sizing matters more. One app that handles both is the hook.

## Features
- Pick a city, enter monthly kWh: panels, kW, cost, savings, payback, roof space, tilt and inverter size, each with an honest range
- Shade, roof direction, night use, a battery for nights and a small wind turbine
- **Backup by appliance:** pick the fridge, fans, lights or pump and get the battery size plus the running and starting watts the inverter must handle (`src/lib/appliances.js`)
- **PDF report:** one page with the numbers and the questions to ask every installer, free and made on the device (`src/lib/report.js`)
- Website extras: check a JPS bill line by line, and check whether an installer's quote is fair
- Everything typed is kept on the device; no account, no ads

**Next**
- [ ] Monthly production chart (winter and summer in Canada)
- [ ] Jamaica net-billing guide and a Canadian rebate finder
- [ ] Quote requests to certified installers (this is how the app would make money; not built, so not advertised)

## Run it
```bash
cd 02-drecoszns-solar
npm install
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
