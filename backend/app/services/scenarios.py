"""Budget policies. They return a plan; only the approval action saves a decision.

All money is whole sen and all priorities are whole hundredths, so totals are exact.
"""

import time
from dataclasses import dataclass, field

import numpy as np
from scipy.optimize import LinearConstraint, milp
from scipy.sparse import csr_matrix


@dataclass(frozen=True)
class Item:
    id: int
    reference: str
    area_id: int
    urgency: int
    cost: int
    priority: int  # hundredths of a point


@dataclass
class Plan:
    selected: list[int]
    reasons: dict[int, str] = field(default_factory=dict)


class TooSlow(Exception):
    pass


def ref_key(reference: str) -> tuple[int, str]:
    digits = "".join(c for c in reference if c.isdigit())
    return int(digits or 0), reference


def area_cap(budget: int, pct: int) -> int:
    return budget * pct // 100


def urgent_first(items: list[Item], budget: int) -> Plan:
    left, plan = budget, Plan([])
    for i in sorted(items, key=lambda i: (-i.urgency, -i.priority, i.cost, ref_key(i.reference))):
        if i.cost <= left:
            plan.selected.append(i.id)
            left -= i.cost
        elif i.cost > budget:
            plan.reasons[i.id] = "Costs more than the whole budget."
        else:
            plan.reasons[i.id] = "Did not fit in what was left after more urgent requests."
    return plan


def balanced(items: list[Item], budget: int, area_limit_pct: int, time_limit: float = 10.0) -> Plan:
    cap = area_cap(budget, area_limit_pct)
    plan, pool = Plan([]), []
    for i in sorted(items, key=lambda i: ref_key(i.reference)):
        if i.cost > budget:
            plan.reasons[i.id] = "Costs more than the whole budget."
        elif i.cost > cap:
            plan.reasons[i.id] = f"Costs more than the {area_limit_pct}% limit for one area, so it can never be selected."
        else:
            pool.append(i)
    if pool:
        chosen = _optimise(pool, budget, cap, time.monotonic() + time_limit)
        plan.selected = [i.id for i in chosen]
    picked = set(plan.selected)
    for i in pool:
        if i.id not in picked:
            plan.reasons[i.id] = "Other combinations gave a higher total priority within the limits."
    return plan


def _optimise(pool: list[Item], budget: int, cap: int, deadline: float) -> list[Item]:
    """Highest total priority; among equals, the lowest cost."""
    n = len(pool)
    cost = np.array([i.cost for i in pool], dtype=float)
    value = np.array([i.priority for i in pool], dtype=float)
    # Each limit is (members, amount): the members' total cost may not pass the amount.
    limits = [(np.arange(n), budget)]
    if cap < budget:
        limits += [
            (np.array([k for k, i in enumerate(pool) if i.area_id == area]), cap)
            for area in sorted({i.area_id for i in pool})
        ]
    rows, upper = [], []
    for members, amount in limits:
        row = np.zeros(n)
        row[members] = cost[members] / amount
        rows.append(row)
        upper.append(1.0)

    def solve(objective, extra=None) -> list[int]:
        # The solver works in floating point, so a plan may pass a limit by a few sen. Every plan is
        # checked in whole sen, and a plan that breaks a limit is forbidden before solving again.
        while True:
            left = deadline - time.monotonic()
            if left <= 0:
                raise TooSlow
            constraints = [LinearConstraint(csr_matrix(np.array(rows)), -np.inf, upper)]
            if extra is not None:
                constraints.append(extra)
            result = milp(
                objective, integrality=np.ones(n), bounds=(0, 1), constraints=constraints,
                options={"time_limit": left, "mip_rel_gap": 0},
            )
            if result.status != 0 or result.x is None:
                raise TooSlow
            picked = [k for k in range(n) if result.x[k] > 0.5]
            broken = False
            for members, amount in limits:
                inside = [k for k in picked if k in set(members.tolist())]
                if sum(pool[k].cost for k in inside) > amount:
                    row = np.zeros(n)
                    row[inside] = 1
                    rows.append(row)
                    upper.append(len(inside) - 1)
                    broken = True
            if not broken:
                return picked

    best = solve(-value)
    total = sum(pool[k].priority for k in best)
    if total and cost.max() > 0:
        keep = LinearConstraint(value.reshape(1, -1), total - 0.5, np.inf)
        cheaper = solve(cost / budget, keep)
        if (
            sum(pool[k].priority for k in cheaper) == total
            and sum(pool[k].cost for k in cheaper) <= sum(pool[k].cost for k in best)
        ):
            best = cheaper
    return [pool[k] for k in best]


def check(items: list[Item], plan: Plan, budget: int, cap: int | None) -> None:
    """Final exact check. Raises if a plan is over any limit, so it can never be saved."""
    chosen = [i for i in items if i.id in set(plan.selected)]
    areas: dict[int, int] = {}
    for i in chosen:
        areas[i.area_id] = areas.get(i.area_id, 0) + i.cost
    if len(chosen) != len(plan.selected) or sum(i.cost for i in chosen) > budget:
        raise ValueError("Plan is over budget")
    if cap is not None and any(v > cap for v in areas.values()):
        raise ValueError("Plan is over an area limit")
