import { ChevronRight, Layers, ListOrdered, Sparkle } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router'
import { api } from '../api/client'
import { useAction, useLoad } from '../api/hooks'
import { scoreRequests } from '../api/scoring'
import type { Assessment, Override, Priority, PriorityList, Reference } from '../api/types'
import { useUser } from '../auth'
import { type Column, DataTable } from '../components/DataTable'
import { Deck } from '../components/Deck'
import { ListBar } from '../components/ListBar'
import { Page } from '../components/Page'
import { Button, Choices, Dialog, Empty, ErrorNotice, Level, Load, Notice, Pager, Score, ScoreBar, Spark, TextArea, TextField } from '../components/ui'
import { amount, dateTime, money, number, plural, score } from '../format'
import { useWide } from '../navigation'
import { usePlan } from '../plan'
import { PRIORITY_SORTS } from '../sorting'
import { categoryTone } from '../tone'
import { places } from './Queue'
import { useListParams } from './useListParams'

const ACTION = { retain: 'Kept the recommendation', adjust: 'Adjusted the priority', reject: 'Rejected the recommendation' }

export default function Priorities() {
  const wide = useWide()
  const [chosen, setChosen] = useState<number | null>(null)
  const p = useListParams(() => setChosen(null))
  const sort = p.get('sort') || 'priority'
  const cards = p.get('view') !== 'list'
  const plan = usePlan(useUser().id)
  const [category, setCategory] = useState<string>()
  const show = useCallback((c?: string) => setCategory(c), [])
  const [todo, setTodo] = useState(false)
  const query = new URLSearchParams({ page: String(p.page), size: cards ? '100' : '20', sort })
  for (const k of ['q', 'neighbourhood_id', 'category_id']) if (p.get(k)) query.set(k, p.get(k))
  const list = useLoad<PriorityList>(`/priorities?${query}`, { keep: true })
  const reference = useLoad<Reference>('/reference-data', { keep: true })
  const filtered = Boolean(p.q || p.get('neighbourhood_id') || p.get('category_id'))
  const { keep } = plan
  useEffect(() => {
    // Requests that were decided in the meantime leave the plan. This is only known once the full list has loaded.
    const d = list.data
    if (d && !list.loading && !filtered && d.total === d.items.length) keep(new Set(d.items.map((i) => i.id)))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [list.data, list.loading])
  const [message, setMessage] = useState('')
  const { busy, error, run } = useAction()
  const ai = useAction()
  const items = list.data?.items ?? []
  const picked = items.find((i) => i.id === chosen)
  const pane = wide && !cards
  const selected = picked ?? (pane ? items[0] : undefined)
  const waiting = list.data?.waiting_ids ?? []
  const old = list.data?.outdated_ids ?? []
  const byAi = list.data?.score_with === 'ai'
  const [progress, setProgress] = useState<{ done: number; of: number } | null>(null)
  const scoreAll = (ids: number[]) => run(async () => {
    setMessage('')
    try {
      setMessage(await scoreRequests(ids, (done) => setProgress({ done, of: ids.length })))
    } finally {
      setProgress(null)
      list.reload()
    }
  })
  const unasked = list.data?.ai_model && !byAi ? items.filter((i) => !i.ai_opinion).map((i) => i.assessment.id) : []
  const ask = (ids: number[]) => ai.run(async () => {
    setMessage('')
    const r = await api<{ answered: number; failed: { reference: string; reason: string }[] }>('/ai-opinions', 'POST', { assessment_ids: ids })
    setMessage(`The AI model gave ${plural(r.answered, 'opinion')}. No score has changed.${r.failed.map((f) => ` ${f.reference}: ${f.reason}`).join('')}`)
    list.reload()
  })
  const flags = (i: Priority) => [i.override?.action === 'adjust' && 'adjusted', i.out_of_date && 'out of date', i.ai_opinion && `AI ${i.ai_opinion.score}`].filter(Boolean).join(', ')
  const columns: Column<Priority>[] = [
    { head: 'Rank', cell: (i) => <span className="rank">{number(i.rank)}</span> },
    { head: 'Request', className: 'opens', sorts: { up: 'title', down: 'title_z' }, cell: (i) => <><button type="button" className="title-link" aria-pressed={i.id === selected?.id} onClick={() => setChosen(i.id)}>{i.title}</button><p className="caption">{i.reference}, {i.neighbourhood?.name}{flags(i) && `, ${flags(i)}`}</p></> },
    { head: 'Urgency', right: true, sorts: { down: 'urgency', up: 'urgency_low' }, cell: (i) => <Level value={i.urgency} /> },
    { head: 'Cost (RM)', right: true, sorts: { down: 'cost', up: 'cost_low' }, cell: (i) => amount(i.cost_sen!) },
    { head: 'Priority', right: true, sorts: { down: 'priority', up: 'priority_low' }, cell: (i) => <div className="mini"><Score value={i.priority} /><div className="bar" aria-hidden><i style={{ width: `${i.priority}%`, background: 'var(--blue-action)' }} /></div></div> },
  ]
  const finish = (text: string) => { setMessage(text); if (!pane) setChosen(null); list.reload() }
  const explanation = selected && <Explanation key={`${selected.id}-${selected.version}`} item={selected} heading={pane} aiModel={list.data!.ai_model} byAi={byAi} asking={ai.busy} ask={ask} done={finish} />
  const news = (progress || error || ai.error || message) && (
    <div className="messages stack">
      {progress && <Notice title={`Scored ${number(progress.done)} of ${plural(progress.of, 'request')}`}>Keep this page open until it finishes. Finished scores are already saved.</Notice>}
      <ErrorNotice error={error} />
      <ErrorNotice error={ai.error} />
      {message && <Notice kind="success">{message}</Notice>}
    </div>)
  const jobs = <>
    {old.length > 0 && <Notice title={`${plural(old.length, 'score')} ${old.length === 1 ? 'is' : 'are'} out of date`} action={<div><Button kind="secondary" busy={busy} onClick={() => { setTodo(false); scoreAll(old) }}>{byAi && list.data?.ai_model ? `Score ${plural(old.length, 'request')} with the AI model` : `Score ${old.length === 1 ? 'it' : 'them'} again`}</Button></div>}>
      The scoring method, its version or a need index has changed since. {byAi && list.data?.ai_model && 'Each request is one question on your OpenRouter credit. '}Scoring again also removes any adjustment made to {old.length === 1 ? 'it' : 'them'}.</Notice>}
    {unasked.length > 1 && <div className="row"><Button kind="secondary" busy={ai.busy} onClick={() => { setTodo(false); ask(unasked) }}>{ai.busy ? 'Waiting for the AI model' : `Ask the AI model about ${plural(unasked.length, 'request')} on this page`}</Button></div>}
  </>
  const hasJobs = !progress && (old.length > 0 || unasked.length > 1)
  const scoreNew = waiting.length > 0 && <Button busy={busy} onClick={() => { setTodo(false); scoreAll(waiting) }}>Score {plural(waiting.length, 'validated request')}</Button>
  // Cards need the height of a phone, so what there is to score waits behind one small button.
  const small = cards && !wide && !progress && (hasJobs || waiting.length > 0 || plan.picked.length > 0) && (
    <div className="jobs">{(hasJobs || waiting.length > 0) && <Button kind="secondary" icon={Sparkle} busy={busy} onClick={() => setTodo(true)}>{waiting.length + old.length > 0 ? `${waiting.length + old.length} to score` : 'Ask the AI model'}</Button>}
      {plan.picked.length > 0 && <Link className="btn" to="/scenarios" state={{ only: plan.picked.map((x) => x.id) }} aria-label={`Plan a budget with ${plural(plan.picked.length, 'request')}`}>{plan.picked.length} picked, {money(plan.total)}<ChevronRight size={18} aria-hidden /></Link>}</div>)
  const view = (
    <div className="switch" role="group" aria-label="View">
      <button type="button" aria-pressed={cards} onClick={() => { setChosen(null); p.change({ view: '' }) }}><Layers size={18} aria-hidden />Cards</button>
      <button type="button" aria-pressed={!cards} onClick={() => { setChosen(null); p.change({ view: 'list' }) }}><ListOrdered size={18} aria-hidden />List</button>
    </div>)
  return (
    <Page title="Priorities" fill className={cards ? 'cards-view' : ''} tone={cards && category ? categoryTone(category) : undefined} intro="The system recommends a priority and shows how it was reached. You decide whether to use it."
      action={cards && !wide ? undefined : scoreNew || (cards ? undefined : <Link className="btn" to="/scenarios">Plan a budget</Link>)}>
      <ListBar lead={view} search={cards ? undefined : { label: 'Search title or reference', value: p.q, onChange: p.setQ }} onClear={() => p.change({ neighbourhood_id: '', category_id: '' })}
        filters={[
          { label: 'Neighbourhood', all: 'All neighbourhoods', value: p.get('neighbourhood_id'), onChange: p.set('neighbourhood_id'), options: places(reference.data?.neighbourhoods) },
          { label: 'Category', all: 'All categories', value: p.get('category_id'), onChange: p.set('category_id'), options: places(reference.data?.categories) }]}
        sort={{ value: sort, onChange: p.set('sort'), options: PRIORITY_SORTS }} />
      {news}
      {hasJobs && (wide || !cards) && <div className="messages stack">{jobs}</div>}
      {small}
      <Load from={list}>
        {(d) => d.items.length === 0 ? (
          filtered ? <div className="panel"><Empty title="No results for these filters" action={<Button kind="secondary" onClick={() => { p.clear(); if (!cards) p.change({ view: 'list' }) }}>Clear filters</Button>}>Try a shorter search or fewer filters.</Empty></div>
          : <div className="panel"><Empty title="No scored requests" action={<Link className="btn secondary" to="/queue?status=submitted">Open the queue</Link>}>{waiting.length ? 'Score the validated requests to see them ranked here.' : 'Review and validate requests first. They can then be scored.'}</Empty></div>
        ) : cards ? (
          <Deck items={d.items} plan={plan} onExplain={setChosen} onShow={show} more={d.page * d.size < d.total ? () => p.change({ page: String(d.page + 1) }) : undefined} />
        ) : (
          <div className="panes">
            <section className={wide ? 'list' : 'panel panel-flush'} aria-label="Ranked requests">
              <div className="list-scroll" data-scroll>
                <DataTable label="Ranked requests" rows={d.items} rowKey={(i) => i.id} columns={columns} selected={(i) => i.id === selected?.id} sort={{ value: sort, onChange: p.set('sort') }}
                  phone={(i) => ({
                    onClick: () => setChosen(i.id), lead: <span className="rank">{number(i.rank)}</span>, title: i.title, sub: `${i.reference}, ${i.neighbourhood?.name}`,
                    end: <><Score value={i.priority} /><span className="caption">{flags(i)}</span></>, children: <span className="caption num">{money(i.cost_sen!)}</span>,
                  })} />
              </div>
              <Pager {...d} noun="scored request" onPage={(n) => p.change({ page: String(n) })} />
            </section>
            {wide && <div className="inspector" tabIndex={0} role="group" aria-label="Selected request">{explanation}</div>}
          </div>
        )}
      </Load>
      <Dialog open={!pane && Boolean(picked)} title={picked?.title ?? ''} onClose={() => setChosen(null)} closable>{!pane && explanation}</Dialog>
      <Dialog open={todo} title="Scores" onClose={() => setTodo(false)} closable><div className="stack">{waiting.length > 0 && <p>{plural(waiting.length, 'validated request')} {waiting.length === 1 ? 'has' : 'have'} no score yet. {byAi && list.data?.ai_model && 'Each one is a question on your OpenRouter credit.'}</p>}{scoreNew}{jobs}</div></Dialog>
    </Page>
  )
}

function Explanation({ item, heading, byAi, aiModel, asking, ask, done }: { item: Priority; heading: boolean; byAi: boolean; aiModel: string | null; asking: boolean; ask: (ids: number[]) => void; done: (text: string) => void }) {
  const a = item.assessment, o = item.override, ai = item.ai_opinion
  const [action, setAction] = useState<Override['action'] | null>(null)
  const [value, setValue] = useState('')
  const [reason, setReason] = useState('')
  const [history, setHistory] = useState(false)
  const { busy, error, run, setError } = useAction()
  const save = () => run(async () => {
    await api(`/assessments/${a.id}/override`, 'POST', { action, reason, value: action === 'adjust' && /^\d{1,3}(\.\d{1,2})?$/.test(value.trim()) ? value.trim() : null })
    done({ retain: `You kept the priority of ${item.reference}.`, adjust: `You adjusted the priority of ${item.reference}. The original score is kept.`, reject: `${item.reference} is back to Validated. It stays out of scenarios until it is scored again.` }[action!])
  })
  return (
    <section className="stack" aria-label="Explanation">
      <div>{heading && <h2>{item.title}</h2>}<p className="caption">{item.reference}, {item.category?.name}. <Link to={`/requests/${item.id}`}>Open request</Link></p></div>
      <div className="suggest">
        <p className="head"><Spark />The system recommends</p>
        <p className="figure">{score(a.score)}</p>
        <p className="prose">{a.explanation}</p>
        <p>{a.method === 'ai' ? 'Set by the AI model' : 'Set by the formula'}: {a.version}, {dateTime(a.at)}</p>
      </div>
      {a.fallback && <Notice title="The formula was used instead of the AI model">{a.fallback}</Notice>}
      {a.method === 'ai' && <p className="caption">An AI model can be wrong, and can give a slightly different score if asked again. This score is saved and does not change by itself.</p>}
      {a.method === 'ai' && <p>For comparison, the formula ({a.formula_version}) gives <span className="strong num">{score(a.formula_score)}</span>:</p>}
      <ScoreBar factors={a.factors} />
      {a.method === 'formula' && ai && (
        <div className="stack stack-2">
          <p><span className="tag">AI opinion</span> {ai.model} suggests <span className="strong num">{ai.score}</span>.</p>
          <p className="prose">{ai.reason}</p>
          <p className="caption">{dateTime(ai.at)}. For comparison only: it is not part of the score, and it can be wrong.</p>
        </div>
      )}
      {aiModel && !byAi && a.method === 'formula' && <div><Button kind="quiet" busy={asking} onClick={() => ask([a.id])}>{asking ? 'Waiting for the AI model' : ai ? 'Ask the AI model again' : 'Ask the AI model'}</Button></div>}
      {o && <div className="decided"><p className="strong">{ACTION[o.action]}{o.action === 'adjust' && `: ${score(o.original_value)} to ${score(o.new_value!)}`}</p><p className="prose">{o.reason}</p><p className="caption">{o.officer}, {dateTime(o.at)}</p></div>}
      {action === null ? (
        <div className="row"><Button kind="secondary" onClick={() => setAction('retain')}>Record your decision</Button><Button kind="quiet" aria-expanded={history} onClick={() => setHistory(!history)}>{history ? 'Hide earlier scores' : 'Earlier scores'}</Button></div>
      ) : (
        <div className="stack">
          <Choices legend="Your decision" value={action} onChange={(x) => { setAction(x); setError(null) }} options={[
            { value: 'retain', label: 'Keep it', about: 'Use the recommended priority and record that you agree.' },
            { value: 'adjust', label: 'Adjust it', about: 'Use your own priority. The original is kept.' },
            { value: 'reject', label: 'Reject it', about: 'Return the request to Validated until it is scored again.' }]} />
          {action === 'adjust' && <TextField label="Your priority" hint="From 0 to 100" inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value)} error={error?.fields.value} />}
          <TextArea label="Reason" maxLength={2000} value={reason} onChange={(e) => setReason(e.target.value)} error={error?.fields.reason} />
          {error && !Object.keys(error.fields).length && <ErrorNotice error={error} />}
          <div className="row"><Button busy={busy} onClick={save}>Save decision</Button><Button kind="secondary" onClick={() => { setAction(null); setError(null) }}>Cancel</Button></div>
        </div>
      )}
      {history && <History id={item.id} />}
    </section>
  )
}

function History({ id }: { id: number }) {
  const rows = useLoad<(Assessment & { overrides: Override[] })[]>(`/requests/${id}/priority-history`)
  return (
    <Load from={rows}>{(d) => (
      <ul className="divide">{d.map((a) => (
        <li key={a.id} style={{ padding: 'var(--space-3) 0' }}>
          <p className="row between"><span>{a.version}</span><Score value={a.score} /></p><p className="caption">{dateTime(a.at)}{a.method === 'ai' && `. ${a.explanation}`}</p>
          {a.overrides.map((o) => <p key={o.id} className="caption">{ACTION[o.action]}{o.new_value !== null && o.action === 'adjust' ? ` to ${score(o.new_value)}` : ''}, {o.officer}: {o.reason}</p>)}
        </li>))}</ul>)}
    </Load>
  )
}
