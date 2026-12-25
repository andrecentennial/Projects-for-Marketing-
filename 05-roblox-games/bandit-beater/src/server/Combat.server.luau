--!strict
-- Server-authoritative combat. The client only says "I pressed attack/dodge/parry";
-- the server decides cooldowns, range and damage, so exploiters can't cheat.
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local CollectionService = game:GetService("CollectionService")

local Config = require(ReplicatedStorage.Shared.Config)
local PlayerData = require(script.Parent.PlayerData)
local C = Config.Combat

local remote = Instance.new("RemoteEvent")
remote.Name = "CombatAction"
remote.Parent = ReplicatedStorage

-- Hit feedback for every player's screen: flash, damage number, and on a combo finisher a shove.
local hitFx = Instance.new("RemoteEvent")
hitFx.Name = "HitFx"
hitFx.Parent = ReplicatedStorage

type State = { lastAttack: number, comboCount: number, lastDodge: number, iframesUntil: number, lastParry: number, parryUntil: number }
local states: { [Player]: State } = {}

local function state(player: Player): State
	local s = states[player]
	if not s then
		s = { lastAttack = 0, comboCount = 0, lastDodge = -math.huge, iframesUntil = 0, lastParry = -math.huge, parryUntil = 0 }
		states[player] = s
	end
	return s
end

local function rootOf(model: Model?): BasePart?
	return model and model:FindFirstChild("HumanoidRootPart") :: BasePart?
end

local function nearestBandit(from: Vector3): (Model?, number)
	local best, bestDist = nil, math.huge
	for _, bandit in CollectionService:GetTagged("Bandit") do
		local root, hum = rootOf(bandit), bandit:FindFirstChildOfClass("Humanoid")
		if root and hum and hum.Health > 0 then
			local d = (root.Position - from).Magnitude
			if d < bestDist then
				best, bestDist = bandit, d
			end
		end
	end
	return best, bestDist
end

local function onAttack(player: Player)
	local s, now = state(player), os.clock()
	if now - s.lastAttack < C.AttackCooldown then
		return
	end
	s.comboCount = (now - s.lastAttack <= C.ComboWindow) and (s.comboCount % 3) + 1 or 1
	s.lastAttack = now

	local root = rootOf(player.Character)
	if not root then
		return
	end
	local target, dist = nearestBandit(root.Position)
	if not target or dist > C.AttackRange then
		return
	end

	local hum = target:FindFirstChildOfClass("Humanoid") :: Humanoid
	local damage = C.LightDamage * (s.comboCount == 3 and C.ComboFinisherMultiplier or 1)
	if target:GetAttribute("Stunned") then
		damage *= 2 -- reward for a successful parry
	end
	hum:TakeDamage(damage)
	local finisher = s.comboCount == 3
	hitFx:FireAllClients(target, damage, finisher)
	if finisher and not target:GetAttribute("IsBoss") then
		-- Squash & stretch's game cousin: a finisher shoves the bandit back a step.
		local tRoot = target:FindFirstChild("HumanoidRootPart") :: BasePart?
		if tRoot then
			local away = (tRoot.Position - root.Position) * Vector3.new(1, 0, 1)
			if away.Magnitude > 0.01 then
				tRoot:ApplyImpulse((away.Unit * C.FinisherKnockback + Vector3.new(0, C.FinisherKnockback * 0.35, 0)) * tRoot.AssemblyMass)
			end
		end
	end
	-- remember who helped, so a boss can reward everyone who fought it
	local helpers = target:FindFirstChild("Attackers") :: Folder?
	if helpers and not helpers:FindFirstChild(tostring(player.UserId)) then
		local tag = Instance.new("ObjectValue")
		tag.Name = tostring(player.UserId)
		tag.Value = player
		tag.Parent = helpers
	end
	if hum.Health <= 0 and not target:GetAttribute("Rewarded") and not target:GetAttribute("IsBoss") then
		target:SetAttribute("Rewarded", true)
		PlayerData.reward(player, target:GetAttribute("XpReward") or Config.Bandit.XpReward, target:GetAttribute("CoinReward") or Config.Bandit.CoinReward)
	end
end

local function onDodge(player: Player)
	local s, now = state(player), os.clock()
	if now - s.lastDodge < C.DodgeCooldown then
		return
	end
	s.lastDodge = now
	s.iframesUntil = now + C.DodgeIFrames
end

local function onParry(player: Player)
	local s, now = state(player), os.clock()
	if now - s.lastParry < C.ParryCooldown then
		return
	end
	s.lastParry = now
	s.parryUntil = now + C.ParryWindow
end

remote.OnServerEvent:Connect(function(player, action)
	if action == "Attack" then
		onAttack(player)
	elseif action == "Dodge" then
		onDodge(player)
	elseif action == "Parry" then
		onParry(player)
	end
end)

Players.PlayerRemoving:Connect(function(player)
	states[player] = nil
end)

-- Called by the bandit AI when its telegraphed swing lands.
-- Returns "parried", "dodged" or "hit".
local Combat = {}
function Combat.resolveEnemyHit(player: Player, bandit: Model, damage: number): string
	local s, now = state(player), os.clock()
	if now < s.parryUntil then
		bandit:SetAttribute("Stunned", true)
		task.delay(C.ParryStun, function()
			if bandit.Parent then
				bandit:SetAttribute("Stunned", false)
			end
		end)
		return "parried"
	end
	if now < s.iframesUntil then
		return "dodged"
	end
	local hum = player.Character and player.Character:FindFirstChildOfClass("Humanoid")
	if hum then
		hum:TakeDamage(damage)
	end
	return "hit"
end

-- Share with BanditSpawner via a BindableFunction (scripts can't require each other's returns).
local resolver = Instance.new("BindableFunction")
resolver.Name = "ResolveEnemyHit"
resolver.OnInvoke = Combat.resolveEnemyHit
resolver.Parent = script.Parent
