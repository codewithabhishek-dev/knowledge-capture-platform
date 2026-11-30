"""protect workspace API access with row-level security

Revision ID: b1962f7d4a31
Revises: 8cf352481eb7
Create Date: 2026-11-30

"""

from collections.abc import Sequence

from alembic import op

# revision identifiers, used by Alembic.
revision: str = "b1962f7d4a31"
down_revision: str | Sequence[str] | None = "8cf352481eb7"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    """Allow authenticated users to access only their own workspaces."""
    op.execute("ALTER TABLE public.workspaces ENABLE ROW LEVEL SECURITY")
    op.execute(
        """
        CREATE POLICY workspaces_owner_access ON public.workspaces
        FOR ALL TO authenticated
        USING (owner_user_id = (SELECT auth.uid()))
        WITH CHECK (owner_user_id = (SELECT auth.uid()))
        """
    )


def downgrade() -> None:
    """Remove the workspace owner policy."""
    op.execute("DROP POLICY workspaces_owner_access ON public.workspaces")
    op.execute("ALTER TABLE public.workspaces DISABLE ROW LEVEL SECURITY")
