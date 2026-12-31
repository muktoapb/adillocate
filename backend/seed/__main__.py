"""Demo data.  python -m seed [--if-empty | --reset] [--bulk N] [--proposal]

--reset removes everything and restores the starting point. --bulk is for speed tests only.
"""

import argparse
import json
import random
import secrets
import sys
from datetime import UTC, datetime, timedelta
from decimal import Decimal

from sqlalchemy import event, func, insert, select, text

from app.config import settings
from app.db import SessionLocal
from app.models import (
    AllocationDecision, AllocationScenario, Base, Category, Clarification, Neighbourhood,
    PriorityOverride, Request, ScenarioGroup, ScenarioSelection, ScoringVersion, Status as S, User, reference_seq,
)
from app.routes.priorities import active_version, score_request
from app.security import hasher
from app.services import scenarios as engine
from app.services.lifecycle import move, record
from seed.content import CATEGORIES, NEIGHBOURHOODS, PLACES, QUESTIONS, REJECT_REASONS, TEMPLATES

DOMAIN = "demo.adillocate.example"
USERS = [
    ("Farah Iskandar", "representative", "representative"), ("Daniel Wong", "representative2", "representative"),
    ("Nurul Hakim", "officer", "officer"), ("Priya Raman", "admin", "administrator"),
]


class Seeder:
    def __init__(self, db):
        self.db, self.rng, self.now = db, random.Random(2026), datetime.now(UTC)
        self.clock = self.now
        event.listen(db, "before_flush", self._stamp)

    def _stamp(self, db, *_):
        # History should look like history: new rows take the simulated time, not the time of seeding.
        for row in db.new:
            for column in ("at", "asked_at", "created_at"):
                if hasattr(row, column) and getattr(row, column) is None:
                    setattr(row, column, self.clock)
        for row in list(db.new) + list(db.dirty):
            if isinstance(row, Request):
                row.updated_at = self.clock

    def step(self, low=2, high=40):
        self.db.flush()
        self.clock = min(self.clock + timedelta(hours=self.rng.uniform(low, high)), self.now - timedelta(minutes=5))

    def base(self, password: str) -> None:
        db = self.db
        self.users = {}
        hashed = hasher.hash(password)
        for name, key, role in USERS:
            self.users[key] = User(
                name=name, email=f"{key}@{DOMAIN}", role=role, password_hash=hashed, must_change_password=False
            )
            db.add(self.users[key])
        self.areas = [
            Neighbourhood(name=n, need_index=i, data_source="Synthetic index for demonstration")
            for n, i, _ in NEIGHBOURHOODS
        ]
        self.categories = {c: Category(name=c) for c in CATEGORIES}
        db.add_all([*self.areas, *self.categories.values()])
        db.add(ScoringVersion(
            name="Formula v1", urgency_weight=30, impact_weight=25, need_weight=25, feasibility_weight=20, active=True
        ))
        db.flush()
        self.version = active_version(db)
        self.officer = self.users["officer"].id

    def request(self, title, description, area, category, urgency, cost_rm, people, submitter, key) -> Request:
        r = Request(
            title=title, description=description, neighbourhood=area, category=category, urgency=urgency,
            cost_sen=cost_rm * 100, people=people, submitter_id=submitter, client_key=key, status=S.draft,
        )
        self.db.add(r)
        self.db.flush()
        return r

    def random_request(self, n: int) -> Request:
        rng = self.rng
        # Every area appears; after that, areas with a lower need send more requests.
        k = n if n < len(self.areas) else rng.choices(range(len(self.areas)), [w for *_, w in NEIGHBOURHOODS])[0]
        category = CATEGORIES[n % 5]
        title, description, urgency, cost, people = TEMPLATES[category][(n // 5) % len(TEMPLATES[category])]
        return self.request(
            title.format(p=PLACES[(n * 7 + n // 12) % len(PLACES)]), description, self.areas[k],
            self.categories[category], rng.randint(*urgency), rng.randrange(*cost, 500), rng.randint(*people),
            self.users["representative" if rng.random() < 0.6 else "representative2"].id, f"demo-{n:04d}",
        )

    def advance(self, r: Request, target: str) -> None:
        """Walk a request through the real lifecycle until it reaches the target."""
        rng, db = self.rng, self.db
        if target == S.draft:
            return
        self.step()
        r.reference, r.submitted_at = f"R-{db.scalar(select(reference_seq.next_value()))}", self.clock
        move(db, r, S.submitted, r.submitter_id, "submitted")
        if target == S.submitted:
            return
        self.step()
        move(db, r, S.in_review, self.officer, "review_started")
        if target == S.in_review:
            return
        if target == S.clarification or rng.random() < 0.2:
            self.step(1, 6)
            question, reply = rng.choice(QUESTIONS)
            move(db, r, S.clarification, self.officer, "clarification_requested", question)
            c = Clarification(request_id=r.id, officer_id=self.officer, question=question)
            db.add(c)
            if target == S.clarification:
                return
            self.step()
            c.reply, c.replied_at = reply, self.clock
            move(db, r, S.submitted, r.submitter_id, "clarification_answered", reply)
            self.step(1, 10)
            move(db, r, S.in_review, self.officer, "review_started")
        self.step(1, 20)
        if target == S.rejected:
            move(db, r, S.rejected, self.officer, "rejected", rng.choice(REJECT_REASONS))
            return
        r.confirmed_urgency = max(1, min(5, r.urgency + rng.choice([0, 0, 0, 0, -1, 1])))
        r.confirmed_cost_sen = round(r.cost_sen * rng.choice([1, 1, 1, 1.1, 0.95]) / 50_000) * 50_000 or r.cost_sen
        r.confirmed_people, r.feasibility = r.people, rng.choice([2, 3, 3, 4, 4, 4, 5, 5])
        move(db, r, S.validated, self.officer, "validated")
        if target == S.validated:
            return
        self.step(1, 10)
        score_request(db, r, self.version, self.officer)

    def round(self, rows: list[Request], budget: int, approved: str, reason: str, declined: str) -> None:
        """A past budget round, using the same policies as the app."""
        db = self.db
        items = [engine.Item(r.id, r.reference, r.neighbourhood_id, r.confirmed_urgency, r.confirmed_cost_sen,
                             int(r.priority * 100)) for r in rows]
        group = ScenarioGroup(budget_sen=budget, officer_id=self.officer)
        for policy, limit, plan in (
            ("urgent_first", None, engine.urgent_first(items, budget)),
            ("balanced", 40, engine.balanced(items, budget, 40)),
        ):
            engine.check(items, plan, budget, limit and engine.area_cap(budget, limit))
            chosen = set(plan.selected)
            group.scenarios.append(AllocationScenario(
                policy=policy, area_limit_pct=limit, scoring_versions=[self.version.name],
                total_cost_sen=sum(i.cost for i in items if i.id in chosen),
                total_priority=Decimal(sum(i.priority for i in items if i.id in chosen)) / 100,
                funded_count=len(chosen),
                selections=[ScenarioSelection(
                    request_id=r.id, assessment_id=r.current_assessment_id, selected=r.id in chosen,
                    cost_sen=r.confirmed_cost_sen, priority=r.priority, urgency=r.confirmed_urgency,
                    reason_not_selected=plan.reasons.get(r.id),
                ) for r in rows],
            ))
        db.add(group)
        self.step(1, 4)
        db.flush()
        scenario, other = sorted(group.scenarios, key=lambda s: s.policy != approved)
        chosen = {x.request_id for x in scenario.selections if x.selected}
        lowest = min((r for r in rows if r.id not in chosen), key=lambda r: r.priority)
        for r in rows:
            if r.id in chosen:
                outcome, name, why = S.approved, "approved", reason
            elif r is lowest:
                outcome, name, why = S.rejected, "declined", declined
            else:
                outcome, name, why = S.deferred, "deferred", reason
            db.add(AllocationDecision(scenario_id=scenario.id, request_id=r.id, officer_id=self.officer,
                                      outcome=outcome, cost_sen=r.confirmed_cost_sen, reason=why))
            move(db, r, outcome, self.officer, name, why)
        other.status, scenario.status = "not_chosen", "approved"
        scenario.approved_by, scenario.approved_at, scenario.approval_reason = self.officer, self.clock, reason
        db.flush()

    def demo(self) -> None:
        db, rng, n = self.db, self.rng, 0

        def batch(count: int, target: str, days_ago: tuple[int, int]) -> list[Request]:
            nonlocal n
            rows = []
            for _ in range(count):
                self.clock = self.now - timedelta(days=rng.uniform(*days_ago))
                r = self.random_request(n)
                self.advance(r, target)
                rows.append(r)
                n += 1
            return rows

        for days, policy, share, reason in (
            (75, "balanced", 55, "First round. The balanced option spread the work across more neighbourhoods."),
            (40, "urgent_first", 50, "Second round. The most urgent repairs came first after the floods."),
        ):
            rows = batch(14, S.decision_pending, (days + 16, days + 24))
            self.clock = self.now - timedelta(days=days)
            # A round budget that covers only part of what was asked for.
            budget = sum(r.confirmed_cost_sen for r in rows) * share // 100 // 1_000_000 * 1_000_000
            self.round(rows, budget, policy, reason, "This work is already covered by an existing maintenance contract.")
        pending = batch(44, S.decision_pending, (14, 30))
        for target, count in (
            (S.validated, 10), (S.submitted, 14), (S.in_review, 8), (S.clarification, 5), (S.rejected, 5), (S.draft, 6),
        ):
            batch(count, target, (4, 16))
        self.clock = self.now - timedelta(days=1)
        for r, change, why in (
            (pending[3], Decimal(8), "A school term starts next month, which raises the number of children affected."),
            (pending[9], Decimal(-6), "A temporary repair last week has lowered the immediate risk."),
        ):
            before, after = r.priority, min(r.priority + change, Decimal(100))
            db.add(PriorityOverride(assessment_id=r.current_assessment_id, action="adjust", original_value=before,
                                    new_value=after, reason=why, officer_id=self.officer))
            r.priority = after
            r.version += 1
            record(db, r, self.officer, "priority_adjusted", f"{before:.2f} changed to {after:.2f}. {why}", r.status)
        db.flush()

    def proposal(self) -> None:
        """The three examples printed in the proposal, exactly."""
        for ref, title, cat, need, urgency, people, feasibility, cost in (
            ("R-101", "Drainage repair", "Drainage", 62, 5, 900, 4, 120_000),
            ("R-102", "Playground upgrade", "Public facilities", 46, 3, 600, 4, 80_000),
            ("R-103", "Street lights", "Roads", 45, 4, 300, 5, 60_000),
        ):
            area = Neighbourhood(name=f"Proposal area {ref}", need_index=need, data_source="Project proposal")
            r = self.request(title, f"Worked example {ref} from the project proposal.", area, self.categories[cat],
                             urgency, cost, people, self.users["representative"].id, f"proposal-{ref}")
            r.reference, r.submitted_at = ref, self.clock
            move(self.db, r, S.submitted, r.submitter_id, "submitted")
            move(self.db, r, S.in_review, self.officer, "review_started")
            r.confirmed_urgency, r.confirmed_cost_sen, r.confirmed_people = urgency, r.cost_sen, people
            r.feasibility = feasibility
            move(self.db, r, S.validated, self.officer, "validated")
            score_request(self.db, r, self.version, self.officer)
        self.db.flush()

    def bulk(self, count: int) -> None:
        """Many plain requests for speed tests. They skip the history that the demo rows have."""
        rng, rows = self.rng, []
        for n in range(count):
            category = CATEGORIES[n % 5]
            title, description, urgency, cost, people = rng.choice(TEMPLATES[category])
            u, c, p = rng.randint(*urgency), rng.randrange(*cost, 500) * 100, rng.randint(*people)
            status = rng.choice([S.submitted, S.in_review, S.validated, S.rejected])
            confirmed = status == S.validated
            when = self.now - timedelta(minutes=rng.randint(1, 500_000))
            rows.append(dict(
                reference=f"B-{n + 1}", submitter_id=self.users["representative2"].id, status=status,
                neighbourhood_id=rng.choice(self.areas).id, category_id=self.categories[category].id,
                title=title.format(p=rng.choice(PLACES)), description=description, urgency=u, cost_sen=c, people=p,
                confirmed_urgency=u if confirmed else None, confirmed_cost_sen=c if confirmed else None,
                confirmed_people=p if confirmed else None, feasibility=4 if confirmed else None,
                client_key=f"bulk-{n:06d}", submitted_at=when, created_at=when, updated_at=when,
            ))
        self.db.execute(insert(Request), rows)


def main() -> None:
    parser = argparse.ArgumentParser(prog="python -m seed", description=__doc__)
    parser.add_argument("--if-empty", action="store_true", help="do nothing when accounts already exist")
    parser.add_argument("--reset", action="store_true", help="remove everything first")
    parser.add_argument("--bulk", type=int, default=0, help="extra requests for speed tests")
    parser.add_argument("--proposal", action="store_true", help="only the three proposal examples")
    args = parser.parse_args()
    if args.if_empty and not settings.seed_demo:
        print("SEED_DEMO is off, so no demo data was added.")
        return
    with SessionLocal() as db:
        if db.scalar(select(func.count()).select_from(User)):
            if args.if_empty:
                print("Accounts already exist, so no demo data was added.")
                return
            if not args.reset:
                sys.exit("The database is not empty. Use --reset to remove everything and start again.")
        password = settings.demo_password or secrets.token_urlsafe(12)
        if len(password) < 12:
            sys.exit("DEMO_PASSWORD must be at least 12 characters.")
        tables = ", ".join(t.name for t in Base.metadata.sorted_tables if t.name != "ai_settings")
        db.execute(text(f"TRUNCATE {tables} RESTART IDENTITY CASCADE"))
        db.execute(text("ALTER SEQUENCE request_reference_seq RESTART"))
        seeder = Seeder(db)
        seeder.base(password)
        if args.proposal:
            seeder.proposal()
        else:
            seeder.demo()
        if args.bulk:
            seeder.bulk(args.bulk)
        db.commit()
        db.execute(text("ANALYZE"))
        db.commit()
        counts = dict(db.execute(select(Request.status, func.count()).group_by(Request.status)).all())
    print("Demo data ready:", json.dumps(counts))
    print("Accounts:", ", ".join(f"{key}@{DOMAIN}" for _, key, _ in USERS))
    if not settings.demo_password:
        print("Password for every demo account (shown once):", password)


if __name__ == "__main__":
    main()
