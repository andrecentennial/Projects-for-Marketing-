--!strict
-- Spawns bandits at parts tagged "BanditSpawn" and runs simple AI:
-- chase nearest player → flash red (telegraph) → swing.
-- Uses ServerStorage.Bandit if you've made a model (Humanoid + HumanoidRootPart);
-- otherwise Enemies.makeBandit() builds a simple one so the game runs straight away.
local ServerStorage = game:GetService("ServerStorage")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local CollectionService = game:GetService("CollectionService")

local Config = require(ReplicatedStorage.Shared.Config)
local B = Config.Bandit
local resolveHit = script.Parent:WaitForChild("ResolveEnemyHit") :: BindableFunction

local Enemies = require(script.Parent.Enemies)
local function newBandit(): Model
	local custom = ServerStorage:FindFirstChild("Bandit")
	return if custom and custom:IsA("Model") then custom:Clone() else Enemies.makeBandit()
end

local function spawnAt(spawnPart: BasePart)
	local bandit = newBandit()
	bandit:PivotTo(spawnPart.CFrame + Vector3.new(0, 3, 0))
	local hum = bandit:FindFirstChildOfClass("Humanoid") :: Humanoid
	hum.MaxHealth, hum.Health = B.MaxHealth, B.MaxHealth
	CollectionService:AddTag(bandit, "Bandit")
	bandit.Parent = workspace
	hum.Died:Connect(function()
		task.delay(2, function()
			bandit:Destroy()
		end)
	end)
	task.spawn(Enemies.runBanditAI, bandit, resolveHit)
end

while true do
	local alive = 0
	for _, b in CollectionService:GetTagged("Bandit") do
		if not b:GetAttribute("IsBoss") then
			alive += 1
		end
	end
	local spawns = CollectionService:GetTagged("BanditSpawn")
	if alive < B.MaxAlive and #spawns > 0 then
		spawnAt(spawns[math.random(1, #spawns)] :: BasePart)
	end
	task.wait(B.RespawnDelay)
end
