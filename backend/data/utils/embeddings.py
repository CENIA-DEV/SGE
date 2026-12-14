import os
from collections.abc import Sequence
from functools import lru_cache

from sentence_transformers import SentenceTransformer

DEFAULT_MODEL_NAME = "Qwen/Qwen3-Embedding-0.6B"


@lru_cache(maxsize=None)
def get_model(model_name: str | None = None) -> SentenceTransformer:
    """Load the embedding model once per model name.

    Cached and lazy so that importing this module stays cheap and the model is
    only loaded when embeddings are actually requested. Swapping this body for
    an embedding API client is the single change needed to change providers."""

    model_name = model_name or os.getenv("EMBEDDING_MODEL", DEFAULT_MODEL_NAME)

    return SentenceTransformer(model_name)


def embed_text(text: str) -> list[float]:
    """Embed a single string into one vector."""

    if not text:
        return []

    embedding = get_model().encode(
        text,
        normalize_embeddings=True,
        show_progress_bar=False,
    )

    return embedding.tolist()


def embed_texts(texts: Sequence[str]) -> list[list[float]]:
    """Embed a sequence of strings into one vector per string."""

    if not texts:
        return []

    embeddings = get_model().encode(
        list(texts),
        batch_size=32,
        normalize_embeddings=True,
        show_progress_bar=False,
    )

    return embeddings.tolist()
