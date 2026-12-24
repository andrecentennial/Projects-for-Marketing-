"""Finds places where Markdown docs no longer match the Python code, and repairs the safe ones."""
from .heal import heal
from .scan import Problem, scan

__all__ = ["Problem", "heal", "scan"]
