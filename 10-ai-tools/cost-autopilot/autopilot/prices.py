from __future__ import annotations

import json
from pathlib import Path


class PriceList:
    """Prices live in prices.json, with the date they were checked, because they change."""

    def __init__(self, path: str | Path | None = None):
        data = json.loads(Path(path or Path(__file__).with_name("prices.json")).read_text(encoding="utf-8"))
        self.models, self.checked, self.source = data["models"], data["checked"], data["source"]

    def cost(self, model: str, usage: dict) -> float:
        """Dollars for one call, from the usage block that the API returns."""
        price = self.models[model]
        fresh, read, write = usage.get("input_tokens", 0), usage.get("cache_read_input_tokens") or 0, usage.get("cache_creation_input_tokens") or 0
        if "over" in price and fresh + read + write > price["over"]:
            price = price["over_prices"]
        return (fresh * price["input"] + read * price["cache_read"] + write * price["cache_write"] + usage.get("output_tokens", 0) * price["output"]) / 1_000_000

    def cheapest_first(self, models: list[str]) -> list[str]:
        return sorted(models, key=lambda m: self.models[m]["input"] + self.models[m]["output"])
