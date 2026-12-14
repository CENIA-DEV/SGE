"""The GCS client is shared, not rebuilt per call."""

from app.services.gcs import core


def test_storage_client_is_built_once_per_project(monkeypatch):
    built = []
    monkeypatch.setattr(
        core.storage, "Client", lambda **kw: built.append(kw) or object()
    )
    core._client_for_project.cache_clear()
    try:
        assert core._client_for_project("p") is core._client_for_project("p")
        assert len(built) == 1
    finally:
        core._client_for_project.cache_clear()
