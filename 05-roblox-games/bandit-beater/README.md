# Bandit Breaker

Anime RPG starter for Roblox, synced from VS Code with Rojo. Design doc: [../GAME-DESIGN.md](../GAME-DESIGN.md).

## Files
| File | Runs on | Does |
|---|---|---|
| `src/shared/Config.luau` | both | Every tuning number (damage, cooldowns, parry window) |
| `src/shared/Progression.luau` | both | XP curve and skill unlock levels |
| `src/server/PlayerData.luau` | server | Saves level/XP/coins with DataStore (retries, never overwrites on a failed load) |
| `src/server/Combat.server.luau` | server | Validates attacks, combos, dodge i-frames, parry |
| `src/server/BanditSpawner.server.luau` | server | Spawns bandits, chase → red flash → swing |
| `src/client/CombatInput.client.luau` | client | Click/Q/F (+ gamepad and mobile buttons) |

## In Studio, before you press Play
1. Make a bandit: Insert an R15 rig, name it **Bandit**, put it in **ServerStorage**.
2. Place a few anchored parts where bandits should appear and give them the tag **BanditSpawn** (Tag Editor / Properties → Tags).
3. Game Settings → Security → enable **Studio Access to API Services** (for saving).
4. `rojo serve`, connect, press Play.

## Next
- [ ] Attack/dodge animations + hit sound and screen shake (this is where "feel" comes from)
- [ ] Damage numbers UI
- [ ] First boss with 3 phases
- [ ] Shop for cosmetic auras (coins)
