import uuid
from typing import Optional

from fastapi import Depends, HTTPException, Request, status
from fastapi_users import BaseUserManager, FastAPIUsers, UUIDIDMixin
from fastapi_users.authentication import AuthenticationBackend, CookieTransport
from fastapi_users.authentication.strategy.db import (
    AccessTokenDatabase,
    DatabaseStrategy,
)
from fastapi_users.db import SQLAlchemyUserDatabase
from fastapi_users.exceptions import InvalidPasswordException

from app.core.config import get_settings
from app.db import AccessToken, User, get_access_token_db, get_user_db
from app.services.email import send_password_reset_email

settings = get_settings()

MIN_PASSWORD_LENGTH = 8


class UserManager(UUIDIDMixin, BaseUserManager[User, uuid.UUID]):
    reset_password_token_secret = settings.auth_secret
    verification_token_secret = settings.auth_secret
    reset_password_token_lifetime_seconds = (
        settings.reset_password_token_lifetime_seconds
    )

    async def validate_password(self, password: str, user) -> None:
        # Message is user-facing, so it stays in Spanish.
        if len(password) < MIN_PASSWORD_LENGTH:
            raise InvalidPasswordException(
                "La contraseña debe tener al menos 8 caracteres."
            )

    async def on_after_forgot_password(
        self, user: User, token: str, request: Optional[Request] = None
    ) -> None:
        reset_url = f"{settings.frontend_url.rstrip('/')}/reset-password?token={token}"
        await send_password_reset_email(
            to=user.email,
            name=user.name,
            reset_url=reset_url,
        )


async def get_user_manager(
    user_db: SQLAlchemyUserDatabase = Depends(get_user_db),
):
    yield UserManager(user_db)


cookie_transport = CookieTransport(
    cookie_name=settings.cookie_name,
    cookie_max_age=settings.session_lifetime_seconds,
    cookie_secure=settings.cookie_secure,
    cookie_samesite=settings.cookie_samesite,
)


def get_database_strategy(
    access_token_db: AccessTokenDatabase[AccessToken] = Depends(get_access_token_db),
) -> DatabaseStrategy:
    return DatabaseStrategy(
        access_token_db, lifetime_seconds=settings.session_lifetime_seconds
    )


auth_backend = AuthenticationBackend(
    name="cookie",
    transport=cookie_transport,
    get_strategy=get_database_strategy,
)

fastapi_users = FastAPIUsers[User, uuid.UUID](get_user_manager, [auth_backend])

current_active_user = fastapi_users.current_user(active=True)


async def current_admin_user(user: User = Depends(current_active_user)) -> User:
    if user.role != "admin":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Requiere permisos de administrador.",
        )
    return user
