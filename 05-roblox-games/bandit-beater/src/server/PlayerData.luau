--!strict
-- Loads/saves each player's progress. DataStore calls can fail, so every call is
-- wrapped in pcall and retried; if loading fails we DON'T save over their data.
local DataStoreService = game:GetService("DataStoreService")
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Config = require(ReplicatedStorage.Shared.Config)
local Progression = require(ReplicatedStorage.Shared.Progression)
local Shop = require(ReplicatedStorage.Shared.Shop)

-- The pledge is checked before anyone can join: a stat-boosting or Robux-only item stops the server.
local pledgeOk, pledgeProblem = Shop.validate(Shop.Items)
assert(pledgeOk, `No-pay-to-win check failed: {pledgeProblem}`)

local store = DataStoreService:GetDataStore("BanditBreaker_v" .. Config.SaveVersion)

export type Data = { level: number, xp: number, coins: number, cosmetics: { string }?, rested: number?, lastSeen: number? }
local PlayerData = {}
local cache: { [Player]: Data } = {}
local loadedOk: { [Player]: boolean } = {}

local function retry<T>(fn: () -> T): (boolean, T?)
	for attempt = 1, 3 do
		local ok, result = pcall(fn)
		if ok then
			return true, result
		end
		warn(`DataStore attempt {attempt} failed: {result}`)
		task.wait(attempt)
	end
	return false, nil
end

local function makeLeaderstats(player: Player, data: Data)
	local folder = Instance.new("Folder")
	folder.Name = "leaderstats"
	for _, key in { "level", "coins" } do
		local v = Instance.new("IntValue")
		v.Name = key == "level" and "Level" or "Coins"
		v.Value = (data :: any)[key]
		v.Parent = folder
	end
	folder.Parent = player
end

function PlayerData.get(player: Player): Data?
	return cache[player]
end

-- Cosmetics are looks only (never stats). Returns true the first time it's unlocked.
function PlayerData.unlock(player: Player, cosmetic: string): boolean
	local data = cache[player]
	if not data then
		return false
	end
	data.cosmetics = data.cosmetics or {}
	if table.find(data.cosmetics :: { string }, cosmetic) then
		return false
	end
	table.insert(data.cosmetics :: { string }, cosmetic)
	return true
end

function PlayerData.reward(player: Player, xp: number, coins: number)
	local data = cache[player]
	if not data then
		return
	end
	local levelsGained
	local R = Config.Rested
	xp, data.rested = Progression.applyRested(xp, data.rested or 0, R.Multiplier)
	player:SetAttribute("RestedXp", data.rested)
	data.level, data.xp, levelsGained = Progression.addXp(data.level, data.xp, xp)
	data.coins += coins
	local stats = player:FindFirstChild("leaderstats")
	if stats then
		(stats :: any).Level.Value = data.level;
		(stats :: any).Coins.Value = data.coins
	end
	if levelsGained > 0 then
		local skill = Progression.SkillUnlocks[data.level]
		print(`{player.Name} reached level {data.level}{skill and (" and unlocked " .. skill) or ""}`)
	end
end

local function save(player: Player)
	local data = cache[player]
	if data and loadedOk[player] then
		data.lastSeen = os.time()
		retry(function()
			store:SetAsync(tostring(player.UserId), data)
		end)
	end
end

Players.PlayerAdded:Connect(function(player)
	local ok, saved = retry(function()
		return store:GetAsync(tostring(player.UserId))
	end)
	loadedOk[player] = ok
	local data: Data = (ok and saved) or { level = 1, xp = 0, coins = 0 }
	data.cosmetics = data.cosmetics or {} -- older saves don't have this yet
	-- Welcome back: time away becomes rested XP (double XP from kills until it runs out).
	local R = Config.Rested
	if data.lastSeen then
		data.rested = Progression.restedEarned(data.level, os.time() - data.lastSeen, data.rested or 0, R.PerHour, R.MaxLevels)
	end
	player:SetAttribute("RestedXp", data.rested or 0)
	if not ok then
		warn(`Could not load {player.Name}'s data; progress this session won't be saved`)
	end
	cache[player] = data
	makeLeaderstats(player, data)
end)

Players.PlayerRemoving:Connect(function(player)
	save(player)
	cache[player] = nil
	loadedOk[player] = nil
end)

game:BindToClose(function()
	for _, player in Players:GetPlayers() do
		task.spawn(save, player)
	end
	task.wait(3)
end)

return PlayerData
