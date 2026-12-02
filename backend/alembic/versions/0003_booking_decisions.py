"""Add distinct rejections and retained booking date-change requests."""
from alembic import op
import sqlalchemy as sa

revision = "0003"
down_revision = "0002"
branch_labels = None
depends_on = None

OLD = ("PENDING", "CONFIRMED", "ACTIVE", "COMPLETED", "CANCELLED")


def upgrade():
    op.alter_column("bookings", "status", existing_type=sa.Enum(*OLD, name="bookingstatus"),
                    type_=sa.Enum(*OLD, "REJECTED", name="bookingstatus"), existing_nullable=False)
    op.add_column("bookings", sa.Column("rejection_reason", sa.String(500), nullable=True))
    op.add_column("bookings", sa.Column("rejected_at", sa.DateTime(), nullable=True))
    op.create_table(
        "booking_date_changes",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("booking_id", sa.Integer(), sa.ForeignKey("bookings.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("start_date", sa.Date(), nullable=False),
        sa.Column("end_date", sa.Date(), nullable=False),
        sa.Column("status", sa.Enum("PENDING", "APPROVED", "REJECTED", name="datechangestatus"), nullable=False),
        sa.Column("decision_reason", sa.String(500), nullable=True),
        sa.Column("decided_by", sa.Integer(), sa.ForeignKey("users.id", ondelete="RESTRICT"), nullable=True),
        sa.Column("decided_at", sa.DateTime(), nullable=True),
        sa.Column("created_at", sa.DateTime(), nullable=False),
        mysql_engine="InnoDB",
        mysql_charset="utf8mb4",
    )
    op.create_index("ix_booking_date_changes_booking_id", "booking_date_changes", ["booking_id"])
    op.create_index("ix_booking_date_changes_status", "booking_date_changes", ["status"])


def downgrade():
    raise RuntimeError("Downgrade would discard booking decisions.")

