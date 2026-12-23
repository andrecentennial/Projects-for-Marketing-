# Student safety in Quotie

Quotie is a chat used by teenagers, so it must respond safely if a student says they're thinking about suicide, self-harm, or being hurt.

## What happens

1. **On the page** (`public/app.js`): every message is checked by `engine/safety.js` before anything else. If it sounds like the student may be at risk, Quotie shows a support message with helplines and tap-to-call / tap-to-text buttons. The message is **not** solved, **not** sent to the AI and **not** recorded.
2. **On the server** (`server.js`): the same check runs again on `/api/ask`, so even a modified page can't send these messages to the AI.
3. **In the AI's instructions**: if something gets through (unusual wording), Claude is told never to steer a student in distress back to math, to reply warmly, give the same helplines and encourage telling a trusted adult.
4. **Always on screen**: "Feeling low or unsafe? Talk to someone now" under the chat box opens the same support message.

## The helplines (checked December 2026)

| Where | Service | How |
|---|---|---|
| Canada | 9-8-8 Suicide Crisis Helpline | Call or text 9-8-8, 24/7, English and French |
| Canada, young people | Kids Help Phone | Call 1-800-668-6868 or text CONNECT to 686868 |
| Jamaica | Mental Health and Suicide Prevention Helpline (Ministry of Health and Wellness) | 888-NEW-LIFE (888-639-5433) |
| Immediate danger | Emergency services | 9-1-1 in Canada, 119 in Jamaica |

Sources: canada.ca (Mental health support: Get help), kidshelpphone.ca, Jamaica Ministry of Health and Wellness.

## Keeping it right

- **Re-check every number once a year** (and before any school pilot) on the official sites above. Update `engine/safety.js` and the AI instructions in `server.js` together.
- `tests/safety.test.js` checks a list of risky phrasings are caught and ordinary math ("kill the x term", "roll a die") isn't. When a student writes something it misses, add that phrasing to the test first, then to the patterns.
- Keyword checks can't catch everything. That's why the AI instructions and the always-visible help link are there too. Before a school pilot, ask the school how they want a counsellor told.
