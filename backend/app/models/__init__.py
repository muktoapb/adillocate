"""Database tables. Money is whole sen. Times are UTC."""

import enum
from datetime import datetime
from decimal import Decimal

from sqlalchemy import (
    BigInteger, Boolean, CheckConstraint, DateTime, ForeignKey, Index, Numeric, Sequence,
    String, Text, UniqueConstraint, func,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship


class Base(DeclarativeBase):
    type_annotation_map = {datetime: DateTime(timezone=True)}


class Role(enum.StrEnum):
    representative = "representative"
    officer = "officer"
    administrator = "administrator"


class Status(enum.StrEnum):
    draft = "draft"
    submitted = "submitted"
    in_review = "in_review"
    clarification = "clarification"
    validated = "validated"
    decision_pending = "decision_pending"
    approved = "approved"
    deferred = "deferred"
    rejected = "rejected"


def one_of(column: str, values) -> str:
    return f"{column} IN ({', '.join(repr(str(v)) for v in values)})"


def created() -> Mapped[datetime]:
    return mapped_column(server_default=func.clock_timestamp())


reference_seq = Sequence("request_reference_seq", start=1001, metadata=Base.metadata)


class User(Base):
    __tablename__ = "users"
    __table_args__ = (CheckConstraint(one_of("role", Role), name="users_role"),)
    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(120))
    email: Mapped[str] = mapped_column(String(254), unique=True)
    password_hash: Mapped[str] = mapped_column(Text)
    role: Mapped[str] = mapped_column(String(20))
    active: Mapped[bool] = mapped_column(Boolean, default=True)
    must_change_password: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = created()


class UserSession(Base):
    __tablename__ = "sessions"
    token_hash: Mapped[str] = mapped_column(String(64), primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    expires_at: Mapped[datetime] = mapped_column(index=True)


class LoginFailure(Base):
    __tablename__ = "login_failures"
    id: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    email: Mapped[str] = mapped_column(String(254), index=True)
    ip: Mapped[str] = mapped_column(String(64), index=True)
    at: Mapped[datetime] = created()


class Neighbourhood(Base):
    __tablename__ = "neighbourhoods"
    __table_args__ = (CheckConstraint("need_index BETWEEN 0 AND 100", name="need_index_range"),)
    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(80), unique=True)
    need_index: Mapped[int]
    data_source: Mapped[str] = mapped_column(String(200), default="")
    active: Mapped[bool] = mapped_column(Boolean, default=True)


class Category(Base):
    __tablename__ = "categories"
    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(80), unique=True)
    active: Mapped[bool] = mapped_column(Boolean, default=True)


class Request(Base):
    __tablename__ = "requests"
    __table_args__ = (
        CheckConstraint(one_of("status", Status), name="requests_status"),
        CheckConstraint("cost_sen >= 0 AND confirmed_cost_sen >= 0", name="requests_cost"),
        CheckConstraint("people >= 0 AND confirmed_people >= 0", name="requests_people"),
        CheckConstraint("urgency BETWEEN 1 AND 5 AND confirmed_urgency BETWEEN 1 AND 5", name="requests_urgency"),
        CheckConstraint("feasibility BETWEEN 1 AND 5", name="requests_feasibility"),
        CheckConstraint(
            "status = 'draft' OR (reference IS NOT NULL AND submitted_at IS NOT NULL AND neighbourhood_id IS NOT NULL"
            " AND category_id IS NOT NULL AND urgency IS NOT NULL AND cost_sen IS NOT NULL AND people IS NOT NULL)",
            name="requests_complete",
        ),
        UniqueConstraint("submitter_id", "client_key"),
        Index("ix_requests_status_submitted", "status", "submitted_at"),
        Index("ix_requests_submitter", "submitter_id", "updated_at"),
        Index("ix_requests_title_trgm", "title", postgresql_using="gin", postgresql_ops={"title": "gin_trgm_ops"}),
    )
    id: Mapped[int] = mapped_column(primary_key=True)
    reference: Mapped[str | None] = mapped_column(String(20), unique=True)
    submitter_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    neighbourhood_id: Mapped[int | None] = mapped_column(ForeignKey("neighbourhoods.id"), index=True)
    category_id: Mapped[int | None] = mapped_column(ForeignKey("categories.id"), index=True)
    title: Mapped[str] = mapped_column(String(120), default="")
    description: Mapped[str] = mapped_column(Text, default="")
    status: Mapped[str] = mapped_column(String(20), default=Status.draft)
    # What the representative sent. Never changed after submission.
    urgency: Mapped[int | None]
    cost_sen: Mapped[int | None] = mapped_column(BigInteger)
    people: Mapped[int | None]
    # What an officer confirmed during review.
    confirmed_urgency: Mapped[int | None]
    confirmed_cost_sen: Mapped[int | None] = mapped_column(BigInteger)
    confirmed_people: Mapped[int | None]
    feasibility: Mapped[int | None]
    # The score in use. Empty when the request must be scored (again) before it can enter a scenario.
    current_assessment_id: Mapped[int | None] = mapped_column(
        ForeignKey("priority_assessments.id", use_alter=True, name="requests_current_assessment_fk")
    )
    priority: Mapped[Decimal | None] = mapped_column(Numeric(5, 2), index=True)
    client_key: Mapped[str] = mapped_column(String(64))
    submit_key: Mapped[str | None] = mapped_column(String(64))
    version: Mapped[int] = mapped_column(default=1)
    created_at: Mapped[datetime] = created()
    updated_at: Mapped[datetime] = mapped_column(
        server_default=func.clock_timestamp(), onupdate=func.clock_timestamp()
    )
    submitted_at: Mapped[datetime | None] = mapped_column(index=True)

    neighbourhood: Mapped[Neighbourhood | None] = relationship(lazy="joined")
    category: Mapped[Category | None] = relationship(lazy="joined")
    submitter: Mapped[User] = relationship()

    @property
    def cost_in_use(self) -> int | None:
        return self.cost_sen if self.confirmed_cost_sen is None else self.confirmed_cost_sen


class Attachment(Base):
    __tablename__ = "attachments"
    id: Mapped[int] = mapped_column(primary_key=True)
    request_id: Mapped[int] = mapped_column(ForeignKey("requests.id", ondelete="CASCADE"), index=True)
    original_name: Mapped[str] = mapped_column(String(200))
    stored_name: Mapped[str] = mapped_column(String(64), unique=True)
    content_type: Mapped[str] = mapped_column(String(40))
    size: Mapped[int]
    created_at: Mapped[datetime] = created()


class Clarification(Base):
    __tablename__ = "clarifications"
    id: Mapped[int] = mapped_column(primary_key=True)
    request_id: Mapped[int] = mapped_column(ForeignKey("requests.id"), index=True)
    officer_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    question: Mapped[str] = mapped_column(Text)
    asked_at: Mapped[datetime] = created()
    reply: Mapped[str | None] = mapped_column(Text)
    replied_at: Mapped[datetime | None]


class RequestEvent(Base):
    __tablename__ = "request_events"
    id: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    request_id: Mapped[int] = mapped_column(ForeignKey("requests.id"), index=True)
    actor_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    event: Mapped[str] = mapped_column(String(40))
    from_status: Mapped[str | None] = mapped_column(String(20))
    to_status: Mapped[str | None] = mapped_column(String(20))
    note: Mapped[str] = mapped_column(Text, default="")
    at: Mapped[datetime] = created()
    actor: Mapped[User] = relationship()


class ScoringVersion(Base):
    __tablename__ = "scoring_versions"
    __table_args__ = (
        CheckConstraint("urgency_weight + impact_weight + need_weight + feasibility_weight = 100", name="weights_total"),
        CheckConstraint(
            "LEAST(urgency_weight, impact_weight, need_weight, feasibility_weight) >= 0", name="weights_positive"
        ),
        Index("one_active_version", "active", unique=True, postgresql_where="active"),
    )
    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(40), unique=True)
    method: Mapped[str] = mapped_column(String(20), default="formula")
    urgency_weight: Mapped[int]
    impact_weight: Mapped[int]
    need_weight: Mapped[int]
    feasibility_weight: Mapped[int]
    active: Mapped[bool] = mapped_column(Boolean, default=False)
    created_by: Mapped[int | None] = mapped_column(ForeignKey("users.id"))
    created_at: Mapped[datetime] = created()


class PriorityAssessment(Base):
    __tablename__ = "priority_assessments"
    __table_args__ = (
        CheckConstraint(
            "method = 'formula' OR (method = 'ai' AND ai_model IS NOT NULL AND ai_reason IS NOT NULL"
            " AND formula_score IS NOT NULL)",
            name="assessment_method",
        ),
    )
    id: Mapped[int] = mapped_column(primary_key=True)
    request_id: Mapped[int] = mapped_column(ForeignKey("requests.id"), index=True)
    scoring_version_id: Mapped[int] = mapped_column(ForeignKey("scoring_versions.id"))
    inputs: Mapped[dict] = mapped_column(JSONB)
    input_hash: Mapped[str] = mapped_column(String(64))
    factors: Mapped[list] = mapped_column(JSONB)
    score: Mapped[Decimal] = mapped_column(Numeric(5, 2))
    # What set the score. The formula's own result, inputs and factors are kept in both cases.
    method: Mapped[str] = mapped_column(String(10), default="formula", server_default="formula")
    ai_model: Mapped[str | None] = mapped_column(String(120))
    ai_reason: Mapped[str | None] = mapped_column(Text)
    formula_score: Mapped[Decimal | None] = mapped_column(Numeric(5, 2))
    # Why the formula was used although the AI model was chosen in Settings.
    fallback: Mapped[str | None] = mapped_column(Text)
    # From the team's own trained model, used until 31 December 2026. Kept so old records stay complete.
    ml_score: Mapped[Decimal | None] = mapped_column(Numeric(5, 2))
    ml_version: Mapped[str | None] = mapped_column(String(60))
    officer_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    at: Mapped[datetime] = created()
    scoring_version: Mapped[ScoringVersion] = relationship(lazy="joined")

    @property
    def scored_with(self) -> str:
        return self.ai_model if self.method == "ai" else self.scoring_version.name


class AiSettings(Base):
    """One row: how the app reaches the language model."""

    __tablename__ = "ai_settings"
    __table_args__ = (
        CheckConstraint("id = 1", name="ai_settings_one_row"),
        CheckConstraint(one_of("score_with", ["ai", "formula"]), name="ai_settings_score_with"),
    )
    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=False)
    # Encrypted by app/services/ai.py, so the key cannot be read from a database backup.
    api_key: Mapped[str | None] = mapped_column(Text)
    model: Mapped[str] = mapped_column(String(120))
    send_text: Mapped[bool] = mapped_column(Boolean, default=True)
    score_with: Mapped[str] = mapped_column(String(10), default="ai", server_default="ai")


class AiOpinion(Base):
    """What a language model suggested beside a formula score. Shown for comparison and never used in a calculation."""

    __tablename__ = "ai_opinions"
    __table_args__ = (CheckConstraint("score BETWEEN 0 AND 100", name="ai_opinion_score"),)
    id: Mapped[int] = mapped_column(primary_key=True)
    assessment_id: Mapped[int] = mapped_column(ForeignKey("priority_assessments.id"), index=True)
    model: Mapped[str] = mapped_column(String(120))
    score: Mapped[int]
    reason: Mapped[str] = mapped_column(Text)
    text_sent: Mapped[bool]
    officer_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    at: Mapped[datetime] = created()


class PriorityOverride(Base):
    __tablename__ = "priority_overrides"
    __table_args__ = (
        CheckConstraint(one_of("action", ["retain", "adjust", "reject"]), name="override_action"),
        CheckConstraint("length(trim(reason)) > 0", name="override_reason"),
        CheckConstraint("new_value BETWEEN 0 AND 100", name="override_value"),
    )
    id: Mapped[int] = mapped_column(primary_key=True)
    assessment_id: Mapped[int] = mapped_column(ForeignKey("priority_assessments.id"), index=True)
    action: Mapped[str] = mapped_column(String(10))
    original_value: Mapped[Decimal] = mapped_column(Numeric(5, 2))
    new_value: Mapped[Decimal | None] = mapped_column(Numeric(5, 2))
    reason: Mapped[str] = mapped_column(Text)
    officer_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    at: Mapped[datetime] = created()
    officer: Mapped[User] = relationship()


class ScenarioGroup(Base):
    __tablename__ = "scenario_groups"
    __table_args__ = (CheckConstraint("budget_sen > 0", name="group_budget"),)
    id: Mapped[int] = mapped_column(primary_key=True)
    budget_sen: Mapped[int] = mapped_column(BigInteger)
    officer_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    at: Mapped[datetime] = created()
    officer: Mapped[User] = relationship()
    scenarios: Mapped[list["AllocationScenario"]] = relationship(
        order_by="AllocationScenario.id", back_populates="group"
    )


class AllocationScenario(Base):
    __tablename__ = "allocation_scenarios"
    __table_args__ = (
        CheckConstraint(one_of("policy", ["urgent_first", "balanced"]), name="scenario_policy"),
        CheckConstraint(one_of("status", ["draft", "approved", "not_chosen"]), name="scenario_status"),
    )
    id: Mapped[int] = mapped_column(primary_key=True)
    group_id: Mapped[int] = mapped_column(ForeignKey("scenario_groups.id"), index=True)
    policy: Mapped[str] = mapped_column(String(20))
    area_limit_pct: Mapped[int | None]
    scoring_versions: Mapped[list] = mapped_column(JSONB)
    total_cost_sen: Mapped[int] = mapped_column(BigInteger)
    total_priority: Mapped[Decimal] = mapped_column(Numeric(10, 2))
    funded_count: Mapped[int]
    status: Mapped[str] = mapped_column(String(12), default="draft")
    approved_by: Mapped[int | None] = mapped_column(ForeignKey("users.id"))
    approved_at: Mapped[datetime | None]
    approval_reason: Mapped[str | None] = mapped_column(Text)
    group: Mapped[ScenarioGroup] = relationship(back_populates="scenarios")
    selections: Mapped[list["ScenarioSelection"]] = relationship(order_by="ScenarioSelection.id")
    approver: Mapped[User | None] = relationship()


class ScenarioSelection(Base):
    __tablename__ = "scenario_selections"
    __table_args__ = (UniqueConstraint("scenario_id", "request_id"),)
    id: Mapped[int] = mapped_column(primary_key=True)
    scenario_id: Mapped[int] = mapped_column(ForeignKey("allocation_scenarios.id"))
    request_id: Mapped[int] = mapped_column(ForeignKey("requests.id"), index=True)
    assessment_id: Mapped[int] = mapped_column(ForeignKey("priority_assessments.id"))
    selected: Mapped[bool]
    cost_sen: Mapped[int] = mapped_column(BigInteger)
    priority: Mapped[Decimal] = mapped_column(Numeric(5, 2))
    urgency: Mapped[int]
    reason_not_selected: Mapped[str | None] = mapped_column(String(200))
    request: Mapped[Request] = relationship()


class AllocationDecision(Base):
    __tablename__ = "allocation_decisions"
    __table_args__ = (
        UniqueConstraint("scenario_id", "request_id"),
        CheckConstraint(one_of("outcome", ["approved", "deferred", "rejected"]), name="decision_outcome"),
        # The last line of defence: a request can be funded once, ever.
        Index("one_approval_per_request", "request_id", unique=True, postgresql_where="outcome = 'approved'"),
    )
    id: Mapped[int] = mapped_column(primary_key=True)
    scenario_id: Mapped[int] = mapped_column(ForeignKey("allocation_scenarios.id"))
    request_id: Mapped[int] = mapped_column(ForeignKey("requests.id"), index=True)
    officer_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    outcome: Mapped[str] = mapped_column(String(10))
    cost_sen: Mapped[int] = mapped_column(BigInteger)
    reason: Mapped[str] = mapped_column(Text)
    at: Mapped[datetime] = created()
    request: Mapped[Request] = relationship()
    officer: Mapped[User] = relationship()


class AdminEvent(Base):
    __tablename__ = "admin_events"
    id: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    administrator_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    action: Mapped[str] = mapped_column(String(60))
    subject: Mapped[str] = mapped_column(String(200))
    old_value: Mapped[dict | None] = mapped_column(JSONB)
    new_value: Mapped[dict | None] = mapped_column(JSONB)
    at: Mapped[datetime] = created()
    administrator: Mapped[User] = relationship()


