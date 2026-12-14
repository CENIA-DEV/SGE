"""Only GET /users/me is left of fastapi-users' users router."""

import uuid
from datetime import datetime, timezone

from fastapi.testclient import TestClient

from app.db import User
from app.main import app
from app.users import current_active_user

client = TestClient(app)


def test_current_user_is_returned():
    user = User(
        id=uuid.uuid4(),
        email="ana@correo.cl",
        hashed_password="x",
        is_active=True,
        is_superuser=False,
        is_verified=True,
        role="evaluador",
        name="Ana",
        created_at=datetime(2026, 1, 1, tzinfo=timezone.utc),
    )
    # Column defaults are applied on INSERT; fill them for an unsaved row.
    for column in User.__table__.columns:
        default = column.default
        if getattr(user, column.key) is None and default is not None:
            if default.is_scalar:
                setattr(user, column.key, default.arg)
    app.dependency_overrides[current_active_user] = lambda: user
    try:
        response = client.get("/api/v1/users/me")
    finally:
        app.dependency_overrides.pop(current_active_user, None)

    assert response.status_code == 200
    assert response.json()["email"] == "ana@correo.cl"
    assert "hashed_password" not in response.json()


def test_current_user_requires_a_session():
    assert client.get("/api/v1/users/me").status_code == 401


def test_other_user_routes_are_gone():
    some_id = uuid.uuid4()
    assert client.delete(f"/api/v1/users/{some_id}").status_code in (404, 405)
    assert client.patch(f"/api/v1/users/{some_id}", json={}).status_code in (404, 405)
    assert client.patch("/api/v1/users/me", json={}).status_code == 405
