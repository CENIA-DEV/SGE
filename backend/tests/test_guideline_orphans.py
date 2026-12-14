"""Creating or copying a guideline must not leave unreferenced GCS documents.

GCS and the database are replaced by fakes: what matters is which objects get
uploaded and what the new row points at.
"""

import asyncio
import uuid
from datetime import datetime, timezone
from types import SimpleNamespace

import pytest
from fastapi import HTTPException

from app.api.routers.guidelines import detail_routes, library_routes
from app.schemas.guideline import GuidelineContent, GuidelineCreate, GuidelineDuplicate

BUCKET = "gs://bucket/guidelines"
USER = SimpleNamespace(id=uuid.uuid4(), name="Ana")


async def _noop(*args, **kwargs):
    return None


class FakeSession:
    def __init__(self):
        self.added = []

    def add(self, row):
        self.added.append(row)

    async def flush(self):
        return None

    async def refresh(self, row):
        now = datetime.now(timezone.utc)
        row.created_at = row.updated_at = now
        row.used_for_evaluation = False


def _record_uploads(monkeypatch, module):
    uploads = []

    async def upload(object_id, content):
        uploads.append(object_id)
        return f"{BUCKET}/{object_id}.json"

    monkeypatch.setattr(module, "_upload_content", upload)
    return uploads


def test_missing_draft_is_rejected_before_uploading(monkeypatch):
    uploads = _record_uploads(monkeypatch, library_routes)
    monkeypatch.setattr(library_routes, "_assert_name_available", _noop)
    # Resolved without GCS_BUCKET, so the 400 below is the missing draft's,
    # not a 503 from an unconfigured bucket.
    monkeypatch.setattr(
        library_routes, "_draft_gs_url", lambda draft_id: f"{BUCKET}/{draft_id}.json"
    )

    async def missing_draft(gs_url):
        raise HTTPException(status_code=400, detail="gone")

    monkeypatch.setattr(library_routes, "_assert_draft_exists", missing_draft)
    payload = GuidelineCreate(name="Pauta", system_draft_id=f"draft-{'a' * 32}")

    with pytest.raises(HTTPException) as exc:
        asyncio.run(library_routes.create_guideline(payload, USER, FakeSession()))

    assert exc.value.status_code == 400
    assert uploads == []


def test_copy_is_uploaded_to_the_object_edits_overwrite(monkeypatch):
    uploads = _record_uploads(monkeypatch, detail_routes)
    source = SimpleNamespace(
        url=f"{BUCKET}/src_user.json",
        url_system=f"{BUCKET}/draft-{'b' * 32}.json",
        name="Pauta",
    )

    async def get_source(session, guideline_id):
        return source

    async def download(gs_url):
        return GuidelineContent(name="Pauta")

    async def unique_name(session, base_name, *, creator_id):
        return base_name

    monkeypatch.setattr(detail_routes, "_get_guideline_or_404", get_source)
    monkeypatch.setattr(detail_routes, "_assert_can_view", _noop)
    monkeypatch.setattr(detail_routes, "_download_content", download)
    monkeypatch.setattr(detail_routes, "_unique_name", unique_name)
    monkeypatch.setattr(detail_routes, "_commit_or_name_conflict", _noop)
    session = FakeSession()

    asyncio.run(
        detail_routes.duplicate_guideline("src", GuidelineDuplicate(), USER, session)
    )

    (copy,) = session.added
    # The same `<id>_user` object update_guideline writes, so the first edit
    # overwrites it instead of orphaning a `<id>.json`.
    assert uploads == [f"{copy.id}_user"]
    assert copy.url == copy.url_user == f"{BUCKET}/{copy.id}_user.json"
    assert copy.url_system == source.url_system
