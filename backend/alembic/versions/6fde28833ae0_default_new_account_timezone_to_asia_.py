"""default new-account timezone to Asia/Kolkata

NON-DESTRUCTIVE: a single column DEFAULT change on `users.timezone`
('UTC' -> 'Asia/Kolkata'). SQLite has no ALTER COLUMN SET DEFAULT, so
Alembic's batch mode rebuilds the `users` table, copying every row
verbatim — no row is inserted, deleted or edited, EXISTING ACCOUNTS KEEP
THEIR CURRENT TIMEZONE VALUES, and no stored date or timestamp is
converted or rewritten. The new default only applies to future rows
inserted without an explicit zone.

Downgrade restores the previous 'UTC' default the same way.

Revision ID: 6fde28833ae0
Revises: 62c5fbe93494
Create Date: 2026-12-17 16:22:14.053360

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = '6fde28833ae0'
down_revision: Union[str, Sequence[str], None] = '62c5fbe93494'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Change the column default only; all existing rows are preserved."""
    with op.batch_alter_table('users', schema=None) as batch_op:
        batch_op.alter_column(
            'timezone',
            existing_type=sa.String(length=40),
            existing_nullable=False,
            existing_server_default='UTC',
            server_default='Asia/Kolkata',
        )


def downgrade() -> None:
    """Restore the previous 'UTC' column default (still non-destructive)."""
    with op.batch_alter_table('users', schema=None) as batch_op:
        batch_op.alter_column(
            'timezone',
            existing_type=sa.String(length=40),
            existing_nullable=False,
            existing_server_default='Asia/Kolkata',
            server_default='UTC',
        )
