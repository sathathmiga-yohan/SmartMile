"""Allow the full supported date and daily-rate ranges in rental totals."""
from alembic import op
import sqlalchemy as sa


revision = "0002"
down_revision = "0001"
branch_labels = None
depends_on = None


def upgrade():
    op.alter_column(
        "bookings",
        "total_amount",
        existing_type=sa.Numeric(16, 2),
        type_=sa.Numeric(19, 2),
        existing_nullable=False,
    )


def downgrade():
    raise RuntimeError("Narrowing rental totals could truncate booking data.")

