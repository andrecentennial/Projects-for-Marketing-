"""A semantic cache for LLM APIs that learns, per question, when reuse is safe."""
from .cache import Hit, Miss, SemanticCache
from .embed import HTTPEmbedder, LexicalEmbedder

__all__ = ["Hit", "HTTPEmbedder", "LexicalEmbedder", "Miss", "SemanticCache"]
