import { useEffect, useRef, useState } from 'react'
import { calm, useWide } from '../navigation'

export interface Block { id: number; name: string; value: number; /** Short text on the label, and the full text for screen readers. */ label: string; about: string; flag?: boolean }

const A = 96, B = 50
const at = (...points: [number, number][]) => points.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ')
type Face = { p: string; f: string }
/** A box seen from above: its left side, right side and top. */
const box = (x: number, y: number, w: number, h: number, [top, left, right]: readonly string[]): Face[] => {
  const d = w * 0.52
  return [{ p: at([x - w, y - h], [x, y + d - h], [x, y + d], [x - w, y]), f: left }, { p: at([x + w, y - h], [x, y + d - h], [x, y + d], [x + w, y]), f: right }, { p: at([x, y - d - h], [x + w, y - h], [x, y + d - h], [x - w, y - h]), f: top }]
}
const HOUSE = ['#ffffff', '#f0f2f6', '#d3dae5']
const TILES = [['#e6eaf0', '#cfd6e1', '#bcc5d3'], ['#edf0f4', '#cfd6e1', '#bcc5d3']]
const CHOSEN = ['#3b5385', '#1c2c4d', '#14213b']

/** Moves each height to its new value, one block shortly after the other. */
function useHeights(goal: number[]) {
  const [now, setNow] = useState(goal)
  const shown = useRef(goal)
  const key = goal.map((g) => g.toFixed(1)).join()
  useEffect(() => {
    const from = shown.current.length === goal.length ? shown.current : goal.map(() => 0)
    const set = (h: number[]) => { shown.current = h; setNow(h) }
    if (calm() || key === from.map((g) => g.toFixed(1)).join()) { set(goal); return }
    const start = performance.now()
    let frame = requestAnimationFrame(function step(t) {
      const parts = goal.map((_, i) => Math.min(1, Math.max(0, (t - start - i * 28) / 620)))
      set(goal.map((g, i) => from[i] + (g - from[i]) * (1 + 2.2 * (parts[i] - 1) ** 3 + 1.2 * (parts[i] - 1) ** 2)))
      if (parts.some((q) => q < 1)) frame = requestAnimationFrame(step)
    })
    return () => cancelAnimationFrame(frame)
    // The key holds every height.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
  return now.length === goal.length ? now : goal
}

/** A small town with one block for each neighbourhood. Taller blocks have more. It shows figures, not the real map. */
export function City({ blocks, selected, onSelect, label }: { blocks: Block[]; selected?: number; onSelect?: (id: number) => void; label?: string }) {
  // Small screens need lower blocks, or the labels cover each other.
  const wide = useWide(), steep = wide ? 58 : 36
  const most = Math.max(1, ...blocks.map((b) => b.value))
  const heights = useHeights(blocks.map((b) => 12 + (steep * b.value) / most))
  const cols = Math.max(2, Math.ceil(Math.sqrt(blocks.length * 1.33))), rows = Math.max(2, Math.ceil(blocks.length / cols))
  const place = (i: number) => { const c = i % cols, r = Math.floor(i / cols); return { c, r, x: (c - r) * A, y: (c + r) * B } }
  const left = -(rows - 1) * A - 150, right = (cols - 1) * A + 150, top = -150, bottom = (cols + rows - 2) * B + 118
  const width = right - left, height = bottom - top
  const ground = (grow: number, drop: number) => at([0, -62 - grow * 0.52 + drop], [(cols - 1) * A + 112 + grow, (cols - 1) * B + drop], [(cols - rows) * A, (cols + rows - 2) * B + 62 + grow * 0.52 + drop], [-(rows - 1) * A - 112 - grow, (rows - 1) * B + drop])
  // Back to front, so that nearer blocks cover the ones behind.
  const order = blocks.map((_, i) => i).sort((a, b) => place(a).y - place(b).y)
  return (
    <div className="city" style={{ aspectRatio: `${width} / ${height}`, maxWidth: width * 1.5 }} role={label ? 'group' : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      <svg viewBox={`${left} ${top} ${width} ${height}`} aria-hidden>
        <polygon points={ground(0, 12)} fill="#dfe4ec" /><polygon points={ground(0, 0)} fill="#f6f7f9" />
        {order.map((i) => {
          const b = blocks[i], { c, r, x, y } = place(i), on = b.id === selected, h = heights[i], roof = y - h, tall = i % 3 === 2
          const houses = tall ? [[0, -20, 15, 46], [-32, -2, 14, 32], [30, 0, 14, 26]] : [[-6, -24, 13, 13], [-36, -2, 14, 15], [12, 6, 14, 14]]
          const faces = [...box(x, y, 84, h, on ? CHOSEN : TILES[(c + r) % 2]), ...houses.flatMap(([dx, dy, w, high]) => box(x + dx, roof + dy, w, high, HOUSE))]
          return (
            <g key={b.id} onClick={onSelect && (() => onSelect(b.id))} className={onSelect && 'tile'}>
              {faces.map((f, n) => <polygon key={n} points={f.p} fill={f.f} />)}
              {b.flag && <g><path d={`M${x + 46} ${roof + 2}v-44h3v44z`} fill="#1c2c4d" /><path d={`M${x + 49} ${roof - 42}l25 9l-25 9z`} fill="#1c2c4d" /></g>}
            </g>)
        })}
      </svg>
      {onSelect && blocks.map((b, i) => {
        const { x, y } = place(i), on = b.id === selected
        return (
          <button type="button" key={b.id} className="pin" aria-pressed={on} title={b.name} onClick={() => onSelect(b.id)}
            style={{ left: `${((x - left) / width) * 100}%`, top: `${((y - heights[i] - (wide && i % 3 === 2 ? 70 : 42) - top) / height) * 100}%`, zIndex: on ? 3 : undefined }}>{b.label}<span className="sr">, {b.name}, {b.about}</span></button>)
      })}
    </div>
  )
}
