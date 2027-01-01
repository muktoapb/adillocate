import { Download, Printer } from 'lucide-react'
import { useSearchParams } from 'react-router'
import { useLoad } from '../api/hooks'
import type { Policy, StatusName } from '../api/types'
import { DataTable } from '../components/DataTable'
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
      action={<><a className="btn" href={csv} download><Download size={18} aria-hidden />Download CSV</a><Button kind="secondary" icon={Printer} onClick={() => window.print()}>Print<span className="sr"> or save as PDF</span></Button></>}>
      <Load from={data}>
        {(d) => (
          <>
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
                <div className="scroll"><DataTable label={`${plural(rows.length, 'decision')}: ${g}`} rows={rows} rowKey={(r) => `${r.scenario_id}-${r.reference}`} columns={[
                  { head: 'Request', by: (r) => r.title, cell: (r) => <><span className="strong">{r.title}</span><p className="caption">{r.reference}, {r.category}</p></> },
                  { head: 'Neighbourhood', by: (r) => r.neighbourhood, cell: (r) => r.neighbourhood }, { head: 'Cost (RM)', right: true, by: (r) => r.cost_sen, cell: (r) => amount(r.cost_sen) },
                  { head: 'Reason', cell: (r) => <div style={{ maxWidth: 320 }}>{r.reason}</div> }, { head: 'Decided', className: 'nowrap', by: (r) => r.at, cell: (r) => <>{date(r.at)}<p className="caption">{r.officer}</p></> },
                ]} phone={(r) => ({ title: r.title, sub: `${r.reference}, ${r.neighbourhood}`, end: <span className="strong">{money(r.cost_sen)}</span>, children: <span className="caption">{r.reason} {r.officer}, {date(r.at)}</span> })} /></div>
              </section>) })}
            {d.pending.length > 0 && <section className="panel panel-flush"><div className="panel-head"><h2 className="row"><Status value="decision_pending" />{number(d.pending.length)} waiting</h2></div>
              <div className="scroll"><DataTable label="Waiting for a decision" rows={d.pending} rowKey={(r) => r.reference} columns={[
                { head: 'Request', by: (r) => r.title, cell: (r) => <><span className="strong">{r.title}</span><p className="caption">{r.reference}, {r.category}</p></> },
                { head: 'Neighbourhood', by: (r) => r.neighbourhood, cell: (r) => r.neighbourhood }, { head: 'Cost (RM)', right: true, by: (r) => r.cost_sen, cell: (r) => amount(r.cost_sen) },
              ]} phone={(r) => ({ title: r.title, sub: `${r.reference}, ${r.neighbourhood}`, end: <span className="strong">{money(r.cost_sen)}</span> })} /></div></section>}
          </>
        )}
      </Load>
    </Page>
  )
}
