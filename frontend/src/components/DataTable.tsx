import { ArrowDown, ArrowUp, ChevronRight, ChevronsUpDown } from 'lucide-react'
import { type KeyboardEvent, type MouseEvent, type ReactNode, useState } from 'react'
import { Link } from 'react-router'
import { useWide } from '../navigation'
import { SortSelect } from './ListBar'

export interface Column<T> {
  head: string; cell: (row: T) => ReactNode; right?: boolean; className?: string; hideHead?: boolean
  /** The value to sort by, for lists that are already complete. */
  by?: (row: T) => string | number
  /** The server's names for each direction, for lists that come in pages. */
  sorts?: { up?: string; down?: string }
}
export interface CellProps {
  lead?: ReactNode; title: ReactNode; sub?: ReactNode; end?: ReactNode; children?: ReactNode
  to?: string; onClick?: () => void; label?: string
}

/** One row of a list on a phone. The whole row is the target. */
export function Cell({ lead, title, sub, end, children, to, onClick, label }: CellProps) {
  const inside = (
    <>
      {lead}
      <span className="cell-main"><span className="cell-title">{title}</span>{sub && <span className="caption">{sub}</span>}{children}</span>
      {end && <span className="cell-end">{end}</span>}
      {(to || onClick) && <ChevronRight className="chevron" size={18} aria-hidden />}
    </>
  )
  if (to) return <Link className="cell" to={to}>{inside}</Link>
  if (onClick) return <button type="button" className="cell" onClick={onClick} aria-label={label}>{inside}</button>
  return <div className="cell">{inside}</div>
}

interface Props<T> {
  label: string; rows: T[]; rowKey: (row: T) => string | number; columns: Column<T>[]
  /** How the row looks on a phone. */
  phone: (row: T) => CellProps
  /** Sorting done by the server. Leave out to sort the rows here with each column's `by`. */
  sort?: { value: string; onChange: (value: string) => void }
  selected?: (row: T) => boolean
}

/** A sortable table on wide screens and a native-style list on phones. */
export function DataTable<T>({ label, rows, rowKey, columns, phone, sort, selected }: Props<T>) {
  const wide = useWide()
  const [local, setLocal] = useState('')
  const value = sort?.value ?? local
  const change = sort?.onChange ?? setLocal
  const names = (c: Column<T>) => c.sorts ?? (c.by && !sort ? { up: `${c.head}:up`, down: `${c.head}:down` } : null)
  let shown = rows
  const [head, way] = local.split(':')
  const by = !sort && columns.find((c) => c.head === head)?.by
  if (by) {
    const compare = (a: T, b: T) => { const x = by(a), y = by(b); return typeof x === 'string' ? x.localeCompare(String(y), 'en-GB', { numeric: true }) : x - Number(y) }
    shown = [...rows].sort((a, b) => (way === 'up' ? compare(a, b) : compare(b, a)))
  }

  if (!wide) {
    const options = sort ? [] : columns.filter((c) => c.by).flatMap((c): [string, string][] =>
      c.right ? [[`${c.head}:down`, `${c.head}, highest first`], [`${c.head}:up`, `${c.head}, lowest first`]] : [[`${c.head}:up`, `${c.head}, A to Z`], [`${c.head}:down`, `${c.head}, Z to A`]])
    return (
      <>
        {options.length > 0 && rows.length > 3 && <div className="list-sort"><SortSelect label={`Sort ${label.toLowerCase()}`} value={local} onChange={setLocal} options={[['', 'Usual order'], ...options]} /></div>}
        <ul className="cells" aria-label={label}>{shown.map((r) => <li key={rowKey(r)} className={selected?.(r) ? 'selected' : ''}><Cell {...phone(r)} /></li>)}</ul>
      </>
    )
  }

  // Pointers can use the whole row and keyboards the arrow keys. Both act on the row's own link or button.
  const target = (row: Element | null | undefined) => row?.querySelector<HTMLElement>('.title-link')
  const click = (e: MouseEvent<HTMLTableRowElement>) => {
    if ((e.target as Element).closest('a, button, input, label') || window.getSelection()?.toString()) return
    target(e.currentTarget)?.click()
  }
  const arrows = (e: KeyboardEvent<HTMLTableSectionElement>) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return
    const row = (e.target as Element).closest('tr')
    const next = target(e.key === 'ArrowDown' ? row?.nextElementSibling : row?.previousElementSibling)
    if (!next) return
    e.preventDefault()
    next.focus()
    if (next.tagName === 'BUTTON') next.click()
  }
  const opens = shown.length > 0 && columns.some((c) => c.className?.includes('opens'))
  return (
    <table className={opens ? 'opens-rows' : ''} aria-label={label}>
      <thead><tr>{columns.map((c) => {
        const n = names(c)
        const now = n && value && (value === n.up ? 'ascending' : value === n.down ? 'descending' : undefined)
        const first = c.right ? n?.down ?? n?.up : n?.up ?? n?.down
        const other = first === n?.up ? n?.down : n?.up
        const Arrow = now === 'ascending' ? ArrowUp : now === 'descending' ? ArrowDown : ChevronsUpDown
        return (
          <th key={c.head} className={`${c.right ? 'right' : ''} ${c.className?.includes('roomy') ? 'roomy' : ''}`} aria-sort={now || undefined}>
            {n ? <button type="button" className={`sorter ${now ? 'on' : ''}`} onClick={() => change(value === first && other ? other : first!)}>{c.head}<Arrow size={14} aria-hidden /></button>
              : c.hideHead ? <span className="sr">{c.head}</span> : c.head}
          </th>
        )
      })}</tr></thead>
      <tbody onKeyDown={arrows}>{shown.map((r) => (
        <tr key={rowKey(r)} className={selected?.(r) ? 'selected' : ''} onClick={opens ? click : undefined}>
          {columns.map((c) => <td key={c.head} className={`${c.right ? 'right' : ''} ${c.className ?? ''}`}>{c.cell(r)}</td>)}
        </tr>))}</tbody>
    </table>
  )
}
