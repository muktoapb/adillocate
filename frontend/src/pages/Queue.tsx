import { useState } from 'react'
import { Link } from 'react-router'
import { useAction, useLoad } from '../api/hooks'
import { scoreRequests } from '../api/scoring'
import type { Reference, RequestList, RequestSummary } from '../api/types'
import { CategoryIcon } from '../components/Category'
import { Cell, type Column, DataTable } from '../components/DataTable'
import { InstallCard } from '../components/Install'
import { Chips, ListBar } from '../components/ListBar'
import { Page } from '../components/Page'
import { Button, Empty, ErrorNotice, Level, Load, Notice, Pager, Status, STATUSES, statusText } from '../components/ui'
import { amount, date, money, number, plural } from '../format'
import { useWide } from '../navigation'
import { QUEUE_SORTS } from '../sorting'
import { useListParams } from './useListParams'

export const places = (list: { id: number; name: string }[] | undefined): [string, string][] => list?.map((n) => [String(n.id), n.name]) ?? []

export default function Queue() {
  const wide = useWide()
  const [picked, setPicked] = useState<number[]>([])
  const p = useListParams(() => setPicked([]))
  const [result, setResult] = useState('')
  const [done, setDone] = useState(0)
  const { busy, error, run } = useAction()
  const reference = useLoad<Reference>('/reference-data', { keep: true })
  const status = p.get('status'), sort = p.get('sort') || 'newest'
  const query = new URLSearchParams({ page: String(p.page), size: wide ? '25' : '20', sort })
  for (const k of ['q', 'status', 'neighbourhood_id', 'category_id']) if (p.get(k)) query.set(k, p.get(k))
  const list = useLoad<RequestList>(`/requests?${query}`, { keep: true })
  const counts = list.data?.status_counts
  const filtered = Boolean(p.q || status || p.get('neighbourhood_id') || p.get('category_id'))
  const scoreable = list.data?.items.filter((r) => r.status === 'validated').map((r) => r.id) ?? []
  // On phones the boxes appear only in the Validated list, where they have a use.
  const picking = scoreable.length > 0 && (wide || status === 'validated')
  const all = picked.length === scoreable.length
  const toggle = (id: number) => setPicked((x) => (x.includes(id) ? x.filter((y) => y !== id) : [...x, id]))
  const scorePicked = () => run(async () => {
    setResult('')
    try { setResult(await scoreRequests(picked, setDone)) } finally { setPicked([]); list.reload() }
  })
  const box = (r: RequestSummary) => <label className="check-target"><input type="checkbox" checked={picked.includes(r.id)} onChange={() => toggle(r.id)} /><span className="sr">Select {r.reference}</span></label>
  const columns: Column<RequestSummary>[] = [
    ...(picking ? [{ head: 'Select', hideHead: true, cell: (r: RequestSummary) => r.status === 'validated' && box(r) }] : []),
    { head: 'Request', className: 'opens', sorts: { up: 'title', down: 'title_z' }, cell: (r) => <div className="with-icon"><CategoryIcon name={r.category?.name} /><div><Link className="title-link" to={`/requests/${r.id}`}>{r.title}</Link><p className="caption">{r.reference}, {r.category?.name}</p></div></div> },
    { head: 'Neighbourhood', sorts: { up: 'area', down: 'area_z' }, cell: (r) => r.neighbourhood?.name },
    { head: 'Status', cell: (r) => <Status value={r.status} /> },
    { head: 'Urgency', right: true, sorts: { down: 'urgency', up: 'urgency_low' }, cell: (r) => <Level value={r.urgency} /> },
    { head: 'People', right: true, className: 'roomy', sorts: { down: 'people' }, cell: (r) => number(r.people!) },
    { head: 'Cost (RM)', right: true, sorts: { down: 'cost', up: 'cost_low' }, cell: (r) => amount(r.cost_sen!) },
    { head: 'Sent', right: true, className: 'nowrap', sorts: { down: 'sent', up: 'oldest' }, cell: (r) => date(r.submitted_at!) },
  ]
  const phone = (r: RequestSummary) => ({
    to: `/requests/${r.id}`, lead: <CategoryIcon name={r.category?.name} />, title: r.title, sub: `${r.reference}, ${r.neighbourhood?.name}`,
    children: <span className="cell-line"><Status value={r.status} /><span className="caption num">{money(r.cost_sen!)}</span></span>,
  })
  const picks = picked.length > 0 && (
    <div className="dock picking">
      <p className="strong">{plural(picked.length, 'request')} selected</p>
      <Button kind="quiet" onClick={() => setPicked([])}>Clear</Button>
      <Button busy={busy} onClick={scorePicked}>Score {plural(picked.length, 'request')}</Button>
    </div>)
  return (
    <Page title="Request queue" intro="Check new requests, then score the validated ones." fill>
      {!wide && <InstallCard />}
      <ListBar search={{ label: 'Search title or reference', value: p.q, onChange: p.setQ }} onClear={() => p.change({ neighbourhood_id: '', category_id: '' })}
        filters={[
          { label: 'Neighbourhood', all: 'All neighbourhoods', value: p.get('neighbourhood_id'), onChange: p.set('neighbourhood_id'), options: places(reference.data?.neighbourhoods) },
          { label: 'Category', all: 'All categories', value: p.get('category_id'), onChange: p.set('category_id'), options: places(reference.data?.categories) }]}
        sort={{ value: sort, onChange: p.set('sort'), options: QUEUE_SORTS }}
        chips={<Chips label="Status" value={status} onChange={p.set('status')} options={[
          { value: '', text: 'All', count: counts && Object.values(counts).reduce((a, b) => a + b, 0) },
          ...STATUSES.filter((s) => s !== 'draft').map((s) => ({ value: s as string, text: statusText(s), count: counts && (counts[s] ?? 0) }))]} />} />
      {(error || result || busy) && (
        <div className="messages">
          <ErrorNotice error={error} />
          {result && <Notice kind="success" action={<div><Link to="/priorities">See the priorities</Link></div>}>{result}</Notice>}
          {busy && <p role="status" className="caption">Scored {done} of {plural(picked.length, 'request')}. Keep this page open.</p>}
        </div>)}
      <Load from={list}>
        {(d) => (
          <section className={wide ? 'list' : 'panel panel-flush'} aria-label="Requests">
            {d.items.length ? (
              <>
                {picking && !picked.length && <div className="pick-hint row between"><p className="caption">Select validated requests to score them together.</p><Button kind="quiet" onClick={() => setPicked(all ? [] : scoreable)}>Select all {scoreable.length} on this page</Button></div>}
                {wide && picks}
                <div className="list-scroll" data-scroll>
                  {!wide && picking
                    ? <ul className="cells" aria-label="Requests">{d.items.map((r) => <li key={r.id} className={`pick-cell ${picked.includes(r.id) ? 'selected' : ''}`}>{box(r)}<Cell {...phone(r)} lead={undefined} /></li>)}</ul>
                    : <DataTable label="Requests" rows={d.items} rowKey={(r) => r.id} columns={columns} phone={phone} sort={{ value: sort, onChange: p.set('sort') }} selected={(r) => picked.includes(r.id)} />}
                </div>
                <Pager {...d} noun="request" onPage={(n) => p.change({ page: String(n) })} />
              </>
            ) : <Empty title={filtered ? 'No results for these filters' : 'No requests yet'} action={filtered ? <Button kind="secondary" onClick={p.clear}>Clear filters</Button> : undefined}>
              {filtered ? 'Try a shorter search or fewer filters.' : 'Requests appear here as soon as representatives send them.'}</Empty>}
          </section>
        )}
      </Load>
      {!wide && picks}
    </Page>
  )
}
