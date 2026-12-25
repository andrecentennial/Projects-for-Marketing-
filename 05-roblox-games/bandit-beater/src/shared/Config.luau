--!strict
-- All tuning numbers in one place so balancing never means hunting through code.
local Config = {
	Combat = {
		LightDamage = 10,
		ComboFinisherMultiplier = 2, -- 3rd hit of a combo
		ComboWindow = 0.8, -- seconds allowed between combo hits
		AttackCooldown = 0.35,
		AttackRange = 8, -- studs; server checks this so exploiters can't hit from across the map
		DodgeIFrames = 0.3,
		DodgeCooldown = 1.5,
		ParryWindow = 0.25,
		ParryCooldown = 0.8, -- server-enforced, so spamming parry can't block every hit
		ParryStun = 1.5,
		FinisherKnockback = 28, -- studs/second added to a bandit hit by a combo finisher
	},
	Bandit = {
		MaxHealth = 60,
		Damage = 8,
		TelegraphTime = 0.5, -- red flash before every attack
		AttackInterval = 2.0,
		AggroRange = 40,
		XpReward = 25,
		CoinReward = 5,
		MaxAlive = 6,
		RespawnDelay = 4,
	},
	-- Island 1: Bandit Cove. Built by Island1.server.luau if the map doesn't have it.
	Island = {
		Name = "Bandit Cove",
		Radius = 160, -- studs
		CampSpawns = 6,
	},
	Boss = {
		Name = "Chief Razorfang",
		MinLevel = 3, -- the arena gate opens at this level (about 16 bandits from level 1)
		MaxHealth = 1500,
		SlamDamage = 18,
		SlamRadius = 14,
		ChargeDamage = 25,
		TelegraphTime = 0.7, -- red flash before every boss attack
		AttackInterval = 2.4,
		Phase2At = 0.66, -- fraction of health
		Phase3At = 0.33,
		Phase3Speed = 1.35, -- attacks come this much faster in phase 3
		AddsInPhase3 = 2, -- bandits he calls for help
		XpReward = 400,
		CoinReward = 120,
		RewardCosmetic = "ChiefsBandana", -- cosmetic only, never stats
		RespawnDelay = 60,
	},
	Rested = {
		PerHour = 0.05, -- share of the current level's XP banked per hour away
		MaxLevels = 1.5, -- the bank never holds more than this many levels' worth
		Multiplier = 2, -- XP from kills while the bank lasts
	},
	SaveVersion = 1,
}

return Config
