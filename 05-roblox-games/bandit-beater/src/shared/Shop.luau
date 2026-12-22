--!strict
-- The no-pay-to-win pledge, in code. Every item is a cosmetic (looks only) and every
-- item can be earned by playing: with coins from fights, or as a boss drop. Robux is
-- only ever a shortcut to the same cosmetic. Shop.validate runs when the server starts
-- and in CI, so an item that gives stats, or can only be bought, never ships.
local Shop = {}

export type Item = {
	id: string,
	name: string,
	kind: string, -- always "cosmetic"
	slot: string, -- "outfit" | "trail" | "pose" | "headwear"
	coins: number?, -- price in coins earned by playing
	earnedFrom: string?, -- or a drop from this boss / quest
	robux: number?, -- optional shortcut; never the only way
}

Shop.Items = {
	{ id = "WaveTrail", name = "Wave weapon trail", kind = "cosmetic", slot = "trail", coins = 300, robux = 49 },
	{ id = "RoninOutfit", name = "Ronin outfit", kind = "cosmetic", slot = "outfit", coins = 800, robux = 99 },
	{ id = "BowPose", name = "Respectful bow (victory pose)", kind = "cosmetic", slot = "pose", coins = 200, robux = 25 },
	{ id = "ChiefsBandana", name = "Chief's bandana", kind = "cosmetic", slot = "headwear", earnedFrom = "Chief Razorfang" },
} :: { Item }

local ALLOWED = { id = true, name = true, kind = true, slot = true, coins = true, earnedFrom = true, robux = true }
local SLOTS = { outfit = true, trail = true, pose = true, headwear = true }

-- Returns true, or false and the first problem found.
function Shop.validate(items: { any }): (boolean, string?)
	local seen = {}
	for i, item in items do
		local where = `item {i} ({item.id or "?"})`
		for key in item do
			if not ALLOWED[key] then
				return false, `{where}: field "{key}" isn't allowed. Items are looks only, never stats.`
			end
		end
		if item.kind ~= "cosmetic" then
			return false, `{where}: kind must be "cosmetic"`
		end
		if not SLOTS[item.slot] then
			return false, `{where}: unknown slot {item.slot}`
		end
		local byCoins = type(item.coins) == "number" and item.coins > 0
		local byDrop = type(item.earnedFrom) == "string" and #item.earnedFrom > 0
		if not (byCoins or byDrop) then
			return false, `{where}: must be earnable by playing (coins or a drop), not Robux only`
		end
		if seen[item.id] then
			return false, `{where}: duplicate id`
		end
		seen[item.id] = true
	end
	return true, nil
end

function Shop.find(id: string): Item?
	for _, item in Shop.Items do
		if item.id == id then
			return item
		end
	end
	return nil
end

return Shop
