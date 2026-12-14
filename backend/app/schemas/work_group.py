"""Work group (grupo de trabajo) payloads."""

import uuid
from datetime import datetime

from pydantic import BaseModel, EmailStr, Field


class WorkGroupCreate(BaseModel):
    name: str = Field(min_length=1, max_length=160)
    description: str | None = None
    managed_by_ids: list[uuid.UUID] = Field(default_factory=list)


class WorkGroupUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=160)
    description: str | None = None
    is_active: bool | None = None
    managed_by_ids: list[uuid.UUID] | None = None


class WorkGroupMemberRead(BaseModel):
    id: uuid.UUID
    user_id: uuid.UUID
    email: str
    name: str
    added_at: datetime
    added_by_id: uuid.UUID | None = None
    added_by_name: str | None = None


class WorkGroupManagerRead(BaseModel):
    user_id: uuid.UUID
    email: str
    name: str
    is_superuser: bool = False


class WorkGroupRead(BaseModel):
    id: uuid.UUID
    name: str
    description: str | None = None
    created_at: datetime
    created_by_id: uuid.UUID | None = None
    created_by_name: str | None = None
    managers: list[WorkGroupManagerRead] = []
    is_active: bool
    member_count: int = 0


class WorkGroupDetail(WorkGroupRead):
    members: list[WorkGroupMemberRead] = []


class WorkGroupAddMembers(BaseModel):
    """Add existing evaluators to a work group by email."""

    emails: list[EmailStr]


class WorkGroupAddMembersFailure(BaseModel):
    email: EmailStr
    error: str


class WorkGroupAddMembersResult(BaseModel):
    added: list[WorkGroupMemberRead]
    failed: list[WorkGroupAddMembersFailure]
