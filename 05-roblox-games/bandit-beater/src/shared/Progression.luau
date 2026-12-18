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

-- Skills unlock at fixed levels.
Progression.SkillUnlocks = {
	[5] = "FlameSlash",
	[15] = "WindStep",
	[30] = "ThunderDrop",
}

return Progression
