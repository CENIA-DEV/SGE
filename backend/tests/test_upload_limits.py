"""Size and name guards on the applications spreadsheet upload."""

import asyncio
import io

import pytest
from fastapi import HTTPException, UploadFile

from app.api.routers.evaluation_processes import evaluation
from app.services.gcs.core import _safe_filename


def _upload(content: bytes, size: int | None = None) -> UploadFile:
    return UploadFile(file=io.BytesIO(content), filename="postulantes.xls", size=size)


def test_upload_within_limit_is_read_whole(monkeypatch):
    monkeypatch.setattr(evaluation, "MAX_UPLOAD_BYTES", 10)
    monkeypatch.setattr(evaluation, "_UPLOAD_CHUNK_BYTES", 3)

    content = asyncio.run(evaluation._read_upload_within_limit(_upload(b"0123456789")))

    assert content == b"0123456789"


def test_upload_rejected_by_declared_size_before_reading(monkeypatch):
    monkeypatch.setattr(evaluation, "MAX_UPLOAD_BYTES", 10)
    upload = _upload(b"small", size=11)

    with pytest.raises(HTTPException) as exc:
        asyncio.run(evaluation._read_upload_within_limit(upload))

    assert exc.value.status_code == 413
    assert upload.file.tell() == 0


def test_upload_without_declared_size_stops_past_the_limit(monkeypatch):
    monkeypatch.setattr(evaluation, "MAX_UPLOAD_BYTES", 10)
    monkeypatch.setattr(evaluation, "_UPLOAD_CHUNK_BYTES", 4)
    upload = _upload(b"x" * 100)

    with pytest.raises(HTTPException) as exc:
        asyncio.run(evaluation._read_upload_within_limit(upload))

    assert exc.value.status_code == 413
    # Stopped at the first chunk over the cap, not after reading everything.
    assert upload.file.tell() == 12


def test_safe_filename_keeps_extension_when_truncating():
    name = _safe_filename("a" * 300 + ".xls")

    assert len(name) == 200
    assert name.endswith(".xls")


def test_safe_filename_leaves_short_names_alone():
    assert _safe_filename("postulantes.xls") == "postulantes.xls"


@pytest.mark.parametrize("filename", ["postulantes.xlsx", "postulantes.csv", "x"])
def test_safe_filename_rejects_anything_but_xls(filename):
    with pytest.raises(ValueError):
        _safe_filename(filename)
