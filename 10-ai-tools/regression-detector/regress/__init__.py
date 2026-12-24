"""Tells you whether a new model or prompt really got worse, or just got unlucky."""
from .compare import Report, compare

__all__ = ["Report", "compare"]
