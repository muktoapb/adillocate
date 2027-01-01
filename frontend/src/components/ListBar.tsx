import { ArrowDownUp, Search, SlidersHorizontal, X } from 'lucide-react'
import { type ReactNode, useEffect, useRef, useState } from 'react'
import { useWide } from '../navigation'
import { Button, Dialog, Select } from './ui'

export type Options = [value: string, text: string][]
export interface Filter { label: string; all: string; value: string; onChange: (value: string) => void; options: Options }

/** Phones open their own picker for this, as in any other app. */
export function SortSelect({ label = 'Sort by', value, onChange, options }: { label?: string; value: string; onChange: (v: string) => void; options: Options }) {
  return (
    <span className="pick"><ArrowDownUp size={16} aria-hidden />
      <select aria-label={label} title={label} value={value} onChange={(e) => onChange(e.target.value)}>{options.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select>
    </span>
  )
}

export function Chips({ label, value, onChange, options }: { label: string; value: string; onChange: (v: string) => void; options: { value: string; text: string; count?: number }[] }) {
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const on = box.current?.querySelector<HTMLElement>('[aria-pressed="true"]')
    if (on && box.current) box.current.scrollTo({ left: on.offsetLeft - box.current.offsetLeft - 16 })
  }, [value])
  return (
    <div className="chips" role="group" aria-label={label} ref={box}>
      {options.map((o) => (
        <button type="button" key={o.value} aria-pressed={value === o.value} onClick={() => onChange(o.value)}>
          {o.text}{o.count !== undefined && <span className="num">{o.count}</span>}
        </button>))}
    </div>
  )
}

export function ListBar({ lead, search, filters = [], onClear, sort, chips }: {
  lead?: ReactNode
  search?: { label: string; value: string; onChange: (v: string) => void }
  filters?: Filter[]; onClear?: () => void; sort?: { value: string; onChange: (v: string) => void; options: Options }; chips?: ReactNode
}) {
  const wide = useWide()
  const [open, setOpen] = useState(false)
  const active = filters.filter((f) => f.value).length
  // With something in front of it, the row is too short for a search box on a phone. The box then gets its own row.
  const stacked = Boolean(lead) && !wide
  const searchBox = search && <span className="search"><Search size={18} aria-hidden />
          <input type="search" enterKeyHint="search" autoComplete="off" aria-label={search.label} placeholder={search.label} value={search.value} onChange={(e) => search.onChange(e.target.value)} />
          {search.value && <button type="button" onClick={() => search.onChange('')} aria-label="Clear the search text"><X size={16} aria-hidden /></button>}
        </span>
  return (
    <div className="listbar">
      <div className="listbar-row">
        {lead}
        {stacked ? sort && <SortSelect {...sort} /> : searchBox}
        {wide ? filters.map((f) => (
          <span className={`pick ${f.value ? 'on' : ''}`} key={f.label}><select aria-label={f.label} value={f.value} onChange={(e) => f.onChange(e.target.value)}>
            <option value="">{f.all}</option>{f.options.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select></span>
        )) : filters.length > 0 && (
          <button type="button" className={`icon-btn boxed ${active ? 'on' : ''}`} onClick={() => setOpen(true)} aria-label={active ? `Filters, ${active} in use` : 'Filters'}>
            <SlidersHorizontal size={20} aria-hidden />{active > 0 && <span className="dot" aria-hidden>{active}</span>}
          </button>)}
        {sort && wide && <SortSelect {...sort} />}
      </div>
      {stacked && searchBox}
      {chips}
      {!lead && sort && !wide && <div className="list-sort"><SortSelect {...sort} /></div>}
      <Dialog open={open && !wide} title="Filters" onClose={() => setOpen(false)} closable>
        {filters.map((f) => <Select key={f.label} label={f.label} value={f.value} onChange={(e) => f.onChange(e.target.value)}><option value="">{f.all}</option>{f.options.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</Select>)}
        <div className="row phone-full"><Button onClick={() => setOpen(false)}>Show results</Button>{active > 0 && onClear && <Button kind="quiet" onClick={onClear}>Clear filters</Button>}</div>
      </Dialog>
    </div>
  )
}
