export type Role = 'representative' | 'officer' | 'administrator'
export type StatusName =
  | 'draft' | 'submitted' | 'in_review' | 'clarification' | 'validated'
  | 'decision_pending' | 'approved' | 'deferred' | 'rejected'

export interface User { id: number; name: string; email: string; role: Role; must_change_password: boolean }
export interface Named { id: number; name: string }
export interface Reference { neighbourhoods: Named[]; categories: Named[] }

export interface RequestSummary {
  id: number; reference: string | null; title: string; status: StatusName; version: number
  neighbourhood: Named | null; category: Named | null
  urgency: number | null; cost_sen: number | null; people: number | null
  submitted_at: string | null; updated_at: string
}
export interface RequestList {
  items: RequestSummary[]; total: number; page: number; size: number
  status_counts: Partial<Record<StatusName, number>>
}
export interface FileInfo { id: number; name: string; size: number; content_type: string }
export interface RequestEvent {
  id: number; event: string; from_status: StatusName | null; to_status: StatusName | null
  at: string; actor: string; note: string
}
export interface RequestDetail extends RequestSummary {
  description: string
  submitted: { urgency: number | null; cost_sen: number | null; people: number | null }
  attachments: FileInfo[]
  clarifications: { id: number; question: string; asked_at: string; reply: string | null; replied_at: string | null }[]
  events: RequestEvent[]
  decision: { outcome: StatusName; reason: string; at: string; officer: string } | null
  submitter?: string
  confirmed?: { urgency: number | null; cost_sen: number | null; people: number | null; feasibility: number | null }
  need_index?: number | null
  priority?: number | null
}

export interface Factor { key: string; name: string; input: number; value: number; weight: number; points: string }
export interface Assessment {
  id: number; score: number; factors: Factor[]; version: string; at: string; explanation: string
  method: 'ai' | 'formula'; fallback: string | null; formula_version: string; formula_score: number
}
export interface Override {
  id: number; action: 'retain' | 'adjust' | 'reject'; original_value: number; new_value: number | null
  reason: string; officer: string; at: string
}
export interface AiOpinion { score: number; reason: string; model: string; text_sent: boolean; at: string }
export interface Priority extends RequestSummary {
  description: string; rank: number; priority: number; assessment: Assessment; override: Override | null; ai_opinion: AiOpinion | null; out_of_date: boolean
}
export interface PriorityList {
  items: Priority[]; total: number; page: number; size: number; active_version: string; waiting_ids: number[]
  outdated_ids: number[]; ai_model: string | null; score_with: 'ai' | 'formula'
}

export type Policy = 'urgent_first' | 'balanced'
export interface Option {
  id: number; policy: Policy; area_limit_pct: number | null; status: 'draft' | 'approved' | 'not_chosen'
  total_cost_sen: number; unspent_sen: number; total_priority: number; funded_count: number
  scoring_versions: string[]; selected_ids: number[]; not_selected: Record<string, string>
  areas: { name: string; cost_sen: number; pct_of_budget: number }[]
  approved_by: string | null; approved_at: string | null; approval_reason: string | null
}
export interface RunRequest {
  id: number; reference: string; title: string; neighbourhood: string; category: string
  cost_sen: number; priority: number; urgency: number
}
export interface Run {
  id: number; budget_sen: number; at: string; officer: string; options: Option[]; requests: RunRequest[]
}
