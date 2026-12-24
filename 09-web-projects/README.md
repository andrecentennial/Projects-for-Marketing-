# Web projects

Fifteen small sites and games in plain HTML, CSS and JavaScript. No frameworks, no build step, nothing to install.

**[Open them all](https://andrecentennial.github.io/Projects-for-Marketing-/09-web-projects/)**

| Level | Project | What to look at in the code |
|---|---|---|
| Beginner | [Survey form](survey-form/) | Form validation, a multi-step form, saving with `localStorage` |
| Beginner | [Quiz](quiz/) | Arrays, shuffling, a timer, building buttons in JavaScript |
| Beginner | [Photo gallery](photo-gallery/) | Flexbox rows, filters, `<dialog>`, reading files from the device |
| Beginner | [Countdown](countdown/) | Dates, `setInterval`, a canvas confetti finish |
| Beginner | [Login form](login-form/) | Accessible errors, show/hide password, a strength meter |
| Intermediate | [Jamaican restaurant](jamaican-restaurant/) | "87Fix" (876 is Jamaica's area code, and the F doubles as a 6): menu filters, an order with tax, opening hours, booking |
| Intermediate | [Portfolio](portfolio/) | A page built from one list of data, drawn as a transit map |
| Intermediate | [Online shop](kite-shop/) | "Loft" kites: search, sorting, a saved cart, SVG products |
| Intermediate | [Landing page](landing-page/) | "Parcel Porch": tabs, FAQ, a small animation, tidying form input |
| Advanced | [Solar system](solar-system/) | Canvas animation, orbits, light and depth |
| Advanced | [Chess](chess/) | Full rules and a computer opponent (`engine.js` has no page code) |
| Advanced | [Parallel park](parallel-parking/) | Car steering, collision checks, touch controls (`physics.js`) |
| Advanced | [Dashboard](dashboard/) | Charts drawn by hand in SVG, tooltips, CSV download |
| Advanced | [Photo feed](photo-feed/) | "Porchlight": stories, likes, comments, making a post |
| Advanced | [Music player](music-player/) | "Riddim Room": songs made live with the Web Audio API (`synth.js`) |

The ideas come from two "HTML/CSS/JS project ideas" lists. Quiz, portfolio and restaurant were on both, so 18 ideas became 15 projects. The Instagram and Spotify ideas are original apps with their own names, looks and content.

## Good to know

- The restaurant, shop, landing page and dashboard are made up. Nothing is ordered, booked, charged or sent.
- Pictures, products and songs are made in code. Anything you save stays in your own browser.
- Each folder has `index.html`, `style.css` and `script.js`. They share the reset in `shared/base.css`; the two photo projects also share `shared/scenes.js`.

## Run and test

```bash
python3 -m http.server        # from the repo root, then open localhost:8000/09-web-projects/
cd 09-web-projects && node --test tests/*.test.js
```

The tests check the chess rules against published move counts, and search for a way to park on every level to prove each one can be finished.
