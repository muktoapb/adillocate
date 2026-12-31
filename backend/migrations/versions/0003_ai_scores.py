"""the AI model can set the score"""

import sqlalchemy as sa
from alembic import op

revision = "0003"
down_revision = "0002"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("ai_settings", sa.Column("score_with", sa.String(10), server_default="ai", nullable=False))
    op.create_check_constraint("ai_settings_score_with", "ai_settings", "score_with IN ('ai', 'formula')")
    # Every score saved before this step came from the formula, which is what the default says.
    op.add_column("priority_assessments", sa.Column("method", sa.String(10), server_default="formula", nullable=False))
    op.add_column("priority_assessments", sa.Column("ai_model", sa.String(120)))
    op.add_column("priority_assessments", sa.Column("ai_reason", sa.Text()))
    op.add_column("priority_assessments", sa.Column("formula_score", sa.Numeric(5, 2)))
    op.add_column("priority_assessments", sa.Column("fallback", sa.Text()))
    op.create_check_constraint(
        "assessment_method", "priority_assessments",
        "method = 'formula' OR (method = 'ai' AND ai_model IS NOT NULL AND ai_reason IS NOT NULL"
        " AND formula_score IS NOT NULL)",
    )


def downgrade() -> None:
    op.drop_constraint("assessment_method", "priority_assessments")
    for column in ("fallback", "formula_score", "ai_reason", "ai_model", "method"):
        op.drop_column("priority_assessments", column)
    op.drop_constraint("ai_settings_score_with", "ai_settings")
    op.drop_column("ai_settings", "score_with")
