--!strict
-- Plain Luau tests for the parts that don't need Roblox. CI runs: luau tests/run.luau
local Progression = require("../src/shared/Progression")
local Shop = require("../src/shared/Shop")

local failed = 0
local function check(name: string, ok: boolean, detail: string?)
	if ok then
		print("ok   " .. name)
	else
		failed += 1
		print("FAIL " .. name .. (detail and (": " .. detail) or ""))
	end
end

-- Levelling
local level, xp, gained = Progression.addXp(1, 0, 100)
check("100 XP takes level 1 to 2", level == 2 and xp == 0 and gained == 1)

-- Rested XP
local tenHours = Progression.restedEarned(10, 10 * 3600, 0, 0.05, 1.5)
check("10 hours away banks half a level", tenHours == math.floor(0.5 * Progression.xpToNext(10)), tostring(tenHours))
local capped = Progression.restedEarned(10, 1000 * 3600, 0, 0.05, 1.5)
check("the bank is capped at 1.5 levels", capped == math.floor(1.5 * Progression.xpToNext(10)), tostring(capped))
check("negative time banks nothing", Progression.restedEarned(10, -50, 7) == 7)
local award, left = Progression.applyRested(25, 100, 2)
check("rested doubles a kill's XP", award == 50 and left == 75)
award, left = Progression.applyRested(25, 10, 2)
check("bonus never exceeds the bank", award == 35 and left == 0)
award, left = Progression.applyRested(25, 0, 2)
check("no bank, normal XP", award == 25 and left == 0)

-- No-pay-to-win pledge
local ok, problem = Shop.validate(Shop.Items)
check("every shipped item passes the pledge", ok, problem)
check("a stat boost is refused", not (Shop.validate({ { id = "x", name = "x", kind = "cosmetic", slot = "trail", coins = 5, damage = 10 } })))
check("a Robux-only item is refused", not (Shop.validate({ { id = "x", name = "x", kind = "cosmetic", slot = "trail", robux = 99 } })))
check("a non-cosmetic is refused", not (Shop.validate({ { id = "x", name = "x", kind = "boost", slot = "trail", coins = 5 } })))
check("the boss drop is earnable", Shop.find("ChiefsBandana") ~= nil and Shop.find("ChiefsBandana").earnedFrom ~= nil)

if failed > 0 then
	error(`{failed} test(s) failed`)
end
print("All Bandit Breaker tests passed")
