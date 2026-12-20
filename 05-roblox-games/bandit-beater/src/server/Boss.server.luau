--!strict
-- Chief Razorfang, the Island 1 boss. Three phases with learnable patterns:
--   Phase 1  Ground slam: flashes red, then hits everyone close to him. Dodge or parry.
--   Phase 2  Adds a charge: flashes, turns to a player, then rushes in a straight line.
--   Phase 3  Attacks come faster, and he calls bandits for help.
-- Everyone who hit him shares the reward; the cosmetic drops once per player.
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local CollectionService = game:GetService("CollectionService")

local Config = require(ReplicatedStorage.Shared.Config)
local PlayerData = require(script.Parent.PlayerData)
local Enemies = require(script.Parent.Enemies)
local resolveHit = script.Parent:WaitForChild("ResolveEnemyHit") :: BindableFunction
local B = Config.Boss

local bossEvent = Instance.new("RemoteEvent")
bossEvent.Name = "BossEvent"
bossEvent.Parent = ReplicatedStorage

local function arenaZone(): BasePart?
	return CollectionService:GetTagged("BossArena")[1] :: BasePart?
end

local function playersInArena(): { Player }
	local zone = arenaZone()
	local out = {}
	if not zone then
		return out
	end
	for _, p in Players:GetPlayers() do
		local root = p.Character and p.Character:FindFirstChild("HumanoidRootPart") :: BasePart?
		local hum = p.Character and p.Character:FindFirstChildOfClass("Humanoid")
		if root and hum and hum.Health > 0 then
			local rel = zone.CFrame:PointToObjectSpace(root.Position)
			if math.abs(rel.X) <= zone.Size.X / 2 and math.abs(rel.Z) <= zone.Size.Z / 2 and math.abs(rel.Y) <= zone.Size.Y / 2 then
				table.insert(out, p)
			end
		end
	end
	return out
end

local function announce(kind: string, text: string)
	for _, p in playersInArena() do
		bossEvent:FireClient(p, kind, text)
	end
end

local function flash(model: Model, seconds: number)
	local hl = Instance.new("Highlight")
	hl.FillColor = Color3.fromRGB(255, 40, 40)
	hl.FillTransparency = 0.25
	hl.Parent = model
	task.delay(seconds, function()
		hl:Destroy()
	end)
end

local function rootOf(p: Player): BasePart?
	return p.Character and p.Character:FindFirstChild("HumanoidRootPart") :: BasePart?
end

local function slam(chief: Model, root: BasePart)
	flash(chief, B.TelegraphTime)
	task.wait(B.TelegraphTime)
	if chief:GetAttribute("Stunned") then
		return
	end
	for _, p in playersInArena() do
		local r = rootOf(p)
		if r and (r.Position - root.Position).Magnitude <= B.SlamRadius then
			resolveHit:Invoke(p, chief, B.SlamDamage)
		end
	end
end

local function charge(chief: Model, root: BasePart, hum: Humanoid)
	local targets = playersInArena()
	if #targets == 0 then
		return
	end
	local target = targets[math.random(1, #targets)]
	local tr = rootOf(target)
	if not tr then
		return
	end
	local dir = ((tr.Position - root.Position) * Vector3.new(1, 0, 1)).Unit
	if dir ~= dir then -- standing on top of each other: NaN direction
		return
	end
	root.CFrame = CFrame.lookAt(root.Position, root.Position + dir)
	flash(chief, B.TelegraphTime)
	task.wait(B.TelegraphTime)
	if chief:GetAttribute("Stunned") then
		return
	end
	local hitAlready: { [Player]: boolean } = {}
	local start = root.Position
	for step = 1, 12 do
		if hum.Health <= 0 then
			return
		end
		root.CFrame = CFrame.lookAt(start + dir * (step * 3), start + dir * (step * 3 + 1))
		for _, p in playersInArena() do
			local r = rootOf(p)
			if r and not hitAlready[p] and (r.Position - root.Position).Magnitude < 6 then
				hitAlready[p] = true
				resolveHit:Invoke(p, chief, B.ChargeDamage)
			end
		end
		task.wait(0.03)
	end
end

local function callBandits(near: Vector3)
	for i = 1, B.AddsInPhase3 do
		local bandit = Enemies.makeBandit()
		bandit:PivotTo(CFrame.new(near + Vector3.new(math.cos(i * 2.1) * 16, 4, math.sin(i * 2.1) * 16)))
		local hum = bandit:FindFirstChildOfClass("Humanoid") :: Humanoid
		hum.MaxHealth, hum.Health = Config.Bandit.MaxHealth, Config.Bandit.MaxHealth
		CollectionService:AddTag(bandit, "Bandit")
		bandit.Parent = workspace
		task.spawn(Enemies.runBanditAI, bandit, resolveHit)
		hum.Died:Connect(function()
			task.delay(2, function()
				bandit:Destroy()
			end)
		end)
	end
end

local function reward(chief: Model)
	local attackers = chief:FindFirstChild("Attackers")
	if not attackers then
		return
	end
	for _, tag in attackers:GetChildren() do
		local p = (tag :: ObjectValue).Value :: Player?
		if p and p.Parent then
			PlayerData.reward(p, B.XpReward, B.CoinReward)
			local first = PlayerData.unlock(p, B.RewardCosmetic)
			bossEvent:FireClient(p, "victory", first and `You defeated {B.Name}! New cosmetic: Chief's Bandana.` or `You defeated {B.Name} again!`)
		end
	end
end

local function fight(spawnAt: BasePart)
	local chief = Enemies.makeChief()
	chief:SetAttribute("IsBoss", true)
	chief:SetAttribute("BossName", B.Name)
	chief:PivotTo(spawnAt.CFrame + Vector3.new(0, 6, 0))
	local hum = chief:FindFirstChildOfClass("Humanoid") :: Humanoid
	local root = chief:FindFirstChild("HumanoidRootPart") :: BasePart
	hum.MaxHealth, hum.Health = B.MaxHealth, B.MaxHealth
	CollectionService:AddTag(chief, "Bandit") -- so player attacks can hit him
	chief.Parent = workspace

	local phase = 1
	local calledHelp = false
	hum.HealthChanged:Connect(function(health)
		local frac = health / hum.MaxHealth
		local newPhase = if frac <= B.Phase3At then 3 elseif frac <= B.Phase2At then 2 else 1
		if newPhase > phase then
			phase = newPhase
			chief:SetAttribute("Phase", phase)
			announce("phase", if phase == 2 then `{B.Name} is angry. Watch for the charge!` else `{B.Name} calls for help!`)
		end
	end)
	chief:SetAttribute("Phase", 1)

	local done = false
	hum.Died:Connect(function()
		if done then
			return
		end
		done = true
		reward(chief)
		task.delay(3, function()
			chief:Destroy()
		end)
	end)

	while not done and chief.Parent do
		local here = playersInArena()
		if #here == 0 then
			-- nobody fighting: heal up slowly and wait at the centre
			hum.Health = math.min(hum.MaxHealth, hum.Health + hum.MaxHealth * 0.02)
			hum:MoveTo(spawnAt.Position)
			task.wait(1)
			continue
		end
		if chief:GetAttribute("Stunned") then
			task.wait(0.2)
			continue
		end
		if phase == 3 and not calledHelp then
			calledHelp = true
			callBandits(root.Position)
		end
		local nearest, nearestDist = nil, math.huge
		for _, p in here do
			local r = rootOf(p)
			if r and (r.Position - root.Position).Magnitude < nearestDist then
				nearest, nearestDist = r, (r.Position - root.Position).Magnitude
			end
		end
		if phase >= 2 and math.random() < 0.4 then
			charge(chief, root, hum)
		elseif nearest and nearestDist > B.SlamRadius - 4 then
			hum:MoveTo(nearest.Position)
			task.wait(0.6)
			continue
		else
			slam(chief, root)
		end
		task.wait(B.AttackInterval / (if phase == 3 then B.Phase3Speed else 1))
	end
end

local spawnPart = CollectionService:GetTagged("BossSpawn")[1] :: BasePart?
while not spawnPart do
	task.wait(1)
	spawnPart = CollectionService:GetTagged("BossSpawn")[1] :: BasePart?
end
while true do
	fight(spawnPart :: BasePart)
	announce("info", `{B.Name} returns in {B.RespawnDelay} seconds.`)
	task.wait(B.RespawnDelay)
end
