--!strict
-- Click = attack, Q = dodge, F = parry. Mobile players get on-screen buttons via ContextActionService.
local ContextActionService = game:GetService("ContextActionService")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Players = game:GetService("Players")

local remote = ReplicatedStorage:WaitForChild("CombatAction") :: RemoteEvent
local player = Players.LocalPlayer

local function dashForward()
	local root = player.Character and player.Character:FindFirstChild("HumanoidRootPart") :: BasePart?
	if root then
		root.AssemblyLinearVelocity = root.CFrame.LookVector * 60 + Vector3.new(0, 5, 0)
	end
end

local function bind(name: string, keys: { Enum.KeyCode | Enum.UserInputType }, onPress: () -> ())
	ContextActionService:BindAction(name, function(_, inputState)
		if inputState == Enum.UserInputState.Begin then
			onPress()
		end
		return Enum.ContextActionResult.Pass
	end, true, table.unpack(keys))
	ContextActionService:SetTitle(name, name)
end

bind("Attack", { Enum.UserInputType.MouseButton1, Enum.KeyCode.ButtonR2 }, function()
	remote:FireServer("Attack")
end)
bind("Dodge", { Enum.KeyCode.Q, Enum.KeyCode.ButtonB }, function()
	dashForward() -- feels instant on the client; server owns the invincibility frames
	remote:FireServer("Dodge")
end)
bind("Parry", { Enum.KeyCode.F, Enum.KeyCode.ButtonL2 }, function()
	remote:FireServer("Parry")
end)
