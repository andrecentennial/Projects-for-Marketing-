--!strict
local Progression = {}

-- XP needed to go from `level` to `level + 1`.
function Progression.xpToNext(level: number): number
	return math.floor(100 * level ^ 1.5)
end

-- Adds XP and returns the new level, leftover XP and how many levels were gained.
function Progression.addXp(level: number, xp: number, gained: number): (number, number, number)
	local levelsGained = 0
	xp += gained
	while xp >= Progression.xpToNext(level) do
		xp -= Progression.xpToNext(level)
		level += 1
		levelsGained += 1
	end
	return level, xp, levelsGained
end

-- Rested XP: time away banks a bonus, so coming back after a break means catching up,
-- not grinding. Each hour offline banks `perHour` of the current level's XP; the bank holds
-- at most `maxLevels` levels' worth. While it lasts, kills give `multiplier` times XP.
function Progression.restedEarned(level: number, offlineSeconds: number, pool: number, perHour: number?, maxLevels: number?): number
	local hours = math.max(0, offlineSeconds) / 3600
	local cap = math.floor((maxLevels or 1.5) * Progression.xpToNext(level))
	return math.min(cap, pool + math.floor(hours * (perHour or 0.05) * Progression.xpToNext(level)))
end

-- Returns the XP to award and what's left in the bank.
function Progression.applyRested(gained: number, pool: number, multiplier: number?): (number, number)
	local bonus = math.min(gained * ((multiplier or 2) - 1), pool)
	return gained + bonus, pool - bonus
end

-- Skills unlock at fixed levels.
Progression.SkillUnlocks = {
	[5] = "FlameSlash",
	[15] = "WindStep",
	[30] = "ThunderDrop",
}

return Progression
