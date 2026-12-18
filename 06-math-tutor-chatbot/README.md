# 06 — Mathbuddy (high-school math tutor chatbot)

🌐 **Website:** [`website/index.html`](website/index.html) · live at https://andrecentennial.github.io/Projects-for-Marketing-/06-math-tutor-chatbot/website/ once GitHub Pages is on

A chat tutor that shows **every step** of an arithmetic problem and says **which BEDMAS rule** it used. Students can type the way they talk ("what is 3 times 4 plus 2?").

![Mathbuddy solving a problem step by step](docs/screenshot.png)

## Features
- Step-by-step BEDMAS solving: brackets, exponents, × ÷ and + − left to right
- **Exact fractions** (1/3 + 1/6 = 1/2, not 0.4999…) and decimals
- Understands words: *times, divided by, plus, minus, squared, cubed, to the power of*
- Friendly error messages ("A bracket was opened but never closed")
- **Practice mode**: reveal one step at a time so the student thinks first
- Big-button symbol keyboard (× ÷ xʸ fractions), works on phones, dark mode
- Optional AI help (Claude) for word problems, with a tutoring prompt that gives hints instead of answers

## Run it
```bash
cd 06-math-tutor-chatbot
npm start         # open http://localhost:3000
npm test          # 9 engine tests
```
No `npm install` needed: zero dependencies. To turn on AI help, `cp .env.example .env` and add your API key.

## How the engine works (`engine/solver.js`)
1. **Extract**: turn words into symbols (`times` → `*`).
2. **Parse**: recursive-descent parser builds a tree. Precedence is built into the grammar, so `-2^2` correctly gives −4.
3. **Reduce**: repeatedly find the first operation that's ready (brackets first, then left to right), compute it exactly, and record the rule used.

## Next steps
- [ ] Algebra: solve `2x + 3 = 11` step by step
- [ ] Percentages and unit conversions
- [ ] "Give me a practice question" with difficulty levels
- [ ] Teacher dashboard (MongoDB) — only with school approval and parental consent rules
