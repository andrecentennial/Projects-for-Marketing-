--!strict
-- Island 1: Bandit Cove. If the map has no "Island1" model, this builds a playable
-- greybox version: a sandy island, a bandit camp with spawn points, and the
-- Chief's arena behind a gate that opens at Config.Boss.MinLevel.
-- When real art is ready, build Island1 in Studio with the same tags and this script
-- steps aside.
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local CollectionService = game:GetService("CollectionService")

local Config = require(ReplicatedStorage.Shared.Config)
local PlayerData = require(script.Parent.PlayerData)

local SAND = Color3.fromRGB(226, 202, 148)
local GRASS = Color3.fromRGB(96, 150, 72)
local WOOD = Color3.fromRGB(120, 82, 52)
local ROCK = Color3.fromRGB(110, 104, 98)

local function block(parent: Instance, name: string, size: Vector3, cf: CFrame, color: Color3, material: Enum.Material?): Part
	local p = Instance.new("Part")
	p.Name = name
	p.Anchored = true
	p.Size = size
	p.CFrame = cf
	p.Color = color
	p.Material = material or Enum.Material.SmoothPlastic
	p.TopSurface, p.BottomSurface = Enum.SurfaceType.Smooth, Enum.SurfaceType.Smooth
	p.Parent = parent
	return p
end

local function disc(parent: Instance, name: string, radius: number, height: number, pos: Vector3, color: Color3, material: Enum.Material?): Part
	local p = block(parent, name, Vector3.new(height, radius * 2, radius * 2), CFrame.new(pos) * CFrame.Angles(0, 0, math.rad(90)), color, material)
	p.Shape = Enum.PartType.Cylinder
	return p
end

local function sign(parent: Instance, text: string, cf: CFrame)
	local board = block(parent, "Sign", Vector3.new(10, 4, 0.5), cf, WOOD, Enum.Material.Wood)
	local gui = Instance.new("SurfaceGui")
	gui.Face = Enum.NormalId.Front
	gui.Parent = board
	local label = Instance.new("TextLabel")
	label.Size = UDim2.fromScale(1, 1)
	label.BackgroundTransparency = 1
	label.TextScaled = true
	label.Font = Enum.Font.GothamBold
	label.TextColor3 = Color3.fromRGB(255, 240, 210)
	label.Text = text
	label.Parent = gui
end

local function build(): Model
	local R = Config.Island.Radius
	local island = Instance.new("Model")
	island.Name = "Island1"

	disc(island, "Sand", R, 8, Vector3.new(0, -4, 0), SAND, Enum.Material.Sand)
	disc(island, "Grass", R * 0.8, 9, Vector3.new(0, -3.4, 0), GRASS, Enum.Material.Grass)

	local spawn = Instance.new("SpawnLocation")
	spawn.Anchored = true
	spawn.Size = Vector3.new(12, 1, 12)
	spawn.CFrame = CFrame.new(0, 1.6, R * 0.6)
	spawn.Neutral = true
	spawn.Duration = 0
	spawn.Parent = island
	sign(island, Config.Island.Name, CFrame.new(0, 6, R * 0.6 - 10))

	-- Bandit camp (west): tents, crates and invisible spawn markers.
	local camp = Vector3.new(-R * 0.45, 1, 0)
	for i = 1, 3 do
		local a = (i / 3) * math.pi * 2
		local p = camp + Vector3.new(math.cos(a) * 22, 4, math.sin(a) * 22)
		block(island, "Tent", Vector3.new(12, 8, 10), CFrame.new(p) * CFrame.Angles(0, a, 0), Color3.fromRGB(150, 60, 50), Enum.Material.Fabric)
	end
	for i = 1, Config.Island.CampSpawns do
		local a = (i / Config.Island.CampSpawns) * math.pi * 2
		local marker = block(island, "BanditSpawn", Vector3.new(4, 1, 4), CFrame.new(camp + Vector3.new(math.cos(a) * 34, 0.5, math.sin(a) * 34)), Color3.new(1, 0, 0))
		marker.Transparency, marker.CanCollide = 1, false
		CollectionService:AddTag(marker, "BanditSpawn")
	end
	sign(island, "Bandit Camp", CFrame.new(camp + Vector3.new(40, 5, 30)) * CFrame.Angles(0, math.rad(-120), 0))

	-- Boss arena (east): a rock ring with one gate.
	local arena = Vector3.new(R * 0.5, 1, 0)
	local arenaRadius = 38
	disc(island, "ArenaFloor", arenaRadius, 1, arena + Vector3.new(0, -0.4, 0), ROCK, Enum.Material.Slate)
	for i = 0, 23 do
		local a = (i / 24) * math.pi * 2
		if not (a > math.pi * 0.92 and a < math.pi * 1.08) then -- leave a gap for the gate, facing the camp
			block(island, "ArenaWall", Vector3.new(4, 14, 10), CFrame.new(arena + Vector3.new(math.cos(a) * arenaRadius, 7, math.sin(a) * arenaRadius)) * CFrame.Angles(0, -a, 0), ROCK, Enum.Material.Slate)
		end
	end
	local gate = block(island, "BossGate", Vector3.new(3, 14, 12), CFrame.new(arena + Vector3.new(-arenaRadius, 7, 0)), Color3.fromRGB(90, 60, 40), Enum.Material.WoodPlanks)
	gate.Transparency = 0.2
	CollectionService:AddTag(gate, "BossGate")
	sign(island, `{Config.Boss.Name}: level {Config.Boss.MinLevel}+`, CFrame.new(arena + Vector3.new(-arenaRadius - 6, 10, 14)) * CFrame.Angles(0, math.rad(-90), 0))

	local center = block(island, "BossSpawn", Vector3.new(4, 1, 4), CFrame.new(arena + Vector3.new(0, 0.5, 0)), Color3.new(1, 0, 0))
	center.Transparency, center.CanCollide = 1, false
	CollectionService:AddTag(center, "BossSpawn")
	local zone = block(island, "BossArena", Vector3.new(arenaRadius * 2, 30, arenaRadius * 2), CFrame.new(arena + Vector3.new(0, 15, 0)), Color3.new(1, 0, 0))
	zone.Transparency, zone.CanCollide, zone.CanQuery, zone.CanTouch = 1, false, true, false
	CollectionService:AddTag(zone, "BossArena")

	island.Parent = workspace
	return island
end

if not workspace:FindFirstChild("Island1") then
	build()
end

-- The gate: players below the level bounce back with a message; players at the level walk through.
local gateRemote = Instance.new("RemoteEvent")
gateRemote.Name = "GateMessage"
gateRemote.Parent = ReplicatedStorage
local lastMessage: { [Player]: number } = {}

for _, gate in CollectionService:GetTagged("BossGate") do
	local g = gate :: BasePart
	g.CanCollide = false
	g.Touched:Connect(function(hit)
		local character = hit.Parent
		local player = character and Players:GetPlayerFromCharacter(character)
		if not player then
			return
		end
		local data = PlayerData.get(player)
		if data and data.level >= Config.Boss.MinLevel then
			return
		end
		local root = (character :: Model):FindFirstChild("HumanoidRootPart") :: BasePart?
		if root then
			-- push them back out the way they came
			local away = (root.Position - g.Position) * Vector3.new(1, 0, 1)
			if away.Magnitude < 0.1 then
				away = -g.CFrame.LookVector
			end
			root.CFrame = CFrame.new(g.Position + away.Unit * 10 + Vector3.new(0, 2, 0))
		end
		if os.clock() - (lastMessage[player] or 0) > 3 then
			lastMessage[player] = os.clock()
			gateRemote:FireClient(player, `Reach level {Config.Boss.MinLevel} to face {Config.Boss.Name}. You're level {data and data.level or 1}.`)
		end
	end)
end

Players.PlayerRemoving:Connect(function(player)
	lastMessage[player] = nil
end)
