import { ChevronLeft, Plus } from 'lucide-react'
import { type ReactNode, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigationType } from 'react-router'
import wordmark from '../assets/logo/adillocate-wordmark.png'
import { useBack, useWide } from '../navigation'
import { placeTone, useTone } from '../tone'
import { Button } from './ui'

const places = new Map<string, number>()
let shown: { depth: number } | null = null

/** Moves a new page in, puts the reader back where they were, and moves focus for keyboards and screen readers. */
function useArrival(sub: boolean) {
  const root = useRef<HTMLDivElement>(null)
  const { key, pathname } = useLocation()
  const type = useNavigationType()
  const wide = useWide()
  const now = useRef({ key, wide })
  now.current = { key, wide }
  useLayoutEffect(() => {
    const body = root.current!.querySelector<HTMLElement>('.view-body')!
    const scroller = () => (now.current.wide ? root.current?.querySelector<HTMLElement>('[data-scroll]') ?? body : document.scrollingElement!)
    const depth = sub ? pathname.split('/').length : 0
    const before = shown
    shown = { depth }
    if (before) {
      scroller().scrollTop = type === 'POP' ? (places.get(key) ?? 0) : 0
      body.focus({ preventScroll: true })
      if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        const x = wide || depth === before.depth ? 0 : depth > before.depth ? 32 : -32
        body.animate([{ opacity: 0, transform: `translateX(${x}px)` }, { opacity: 1, transform: 'none' }],
          { duration: x ? 240 : 140, easing: 'cubic-bezier(0.2, 0, 0, 1)' })
      }
    }
    return () => { places.set(now.current.key, scroller().scrollTop) }
    // Runs once for each page. Changing a filter must not move anything.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  return root
}

interface Props {
  title: string; intro?: ReactNode; children: ReactNode
  /** The page's main action. Phones show it in a bar at the bottom, within reach of the thumb. */
  action?: ReactNode
  /** An action that adds something. Phones show it as a plus button at the top. */
  add?: { label: string; to?: string; onClick?: () => void }
  /** The page above this one. Setting it shows a Back button. */
  back?: string
  /** For lists that fill the window and scroll inside it. */
  fill?: boolean
  className?: string
  /** The colour behind the page. Each section has its own. */
  tone?: string
}

export function Page({ title, intro, action, add, back, fill, tone, className = '', children }: Props) {
  const { pathname } = useLocation()
  useTone(tone ?? placeTone(pathname))
  const wide = useWide()
  const root = useArrival(Boolean(back))
  const goBack = useBack(back)
  const heading = useRef<HTMLHeadingElement>(null)
  const [scrolled, setScrolled] = useState(false)
  useEffect(() => { document.title = `${title} - Adillocate` }, [title])
  useEffect(() => {
    if (wide || !heading.current) return
    const o = new IntersectionObserver(([e]) => setScrolled(!e.isIntersecting), { rootMargin: '-60px 0px 0px 0px' })
    o.observe(heading.current)
    return () => o.disconnect()
  }, [wide])
  const header = (
    <header className="head">
      {wide && back && <button type="button" className="icon-btn no-print" onClick={goBack} aria-label="Back" title="Back"><ChevronLeft size={22} aria-hidden /></button>}
      <div className="titles"><h1 ref={heading} className={title.length > 32 ? 'long' : ''}>{title}</h1>{intro && <div className="intro">{intro}</div>}</div>
      {wide && (action || add) && (
        <div className="row no-print head-actions">
          {action}
          {add && (add.to ? <Link className="btn" to={add.to}><Plus size={18} aria-hidden />{add.label}</Link> : <Button icon={Plus} onClick={add.onClick}>{add.label}</Button>)}
        </div>
      )}
    </header>
  )
  return (
    <div className={`view ${fill ? 'fill' : ''} ${className}`} ref={root}>
      {!wide && (
        <div className={`navbar ${scrolled ? 'scrolled' : ''}`}>
          {back && <button type="button" className="navbar-back" onClick={goBack}><ChevronLeft size={26} aria-hidden />Back</button>}
          {!back && <img className="navbar-brand" src={wordmark} alt="Adillocate" width={112} height={17} />}
          <span className="navbar-title" aria-hidden>{title}</span>
          {add && (add.to
            ? <Link className="icon-btn" to={add.to} aria-label={add.label}><Plus size={24} aria-hidden /></Link>
            : <button type="button" className="icon-btn" onClick={add.onClick} aria-label={add.label}><Plus size={24} aria-hidden /></button>)}
        </div>
      )}
      {wide && header}
      <div className="view-body" tabIndex={-1}>
        {!wide && header}
        {children}
      </div>
      {!wide && action && <div className="dock no-print">{action}</div>}
    </div>
  )
}
