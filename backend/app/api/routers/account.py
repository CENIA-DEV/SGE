from fastapi import APIRouter, Depends, HTTPException, status
from fastapi_users import BaseUserManager
from fastapi_users.exceptions import InvalidPasswordException

from app.db import User
from app.schemas.account import ChangePassword, CompleteProfile, ProfileUpdate
from app.schemas.user import UserRead, UserUpdate
from app.users import current_active_user, get_user_manager

router = APIRouter(prefix="/auth", tags=["auth"])

MIN_PASSWORD_LENGTH = 8


def profile_fields(payload: ProfileUpdate | CompleteProfile) -> dict:
    """Normalize profile fields for persistence; blank optionals become None."""
    name = payload.name.strip()
    if not name:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="El nombre es obligatorio.",
        )
    return {
        "name": name,
        "rut": (payload.rut or "").strip() or None,
        "position": (payload.position or "").strip() or None,
        "institution": (payload.institution or "").strip() or None,
        "unit": (payload.unit or "").strip() or None,
        "phone": (payload.phone or "").strip() or None,
    }


@router.post("/change-password", status_code=status.HTTP_204_NO_CONTENT)
async def change_password(
    payload: ChangePassword,
    user: User = Depends(current_active_user),
    user_manager: BaseUserManager = Depends(get_user_manager),
) -> None:
    """Change the current user's password, verifying the current one first."""
    verified, _ = user_manager.password_helper.verify_and_update(
        payload.current_password, user.hashed_password
    )
    if not verified:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="CURRENT_PASSWORD_INVALID",
        )

    try:
        await user_manager.update(
            UserUpdate(password=payload.new_password), user, safe=True
        )
    except InvalidPasswordException as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=exc.reason,
        )


@router.patch("/profile", response_model=UserRead)
async def update_own_profile(
    payload: ProfileUpdate,
    user: User = Depends(current_active_user),
    user_manager: BaseUserManager = Depends(get_user_manager),
) -> User:
    """Update the authenticated user's own profile (email excluded).

    Evaluators may only change their phone; other fields require an admin.
    """
    if user.role == "evaluador":
        phone = (payload.phone or "").strip() or None
        return await user_manager.update(UserUpdate(phone=phone), user, safe=False)

    fields = profile_fields(payload)
    return await user_manager.update(UserUpdate(**fields), user, safe=False)


@router.post("/complete-profile", response_model=UserRead)
async def complete_profile(
    payload: CompleteProfile,
    user: User = Depends(current_active_user),
    user_manager: BaseUserManager = Depends(get_user_manager),
) -> User:
    """Finish first-login onboarding: profile data + password change."""
    if not user.must_complete_profile:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Tu perfil ya está completo.",
        )

    fields = profile_fields(payload)

    if len(payload.new_password) < MIN_PASSWORD_LENGTH:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="La nueva contraseña debe tener al menos 8 caracteres.",
        )

    verified, _ = user_manager.password_helper.verify_and_update(
        payload.current_password, user.hashed_password
    )
    if not verified:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="CURRENT_PASSWORD_INVALID",
        )

    try:
        updated = await user_manager.update(
            UserUpdate(
                **fields,
                password=payload.new_password,
                must_complete_profile=False,
            ),
            user,
            safe=False,
        )
    except InvalidPasswordException as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=exc.reason,
        )

    return updated
