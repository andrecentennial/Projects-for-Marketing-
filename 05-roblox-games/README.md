# 05 — Roblox Games

🌐 **Website:** [`website/index.html`](website/index.html) · live at https://andrecentennial.github.io/Projects-for-Marketing-/05-roblox-games/website/ once GitHub Pages is on

| Game | Genre | Status |
|---|---|---|
| [**Bandit Breaker**](bandit-beater/) | Anime RPG ("bandit beater") — but with combat that's actually fun | Playable demo: Island 1 + first boss |
| Lantern Keeper | Indie cozy-spooky: keep your lighthouse lit through the night | Concept (see GAME-DESIGN.md) |
| Stack Rush | Indie party game: build the tallest tower before the floor floods | Concept (see GAME-DESIGN.md) |

## Why a "bandit beater"?
Grind-based anime RPGs are among the most played genres on Roblox: players love levelling up, unlocking moves and showing off. The genre's reputation problem is that the combat is boring — click, click, click. **Bandit Breaker keeps the addictive progression loop and fixes the combat**: combos, dodge and parry timing, and bosses with patterns you learn.

## Setup
1. Install **Roblox Studio**.
2. Install **Rokit** then Rojo: `rokit add rojo-rbx/rojo`
3. In VS Code install the **Rojo** and **Luau Language Server** extensions.
4. Install the **Rojo plugin** in Studio.
5. `cd bandit-beater && rojo serve` → in Studio click **Rojo → Connect**.

## What's playable (Island 1: Bandit Cove)
Press **Play** in Studio after connecting Rojo. Nothing needs building by hand:
- **The island builds itself** (`Island1.server.luau`): beach, grass, a bandit camp with 6 spawn points, signs, and a rock-ring boss arena. Once you build a real `Island1` model in Studio with the same tags (`BanditSpawn`, `BossSpawn`, `BossArena`, `BossGate`), the script leaves it alone.
- **Bandits** spawn at the camp, flash red before every swing, and can be dodged (Q) or parried (F). Simple greybox models are built in code (`Enemies.luau`); put your own `Bandit` model in ServerStorage to replace them.
- **Chief Razorfang** (`Boss.server.luau`): the arena gate opens at level 3 (about 16 bandits). He has 3 phases: ground slams, then a telegraphed charge, then faster attacks with 2 bandits called in. Everyone who hits him shares 400 XP and 120 coins, and the first win unlocks the **Chief's Bandana** cosmetic. He heals if everyone leaves and returns 60 seconds after defeat.
- **Boss health bar and messages** on screen (`BossBar.client.luau`), and the **About** button with the game's facts and FAQ.
- All numbers (damage, health, phases, rewards) live in `src/shared/Config.luau`.

### Playtest checklist
1. Reach level 3 on bandits (about 16 kills); check the gate stops you at level 2.
2. Parry a slam (F just before it lands): the Chief should be stunned and take double damage.
3. Dodge a charge (Q through it); check you take no damage during the dodge.
4. Phase 3: two bandits join and fight back.
5. Leave and rejoin: level, coins and the bandana are saved (turn on **Studio Access to API Services** in Game Settings → Security to test saving in Studio).

## Making money (the right way for a young audience)
- Cosmetic game passes (auras, weapon skins, titles), VIP server, and Roblox's engagement-based Creator Rewards.
- **No pay-to-win**, no buying power over other players.
- If you ever sell random items, Roblox requires showing the odds — simpler to just not.
- Cash out via Developer Exchange (DevEx) once eligible.
