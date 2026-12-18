--!strict
-- Spawns bandits at parts tagged "BanditSpawn" and runs simple AI:
-- chase nearest player → flash red (telegraph) → swing.
-- Put a bandit model (with Humanoid + HumanoidRootPart) in ServerStorage named "Bandit".
local Players = game:GetService("Players")
local ServerStorage = game:GetService("ServerStorage")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local CollectionService = game:GetService("CollectionService")

local Config = require(ReplicatedStorage.Shared.Config)
local B = Config.Bandit
local resolveHit = script.Parent:WaitForChild("ResolveEnemyHit") :: BindableFunction

local template = ServerStorage:WaitForChild("Bandit") :: Model

local function nearestPlayer(pos: Vector3): (Player?, BasePart?)
	local best, bestRoot, bestDist = nil, nil, B.AggroRange
	for _, p in Players:GetPlayers() do
		local root = p.Character and p.Character:FindFirstChild("HumanoidRootPart") :: BasePart?
		local hum = p.Character and p.Character:FindFirstChildOfClass("Humanoid")
		if root and hum and hum.Health > 0 then
			local d = (root.Position - pos).Magnitude
			if d < bestDist then
				best, bestRoot, bestDist = p, root, d
			end
		end
	end
	return best, bestRoot
end

local function telegraph(bandit: Model)
	local hl = Instance.new("Highlight")
	hl.FillColor = Color3.fromRGB(255, 40, 40)
	hl.FillTransparency = 0.3
	hl.Parent = bandit
	task.delay(B.TelegraphTime, function()
		hl:Destroy()
	end)
end

local function runAI(bandit: Model)
	local hum = bandit:FindFirstChildOfClass("Humanoid") :: Humanoid
	local root = bandit:FindFirstChild("HumanoidRootPart") :: BasePart
	while hum.Health > 0 and bandit.Parent do
		local player, target = nearestPlayer(root.Position)
		if player and target and not bandit:GetAttribute("Stunned") then
			hum:MoveTo(target.Position)
			if (target.Position - root.Position).Magnitude < 6 then
				telegraph(bandit)
				task.wait(B.TelegraphTime)
				if hum.Health > 0 and not bandit:GetAttribute("Stunned")
					and (target.Position - root.Position).Magnitude < 7 then
					resolveHit:Invoke(player, bandit, B.Damage)
				end
				task.wait(B.AttackInterval)
			end
		end
		task.wait(0.2)
	end
end

local function spawnAt(spawnPart: BasePart)
	local bandit = template:Clone()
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
	task.spawn(runAI, bandit)
end

while true do
	local alive = #CollectionService:GetTagged("Bandit")
	local spawns = CollectionService:GetTagged("BanditSpawn")
	if alive < B.MaxAlive and #spawns > 0 then
		spawnAt(spawns[math.random(1, #spawns)] :: BasePart)
	end
	task.wait(B.RespawnDelay)
end
