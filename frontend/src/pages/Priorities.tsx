import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { api } from '../api/client'
import { useAction, useLoad } from '../api/hooks'
import { scoreRequests } from '../api/scoring'
import type { Assessment, Override, Priority, PriorityList } from '../api/types'
import { Page } from '../components/Page'
import { Button, Choices, Empty, ErrorNotice, Load, Notice, Pager, Score, ScoreBar, Spark, TextArea, TextField } from '../components/ui'
import { amount, dateTime, number, plural, score } from '../format'

const ACTION = { retain: 'Kept the recommendation', adjust: 'Adjusted the priority', reject: 'Rejected the recommendation' }

export default function Priorities() {
  const [params, setParams] = useSearchParams()
  const page = Number(params.get('page')) || 1
  const list = useLoad<PriorityList>(`/priorities?page=${page}&size=15`)
  const [chosen, setChosen] = useState<number | null>(null)
  const [message, setMessage] = useState('')
  const { busy, error, run } = useAction()
  const ai = useAction()
  const items = list.data?.items ?? []
  const selected = items.find((i) => i.id === chosen) ?? items[0]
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
  const select = (id: number) => { setChosen(id); if (window.innerWidth < 1100) requestAnimationFrame(() => document.getElementById('explanation')?.scrollIntoView()) }
  return (
    <Page title="Priorities" intro="The system recommends a priority and shows how it was reached. You decide whether to use it."
      action={waiting.length ? <Button busy={busy} onClick={() => scoreAll(waiting)}>Score {plural(waiting.length, 'validated request')}</Button> : <Link className="btn" to="/scenarios">Plan a budget</Link>}>
      {progress && <Notice title={`Scored ${number(progress.done)} of ${plural(progress.of, 'request')}`}>Keep this page open until it finishes. Finished scores are already saved.</Notice>}
      <ErrorNotice error={error} />
      <ErrorNotice error={ai.error} />
      {message && <Notice kind="success">{message}</Notice>}
      {!progress && old.length > 0 && <Notice title={`${plural(old.length, 'score')} ${old.length === 1 ? 'is' : 'are'} out of date`} action={<div><Button kind="secondary" busy={busy} onClick={() => scoreAll(old)}>{byAi && list.data?.ai_model ? `Score ${plural(old.length, 'request')} with the AI model` : `Score ${old.length === 1 ? 'it' : 'them'} again`}</Button></div>}>
        The scoring method, its version or a need index has changed since. {byAi && list.data?.ai_model && 'Each request is one question on your OpenRouter credit. '}Scoring again also removes any adjustment made to {old.length === 1 ? 'it' : 'them'}.</Notice>}
      {unasked.length > 1 && <div className="row"><Button kind="secondary" busy={ai.busy} onClick={() => ask(unasked)}>{ai.busy ? 'Waiting for the AI model' : `Ask the AI model about ${plural(unasked.length, 'request')} on this page`}</Button></div>}
      <Load from={list}>
        {(d) => d.items.length === 0 ? (
          <div className="panel"><Empty title="No scored requests" action={<Link className="btn secondary" to="/queue?status=submitted">Open the queue</Link>}>{waiting.length ? 'Score the validated requests to see them ranked here.' : 'Review and validate requests first. They can then be scored.'}</Empty></div>
        ) : (
          <div className="split">
            <section className="panel panel-flush" aria-label="Ranked requests">
              <div className="scroll"><table className="cards">
                <thead><tr><th className="right">Rank</th><th>Request</th><th className="right">Cost (RM)</th><th className="right">Priority</th></tr></thead>
                <tbody>{d.items.map((i) => (
                  <tr key={i.id} className={i.id === selected?.id ? 'selected' : ''} aria-selected={i.id === selected?.id}>
                    <td className="right" data-label="Rank">{number(i.rank)}</td>
                    <td><div><button type="button" className="link title-link" aria-pressed={i.id === selected?.id} onClick={() => select(i.id)}>{i.title}</button><p className="caption">{i.reference}, {i.neighbourhood?.name}{i.out_of_date && ', out of date'}{i.ai_opinion && `, AI ${i.ai_opinion.score}`}</p></div></td>
                    <td className="right" data-label="Cost (RM)">{amount(i.cost_sen!)}</td>
                    <td className="right" data-label="Priority"><div><Score value={i.priority} />{i.override?.action === 'adjust' && <p className="caption">adjusted</p>}</div></td>
                  </tr>))}</tbody>
              </table></div>
              <Pager {...d} noun="scored request" onPage={(p) => { setChosen(null); setParams({ page: String(p) }) }} />
            </section>
            {selected && <Explanation key={`${selected.id}-${selected.version}`} item={selected} aiModel={d.ai_model} byAi={byAi} asking={ai.busy} ask={ask} done={(text) => { setMessage(text); list.reload() }} />}
          </div>
        )}
      </Load>
    </Page>
  )
}

function Explanation({ item, byAi, aiModel, asking, ask, done }: { item: Priority; byAi: boolean; aiModel: string | null; asking: boolean; ask: (ids: number[]) => void; done: (text: string) => void }) {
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
    <section className="panel stack sticky" id="explanation" aria-label="Explanation">
      <div><h2>{item.title}</h2><p className="caption">{item.reference}, {item.category?.name}. <Link to={`/requests/${item.id}`}>Open request</Link></p></div>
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
