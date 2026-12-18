# Game design

## Bandit Breaker (anime RPG)

**One-line pitch:** A wandering swordsman clears bandit camps across five islands. Every fight is short, flashy and skill-based; every win makes you visibly stronger.

### Core loop (why players keep coming back)
```
Fight bandits (30 s) → XP + coins → level up / new move (every 5–10 min)
        ↑                                              ↓
   Daily quests  ←  Show off aura/skin in hub  ←  Beat island boss (weekly goal)
```

### Combat (what makes it NOT a boring bandit beater)
| Input | Action | Skill element |
|---|---|---|
| Click ×3 | Light combo | 3rd hit does 2× damage if timed in the rhythm window |
| Q | Dodge dash | 0.3 s invincibility, 1.5 s cooldown |
| F | Parry | Press within 0.25 s of an enemy hit → enemy is stunned, you get a free heavy hit |
| E / R | Unlocked skills | Earned at levels 5, 15, 30… (flame slash, wind step, etc.) |

Enemies **telegraph** attacks with a red flash 0.5 s before striking, so parrying is learnable, not luck. Bosses have 3 phases with different patterns.

### Progression
- XP to next level = `100 × level^1.5` (fast early, slower later — see `Progression.luau`)
- Islands gated by level: 1, 10, 25, 45, 70
- Prestige at 100: reset level for a permanent title + aura colour

### Retention hooks (ethical)
- Daily quests (3/day), login streak gives cosmetics not power
- Party bonus: +10% XP when playing with friends (drives invites)
- Weekly boss leaderboard

### Scope for v0.1 (what the starter code does)
- [x] Light combo, dodge, parry (server-authoritative)
- [x] Bandit spawner with telegraphed attacks
- [x] XP / level / coins saved with DataStore
- [ ] First island map (build in Studio)
- [ ] Animations (Moon Animator)
- [ ] Boss

---

## Lantern Keeper (indie concept)
Cozy-spooky co-op. 1–4 players keep a lighthouse lit from dusk to dawn. Gather oil and fix the lamp while shadow creatures try to snuff it out — they only move in the dark, so light is your weapon. 10-minute rounds; upgrades persist. Appeals to fans of short co-op survival games.

## Stack Rush (indie concept)
Party game for 4–12 players. Blocks rain from the sky; grab and stack them to build the tallest tower before the water rises. Physics wobble makes every round funny. 3-minute rounds, perfect for TikTok clips.
