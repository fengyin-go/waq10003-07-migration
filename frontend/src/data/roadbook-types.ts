/** 现场路线图册：路线版本、实收副本、现场意见与复核台账的类型。 */

export type RouteVersion = 'v1' | 'v2'

export interface SegmentProfile {
  name: string
  start: number
  finish: number
}

export interface RouteVersionInfo {
  label: string
  note: string
  segments: SegmentProfile[]
}

export interface ReceiptRecord {
  id: number
  copyId: string
  version: RouteVersion
  source: string
  receivedAt: string
  note: string
  status: '已收件'
  /** 已同步到数据交付台账时，记下台账里那一行的编号。 */
  ledgerRef: string
  legacy?: boolean
}

export interface FieldOpinion {
  id: number
  segment: string
  version: RouteVersion
  measuredValue: string
  author: string
  note: string
  state: '未交回' | '已送达'
  createdAt: string
  deliveredAt: string
}

export interface ReviewCheck {
  version: RouteVersion
  measuredValue: string
  opinionId: number | null
  checkedAt: string
  sufficient: boolean
  note: string
}

export interface ReviewTask {
  id: number
  datapackId: number
  segment: string
  /** 当前收到的路线版本要求的核对版本；更正版到达后会提升。 */
  requiredVersion: RouteVersion
  /** 最初派发时的版本。 */
  originalVersion: RouteVersion
  status: '待接管' | '已接管' | '已完成' | '需重新核对'
  assignedTo: string
  checkedVersion: RouteVersion | null
  measuredValue: string
  opinionId: number | null
  createdAt: string
  completedAt: string
  checks: ReviewCheck[]
  ledgerRef: string
}

export interface RecheckItem {
  segment: string
  version: RouteVersion
  reviewId: number
  datapackId: number
  reason: string
  expectedValue: string
}

export interface RoadbookLedger {
  receipts: ReceiptRecord[]
  opinions: FieldOpinion[]
  reviews: ReviewTask[]
}

export interface RoadbookResult {
  ok: boolean
  message: string
  id?: number
}
