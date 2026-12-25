# 06 — Quotie (high-school math tutor chatbot)

🌐 **Website:** [`website/index.html`](website/index.html) · live at https://andrecentennial.github.io/Projects-for-Marketing-/06-math-tutor-chatbot/website/ once GitHub Pages is on

A chat tutor that shows **every step** of arithmetic, linear and quadratic equations and percentages, and says **which rule** it used. All steps are free. Students can type the way they talk ("what is 3 times 4 plus 2?").

![Quotie solving a problem step by step](docs/screenshot.png)

## Features
- Step-by-step BEDMAS solving: brackets, exponents, × ÷ and + − left to right
- **Exact fractions** (1/3 + 1/6 = 1/2, not 0.4999…) and decimals
- Understands words: *times, divided by, plus, minus, squared, cubed, to the power of*
- Friendly error messages ("A bracket was opened but never closed")
- **Equations**: linear (brackets, x on both sides, fractions) and quadratics by square roots, factoring or the formula, with exact answers like (−3 ± √5)/2 checked against the original
- **Try it first**: the student answers before seeing the working, with hints one at a time
- **Practice sets**: five questions in five topics at three levels, with a score and a day streak
- Big-button symbol keyboard (× ÷ xʸ fractions), works on phones, dark mode
- Optional AI help (Claude) for word problems, with a tutoring prompt that gives hints instead of answers

## Run it
```bash
cd 06-math-tutor-chatbot
npm start         # open http://localhost:3000
npm test
```
No `npm install` needed: zero dependencies. To turn on AI help, `cp .env.example .env` and add your API key.

## How the engine works (`engine/solver.js`)
1. **Extract**: turn words into symbols (`times` → `*`).
2. **Parse**: recursive-descent parser builds a tree. Precedence is built into the grammar, so `-2^2` correctly gives −4.
3. **Reduce**: repeatedly find the first operation that's ready (brackets first, then left to right), compute it exactly, and record the rule used.

## Next steps
- [ ] Unit conversions and systems of two equations
- [ ] Graphs of lines and parabolas
- [ ] Teacher dashboard, only with school approval and parental consent rules
