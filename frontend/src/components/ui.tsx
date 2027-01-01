import {
  Check, ChevronLeft, ChevronRight, CircleAlert, CircleCheck, CirclePause, CircleX, Clock, Eye, Info, MessageCircleQuestionMark, PencilLine,
  Send, Sparkle, X, type LucideIcon,
} from 'lucide-react'
import {
  type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes,
  type TextareaHTMLAttributes, type TouchEvent, useEffect, useId, useRef,
} from 'react'
import mark from '../assets/logo/adillocate-mark.png'
import type { ApiError } from '../api/client'
import type { Loaded } from '../api/hooks'
import type { Factor, StatusName } from '../api/types'
import { number, percent, plural, score } from '../format'

const STATUS: Record<StatusName, [string, string, string, LucideIcon]> = {
  draft: ['Draft', 'ink-muted', 'neutral-tint', PencilLine],
  submitted: ['Submitted', 'blue-action', 'blue-tint', Send],
  in_review: ['In review', 'blue-action', 'blue-tint', Eye],
  clarification: ['Clarification requested', 'plum', 'plum-tint', MessageCircleQuestionMark],
  validated: ['Validated', 'teal', 'teal-tint', Check],
  decision_pending: ['Decision pending', 'amber-ink', 'amber-tint', Clock],
  approved: ['Approved', 'success', 'success-tint', CircleCheck],
  deferred: ['Deferred', 'ink-muted', 'neutral-tint', CirclePause],
  rejected: ['Rejected', 'danger', 'danger-tint', CircleX],
}
export const STATUSES = Object.keys(STATUS) as StatusName[]
export const statusText = (s: StatusName) => STATUS[s][0]

export function Status({ value }: { value: StatusName }) {
  const [text, color, background, Icon] = STATUS[value]
  return (
    <span className="status" style={{ color: `var(--${color})`, background: `var(--${background})` }}>
      <Icon size={16} aria-hidden />{text}
    </span>
  )
}

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & { kind?: 'secondary' | 'danger' | 'quiet'; busy?: boolean; icon?: LucideIcon }
export function Button({ kind, busy, icon: Icon, children, className = '', onClick, ...rest }: ButtonProps) {
  return (
    <button type="button" {...rest} className={`btn ${kind ?? ''} ${className}`} aria-disabled={busy || undefined}
      onClick={(e) => (busy ? e.preventDefault() : onClick?.(e))}>
      {Icon && <Icon size={18} aria-hidden />}{children}
    </button>
  )
}

export function Notice({ kind = 'info', children, title, action }: {
  kind?: 'info' | 'success' | 'error'; title?: string; children?: ReactNode; action?: ReactNode
}) {
  const Icon = { info: Info, success: CircleCheck, error: CircleAlert }[kind]
  return (
    <div className={`notice ${kind}`} role={kind === 'error' ? 'alert' : 'status'}>
      <Icon size={18} aria-hidden />
      <div className="stack stack-2">
        {title && <p className="strong">{title}</p>}
        {children && <div>{children}</div>}
        {action}
      </div>
    </div>
  )
}

export function ErrorNotice({ error, action }: { error: ApiError | null; action?: ReactNode }) {
  if (!error) return null
  return (
    <Notice kind="error" action={action}>
      <p>{error.message}</p>
      {error.reference && error.status >= 500 && <p className="caption">Support reference: {error.reference}</p>}
    </Notice>
  )
}

interface FieldProps { label: string; hint?: ReactNode; error?: string; children: (props: { id: string; 'aria-invalid'?: boolean; 'aria-describedby'?: string }) => ReactNode }
export function Field({ label, hint, error, children }: FieldProps) {
  const id = useId()
  const described = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(' ')
  return (
    <div className="field">
      <label className="label" htmlFor={id}>{label}</label>
      {hint && <div className="hint" id={`${id}-hint`}>{hint}</div>}
      {children({ id, 'aria-invalid': error ? true : undefined, 'aria-describedby': described || undefined })}
      <FieldError id={`${id}-error`} error={error} />
    </div>
  )
}
export function FieldError({ id, error }: { id?: string; error?: string }) {
  return error ? <p className="error-text" id={id}><CircleAlert size={16} aria-hidden />{error}</p> : null
}

type Common = { label: string; hint?: ReactNode; error?: string }
export function TextField({ label, hint, error, ...rest }: Common & InputHTMLAttributes<HTMLInputElement>) {
  return <Field {...{ label, hint, error }}>{(p) => <input className="input" {...rest} {...p} />}</Field>
}
export function MoneyField({ label, hint, error, ...rest }: Common & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <Field {...{ label, hint, error }}>
      {(p) => <div className="money"><span aria-hidden>RM</span><input className="input" inputMode="decimal" autoComplete="off" {...rest} {...p} /></div>}
    </Field>
  )
}
export function TextArea({ label, hint, error, ...rest }: Common & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <Field {...{ label, hint, error }}>{(p) => <textarea className="input" {...rest} {...p} />}</Field>
}
export function Select({ label, hint, error, children, ...rest }: Common & SelectHTMLAttributes<HTMLSelectElement>) {
  return <Field {...{ label, hint, error }}>{(p) => <select className="input" {...rest} {...p}>{children}</select>}</Field>
}

export function Choices<T extends string | number>({ legend, hint, error, options, value, onChange }: {
  legend: string; hint?: ReactNode; error?: string; options: { value: T; label: string; about?: string }[]
  value: T | null; onChange: (v: T) => void
}) {
  const id = useId()
  return (
    <fieldset className="field" aria-describedby={[hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(' ') || undefined}>
      <legend className="label">{legend}</legend>
      {hint && <div className="hint" id={`${id}-hint`}>{hint}</div>}
      <div className="choices">
        {options.map((o) => (
          <label className="choice" key={o.value}>
            <input type="radio" name={id} checked={value === o.value} onChange={() => onChange(o.value)} />
            <span><span className="strong">{o.label}</span>{o.about && <span className="caption" style={{ display: 'block' }}>{o.about}</span>}</span>
          </label>
        ))}
      </div>
      <FieldError id={`${id}-error`} error={error} />
    </fieldset>
  )
}

export function Empty({ title, children, action, people }: { title: string; children: ReactNode; action?: ReactNode; people?: boolean }) {
  return (
    <div className="empty">
      {people && <img src={mark} alt="" width={96} height={78} />}
      <h2>{title}</h2><p className="muted">{children}</p>{action}
    </div>
  )
}

/** Shows the loading, error and no-permission states, and the content once it has arrived. */
export function Load<T>({ from, children }: { from: Loaded<T>; children: (data: T) => ReactNode }) {
  if (from.data !== null) return <div className="loaded" aria-busy={from.loading}>{from.error && <ErrorNotice error={from.error} />}{children(from.data)}</div>
  if (from.error) {
    if (from.error.status === 403)
      return <div className="panel"><Empty title="You do not have access to this page">Your account cannot open it. Ask an administrator if you think it should.</Empty></div>
    if (from.error.status === 404)
      return <div className="panel"><Empty title="We could not find this">It may have been removed, or it belongs to someone else.</Empty></div>
    return <ErrorNotice error={from.error} action={<div><Button kind="secondary" onClick={from.reload}>Try again</Button></div>} />
  }
  return (
    <div className="panel panel-flush skeleton" role="status">
      <span className="sr">Loading</span>{[72, 58, 80, 64, 50].map((w) => <div key={w}><b /><span><i style={{ width: `${w}%` }} /><i style={{ width: `${w / 2}%` }} /></span></div>)}
    </div>
  )
}

export function Pager({ page, size, total, onPage, noun = 'result' }: { page: number; size: number; total: number; onPage: (p: number) => void; noun?: string }) {
  const last = Math.max(1, Math.ceil(total / size))
  return (
    <nav className="pager" aria-label="Pages">
      <span className="caption num">{plural(total, noun)}{last > 1 && `, page ${number(page)} of ${number(last)}`}</span>
      {last > 1 && (
        <div className="row">
          <Button kind="secondary" icon={ChevronLeft} disabled={page === 1} onClick={() => onPage(page - 1)}>Previous<span className="sr"> page</span></Button>
          <Button kind="secondary" disabled={page >= last} onClick={() => onPage(page + 1)}>Next<span className="sr"> page</span><ChevronRight size={18} aria-hidden /></Button>
        </div>
      )}
    </nav>
  )
}

/** A dialog in the middle of a desktop window. On phones it is a sheet that slides up and can be pulled down to close. */
export function Dialog({ open, title, onClose, children, closable }: {
  open: boolean; title: string; onClose: () => void; children: ReactNode; closable?: boolean
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const from = useRef<number | null>(null)
  const id = useId()
  useEffect(() => {
    const box = ref.current!
    if (open && !box.open) { box.style.transform = ''; box.showModal() }
    if (!open && box.open) box.close()
  }, [open])
  const pull = (e: TouchEvent) => Math.max(0, e.changedTouches[0].clientY - (from.current ?? 0))
  const sheet = () => window.matchMedia('(max-width: 899px)').matches
  const drag = {
    onTouchStart: (e: TouchEvent) => { from.current = sheet() ? e.touches[0].clientY : null },
    onTouchMove: (e: TouchEvent) => { if (from.current !== null) { ref.current!.style.transition = 'none'; ref.current!.style.transform = `translateY(${pull(e)}px)` } },
    onTouchEnd: (e: TouchEvent) => {
      if (from.current === null) return
      const far = pull(e) > 90
      from.current = null
      ref.current!.style.transition = ''
      if (far) onClose(); else ref.current!.style.transform = ''
    },
  }
  return (
    <dialog ref={ref} aria-labelledby={id} onCancel={(e) => { if (e.target === ref.current) { e.preventDefault(); onClose() } }}
      onClick={(e) => { if (closable && e.target === ref.current) onClose() }}>
      {open && (
        <div className="sheet">
          <div className="sheet-head" {...drag}><h2 id={id}>{title}</h2>{closable && <button type="button" className="icon-btn" onClick={onClose} aria-label="Close"><X size={20} aria-hidden /></button>}</div>
          <div className="sheet-body stack">{children}</div>
        </div>
      )}
    </dialog>
  )
}

export function Spark({ size = 18 }: { size?: number }) {
  return <Sparkle size={size} fill="currentColor" aria-hidden />
}

const FACTOR_COLOUR: Record<string, string> = { urgency: 'chart-1', impact: 'chart-2', need: 'chart-3', feasibility: 'chart-4' }
export const factorInput = (f: Factor) =>
  ({ urgency: `level ${f.input} of 5`, impact: plural(f.input, 'person', 'people'), need: `index ${f.input}`, feasibility: `rated ${f.input} of 5` })[f.key]

export function ScoreBar({ factors }: { factors: Factor[] }) {
  return (
    <div className="stack stack-2">
      <div className="bar" aria-hidden>
        {factors.filter((f) => Number(f.points) > 0).map((f) => (
          <i key={f.key} style={{ width: `${f.points}%`, background: `var(--${FACTOR_COLOUR[f.key]})` }} />
        ))}
      </div>
      <ul className="stack stack-2">
        {factors.map((f) => (
          <li className="factor" key={f.key}>
            <b style={{ background: `var(--${FACTOR_COLOUR[f.key]})` }} aria-hidden />
            <span>{f.name} <span className="caption">{factorInput(f)}, weight {f.weight}%</span></span>
            <span className="num strong">{f.points}<span className="sr"> points</span></span>
          </li>
        ))}
      </ul>
    </div>
  )
}

export function Meter({ label, pct, text }: { label: ReactNode; pct: number; text?: string }) {
  return (
    <div className="meter">
      <div className="row between"><span>{label}</span><span className="num strong">{text ?? percent(pct)}</span></div>
      <div className="bar" aria-hidden><i style={{ width: `${Math.min(100, pct)}%`, background: 'var(--blue-action)' }} /></div>
    </div>
  )
}

export const Score = ({ value }: { value: number }) => <span className="num strong">{score(value)}</span>

/** Urgency from 1 to 5 as five small bars. The number is always beside them. */
export function Level({ value }: { value: number | null }) {
  if (!value) return <span className="muted">None</span>
  return <span className="level"><span aria-hidden>{[1, 2, 3, 4, 5].map((n) => <i key={n} className={n <= value ? 'on' : ''} />)}</span><b className="num">{value}</b></span>
}

const STAGES = ['Sent', 'In review', 'Checked', 'Decision'] as const
const STAGE: Record<StatusName, number> = { draft: 0, submitted: 1, in_review: 1, clarification: 1, validated: 2, decision_pending: 3, approved: 4, deferred: 4, rejected: 4 }
/** How far a request has come, from being sent to a decision. */
export function Progress({ status }: { status: StatusName }) {
  const at = STAGE[status]
  return (
    <ol className="progress" aria-label="Progress">
      {STAGES.map((s, n) => <li key={s} className={n < at ? 'done' : ''} aria-current={n === at ? 'step' : undefined}><b aria-hidden>{n < at && <Check size={14} strokeWidth={3} />}</b><span>{s}</span></li>)}
    </ol>
  )
}
