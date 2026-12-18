--!nonstrict
-- "About Bandit Breaker" panel: an "About" button that opens the same facts, plans
-- and FAQ shown on the website. The text comes from ReplicatedStorage.Shared.GameInfo,
-- which tools/sync_content.py generates from website/content.json, so one edit
-- updates the site and the game.
-- Roblox can't open web links for players, so sources are named, not linked.

local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local GameInfo = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("GameInfo"))
local player = Players.LocalPlayer

local GOLD = Color3.fromRGB(255, 202, 58)
local INK = Color3.fromRGB(251, 242, 227)
local MUTED = Color3.fromRGB(197, 184, 201)
local PANEL = Color3.fromRGB(30, 22, 36)

local gui = Instance.new("ScreenGui")
gui.Name = "AboutPanel"
gui.ResetOnSpawn = false
gui.Parent = player:WaitForChild("PlayerGui")

local button = Instance.new("TextButton")
button.Name = "AboutButton"
button.Size = UDim2.fromOffset(96, 36)
button.Position = UDim2.new(1, -108, 0, 12)
button.BackgroundColor3 = GOLD
button.TextColor3 = Color3.fromRGB(18, 13, 22)
button.Font = Enum.Font.GothamBold
button.TextSize = 16
button.Text = "About"
Instance.new("UICorner", button).CornerRadius = UDim.new(0, 10)
button.Parent = gui

local panel = Instance.new("ScrollingFrame")
panel.Name = "Panel"
panel.Visible = false
panel.Size = UDim2.new(0.9, 0, 0.75, 0)
panel.Position = UDim2.fromScale(0.05, 0.12)
panel.BackgroundColor3 = PANEL
panel.BorderSizePixel = 0
panel.ScrollBarThickness = 8
panel.AutomaticCanvasSize = Enum.AutomaticSize.Y
panel.CanvasSize = UDim2.new()
Instance.new("UICorner", panel).CornerRadius = UDim.new(0, 14)
local sizeLimit = Instance.new("UISizeConstraint")
sizeLimit.MaxSize = Vector2.new(560, 640)
sizeLimit.Parent = panel
local pad = Instance.new("UIPadding")
pad.PaddingTop, pad.PaddingBottom = UDim.new(0, 16), UDim.new(0, 16)
pad.PaddingLeft, pad.PaddingRight = UDim.new(0, 16), UDim.new(0, 16)
pad.Parent = panel
local list = Instance.new("UIListLayout")
list.Padding = UDim.new(0, 8)
list.SortOrder = Enum.SortOrder.LayoutOrder
list.Parent = panel
panel.Parent = gui

local order = 0
local function addText(text: string, size: number, color: Color3, bold: boolean?)
	order += 1
	local label = Instance.new("TextLabel")
	label.LayoutOrder = order
	label.BackgroundTransparency = 1
	label.Size = UDim2.new(1, 0, 0, 0)
	label.AutomaticSize = Enum.AutomaticSize.Y
	label.TextWrapped = true
	label.TextXAlignment = Enum.TextXAlignment.Left
	label.Font = if bold then Enum.Font.GothamBold else Enum.Font.Gotham
	label.TextSize = size
	label.TextColor3 = color
	label.Text = text
	label.Parent = panel
end

addText("Why Bandit Breaker", 24, INK, true)
if GameInfo.banner and GameInfo.banner.text then
	addText("NEW: " .. GameInfo.banner.text, 16, GOLD, true)
end
for _, stat in GameInfo.stats or {} do
	addText(stat.value, 22, GOLD, true)
	addText(stat.label, 16, INK)
	addText("Source: " .. stat.source .. (if stat.asOf then " · data as of " .. stat.asOf else ""), 13, MUTED)
end
if GameInfo.plans then
	addText("Free to play. Never pay to win.", 20, INK, true)
	for _, plan in GameInfo.plans do
		addText(plan.name .. ": " .. plan.price .. ". " .. (plan.detail or ""), 16, INK)
	end
end
if GameInfo.faq then
	addText("Questions people ask", 20, INK, true)
	for _, item in GameInfo.faq do
		addText(item.q, 16, INK, true)
		addText(item.a, 15, MUTED)
	end
end
if GameInfo.lastUpdated then
	addText("Last updated " .. GameInfo.lastUpdated, 13, MUTED)
end

button.Activated:Connect(function()
	panel.Visible = not panel.Visible
	button.Text = if panel.Visible then "Close" else "About"
end)
