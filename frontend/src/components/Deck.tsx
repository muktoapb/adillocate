import { Layers, Undo2 } from 'lucide-react'
import { type KeyboardEvent, type PointerEvent, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import type { Priority } from '../api/types'
import { money, number, plural, score } from '../format'
import { useWide } from '../navigation'
import type { usePlan } from '../plan'
import { calm, categoryTone } from '../tone'
import { Scene } from './Scene'
import { Button, factorInput, Spark } from './ui'

const FAR = 110

/** One scored request at a time. Right adds it to the plan, left leaves it for later. Neither approves anything. */
export function Deck({ items, plan, onExplain, onShow, more }: { items: Priority[]; plan: ReturnType<typeof usePlan>; onExplain: (id: number) => void; onShow: (category?: string) => void; more?: () => void }) {
  const gone = new Set([...plan.later, ...plan.picked.map((p) => p.id)])
  const deck = items.filter((i) => !gone.has(i.id))
  const item = deck[0] as Priority | undefined
  const card = useRef<HTMLElement>(null)
  const from = useRef<{ x: number; y: number; on: boolean } | null>(null)
  const leaving = useRef(false)
  const timer = useRef(0)
  const wide = useWide()
  const [said, setSaid] = useState('')
  const category = item?.category?.name
  useEffect(() => { onShow(category) }, [category, onShow])
  useEffect(() => () => clearTimeout(timer.current), [])

  const draw = (x: number, smooth: boolean) => {
    const c = card.current
    if (!c) return
    c.style.transition = smooth ? '' : 'none'
    c.style.transform = x ? `translateX(${x}px) rotate(${x / 26}deg)` : ''
    c.style.setProperty('--yes', String(Math.min(1, Math.max(0, x / FAR))))
    c.style.setProperty('--no', String(Math.min(1, Math.max(0, -x / FAR))))
  }
  const go = (add: boolean) => {
    if (!item || leaving.current) return
    const finish = () => {
      leaving.current = false
      if (add) plan.add({ id: item.id, cost_sen: item.cost_sen! }); else plan.skip(item.id)
      setSaid(`${item.reference} ${add ? 'added to your plan' : 'left for later'}. ${deck[1] ? `Next: ${deck[1].title}` : 'That was the last one.'}`)
    }
    if (calm()) { finish(); return }
    leaving.current = true
    draw(add ? window.innerWidth : -window.innerWidth, true)
    timer.current = window.setTimeout(finish, 280)
  }
  const down = (e: PointerEvent) => { if (!leaving.current && e.button === 0 && !(e.target as Element).closest('a, button')) from.current = { x: e.clientX, y: e.clientY, on: false } }
  const move = (e: PointerEvent<HTMLElement>) => {
    const f = from.current
    if (!f) return
    const x = e.clientX - f.x
    if (!f.on) {
      if (Math.abs(x) < 8) return
      f.on = true
      e.currentTarget.setPointerCapture(e.pointerId)
    }
    draw(x, false)
  }
  const up = (e: PointerEvent, stopped = false) => {
    const f = from.current
    from.current = null
    if (!f?.on) return
    const x = e.clientX - f.x
    if (!stopped && Math.abs(x) > FAR) go(x > 0); else draw(0, true)
  }
  const keys = (e: KeyboardEvent) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
    e.preventDefault()
    go(e.key === 'ArrowRight')
  }
  const summary = wide && plan.picked.length > 0 && (
    <Link className="plan-link" to="/scenarios" state={{ only: plan.picked.map((p) => p.id) }}><Layers size={18} aria-hidden /><span><strong>{plural(plan.picked.length, 'request')}</strong> in your plan, {money(plan.total)}</span><span className="plan-go">Plan a budget</span></Link>)

  if (!item)
    return (
      <section className="deck-done" aria-label="Cards">
        <p className="sr" role="status">{said}</p>
        <h2>{plan.picked.length ? 'Your plan is ready' : 'You have seen them all'}</h2>
        <p>{plan.picked.length ? `You picked ${plural(plan.picked.length, 'request')} for ${money(plan.total)}. Nothing is approved until you compare and confirm a budget.` : 'You left every request for later. Start again to pick some for a budget.'}</p>
        <div className="row">
          {plan.picked.length > 0 && <Link className="btn big" to="/scenarios" state={{ only: plan.picked.map((p) => p.id) }}>Plan a budget</Link>}
          {more && <Button kind="secondary" className="big" onClick={more}>Show more requests</Button>}
          {plan.later.length > 0 && <Button kind="secondary" className="big" onClick={plan.again}>Go through the rest again</Button>}
          {plan.steps.length > 0 && <Button kind="secondary" className="big" icon={Undo2} onClick={plan.undo}>Undo</Button>}
        </div>
      </section>
    )
  const a = item.assessment, adjusted = item.override?.action === 'adjust'
  const [whole, part] = score(item.priority).split('.')
  const figure = <><span aria-hidden>{whole}<small>.{part}</small></span><span className="sr">{score(item.priority)} of 100</span></>
  const source = <><Spark size={20} />{adjusted ? 'Your adjusted priority' : 'The system recommends'}</>
  return (
    <section className="deck" aria-label="Cards" onKeyDown={keys}>
      <p className="sr" role="status">{said}</p>
      <div className="deck-score">
        <div><p className="deck-source">{source}</p><p className="deck-number">{figure}</p><p className="deck-why">{a.explanation}</p></div>
        <div><p className="deck-place">Number {number(item.rank)}</p><p>{number(deck.length)} still to look at</p></div>
      </div>
      <div className="pile">
        <div className="card back two" aria-hidden /><div className="card back one" aria-hidden />
        <article className="card" key={item.id} ref={card} aria-label={item.title} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={(e) => up(e, true)}>
          <div className="row between card-top"><span className="card-tag" style={{ background: categoryTone(category) }}>{category}</span><Link to={`/requests/${item.id}`} draggable={false}>{item.reference}<span className="sr">, open request</span></Link></div>
          <div className="card-score"><p className="deck-number">{figure}</p><p className="deck-why">{source}</p></div>
          <h2 className={item.title.length > 60 ? 'long' : ''}>{item.title}</h2>
          <p className="card-text">{item.description}</p>
          <Scene category={category} />
          <dl className="card-facts">
            <div><dt>Cost</dt><dd>{money(item.cost_sen!)}</dd></div><div><dt>People affected</dt><dd>{number(item.people!)}</dd></div>
            <div><dt>Neighbourhood</dt><dd>{item.neighbourhood?.name}</dd></div>
          </dl>
          <button type="button" className="card-more" onClick={() => onExplain(item.id)}>{item.override ? 'See the score and your decision' : 'Check the score or change it'}{item.out_of_date && <span className="tag">Out of date</span>}</button>
          <span className="stamp yes" aria-hidden>Add</span><span className="stamp no" aria-hidden>Later</span>
        </article>
      </div>
      <div className="deck-why-blocks">
        <h2>{a.method === 'ai' ? `The formula gives ${score(a.formula_score)}` : `Why ${score(a.score)}?`}</h2>
        <ul>{a.factors.map((f) => <li key={f.key} style={{ flexGrow: Math.max(1, Number(f.points)) }}><span><strong>{f.name}</strong><span className="caption">{factorInput(f)}, weight {f.weight}%</span></span><span className="deck-points">{f.points}<span className="sr"> points</span></span></li>)}</ul>
      </div>
      <div className="deck-foot">
        <div className="deck-buttons">
          <Button kind="secondary" className="big" onClick={() => go(false)}>Later</Button>
          <Button kind="secondary" className="big undo" disabled={!plan.steps.length} onClick={plan.undo} aria-label="Undo" title="Undo"><Undo2 size={22} aria-hidden /></Button>
          <Button className="big" onClick={() => go(true)}>Add to plan</Button>
        </div>
        {summary}
      </div>
    </section>
  )
}
