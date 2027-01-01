import { Banknote, ChevronLeft, ChevronRight, CircleCheck, ClipboardList, Flag, HandCoins } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { useLoad } from '../api/hooks'
import type { Reference, StatusName } from '../api/types'
import { City } from '../components/City'
import { DataTable } from '../components/DataTable'
import { Chips, SortSelect } from '../components/ListBar'
import { Page } from '../components/Page'
import { Button, Empty, Load, Select, Status, STATUSES, TextField } from '../components/ui'
import { amount, money, number, percent, plural } from '../format'
import { useWide } from '../navigation'

interface Line { id: number; name: string; requests: number; requested_sen: number; funded: number; approved_sen: number }
interface Area extends Line { need_index: number; requested_pct: number; approved_pct: number; need_gap: boolean }
interface Data { requests: number; requested_sen: number; funded: number; approved_sen: number; statuses: Partial<Record<StatusName, number>>; neighbourhoods: Area[]; categories: Line[]; need_gap_rule: string }
const NONE = { neighbourhood_id: '', category_id: '', date_from: '', date_to: '' }

export default function Dashboard() {
  const [f, setF] = useState(NONE)
  const reference = useLoad<Reference>('/reference-data', { keep: true })
  const query = new URLSearchParams(Object.entries(f).filter(([, v]) => v))
  const data = useLoad<Data>(`/dashboard?${query}`, { keep: true })
  const wide = useWide()
  const put = (k: keyof typeof f) => (e: { target: { value: string } }) => setF((x) => ({ ...x, [k]: e.target.value }))
  return (
    <Page title="Dashboard" intro="Requests and approved funding by area and category." action={wide && <Link className="btn secondary" to="/report">Open the report</Link>}>
      <div className="filters">
        <Select label="Neighbourhood" value={f.neighbourhood_id} onChange={put('neighbourhood_id')}><option value="">All neighbourhoods</option>{reference.data?.neighbourhoods.map((n) => <option key={n.id} value={n.id}>{n.name}</option>)}</Select>
        <Select label="Category" value={f.category_id} onChange={put('category_id')}><option value="">All categories</option>{reference.data?.categories.map((n) => <option key={n.id} value={n.id}>{n.name}</option>)}</Select>
        <TextField label="Sent from" type="date" value={f.date_from} onChange={put('date_from')} /><TextField label="Sent until" type="date" value={f.date_to} onChange={put('date_to')} />
      </div>
      <Load from={data}>
        {(d) => d.requests === 0 ? <div className="panel"><Empty title="No results for these filters" action={<Button kind="secondary" onClick={() => setF(NONE)}>Clear filters</Button>}>Choose a wider date range or another area.</Empty></div> : (
          <>
            {d.neighbourhoods.length > 1 && <Town areas={d.neighbourhoods} onOnly={(id) => setF((x) => ({ ...x, neighbourhood_id: String(id) }))} />}
            <section className="tiles" aria-label="Totals">
              {([[ClipboardList, 'Requests', number(d.requests)], [HandCoins, 'Requested', money(d.requested_sen)], [CircleCheck, 'Funded', number(d.funded)], [Banknote, 'Approved funding', money(d.approved_sen)]] as const).map(([Icon, name, value]) =>
                <div className="panel" key={name}><p className="caption"><Icon size={18} aria-hidden />{name}</p><p className="figure">{value}</p></div>)}
            </section>
            <section className="panel panel-flush">
              <div className="panel-head"><h2>Where requests stand now</h2></div>
              <div className="flow">{STATUSES.filter((s) => d.statuses[s]).map((s) => <Link key={s} to={`/queue?${new URLSearchParams([['status', s], ...Object.entries(f).filter(([k, v]) => v && k.endsWith('_id'))])}`}><Status value={s} /><span className="figure">{number(d.statuses[s]!)}<span className="sr"> requests</span></span></Link>)}</div>
            </section>
            <Shares areas={d.neighbourhoods} rule={d.need_gap_rule} />
            <section className="panel panel-flush">
              <div className="panel-head"><h2>Figures by neighbourhood</h2></div>
              <div className="scroll"><DataTable label="Neighbourhoods" rows={d.neighbourhoods} rowKey={(a) => a.id} columns={[
                { head: 'Neighbourhood', by: (a) => a.name, cell: (a) => <span className="strong">{a.name}</span> },
                { head: 'Need index', right: true, by: (a) => a.need_index, cell: (a) => a.need_index },
                { head: 'Requests', right: true, by: (a) => a.requests, cell: (a) => number(a.requests) },
                { head: 'Funded', right: true, by: (a) => a.funded, cell: (a) => number(a.funded) },
                { head: 'Requested (RM)', right: true, by: (a) => a.requested_sen, cell: (a) => amount(a.requested_sen) },
                { head: 'Approved (RM)', right: true, by: (a) => a.approved_sen, cell: (a) => amount(a.approved_sen) },
              ]} phone={(a) => ({ title: a.name, sub: `Need index ${a.need_index}, ${plural(a.requests, 'request')}, ${a.funded} funded`, children: <Money line={a} /> })} /></div>
            </section>
            <section className="panel panel-flush">
              <div className="panel-head"><h2>Figures by category</h2></div>
              <div className="scroll"><DataTable label="Categories" rows={d.categories} rowKey={(c) => c.id} columns={[
                { head: 'Category', by: (c) => c.name, cell: (c) => <span className="strong">{c.name}</span> },
                { head: 'Requests', right: true, by: (c) => c.requests, cell: (c) => number(c.requests) },
                { head: 'Funded', right: true, by: (c) => c.funded, cell: (c) => number(c.funded) },
                { head: 'Requested (RM)', right: true, by: (c) => c.requested_sen, cell: (c) => amount(c.requested_sen) },
                { head: 'Approved (RM)', right: true, by: (c) => c.approved_sen, cell: (c) => amount(c.approved_sen) },
              ]} phone={(c) => ({ title: c.name, sub: `${plural(c.requests, 'request')}, ${c.funded} funded`, children: <Money line={c} /> })} /></div>
            </section>
          </>
        )}
      </Load>
    </Page>
  )
}

const Money = ({ line }: { line: Line }) => <span className="cell-line caption num"><span>Requested {money(line.requested_sen)}</span><span>Approved {money(line.approved_sen)}</span></span>

const short = (sen: number) => { const rm = sen / 100; return rm >= 1e6 ? `${(rm / 1e6).toFixed(1)}m` : rm >= 1000 ? `${Math.round(rm / 1000)}k` : String(Math.round(rm)) }
const METRICS = {
  requested: ['Money requested', (a: Area) => a.requested_sen, (a: Area) => short(a.requested_sen), (a: Area) => `${money(a.requested_sen)} requested`],
  approved: ['Money approved', (a: Area) => a.approved_sen, (a: Area) => short(a.approved_sen), (a: Area) => `${money(a.approved_sen)} approved`],
  need: ['Need', (a: Area) => a.need_index, (a: Area) => String(a.need_index), (a: Area) => `need index ${a.need_index}`],
  requests: ['Requests', (a: Area) => a.requests, (a: Area) => number(a.requests), (a: Area) => plural(a.requests, 'request')],
} as const
type Metric = keyof typeof METRICS

/** The town: a block for each neighbourhood, as tall as the chosen figure. The tables below hold the same figures. */
function Town({ areas, onOnly }: { areas: Area[]; onOnly: (id: number) => void }) {
  const [metric, setMetric] = useState<Metric>('requested')
  const [chosen, setChosen] = useState<number | null>(null)
  const [, value, label, about] = METRICS[metric]
  const at = Math.max(0, areas.findIndex((a) => a.id === chosen))
  const a = areas[at]
  const step = (by: number) => setChosen(areas[(at + by + areas.length) % areas.length].id)
  return (
    <section className="town" aria-labelledby="town">
      <div className="stack stack-2 town-head">
        <h2 id="town">Tap a neighbourhood</h2>
        <Chips label="Height shows" value={metric} onChange={(v) => setMetric(v as Metric)} options={Object.entries(METRICS).map(([k, [text]]) => ({ value: k, text }))} />
      </div>
      <City label="Town" selected={a.id} onSelect={setChosen} blocks={areas.map((x) => ({ id: x.id, name: x.name, value: value(x), label: label(x), about: about(x), flag: x.funded > 0 }))} />
      <div className="panel town-side">
        <div className="row between" style={{ flexWrap: 'nowrap', alignItems: 'flex-start' }}>
          <div className="stack stack-2" aria-live="polite"><h3>{a.name}</h3>{a.need_gap ? <span><span className="tag gap"><Flag size={14} aria-hidden />Need gap</span></span> : <p className="caption">Need index {a.need_index}</p>}</div>
          <div className="row" style={{ gap: 0, flexWrap: 'nowrap' }}><button type="button" className="icon-btn" onClick={() => step(-1)} aria-label="Previous neighbourhood"><ChevronLeft size={24} aria-hidden /></button><button type="button" className="icon-btn" onClick={() => step(1)} aria-label="Next neighbourhood"><ChevronRight size={24} aria-hidden /></button></div>
        </div>
        <dl className="facts two">
          <div><dt>Requested</dt><dd>{money(a.requested_sen)}</dd></div><div><dt>Approved</dt><dd>{money(a.approved_sen)}</dd></div>
          <div><dt>Requests</dt><dd>{number(a.requests)}</dd></div><div><dt>Funded</dt><dd>{number(a.funded)}</dd></div>
        </dl>
        <div className="row"><Link className="btn" to={`/queue?neighbourhood_id=${a.id}`}>See its requests</Link><Button kind="quiet" onClick={() => onOnly(a.id)}>Show only this area</Button></div>
        <p className="caption">Taller blocks have more. A flag marks an area with approved funding. This is a picture of the figures, not the real map.</p>
      </div>
    </section>
  )
}

const ORDERS = {
  need: ['Highest need', (a: Area, b: Area) => b.need_index - a.need_index], gap: ['Largest shortfall', (a: Area, b: Area) => (b.requested_pct - b.approved_pct) - (a.requested_pct - a.approved_pct)],
  approved: ['Most approved', (a: Area, b: Area) => b.approved_pct - a.approved_pct], name: ['Name, A to Z', (a: Area, b: Area) => a.name.localeCompare(b.name)],
} as const

/** Two bars for each area: what it asked for and what it received, both as a share of the total. */
function Shares({ areas, rule }: { areas: Area[]; rule: string }) {
  const [order, setOrder] = useState<keyof typeof ORDERS>('need')
  const most = Math.max(1, ...areas.flatMap((a) => [a.requested_pct, a.approved_pct]))
  const bar = (pct: number, kind: string, what: string) => <div className="pair"><i className={kind} style={{ width: `${(pct / most) * 100}%` }} aria-hidden /><span className="num right"><span className="sr">{what} </span>{percent(pct)}</span></div>
  return (
    <section className="panel panel-flush">
      <div className="panel-head">
        <div className="stack stack-2"><h2>Requested and approved by neighbourhood</h2><p className="legend caption" aria-hidden><span className="asked">Share of money requested</span><span>Share of funding approved</span></p></div>
        <SortSelect label="Sort neighbourhoods" value={order} onChange={(v) => setOrder(v as keyof typeof ORDERS)} options={Object.entries(ORDERS).map(([k, [t]]) => [k, t])} />
      </div>
      <ul className="shares">{[...areas].sort(ORDERS[order][1]).map((a) => (
        <li key={a.id} className="share">
          <div className="row between"><span className="strong">{a.name}</span>{a.need_gap ? <span className="tag gap"><Flag size={14} aria-hidden />Need gap</span> : <span className="caption">Need {a.need_index}</span>}</div>
          <div>{bar(a.requested_pct, 'asked', 'Requested')}{bar(a.approved_pct, '', 'Approved')}</div>
        </li>))}</ul>
      <p className="caption panel-foot"><strong>Need gap.</strong> {rule}</p>
    </section>
  )
}
