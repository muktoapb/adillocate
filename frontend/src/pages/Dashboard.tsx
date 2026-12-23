import { Flag } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { useLoad } from '../api/hooks'
import type { Reference, StatusName } from '../api/types'
import { Page } from '../components/Page'
import { Button, Empty, Load, Meter, Select, Status, STATUSES, TextField } from '../components/ui'
import { amount, money, number, percent } from '../format'

interface Line { id: number; name: string; requests: number; requested_sen: number; funded: number; approved_sen: number }
interface Area extends Line { need_index: number; requested_pct: number; approved_pct: number; need_gap: boolean }
interface Data { requests: number; requested_sen: number; funded: number; approved_sen: number; statuses: Partial<Record<StatusName, number>>; neighbourhoods: Area[]; categories: Line[]; need_gap_rule: string }
const NONE = { neighbourhood_id: '', category_id: '', date_from: '', date_to: '' }

export default function Dashboard() {
  const [f, setF] = useState(NONE)
  const reference = useLoad<Reference>('/reference-data')
  const query = new URLSearchParams(Object.entries(f).filter(([, v]) => v))
  const data = useLoad<Data>(`/dashboard?${query}`)
  const put = (k: keyof typeof f) => (e: { target: { value: string } }) => setF((x) => ({ ...x, [k]: e.target.value }))
  return (
    <Page title="Dashboard" intro="Requests and approved funding by area and category." action={<Link className="btn secondary" to="/report">Open the report</Link>}>
      <div className="filters">
        <Select label="Neighbourhood" value={f.neighbourhood_id} onChange={put('neighbourhood_id')}><option value="">All neighbourhoods</option>{reference.data?.neighbourhoods.map((n) => <option key={n.id} value={n.id}>{n.name}</option>)}</Select>
        <Select label="Category" value={f.category_id} onChange={put('category_id')}><option value="">All categories</option>{reference.data?.categories.map((n) => <option key={n.id} value={n.id}>{n.name}</option>)}</Select>
        <TextField label="Sent from" type="date" value={f.date_from} onChange={put('date_from')} /><TextField label="Sent until" type="date" value={f.date_to} onChange={put('date_to')} />
      </div>
      <Load from={data}>
        {(d) => d.requests === 0 ? <div className="panel"><Empty title="No results for these filters" action={<Button kind="secondary" onClick={() => setF(NONE)}>Clear filters</Button>}>Choose a wider date range or another area.</Empty></div> : (
          <div className="stack stack-6">
            <section className="panel stack stack-6" aria-label="Totals">
              <dl className="facts">
                <div><dt>Requests</dt><dd className="figure">{number(d.requests)}</dd></div><div><dt>Requested</dt><dd className="figure">{money(d.requested_sen)}</dd></div>
                <div><dt>Funded</dt><dd className="figure">{number(d.funded)}</dd></div><div><dt>Approved funding</dt><dd className="figure">{money(d.approved_sen)}</dd></div>
              </dl>
              <ul className="row">{STATUSES.filter((s) => d.statuses[s]).map((s) => <li key={s} className="row" style={{ gap: 'var(--space-2)' }}><Status value={s} /><span className="num strong">{number(d.statuses[s]!)}</span></li>)}</ul>
            </section>
            <section className="panel panel-flush">
              <div className="panel-head"><h2>By neighbourhood</h2></div>
              <div className="scroll"><table className="cards">
                <thead><tr><th>Neighbourhood</th><th className="right">Need index</th><th className="right">Requests</th><th className="right">Requested (RM)</th><th className="right">Approved (RM)</th><th style={{ minWidth: 200 }}>Share of approved funding</th></tr></thead>
                <tbody>{d.neighbourhoods.map((a) => (
                  <tr key={a.id}><td><div><span className="strong">{a.name}</span>{a.need_gap && <p><span className="tag" style={{ background: 'var(--plum-tint)', color: 'var(--plum)' }}><Flag size={14} aria-hidden />Need gap</span></p>}</div></td>
                    <td className="right" data-label="Need index">{a.need_index}</td><td className="right" data-label="Requests">{number(a.requests)}</td>
                    <td className="right" data-label="Requested (RM)">{amount(a.requested_sen)}</td><td className="right" data-label="Approved (RM)">{amount(a.approved_sen)}</td>
                    <td><div style={{ width: '100%' }}><Meter label={<span className="caption">{percent(a.requested_pct)} of requested</span>} pct={a.approved_pct} /></div></td></tr>))}</tbody>
              </table></div>
              <p className="caption pager"><strong>Need gap.</strong> {d.need_gap_rule}</p>
            </section>
            <section className="panel panel-flush">
              <div className="panel-head"><h2>By category</h2></div>
              <div className="scroll"><table className="cards"><thead><tr><th>Category</th><th className="right">Requests</th><th className="right">Funded</th><th className="right">Requested (RM)</th><th className="right">Approved (RM)</th></tr></thead>
                <tbody>{d.categories.map((c) => <tr key={c.id}><td className="strong">{c.name}</td><td className="right" data-label="Requests">{number(c.requests)}</td><td className="right" data-label="Funded">{number(c.funded)}</td><td className="right" data-label="Requested (RM)">{amount(c.requested_sen)}</td><td className="right" data-label="Approved (RM)">{amount(c.approved_sen)}</td></tr>)}</tbody></table></div>
            </section>
          </div>
        )}
      </Load>
    </Page>
  )
}
