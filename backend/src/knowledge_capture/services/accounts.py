"""Lookups on the identity provider's user table (Supabase `auth.users`)."""

from sqlalchemy import column, exists, select, table
from sqlalchemy.ext.asyncio import AsyncSession

# Only the column this lookup needs. The `auth` schema belongs to Supabase and is not modelled
# (Alembic excludes it), so a lightweight table construct is used instead of a mapped class.
_auth_users = table("users", column("email"), schema="auth")


async def account_exists(db: AsyncSession, email: str) -> bool:
    """True if a Supabase Auth account (email/password or Google) uses this address.

    Supabase stores addresses in lower case, so comparing against the lower-cased input keeps the
    lookup case-insensitive and lets PostgreSQL use the email index.
    """
    return bool(await db.scalar(select(exists().where(_auth_users.c.email == email.lower()))))
