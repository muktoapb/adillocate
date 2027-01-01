import { categoryTone } from '../tone'

const INK = '#111a30'
const circle = (x: number, y: number, r: number, ry = r) => `M${x - r} ${y}a${r} ${ry} 0 1 0 ${2 * r} 0a${r} ${ry} 0 1 0 ${-2 * r} 0Z`
type Shape = [d: string, fill: string]
const PEOPLE: Shape[] = [
  [circle(346, 46, 26), '#ffe08a'], ['M0 146C110 112 220 156 416 126V190H0Z', '#55d6a0'], ['M88 80H98V152H88Z', '#7a4b2a'], [circle(93, 62, 34), '#1f9d68'], [circle(76, 78, 20), '#2fb67c'],
  [circle(180, 92, 13), INK], ['M158 158C158 116 202 116 202 158Z', INK], [circle(236, 84, 14), '#d9572c'], ['M212 158C212 108 260 108 260 158Z', '#d9572c'], [circle(290, 96, 12), '#2f73d6'], ['M270 158C270 118 310 118 310 158Z', '#2f73d6'],
]
const SCENES: Record<string, Shape[]> = {
  Roads: [
    ['M0 96C90 60 150 78 230 70S370 60 416 82V190H0Z', '#ffb899'], [circle(340, 48, 24), '#ffe08a'], ['M178 74H238L356 190H60Z', INK], ['M205 82H211L213 100H203ZM202 112H214L217 138H199ZM197 154H219L222 190H194Z', '#fff'],
    [circle(268, 158, 34, 12), '#ff8a5c'], [circle(268, 161, 24, 7), '#5c2a17'], ['M306 118L322 160H290Z', '#ff8a5c'], ['M301 132H311L315 143H297Z', '#fff'], ['M284 160H328V167H284Z', '#ff8a5c']],
  Drainage: [
    ['M0 0H416V70H0Z', '#c3dcff'], ['M0 62H150V128H0Z', INK], ['M138 52H162V138H138Z', '#2b3a63'], ['M162 74C214 74 226 104 230 150H190C188 122 182 112 162 112Z', '#6db0ff'],
    ['M0 146C35 130 69 130 104 146S173 162 208 146 277 130 312 146 381 162 416 146V190H0Z', '#6db0ff'], ['M0 168C35 154 69 154 104 168S173 182 208 168 277 154 312 168 381 182 416 168V190H0Z', '#2f73d6'],
    ['M320 24C334 46 342 56 342 69A22 22 0 0 1 298 69C298 56 306 46 320 24ZM370 60C378 73 383 79 383 87A13 13 0 0 1 357 87C357 79 362 73 370 60Z', '#2f73d6']],
  'Public facilities': [
    [circle(70, 50, 22), '#ffe08a'], ['M0 150H416V190H0Z', '#ff9bc6'], ['M96 78H320V152H96Z', '#fff'], ['M76 80L208 22L340 80Z', INK], [circle(208, 58, 11), '#ff9bc6'],
    ['M116 92H132V152H116ZM156 92H172V152H156ZM244 92H260V152H244ZM284 92H300V152H284Z', '#ffc1db'], ['M190 104H226V152H190Z', INK], ['M84 152H332V162H84Z', INK]],
  Accessibility: [
    ['M0 150H416V190H0Z', '#b9a3ff'], ['M236 40H380V150H236Z', '#fff'], ['M296 74H336V150H296Z', INK], ['M252 62H280V90H252ZM348 62H368V90H348Z', '#b9a3ff'], ['M60 152L236 112V152Z', INK],
    ['M60 150V112H66V146L230 108V70H236V114L60 154ZM60 112L236 70V77L60 119Z', '#6a4fd0'], [circle(130, 58, 11), INK], ['M122 72H138L142 96H164L172 118H164L158 104H128Z', INK], ['M138 92A22 22 0 1 0 158 122L151 119A15 15 0 1 1 138 99Z', '#6a4fd0']],
  'Community programmes': PEOPLE,
}

/** A picture for each kind of request. It decorates, so screen readers skip it. */
export function Scene({ category }: { category?: string | null }) {
  return (
    <svg className="scene" viewBox="0 0 416 190" preserveAspectRatio="xMidYMid slice" aria-hidden style={{ background: `color-mix(in srgb, ${categoryTone(category)} 24%, white)` }}>
      {(SCENES[category ?? ''] ?? PEOPLE).map(([d, fill]) => <path key={d} d={d} fill={fill} />)}
    </svg>
  )
}
