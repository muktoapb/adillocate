import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { api } from '../api/client'
import { useAction, useLoad } from '../api/hooks'
import type { Policy, Run } from '../api/types'
import { Page } from '../components/Page'
import { Button, Empty, ErrorNotice, FieldError, Load, MoneyField, Pager, Score, TextField } from '../components/ui'
import { amount, dateTime, money, number, parseMoney, plural, POLICY } from '../format'

interface Eligible { total: number; items: { id: number; reference: string; title: string; neighbourhood: string; cost_sen: number; priority: number }[] }
interface Runs { total: number; page: number; size: number; items: { id: number; budget_sen: number; at: string; officer: string; options: { policy: Policy; status: string; funded_count: number; total_cost_sen: number }[] }[] }

export default function NewScenario() {
  const navigate = useNavigate()
  const eligible = useLoad<Eligible>('/scenarios/eligible')
  const [page, setPage] = useState(1)
  const runs = useLoad<Runs>(`/scenarios?page=${page}&size=10`)
  const [budget, setBudget] = useState('')
  const [policies, setPolicies] = useState<Policy[]>(['urgent_first', 'balanced'])
  const [limit, setLimit] = useState('40')
  const [left, setLeft] = useState<number[]>([])
  const [choosing, setChoosing] = useState(false)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const { busy, error, run } = useAction()
  const start = (items: Eligible['items']) => {
    const sen = parseMoney(budget), pct = Number(limit)
    const bad: Record<string, string> = {}
    if (typeof sen !== 'number' || sen === 0) bad.budget = 'Enter a budget of more than RM 0.'
    if (!policies.length) bad.policies = 'Choose at least one policy.'
    if (policies.includes('balanced') && !(Number.isInteger(pct) && pct >= 1 && pct <= 100)) bad.limit = 'Enter a whole number from 1 to 100.'
    if (left.length === items.length) bad.requests = 'Include at least one request.'
    setErrors(bad)
    if (Object.keys(bad).length) return
    run(async () => {
      const done = await api<Run>('/scenarios', 'POST', { budget_sen: sen, policies, area_limit_pct: policies.includes('balanced') ? pct : 40, request_ids: left.length ? items.filter((i) => !left.includes(i.id)).map((i) => i.id) : null })
      navigate(`/scenarios/${done.id}`)
    })
  }
  return (
    <Page title="Scenarios" intro="Compare ways of spending a fixed budget on the same requests. Running a scenario does not approve anything.">
      <Load from={eligible}>
        {(d) => d.total === 0 ? (
          <div className="panel"><Empty title="No requests are ready" action={<Link className="btn secondary" to="/priorities">Open priorities</Link>}>Validate and score some requests first. Only requests waiting for a decision can enter a scenario.</Empty></div>
        ) : (
          <form className="panel stack stack-6" noValidate onSubmit={(e) => { e.preventDefault(); start(d.items) }}>
            <div className="row between"><h2>New scenario</h2><p><span className="strong num">{number(d.total - left.length)}</span> of {plural(d.total, 'eligible request')} included, worth <span className="num strong">{money(d.items.filter((i) => !left.includes(i.id)).reduce((s, i) => s + i.cost_sen, 0))}</span></p></div>
            <div className="cols" style={{ maxWidth: 720 }}>
              <MoneyField label="Budget" hint="The most that can be spent in this round" value={budget} onChange={(e) => { setBudget(e.target.value); setErrors({}) }} error={errors.budget ?? error?.fields.budget_sen} />
              {policies.includes('balanced') && <TextField label="Area limit (%)" hint="Most of the budget one area may receive" inputMode="numeric" value={limit} onChange={(e) => { setLimit(e.target.value); setErrors({}) }} error={errors.limit} />}
            </div>
            <fieldset className="field">
              <legend className="label">Policies to compare</legend>
              <div className="cols choices">{(Object.keys(POLICY) as Policy[]).map((p) => (
                <label className="choice" key={p}><input type="checkbox" checked={policies.includes(p)} onChange={(e) => { setPolicies((x) => (e.target.checked ? [...x, p].sort().reverse() : x.filter((y) => y !== p))); setErrors({}) }} />
                  <span><span className="strong">{POLICY[p].name}</span><span className="caption" style={{ display: 'block' }}>{POLICY[p].about}</span></span></label>))}</div>
              <FieldError error={errors.policies} />
            </fieldset>
            <div className="stack">
              <div><Button kind="quiet" aria-expanded={choosing} onClick={() => setChoosing(!choosing)}>{choosing ? 'Hide the requests' : 'Choose which requests to include'}</Button></div>
              <FieldError error={errors.requests} />
              {choosing && <div className="scroll" style={{ maxHeight: 420, border: '1px solid var(--line)', borderRadius: 'var(--radius-sm)' }} tabIndex={0} role="region" aria-label="Eligible requests"><table>
                <thead><tr><th><span className="sr">Include</span></th><th>Request</th><th className="right">Cost (RM)</th><th className="right">Priority</th></tr></thead>
                <tbody>{d.items.map((i) => <tr key={i.id}>
                  <td><label className="check-target"><input type="checkbox" checked={!left.includes(i.id)} onChange={() => setLeft((x) => (x.includes(i.id) ? x.filter((y) => y !== i.id) : [...x, i.id]))} /><span className="sr">Include {i.reference}</span></label></td>
                  <td>{i.title}<p className="caption">{i.reference}, {i.neighbourhood}</p></td><td className="right">{amount(i.cost_sen)}</td><td className="right"><Score value={i.priority} /></td></tr>)}</tbody></table></div>}
            </div>
            {error && !error.fields.budget_sen && <ErrorNotice error={error} />}
            <div className="row phone-full"><Button type="submit" busy={busy}>{busy ? 'Comparing options' : 'Compare options'}</Button></div>
          </form>
        )}
      </Load>
      <section className="stack">
        <h2>Past runs</h2>
        <Load from={runs}>
          {(d) => (
            <div className="panel panel-flush">
              {d.items.length ? <><div className="scroll"><table className="cards">
                <thead><tr><th>Run</th><th className="right">Budget (RM)</th><th>Options</th><th>Outcome</th></tr></thead>
                <tbody>{d.items.map((r) => { const won = r.options.find((o) => o.status === 'approved'); return (
                  <tr key={r.id}><td><div><Link className="title-link" to={`/scenarios/${r.id}`}>{dateTime(r.at)}</Link><p className="caption">{r.officer}</p></div></td>
                    <td className="right" data-label="Budget (RM)">{amount(r.budget_sen)}</td>
                    <td data-label="Options"><div>{r.options.map((o) => <p key={o.policy}>{POLICY[o.policy].name}: {plural(o.funded_count, 'request')}</p>)}</div></td>
                    <td data-label="Outcome">{won ? `${POLICY[won.policy].name} approved` : 'Not decided'}</td></tr>) })}</tbody>
              </table></div><Pager {...d} noun="run" onPage={setPage} /></> : <Empty title="No runs yet">Each comparison you run is kept here.</Empty>}
            </div>
          )}
        </Load>
      </section>
    </Page>
  )
}
