import { Check, Minus } from 'lucide-react'
import { Link, useLocation, useParams } from 'react-router'
import { useLoad } from '../api/hooks'
import type { Option, Run } from '../api/types'
import { Page } from '../components/Page'
import { Load, Meter, Notice, Score, Status } from '../components/ui'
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
    <Page title="Compare options" intro={r && `Budget ${money(r.budget_sen)}. Run by ${r.officer}, ${dateTime(r.at)}, on ${plural(r.requests.length, 'request')}.`}>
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
    <div className="stack stack-6">
      {receipt && approved && <Notice kind="success" title="The decision has been recorded" action={<div><Link to={`/report?round=${approved.id}`}>Open the report for this round</Link></div>}>
        {plural(approved.funded_count, 'request')} approved for {money(approved.total_cost_sen)}. The other requests were deferred or rejected, and their representatives can see the outcome.</Notice>}
      {approved && <section className="decided"><p className="strong">{optionName(approved)} approved</p><p className="prose">{approved.approval_reason}</p><p className="caption">{approved.approved_by}, {dateTime(approved.approved_at!)}</p></section>}
      <div className={`split ${r.options.length > 1 ? 'split-even' : ''}`}>
        {r.options.map((o) => (
          <section className="panel stack stack-6" key={o.id} aria-labelledby={`o${o.id}`}>
            <div className="stack stack-2"><div className="row between"><h2 id={`o${o.id}`}>{optionName(o)}</h2>{o.status === 'approved' && <Status value="approved" />}</div><p className="muted">{aboutOption(o)}</p></div>
            {o.funded_count === 0 ? <Notice>Nothing fits this budget{o.policy === 'balanced' && ' and area limit'}. Try a larger budget{o.policy === 'balanced' && ' or a higher limit'}.</Notice> : <>
              <dl className="facts">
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
        <div className="scroll"><table className="cards">
          <thead><tr><th>Request</th><th className="right">Priority</th><th className="right">Urgency</th><th className="right">Cost (RM)</th>{r.options.map((o) => <th key={o.id}>{optionName(o)}</th>)}</tr></thead>
          <tbody>{r.requests.map((q) => (
            <tr key={q.id} className={different.includes(q) ? 'selected' : ''}>
              <td><div><Link className="title-link" to={`/requests/${q.id}`}>{q.title}</Link><p className="caption">{q.reference}, {q.neighbourhood}{different.includes(q) && <>. <strong>Differs</strong></>}</p></div></td>
              <td className="right" data-label="Priority"><Score value={q.priority} /></td><td className="right" data-label="Urgency">{q.urgency}</td><td className="right" data-label="Cost (RM)">{amount(q.cost_sen)}</td>
              {r.options.map((o) => { const yes = o.selected_ids.includes(q.id); return (
                <td key={o.id} data-label={optionName(o)}><div><span className={`row nowrap ${yes ? 'strong' : 'muted'}`} style={{ gap: 4 }}>{yes ? <Check size={18} aria-hidden /> : <Minus size={18} aria-hidden />}{yes ? 'Funded' : 'Not funded'}</span>{!yes && <p className="caption" style={{ maxWidth: '26ch' }}>{o.not_selected[q.id]}</p>}</div></td>) })}
            </tr>))}</tbody>
        </table></div>
      </section>
    </div>
  )
}
