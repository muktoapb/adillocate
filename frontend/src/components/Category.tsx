import { Accessibility, Building2, Construction, Droplets, HeartHandshake, type LucideIcon, Shapes } from 'lucide-react'
import { categoryTone } from '../tone'

// Administrators can add categories, so a new name gets the general icon.
const ICONS: Record<string, LucideIcon> = {
  Roads: Construction, Drainage: Droplets, 'Public facilities': Building2, Accessibility, 'Community programmes': HeartHandshake,
}
export function CategoryIcon({ name }: { name?: string }) {
  const Icon = ICONS[name ?? ''] ?? Shapes
  return <span className="cat" style={{ background: categoryTone(name) }} aria-hidden><Icon size={20} /></span>
}
