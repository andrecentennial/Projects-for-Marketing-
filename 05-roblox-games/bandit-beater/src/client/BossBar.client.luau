--!strict
-- Boss health bar and fight messages. The health comes from the boss's own
-- Humanoid; the server sends phase changes, gate messages and victory text.
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local CollectionService = game:GetService("CollectionService")
local RunService = game:GetService("RunService")

local player = Players.LocalPlayer
local gui = Instance.new("ScreenGui")
gui.Name = "BossBar"
gui.ResetOnSpawn = false
gui.Parent = player:WaitForChild("PlayerGui")

local frame = Instance.new("Frame")
frame.Visible = false
frame.Size = UDim2.new(0.6, 0, 0, 46)
frame.Position = UDim2.new(0.2, 0, 0, 56)
frame.BackgroundTransparency = 1
frame.Parent = gui
local nameLabel = Instance.new("TextLabel")
nameLabel.Size = UDim2.new(1, 0, 0, 20)
nameLabel.BackgroundTransparency = 1
nameLabel.Font = Enum.Font.GothamBold
nameLabel.TextSize = 16
nameLabel.TextColor3 = Color3.fromRGB(255, 240, 210)
nameLabel.TextStrokeTransparency = 0.5
nameLabel.Parent = frame
local back = Instance.new("Frame")
back.Position = UDim2.new(0, 0, 0, 24)
back.Size = UDim2.new(1, 0, 0, 16)
back.BackgroundColor3 = Color3.fromRGB(40, 20, 25)
back.Parent = frame
Instance.new("UICorner", back).CornerRadius = UDim.new(0, 8)
local fill = Instance.new("Frame")
fill.Size = UDim2.fromScale(1, 1)
fill.BackgroundColor3 = Color3.fromRGB(230, 60, 60)
fill.Parent = back
Instance.new("UICorner", fill).CornerRadius = UDim.new(0, 8)

local toast = Instance.new("TextLabel")
toast.Visible = false
toast.AnchorPoint = Vector2.new(0.5, 0)
toast.Position = UDim2.new(0.5, 0, 0, 112)
toast.Size = UDim2.new(0.8, 0, 0, 40)
toast.BackgroundColor3 = Color3.fromRGB(18, 13, 22)
toast.BackgroundTransparency = 0.2
toast.TextColor3 = Color3.fromRGB(255, 202, 58)
toast.Font = Enum.Font.GothamBold
toast.TextSize = 18
toast.TextWrapped = true
toast.Parent = gui
Instance.new("UICorner", toast).CornerRadius = UDim.new(0, 10)

local toastId = 0
local function show(text: string)
	toastId += 1
	local id = toastId
	toast.Text = text
	toast.Visible = true
	task.delay(4, function()
		if id == toastId then
			toast.Visible = false
		end
	end)
end

local function currentBoss(): Model?
	for _, m in CollectionService:GetTagged("Bandit") do
		if m:GetAttribute("IsBoss") and m.Parent then
			return m :: Model
		end
	end
	return nil
end

RunService.Heartbeat:Connect(function()
	local boss = currentBoss()
	local root = player.Character and player.Character:FindFirstChild("HumanoidRootPart") :: BasePart?
	local bossRoot = boss and boss:FindFirstChild("HumanoidRootPart") :: BasePart?
	local hum = boss and boss:FindFirstChildOfClass("Humanoid")
	if boss and root and bossRoot and hum and (root.Position - bossRoot.Position).Magnitude < 70 then
		frame.Visible = true
		nameLabel.Text = `{boss:GetAttribute("BossName") or "Boss"} · phase {boss:GetAttribute("Phase") or 1}`
		fill.Size = UDim2.fromScale(math.clamp(hum.Health / hum.MaxHealth, 0, 1), 1)
	else
		frame.Visible = false
	end
end)

local bossEvent = ReplicatedStorage:WaitForChild("BossEvent") :: RemoteEvent
bossEvent.OnClientEvent:Connect(function(_kind: string, text: string)
	show(text)
end)
local gate = ReplicatedStorage:WaitForChild("GateMessage") :: RemoteEvent
gate.OnClientEvent:Connect(function(text: string)
	show(text)
end)
