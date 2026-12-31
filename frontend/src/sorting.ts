import type { Options } from './components/ListBar'

/** The sort orders the server knows, in the words people see. */
const TEXT = {
  priority: 'Highest priority', priority_low: 'Lowest priority', newest: 'Latest change', sent: 'Newest first', oldest: 'Longest waiting',
  urgency: 'Most urgent', urgency_low: 'Least urgent', people: 'Most people affected', cost: 'Highest cost', cost_low: 'Lowest cost',
  title: 'Title, A to Z', title_z: 'Title, Z to A', area: 'Neighbourhood, A to Z', area_z: 'Neighbourhood, Z to A',
}
type Name = keyof typeof TEXT
const pick = (...names: Name[]): Options => names.map((n) => [n, TEXT[n]])
export const QUEUE_SORTS = pick('newest', 'oldest', 'sent', 'urgency', 'urgency_low', 'people', 'cost', 'cost_low', 'area', 'area_z', 'title', 'title_z')
export const PRIORITY_SORTS = pick('priority', 'priority_low', 'urgency', 'urgency_low', 'people', 'cost', 'cost_low', 'oldest', 'sent', 'area', 'area_z', 'title', 'title_z')
export const MY_SORTS = pick('newest', 'oldest', 'urgency', 'cost', 'cost_low', 'title')
