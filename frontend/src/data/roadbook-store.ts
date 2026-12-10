import type {
  FieldOpinion,
  ReceiptRecord,
  ReviewCheck,
  ReviewTask,
  RoadbookLedger,
} from './roadbook-types'
import { normalizeVersion, ROADBOOK_VERSIONS } from '@/domain/roadbook'

// 台账单独存一份，和不带版本信息的工作台记录分开；旧版本已收件的历史记录在这里兼容。
const STORAGE_KEY = 'survey-station:roadbook'
export const ROADBOOK_SEED: RoadbookLedger = {
  receipts: [
    {
      id: 1,
      copyId: 'FIELD-V1',
      version: 'v1',
      source: '外业组领取',
      receivedAt: '2026-09-05',
      note: '外业组领取的旧版本图册',
      status: '已收件',
      ledgerRef: 'DATA-0004',
    },
    {
      id: 2,
      copyId: 'MAIN-V2',
      version: 'v2',
      source: '主站补发',
      receivedAt: '2026-12-08',
      note: '主站补发的更正版，东谷终点 131 米',
      status: '已收件',
      ledgerRef: 'DATA-0004',
    },
  ],
  opinions: [
    {
      id: 1,
      segment: '东谷',
      version: 'v1',
      measuredValue: '127',
      author: '外业组',
      note: '按旧版本在东谷终点实测 127 米，尚未交回',
      state: '未交回',
      createdAt: '2026-09-06',
      deliveredAt: '',
    },
  ],
  reviews: [
    {
      // 原数据交付单先派给外业组、按当时的 v1 图册准备；主站更正版到达后要求版本升为 v2，
      // 接班人接管这张单，旧 v1 现场意见不能顶替 v2 核对。
      id: 1,
      datapackId: 4,
      segment: '东谷',
      requiredVersion: 'v2',
      originalVersion: 'v1',
      status: '已接管',
      assignedTo: '接班人',
      checkedVersion: null,
      measuredValue: '',
      opinionId: null,
      createdAt: '2026-09-05',
      completedAt: '',
      checks: [],
      ledgerRef: 'DATA-0004',
    },
  ],
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T
}

type LegacyRow = Record<string, unknown>

function text(row: LegacyRow, keys: string[], fallback = ''): string {
  for (const key of keys) {
    const value = row[key]
    if (value !== undefined && value !== null && String(value).trim() !== '') {
      return String(value).trim()
    }
  }
  return fallback
}

function number(row: LegacyRow, keys: string[], fallback = 0): number {
  const raw = text(row, keys, '')
  const parsed = Number(raw)
  return Number.isFinite(parsed) ? parsed : fallback
}

function normalizeDelivered(row: LegacyRow): boolean {
  if (typeof row.delivered === 'boolean') return row.delivered
  if (typeof row.送达 === 'boolean') return row.送达
  const state = text(row, ['state', '状态', '交付状态'], '')
  return state.includes('送达') || state.includes('交回') || state.includes('已交')
}

/** 兼容历史收件记录：字段名可能是 copyId/编号、version/版本，交回状态也可能是布尔值。 */
function normalizeReceipt(row: LegacyRow, index: number): ReceiptRecord {
  return {
    id: number(row, ['id', '编号'], index + 1),
    copyId: text(row, ['copyId', '副本编号', '收件编号', '编号'], `LEGACY-${index + 1}`),
    version: normalizeVersion(text(row, ['version', '版本', '路线版本', '副本版本'], 'v1')),
    source: text(row, ['source', '来源', '补发来源'], '历史收件'),
    receivedAt: text(row, ['receivedAt', 'received_at', '收件时间', '收件日期', '日期'], ''),
    note: text(row, ['note', '备注', '说明'], ''),
    status: '已收件',
    ledgerRef: text(row, ['ledgerRef', '台账编号'], ''),
    legacy: true,
  }
}

function normalizeOpinion(row: LegacyRow, index: number): FieldOpinion {
  const delivered = normalizeDelivered(row)
  return {
    id: number(row, ['id', '编号'], index + 1),
    segment: text(row, ['segment', '段名', '路线段', '测段'], '东谷'),
    version: normalizeVersion(text(row, ['version', '版本', '路线版本'], 'v1')),
    measuredValue: text(row, ['measuredValue', 'measured', '实测值', '高程', '现场值'], ''),
    author: text(row, ['author', '提交人', '记录人', '外业组'], '外业组'),
    note: text(row, ['note', '备注', '现场意见', '说明'], ''),
    state: delivered ? '已送达' : '未交回',
    createdAt: text(row, ['createdAt', 'writtenAt', '记录时间', '日期'], ''),
    deliveredAt: text(row, ['deliveredAt', '送达时间', '交回时间'], ''),
  }
}

function normalizeCheck(row: LegacyRow): ReviewCheck {
  return {
    version: normalizeVersion(text(row, ['version', '版本'], 'v1')),
    measuredValue: text(row, ['measuredValue', '实测值', '高程'], ''),
    opinionId: number(row, ['opinionId', '意见编号'], 0) || null,
    checkedAt: text(row, ['checkedAt', '核对时间', '日期'], ''),
    sufficient: Boolean(row.sufficient ?? row.足够 ?? false),
    note: text(row, ['note', '备注'], ''),
  }
}

function normalizeReview(row: LegacyRow, index: number): ReviewTask {
  const checks = Array.isArray(row.checks) ? (row.checks as LegacyRow[]) : []
  return {
    id: number(row, ['id', '编号'], index + 1),
    datapackId: number(row, ['datapackId', '交付单编号', '交付编号'], 0),
    segment: text(row, ['segment', '段名', '路线段'], '东谷'),
    requiredVersion: normalizeVersion(text(row, ['requiredVersion', '要求版本', '版本'], 'v1')),
    originalVersion: normalizeVersion(text(row, ['originalVersion', '原版本'], text(row, ['requiredVersion', '版本'], 'v1'))),
    status: (text(row, ['status', '状态'], '待接管') as ReviewTask['status']),
    assignedTo: text(row, ['assignedTo', '接管人', '派发对象'], ''),
    checkedVersion: text(row, ['checkedVersion', '核对版本'], '')
      ? normalizeVersion(text(row, ['checkedVersion', '核对版本'], ''))
      : null,
    measuredValue: text(row, ['measuredValue', '实测值', '高程'], ''),
    opinionId: number(row, ['opinionId', '意见编号'], 0) || null,
    createdAt: text(row, ['createdAt', '创建时间', '日期'], ''),
    completedAt: text(row, ['completedAt', '办结时间'], ''),
    checks: checks.map(normalizeCheck),
    ledgerRef: text(row, ['ledgerRef', '台账编号'], ''),
  }
}

function normalizeLedger(raw: unknown): RoadbookLedger {
  const source = (raw ?? {}) as Record<string, unknown>
  const receipts = Array.isArray(source.receipts) ? (source.receipts as LegacyRow[]) : []
  const opinions = Array.isArray(source.opinions) ? (source.opinions as LegacyRow[]) : []
  const reviews = Array.isArray(source.reviews) ? (source.reviews as LegacyRow[]) : []
  return {
    receipts: receipts.map(normalizeReceipt),
    opinions: opinions.map(normalizeOpinion),
    reviews: reviews.map(normalizeReview),
  }
}

function mergeSeed(candidate: RoadbookLedger): RoadbookLedger {
  // 首次打开用种子；之后本地改动优先。为兼容旧收件历史，只有本地缺失的集合才回落到种子。
  return {
    receipts: candidate.receipts.length ? candidate.receipts : clone(ROADBOOK_SEED.receipts),
    opinions: candidate.opinions.length ? candidate.opinions : clone(ROADBOOK_SEED.opinions),
    reviews: candidate.reviews,
  }
}

function readStorage(): RoadbookLedger {
  if (typeof window === 'undefined' || !window.localStorage) {
    return clone(ROADBOOK_SEED)
  }
  const raw = window.localStorage.getItem(STORAGE_KEY)
  if (!raw) {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(ROADBOOK_SEED))
    return clone(ROADBOOK_SEED)
  }
  try {
    return mergeSeed(normalizeLedger(JSON.parse(raw)))
  } catch {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(ROADBOOK_SEED))
    return clone(ROADBOOK_SEED)
  }
}

let cache: RoadbookLedger | null = null

export function readLedger(): RoadbookLedger {
  if (cache === null) cache = readStorage()
  return cache
}

export function saveLedger(ledger: RoadbookLedger): void {
  cache = ledger
  if (typeof window !== 'undefined' && window.localStorage) {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(ledger))
  }
}

export function roadbookStorageKey(): string {
  return STORAGE_KEY
}

export function resetLedger(): RoadbookLedger {
  const fresh = clone(ROADBOOK_SEED)
  saveLedger(fresh)
  return fresh
}

/** 供兼容测试使用：把一份历史形状的记录读成当前账簿。 */
export function loadLegacyLedger(raw: unknown): RoadbookLedger {
  return mergeSeed(normalizeLedger(raw))
}

export function nextId(rows: { id: number }[]): number {
  return Math.max(0, ...rows.map((row) => Number(row.id) || 0)) + 1
}

export function versionLabels(): string[] {
  return Object.values(ROADBOOK_VERSIONS).map((item) => item.label)
}
