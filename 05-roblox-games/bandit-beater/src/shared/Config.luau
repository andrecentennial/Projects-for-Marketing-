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
		ParryStun = 1.5,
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
	SaveVersion = 1,
}

return Config
