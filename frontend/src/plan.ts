import { useSyncExternalStore } from 'react'

/** The requests an officer picked from the cards to compare with a budget. It stays in this tab and decides nothing. */
export interface Picked { id: number; cost_sen: number }
export interface Plan { picked: Picked[]; later: number[]; /** What was done, newest last, so that it can be undone. */ steps: number[] }
const NONE: Plan = { picked: [], later: [], steps: [] }
let owner = 0
let plan = NONE
const listeners = new Set<() => void>()
const key = () => `adillocate.plan.${owner}`

function put(next: Plan) {
  plan = next
  try { sessionStorage.setItem(key(), JSON.stringify(next)) } catch { /* Only kept until the page is reloaded. */ }
  listeners.forEach((f) => f())
}
function open(user: number) {
  if (owner === user) return
  owner = user
  try { plan = { ...NONE, ...JSON.parse(sessionStorage.getItem(key()) ?? '{}') } } catch { plan = NONE }
}
const without = (p: Plan, id: number): Plan => ({ picked: p.picked.filter((x) => x.id !== id), later: p.later.filter((x) => x !== id), steps: p.steps.filter((x) => x !== id) })

export function usePlan(user: number) {
  open(user)
  const now = useSyncExternalStore((f) => { listeners.add(f); return () => { listeners.delete(f) } }, () => plan)
  return {
    ...now,
    total: now.picked.reduce((sum, p) => sum + p.cost_sen, 0),
    add: (r: Picked) => { const p = without(plan, r.id); put({ ...p, picked: [...p.picked, { id: r.id, cost_sen: r.cost_sen }], steps: [...p.steps, r.id] }) },
    skip: (id: number) => { const p = without(plan, id); put({ ...p, later: [...p.later, id], steps: [...p.steps, id] }) },
    undo: () => { const last = plan.steps.at(-1); if (last !== undefined) put(without(plan, last)) },
    again: () => put({ ...plan, later: [], steps: plan.steps.filter((id) => plan.picked.some((p) => p.id === id)) }),
    clear: () => put(NONE),
    /** Forgets requests that no longer wait for a decision. */
    keep: (ids: Set<number>) => { if ([...plan.picked.map((p) => p.id), ...plan.later].some((id) => !ids.has(id))) put({ picked: plan.picked.filter((p) => ids.has(p.id)), later: plan.later.filter((id) => ids.has(id)), steps: plan.steps.filter((id) => ids.has(id)) }) },
  }
}
