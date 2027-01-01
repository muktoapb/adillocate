import { useLayoutEffect } from 'react'

/** The bold colours behind each screen. Dark text passes the contrast rules on all of them. */
export const TONES = { coral: '#ff8a5c', blue: '#6db0ff', pink: '#ff9bc6', violet: '#b9a3ff', green: '#55d6a0', sky: '#8fd0f5' } as const
type Tone = keyof typeof TONES

const CATEGORY: Record<string, Tone> = { Roads: 'coral', Drainage: 'blue', 'Public facilities': 'pink', Accessibility: 'violet', 'Community programmes': 'green' }
/** Administrators can add categories. A new one gets the sky colour. */
export const categoryTone = (name?: string | null) => TONES[CATEGORY[name ?? ''] ?? 'sky']

const PLACES: [RegExp, Tone][] = [
  [/^\/queue/, 'blue'], [/^\/priorities/, 'coral'], [/^\/scenarios/, 'violet'], [/^\/dashboard/, 'sky'], [/^\/report/, 'green'], [/^\/requests/, 'coral'],
  [/^\/admin\/neighbourhoods/, 'green'], [/^\/admin\/categories/, 'pink'], [/^\/admin\/scoring/, 'blue'], [/^\/admin\/settings/, 'coral'], [/^\/admin\/history/, 'sky'], [/^\/admin/, 'violet'],
]
export const placeTone = (path: string) => TONES[PLACES.find(([p]) => p.test(path))?.[1] ?? 'pink']

/** Colours the page, and the phone's own status bar to match. */
export function useTone(color: string) {
  useLayoutEffect(() => {
    document.documentElement.style.setProperty('--page', color)
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', color)
  }, [color])
}

export const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches
