"""ai settings and opinions"""

import sqlalchemy as sa
from alembic import op

revision = "0002"
down_revision = "0001"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "ai_settings",
        sa.Column("id", sa.Integer(), autoincrement=False, nullable=False),
        sa.Column("api_key", sa.Text()),
        sa.Column("model", sa.String(120), nullable=False),
        sa.Column("send_text", sa.Boolean(), nullable=False),
        sa.CheckConstraint("id = 1", name="ai_settings_one_row"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_table(
        "ai_opinions",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("assessment_id", sa.Integer(), nullable=False),
        sa.Column("model", sa.String(120), nullable=False),
        sa.Column("score", sa.Integer(), nullable=False),
        sa.Column("reason", sa.Text(), nullable=False),
        sa.Column("text_sent", sa.Boolean(), nullable=False),
        sa.Column("officer_id", sa.Integer(), nullable=False),
        sa.Column("at", sa.DateTime(timezone=True), server_default=sa.text("clock_timestamp()"), nullable=False),
        sa.CheckConstraint("score BETWEEN 0 AND 100", name="ai_opinion_score"),
        sa.ForeignKeyConstraint(["assessment_id"], ["priority_assessments.id"]),
        sa.ForeignKeyConstraint(["officer_id"], ["users.id"]),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(op.f("ix_ai_opinions_assessment_id"), "ai_opinions", ["assessment_id"])
    op.execute(
        "CREATE TRIGGER ai_opinions_permanent BEFORE UPDATE OR DELETE ON ai_opinions "
        "FOR EACH ROW EXECUTE FUNCTION refuse_change()"
    )


def downgrade() -> None:
    op.drop_table("ai_opinions")
    op.drop_table("ai_settings")
