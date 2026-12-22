--!strict
-- What a hit feels like. Built on animation principles:
--   exaggerated feedback  the enemy flashes white for a moment
--   moving in arcs        the damage number curves up and away, not straight up
--   slow in / slow out    the number eases out as it rises and fades
--   follow through        it pops past full size and settles back
-- With Roblox's Reduce Motion setting on, numbers appear and fade in place.
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local TweenService = game:GetService("TweenService")
local GuiService = game:GetService("GuiService")

local hitFx = ReplicatedStorage:WaitForChild("HitFx") :: RemoteEvent

local function reducedMotion(): boolean
	local ok, on = pcall(function()
		return (GuiService :: any).ReducedMotionEnabled
	end)
	return ok and on == true
end

local function flash(model: Model, finisher: boolean)
	local h = Instance.new("Highlight")
	h.FillColor = Color3.new(1, 1, 1)
	h.FillTransparency = finisher and 0.1 or 0.35
	h.OutlineTransparency = 1
	h.DepthMode = Enum.HighlightDepthMode.Occluded
	h.Parent = model
	TweenService:Create(h, TweenInfo.new(finisher and 0.18 or 0.1, Enum.EasingStyle.Quad, Enum.EasingDirection.Out), { FillTransparency = 1 }):Play()
	task.delay(0.25, function()
		h:Destroy()
	end)
end

local function damageNumber(model: Model, amount: number, finisher: boolean)
	local head = model:FindFirstChild("Head") :: BasePart?
	if not head then
		return
	end
	local still = reducedMotion()
	local gui = Instance.new("BillboardGui")
	gui.Size = UDim2.fromOffset(120, 50)
	gui.StudsOffset = Vector3.new(0, 2, 0)
	gui.AlwaysOnTop = true
	gui.Adornee = head
	local label = Instance.new("TextLabel")
	label.BackgroundTransparency = 1
	label.Size = UDim2.fromScale(1, 1)
	label.Font = Enum.Font.GothamBlack
	label.Text = tostring(math.floor(amount))
	label.TextScaled = true
	label.TextColor3 = finisher and Color3.fromRGB(255, 202, 58) or Color3.new(1, 1, 1)
	label.TextStrokeTransparency = 0.2
	label.Parent = gui
	local scale = Instance.new("UIScale")
	scale.Scale = still and 1 or 0.4
	scale.Parent = label
	gui.Parent = head

	local life = 0.7
	if not still then
		-- Pop past full size, then settle back (follow through).
		local peak = finisher and 1.35 or 1.15
		local pop = TweenService:Create(scale, TweenInfo.new(0.14, Enum.EasingStyle.Quad, Enum.EasingDirection.Out), { Scale = peak })
		pop.Completed:Connect(function()
			TweenService:Create(scale, TweenInfo.new(0.16, Enum.EasingStyle.Back, Enum.EasingDirection.Out), { Scale = finisher and 1.15 or 1 }):Play()
		end)
		pop:Play()
		-- Rise along an arc: the sideways drift eases out while the climb eases in,
		-- so the number curves up and away instead of moving in a straight line.
		local side = (math.random() < 0.5 and -1 or 1) * (1.2 + math.random())
		TweenService:Create(gui, TweenInfo.new(life, Enum.EasingStyle.Sine, Enum.EasingDirection.Out), { StudsOffset = Vector3.new(side, 2, 0) }):Play()
		TweenService:Create(gui, TweenInfo.new(life, Enum.EasingStyle.Quad, Enum.EasingDirection.In), { ExtentsOffsetWorldSpace = Vector3.new(0, 2.5, 0) }):Play()
	end
	TweenService:Create(label, TweenInfo.new(life * 0.5, Enum.EasingStyle.Quad, Enum.EasingDirection.In, 0, false, life * 0.5), { TextTransparency = 1, TextStrokeTransparency = 1 }):Play()
	task.delay(life + 0.05, function()
		gui:Destroy()
	end)
end

hitFx.OnClientEvent:Connect(function(model: Model, amount: number, finisher: boolean)
	if typeof(model) ~= "Instance" or not model:IsA("Model") or not model.Parent then
		return
	end
	flash(model, finisher)
	damageNumber(model, amount, finisher)
end)
