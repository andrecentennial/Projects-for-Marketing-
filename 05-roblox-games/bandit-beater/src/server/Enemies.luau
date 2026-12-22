--!strict
-- Builds simple enemy models in code, so the game works before any art exists.
-- Replace them later by putting your own models in ServerStorage ("Bandit", "Chief").
local ServerStorage = game:GetService("ServerStorage")
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Config = require(ReplicatedStorage.Shared.Config)
local B = Config.Bandit

local Enemies = {}

local function part(name: string, size: Vector3, color: Color3, parent: Instance): Part
	local p = Instance.new("Part")
	p.Name = name
	p.Size = size
	p.Color = color
	p.Material = Enum.Material.SmoothPlastic
	p.TopSurface, p.BottomSurface = Enum.SurfaceType.Smooth, Enum.SurfaceType.Smooth
	p.Parent = parent
	return p
end

local function weld(a: BasePart, b: BasePart, offset: CFrame)
	b.CFrame = a.CFrame * offset
	local w = Instance.new("WeldConstraint")
	w.Part0, w.Part1 = a, b
	w.Parent = a
end

-- A rigless humanoid: a root box with a body, head and bandana welded on.
local function build(name: string, scale: number, body: Color3, bandana: Color3): Model
	local model = Instance.new("Model")
	model.Name = name
	local root = part("HumanoidRootPart", Vector3.new(2, 2, 1) * scale, body, model)
	root.Transparency = 1
	local torso = part("Torso", Vector3.new(2, 2.2, 1) * scale, body, model)
	weld(root, torso, CFrame.new())
	local head = part("Head", Vector3.new(1.3, 1.3, 1.3) * scale, Color3.fromRGB(232, 190, 150), model)
	weld(root, head, CFrame.new(0, 1.8 * scale, 0))
	local band = part("Bandana", Vector3.new(1.4, 0.35, 1.4) * scale, bandana, model)
	weld(head, band, CFrame.new(0, 0.35 * scale, 0))
	local legs = part("Legs", Vector3.new(1.8, 1.6, 0.9) * scale, Color3.fromRGB(60, 45, 40), model)
	weld(root, legs, CFrame.new(0, -1.9 * scale, 0))
	for _, p in model:GetChildren() do
		if p:IsA("BasePart") then
			p.CanCollide = p == root
			p.Massless = p ~= root
		end
	end
	local hum = Instance.new("Humanoid")
	hum.HipHeight = 2.7 * scale
	hum.WalkSpeed = 14
	hum.Parent = model
	model.PrimaryPart = root
	local attackers = Instance.new("Folder")
	attackers.Name = "Attackers"
	attackers.Parent = model
	return model
end

function Enemies.makeBandit(): Model
	return build("Bandit", 1, Color3.fromRGB(120, 85, 60), Color3.fromRGB(200, 40, 40))
end

function Enemies.makeChief(): Model
	local custom = ServerStorage:FindFirstChild("Chief")
	if custom and custom:IsA("Model") then
		local m = custom:Clone()
		if not m:FindFirstChild("Attackers") then
			local f = Instance.new("Folder")
			f.Name = "Attackers"
			f.Parent = m
		end
		return m
	end
	local chief = build("Chief", 2.2, Color3.fromRGB(70, 50, 45), Color3.fromRGB(255, 202, 58))
	local chiefHumanoid = chief:FindFirstChildOfClass("Humanoid") :: Humanoid
	chiefHumanoid.WalkSpeed = 11
	return chief
end

-- Bandit AI: chase the nearest player, flash red (the telegraph), then swing.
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

function Enemies.runBanditAI(bandit: Model, resolveHit: BindableFunction)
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

return Enemies
