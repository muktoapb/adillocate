import { Check, Minus } from 'lucide-react'
import { Link, useLocation, useParams } from 'react-router'
import { useLoad } from '../api/hooks'
import type { Option, Run, RunRequest } from '../api/types'
import { type Column, DataTable } from '../components/DataTable'
import { Page } from '../components/Page'
import { Level, Load, Meter, Notice, Score, Status } from '../components/ui'
import { amount, dateTime, money, number, percent, plural, POLICY, score } from '../format'

export const optionName = (o: Option) => POLICY[o.policy].name
const aboutOption = (o: Option) => o.policy === 'balanced'
  ? o.area_limit_pct === 100 ? 'Highest total priority, with no limit for one area.' : `Highest total priority, with no area above ${o.area_limit_pct}% of the budget.`
  : POLICY.urgent_first.about

export default function Compare() {
  const { id } = useParams()
  const run = useLoad<Run>(`/scenarios/${id}`)
  const receipt = (useLocation().state as { approved?: boolean } | null)?.approved
  const r = run.data
  return (
    <Page title="Compare options" back="/scenarios" intro={r && `Budget ${money(r.budget_sen)}. Run by ${r.officer}, ${dateTime(r.at)}, on ${plural(r.requests.length, 'request')}.`}>
      <Load from={run}>{(r) => <Options run={r} receipt={receipt} />}</Load>
    </Page>
  )
}

function Options({ run: r, receipt }: { run: Run; receipt?: boolean }) {
  const approved = r.options.find((o) => o.status === 'approved')
  const chosenBy = (id: number) => r.options.filter((o) => o.selected_ids.includes(id))
  const different = r.options.length > 1 ? r.requests.filter((q) => chosenBy(q.id).length === 1) : []
  const blocked = r.options.flatMap((o) => Object.entries(o.not_selected).filter(([, why]) => why.includes('never be selected')).map(([id, why]) => ({ q: r.requests.find((x) => x.id === Number(id))!, why })))
  return (
    <>
      {receipt && approved && <Notice kind="success" title="The decision has been recorded" action={<div><Link to={`/report?round=${approved.id}`}>Open the report for this round</Link></div>}>
        {plural(approved.funded_count, 'request')} approved for {money(approved.total_cost_sen)}. The other requests were deferred or rejected, and their representatives can see the outcome.</Notice>}
      {approved && <section className="decided"><p className="strong">{optionName(approved)} approved</p><p className="prose">{approved.approval_reason}</p><p className="caption">{approved.approved_by}, {dateTime(approved.approved_at!)}</p></section>}
      <div className={`split ${r.options.length > 1 ? 'split-even' : ''}`}>
        {r.options.map((o) => (
          <section className="panel stack stack-6" key={o.id} aria-labelledby={`o${o.id}`}>
            <div className="stack stack-2"><div className="row between"><h2 id={`o${o.id}`}>{optionName(o)}</h2>{o.status === 'approved' && <Status value="approved" />}</div><p className="muted">{aboutOption(o)}</p></div>
            {o.funded_count === 0 ? <Notice>Nothing fits this budget{o.policy === 'balanced' && ' and area limit'}. Try a larger budget{o.policy === 'balanced' && ' or a higher limit'}.</Notice> : <>
              <dl className="facts two">
                <div><dt>Requests funded</dt><dd className="figure">{number(o.funded_count)}</dd></div>
                <div><dt>Total priority</dt><dd className="figure">{score(o.total_priority)}</dd></div>
                <div><dt>Total cost</dt><dd>{money(o.total_cost_sen)}</dd></div>
                <div><dt>Left unspent</dt><dd>{money(o.unspent_sen)}</dd></div>
              </dl>
              <div className="stack"><h3>Share of the budget by area</h3>{o.areas.map((a) => <Meter key={a.name} label={a.name} pct={a.pct_of_budget} text={`${percent(a.pct_of_budget)}`} />)}</div>
              {!approved && <div className="phone-full"><Link className="btn secondary" to={`/scenarios/${r.id}/confirm?option=${o.id}`}>Review {optionName(o).toLowerCase()} for approval</Link></div>}
            </>}
            <p className="caption">Scored with {o.scoring_versions.join(', ')}</p>
          </section>
        ))}
      </div>
      {blocked.length > 0 && <Notice title={`${plural(blocked.length, 'request')} can never be selected by balanced`}>
        <ul>{blocked.map(({ q, why }) => <li key={q.id}>{q.reference}, {q.title} ({money(q.cost_sen)}). {why}</li>)}</ul></Notice>}
      <section className="panel panel-flush">
        <div className="panel-head"><h2>Request by request</h2>{r.options.length > 1 && <p className="caption">{different.length ? `${plural(different.length, 'request')} chosen by only one option, marked “differs”` : 'Both options fund the same requests'}</p>}</div>
        <div className="scroll"><DataTable label="Requests" rows={r.requests} rowKey={(q) => q.id} selected={(q) => different.includes(q)} columns={[
          { head: 'Request', className: 'opens', by: (q) => q.title, cell: (q) => <><Link className="title-link" to={`/requests/${q.id}`}>{q.title}</Link><p className="caption">{q.reference}, {q.neighbourhood}{different.includes(q) && <>. <strong>Differs</strong></>}</p></> },
          { head: 'Priority', right: true, by: (q) => q.priority, cell: (q) => <Score value={q.priority} /> },
          { head: 'Urgency', right: true, by: (q) => q.urgency, cell: (q) => <Level value={q.urgency} /> },
          { head: 'Cost (RM)', right: true, by: (q) => q.cost_sen, cell: (q) => amount(q.cost_sen) },
          ...r.options.map((o): Column<RunRequest> => ({ head: optionName(o), by: (q) => (o.selected_ids.includes(q.id) ? 'Funded' : 'Not funded'), cell: (q) => <Outcome option={o} id={q.id} /> })),
        ]} phone={(q) => ({
          to: `/requests/${q.id}`, title: q.title, sub: <>{q.reference}, {money(q.cost_sen)}{different.includes(q) && <>. <strong>Differs</strong></>}</>, end: <Score value={q.priority} />,
          children: <dl className="pairs">{r.options.map((o) => <div key={o.id} style={{ display: 'contents' }}><dt>{optionName(o)}</dt><dd>{o.selected_ids.includes(q.id) ? <strong>Funded</strong> : o.not_selected[q.id] ?? 'Not funded'}</dd></div>)}</dl>,
        })} /></div>
      </section>
    </>
  )
}

function Outcome({ option: o, id }: { option: Option; id: number }) {
  const yes = o.selected_ids.includes(id)
  return <><span className={`row nowrap ${yes ? 'strong' : 'muted'}`} style={{ gap: 4 }}>{yes ? <Check size={18} aria-hidden /> : <Minus size={18} aria-hidden />}{yes ? 'Funded' : 'Not funded'}</span>{!yes && <p className="caption" style={{ maxWidth: '26ch' }}>{o.not_selected[id]}</p>}</>
}
