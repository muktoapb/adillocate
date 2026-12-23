import { Download, Printer } from 'lucide-react'
import { useSearchParams } from 'react-router'
import { useLoad } from '../api/hooks'
import type { Policy, StatusName } from '../api/types'
import { Page } from '../components/Page'
import { Button, Empty, Load, Select, Status } from '../components/ui'
import { amount, date, dateTime, money, number, plural, POLICY } from '../format'

interface Row { scenario_id: number; reference: string; title: string; neighbourhood: string; category: string; outcome: StatusName; cost_sen: number; reason: string; officer: string; at: string }
interface Data {
  rounds: { id: number; policy: Policy; budget_sen: number; approved_sen: number; approved_by: string; approved_at: string; reason: string }[]
  budget_sen: number; totals: Record<'approved' | 'deferred' | 'rejected' | 'pending', { count: number; cost_sen: number }>; rows: Row[]
  pending: { reference: string; title: string; neighbourhood: string; category: string; cost_sen: number }[]
}
const GROUPS = ['approved', 'deferred', 'rejected'] as const

export default function Report() {
  const [params, setParams] = useSearchParams()
  const round = params.get('round') ?? ''
  const data = useLoad<Data>(`/reports/allocations${round ? `?scenario_id=${round}` : ''}`)
  const csv = `/api/reports/allocations?format=csv${round ? `&scenario_id=${round}` : ''}`
  const chosen = data.data?.rounds.find((r) => String(r.id) === round)
  return (
    <Page title="Allocation report" intro="Figures come only from recorded decisions."
      action={<><a className="btn" href={csv} download><Download size={18} aria-hidden />Download CSV</a><Button kind="secondary" icon={Printer} onClick={() => window.print()}>Print or save as PDF</Button></>}>
      <Load from={data}>
        {(d) => (
          <div className="stack stack-6">
            <div className="no-print" style={{ maxWidth: 420 }}><Select label="Round" value={round} onChange={(e) => setParams(e.target.value ? { round: e.target.value } : {})}>
              <option value="">All rounds</option>{d.rounds.map((r) => <option key={r.id} value={r.id}>{date(r.approved_at)}, {POLICY[r.policy].name.toLowerCase()}, {money(r.budget_sen)}</option>)}</Select></div>
            <p className="print-only">Adillocate: AI Community Resource Allocation System. Printed {dateTime(new Date().toISOString())}. {chosen ? `Round decided ${dateTime(chosen.approved_at)}.` : 'All rounds.'} Demonstration data; all people and places are invented.</p>
            <section className="panel"><dl className="facts">
              <div><dt>Budget</dt><dd className="figure">{money(d.budget_sen)}</dd></div>
              {([['approved', 'Approved'], ['deferred', 'Deferred'], ['rejected', 'Rejected in a round'], ['pending', 'Waiting for a decision']] as const).map(([k, t]) => <div key={k}><dt>{t}</dt><dd>{plural(d.totals[k].count, 'request')}</dd><dd>{money(d.totals[k].cost_sen)}</dd></div>)}
            </dl></section>
            {chosen && <section className="decided"><p className="strong">{POLICY[chosen.policy].name} approved</p><p className="prose">{chosen.reason}</p><p className="caption">{chosen.approved_by}, {dateTime(chosen.approved_at)}</p></section>}
            {d.rounds.length === 0 && <div className="panel"><Empty title="No decisions yet">Approve a scenario and its results will appear here.</Empty></div>}
            {GROUPS.map((g) => { const rows = d.rows.filter((r) => r.outcome === g); return rows.length > 0 && (
              <section key={g} className="panel panel-flush">
                <div className="panel-head"><h2 className="row"><Status value={g} />{plural(rows.length, 'decision')}</h2></div>
                <div className="scroll"><table className="cards"><thead><tr><th>Request</th><th>Neighbourhood</th><th className="right">Cost (RM)</th><th>Reason</th><th>Decided</th></tr></thead>
                  <tbody>{rows.map((r) => <tr key={`${r.scenario_id}-${r.reference}`}><td><div><span className="strong">{r.title}</span><p className="caption">{r.reference}, {r.category}</p></div></td><td data-label="Neighbourhood">{r.neighbourhood}</td><td className="right" data-label="Cost (RM)">{amount(r.cost_sen)}</td><td style={{ maxWidth: 320 }}>{r.reason}</td><td data-label="Decided"><div>{date(r.at)}<p className="caption">{r.officer}</p></div></td></tr>)}</tbody></table></div>
              </section>) })}
            {d.pending.length > 0 && <section className="panel panel-flush"><div className="panel-head"><h2 className="row"><Status value="decision_pending" />{number(d.pending.length)} waiting</h2></div>
              <div className="scroll"><table className="cards"><thead><tr><th>Request</th><th>Neighbourhood</th><th className="right">Cost (RM)</th></tr></thead><tbody>{d.pending.map((r) => <tr key={r.reference}><td><div><span className="strong">{r.title}</span><p className="caption">{r.reference}, {r.category}</p></div></td><td data-label="Neighbourhood">{r.neighbourhood}</td><td className="right" data-label="Cost (RM)">{amount(r.cost_sen)}</td></tr>)}</tbody></table></div></section>}
          </div>
        )}
      </Load>
    </Page>
  )
}
