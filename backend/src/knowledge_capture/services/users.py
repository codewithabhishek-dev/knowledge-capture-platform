"""Application user profile rules shared by services."""

from uuid import UUID

from fastapi import HTTPException, status
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from knowledge_capture.core.security import AuthenticatedUser
from knowledge_capture.models.users import User


def authenticated_user_id(user: AuthenticatedUser) -> UUID:
    """Return the Supabase user id as a UUID, rejecting a malformed identity."""
    try:
        return UUID(user.id)
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authenticated user identity is invalid",
        ) from exc


async def ensure_user_row(db: AsyncSession, user_id: UUID) -> None:
    """Create the `users` profile row on first use.

    Website sign-up does not create it, and rows that reference `users.id` (workspaces,
    authorization codes) need it. Call inside the caller's transaction.
    """
    await db.execute(
        insert(User).values(id=user_id).on_conflict_do_nothing(index_elements=[User.id])
    )
