import type {
  FieldOpinion,
  ReceiptRecord,
  ReviewCheck,
  ReviewTask,
  RoadbookLedger,
  RoadbookResult,
} from '@/data/roadbook-types'
import { ROADBOOK_SEED, nextId, readLedger, resetLedger, saveLedger } from '@/data/roadbook-store'
import type { RouteVersion } from '@/data/roadbook-types'
import { changedSegments, formatSegmentValue, latestVersion, normalizeVersion } from '@/domain/roadbook'
import { createEntry } from '@/api/local-service'
import { listRows, saveRows } from '@/data/local-store'
import { SEED_ROWS } from '@/data/seed'

// 数据交付台账里的「东谷终点高程复核」这一行（原数据交付单）。
export const ROADBOOK_DATAPACK_ID = 4
const DELIVERY_CONTENT = '东谷终点高程复核'

function today(): string {
  return new Date().toISOString().slice(0, 10)
}

function deliveryRow() {
  return listRows('datapack').find((row) => Number(row.id) === ROADBOOK_DATAPACK_ID)
}

function deliveryRef(): string {
  return String(deliveryRow()?.['登记编号'] ?? '')
}

function latestReceived(ledger: RoadbookLedger): RouteVersion {
  return latestVersion(ledger.receipts.map((row) => row.version))
}

/** 收件结果同步数据交付台账：同一交付单只更新一行，不因重复收件多开记录。 */
function syncReceiptToLedger(receipt: ReceiptRecord): void {
  const rows = listRows('datapack')
  const index = rows.findIndex((row) => Number(row.id) === ROADBOOK_DATAPACK_ID)
  const versionLabel = receipt.version === 'v2' ? 'v2 更正版' : 'v1 原版'
  const note = `实收副本 ${receipt.copyId}（${versionLabel}，${receipt.receivedAt}）`
  if (index < 0) {
    const created = createEntry('datapack', {
      交付内容: DELIVERY_CONTENT,
      接收单位: '外业组',
      交付日期: receipt.receivedAt || today(),
      登记编号: deliveryRef() || `DATA-${String(ROADBOOK_DATAPACK_ID).padStart(4, '0')}`,
      负责人: '数据交付经办人',
      生效版本: versionLabel,
      附注: note,
    })
    if (created.ok) receipt.ledgerRef = deliveryRef()
    return
  }
  const next = [...rows]
  next[index] = { ...rows[index], 生效版本: versionLabel, 附注: note }
  saveRows('datapack', next)
  receipt.ledgerRef = String(rows[index]['登记编号'] ?? '')
}

/** 收到一份副本：登记收件回执并同步台账；同一 copyId+version 重复送达不再派生新回执。 */
export function receiveCopy(input: {
  copyId?: string
  version?: string
  source?: string
  receivedAt?: string
  note?: string
} = {}): RoadbookResult {
  const ledger = readLedger()
  const version = normalizeVersion(input.version ?? 'v1')
  const copyId = (input.copyId ?? '').trim() || `COPY-${version.toUpperCase()}-${nextId(ledger.receipts)}`
  const receivedAt = (input.receivedAt ?? '').trim() || today()
  const existing = ledger.receipts.find((row) => row.copyId === copyId && row.version === version)
  if (existing) {
    // 重复收到同一份资料：只刷新收件信息，不产生新回执、不重派复核。
    existing.receivedAt = receivedAt
    if ((input.source ?? '').trim()) existing.source = input.source!.trim()
    if ((input.note ?? '').trim()) existing.note = input.note!.trim()
    if (deliveryRef()) existing.ledgerRef = deliveryRef()
    saveLedger(ledger)
    return { ok: true, message: `副本 ${copyId}（${version}）已在收件台账，未重复登记`, id: existing.id }
  }
  const receipt: ReceiptRecord = {
    id: nextId(ledger.receipts),
    copyId,
    version,
    source: (input.source ?? '').trim() || '实收',
    receivedAt,
    note: (input.note ?? '').trim(),
    status: '已收件',
    ledgerRef: '',
  }
  ledger.receipts.push(receipt)
  syncReceiptToLedger(receipt)
  upgradePendingReviews(ledger, receipt)
  saveLedger(ledger)
  return { ok: true, message: `已收件 ${copyId}（${version}），收件结果已同步数据交付台账`, id: receipt.id }
}

/** 更正版到达后，受影响段的复核把要求版本提到新版：
 *  - 未办结的：要求版本升级，接管关系保留；
 *  - 已按旧版办结的：转入「需重新核对」，原核对版本与实测值仍留在记录里。
 * 已经按新版核对过的不再变动。
 */
function upgradePendingReviews(ledger: RoadbookLedger, receipt: ReceiptRecord): void {
  if (receipt.version !== 'v2') return
  for (const review of ledger.reviews) {
    if (review.checkedVersion === 'v2' && review.status === '已完成') continue
    const base = review.checkedVersion ?? review.originalVersion
    const changed = changedSegments(base, 'v2').map((item) => item.name)
    if (!changed.includes(review.segment)) continue
    review.requiredVersion = 'v2'
    if (review.status === '已完成') review.status = '需重新核对'
  }
}

/** 现场意见交回：状态改为已送达，实测值原样保留；已送达的重复送达不改数值。 */
export function deliverOpinion(id: number, deliveredAt?: string): RoadbookResult {
  const ledger = readLedger()
  const opinion = ledger.opinions.find((row) => Number(row.id) === Number(id))
  if (!opinion) return { ok: false, message: `没有找到编号为 ${id} 的现场意见` }
  if (opinion.state === '已送达') {
    return {
      ok: true,
      message: `现场意见 ${id} 已送达，保留原实测值 ${opinion.measuredValue} 米（${opinion.version}）`,
      id: opinion.id,
    }
  }
  opinion.state = '已送达'
  opinion.deliveredAt = (deliveredAt ?? '').trim() || today()
  saveLedger(ledger)
  return {
    ok: true,
    message: `现场意见 ${id} 已送达（${opinion.version}，${opinion.measuredValue} 米）`,
    id: opinion.id,
  }
}

/** 派发复核：同一交付单同段已有接管记录时不重复派发。 */
export function assignReview(input: {
  datapackId?: number
  segment?: string
  assignedTo?: string
} = {}): RoadbookResult {
  const ledger = readLedger()
  const datapackId = Number(input.datapackId ?? ROADBOOK_DATAPACK_ID)
  const segment = (input.segment ?? '东谷').trim() || '东谷'
  const existing = ledger.reviews.find((row) => row.datapackId === datapackId && row.segment === segment)
  if (existing) {
    return {
      ok: true,
      message: `交付单 ${datapackId} 的${segment}复核已接管，不再重复派发`,
      id: existing.id,
    }
  }
  const requiredVersion = latestReceived(ledger)
  const review: ReviewTask = {
    id: nextId(ledger.reviews),
    datapackId,
    segment,
    requiredVersion,
    originalVersion: requiredVersion,
    status: '待接管',
    assignedTo: (input.assignedTo ?? '').trim(),
    checkedVersion: null,
    measuredValue: '',
    opinionId: null,
    createdAt: today(),
    completedAt: '',
    checks: [],
    ledgerRef: deliveryRef(),
  }
  ledger.reviews.push(review)
  saveLedger(ledger)
  return { ok: true, message: `已派发交付单 ${datapackId} 的${segment}复核（要求 ${requiredVersion}）`, id: review.id }
}

/** 接班人接管：已接管的复核不会因重复收件再次派发。 */
export function takeOverReview(id: number, assignedTo = '接班人'): RoadbookResult {
  const ledger = readLedger()
  const review = ledger.reviews.find((row) => Number(row.id) === Number(id))
  if (!review) return { ok: false, message: `没有找到编号为 ${id} 的复核单` }
  if (review.status === '已完成') {
    return { ok: true, message: `复核 ${id} 已办结，无需再次接管`, id: review.id }
  }
  // 「需重新核对」的复核接管后仍保持该状态，直到按新版核对办结。
  review.status = review.status === '需重新核对' ? '需重新核对' : '已接管'
  review.assignedTo = assignedTo.trim() || '接班人'
  saveLedger(ledger)
  return { ok: true, message: `复核 ${id} 已由${review.assignedTo}接管，要求版本 ${review.requiredVersion}`, id: review.id }
}

function opinionSuffices(opinion: FieldOpinion, segment: string, version: RouteVersion): boolean {
  return opinion.state === '已送达' && opinion.segment === segment && opinion.version === version
}

/** 足以完成这笔核对的现场意见：已送达、同段、版本与要核对的版本一致。 */
export function sufficientOpinions(segment: string, version: RouteVersion): FieldOpinion[] {
  return readLedger().opinions.filter((row) => opinionSuffices(row, segment, version))
}

/** 不足以完成核对的候选意见，用于向经办人说明原因。 */
export function candidateOpinions(segment: string): FieldOpinion[] {
  return readLedger().opinions.filter((row) => row.segment === segment)
}

/**
 * 办结复核：按该复核单要求的版本核对，记录实际核对过的版本与实测值。
 * 现场意见必须已送达且版本一致；旧版本意见即使送达也不能顶替新版核对。
 */
export function completeReview(
  id: number,
  input: { measuredValue?: string; opinionId?: number } = {},
): RoadbookResult {
  const ledger = readLedger()
  const review = ledger.reviews.find((row) => Number(row.id) === Number(id))
  if (!review) return { ok: false, message: `没有找到编号为 ${id} 的复核单` }
  if (review.status === '已完成' && review.checkedVersion === review.requiredVersion) {
    return {
      ok: true,
      message: `复核 ${id} 已按 ${review.checkedVersion} 办结，保留实测 ${review.measuredValue} 米`,
      id: review.id,
    }
  }

  const required = review.requiredVersion
  let measured = (input.measuredValue ?? '').trim()
  let opinion = input.opinionId
    ? ledger.opinions.find((row) => row.id === Number(input.opinionId))
    : undefined
  if (!opinion && !measured) {
    opinion = ledger.opinions.find((row) => opinionSuffices(row, review.segment, required))
  }
  // 没有足够意见时，找一个同类已送达意见来说明差在哪里，而不是笼统报「没有」。
  if (!opinion) {
    opinion =
      ledger.opinions.find((row) => row.segment === review.segment && row.state === '已送达') ??
      ledger.opinions.find((row) => row.segment === review.segment)
  }
  if (!measured && opinion) measured = opinion.measuredValue
  const usable = Boolean(measured && opinion && opinionSuffices(opinion, review.segment, required))

  const check: ReviewCheck = {
    version: required,
    measuredValue: measured,
    opinionId: opinion ? opinion.id : null,
    checkedAt: today(),
    sufficient: usable,
    note: usable
      ? `按 ${required} 现场意见 ${opinion!.id} 完成核对，实测 ${measured} 米`
      : opinion
        ? `现场意见 ${opinion.id} 是 ${opinion.version}${opinion.state === '未交回' ? '、尚未交回' : '、已送达'}，不足以完成 ${required} 核对`
        : `没有可用的 ${required} 现场意见，无法完成 ${review.segment} 核对`,
  }
  review.checks.push(check)

  if (!usable) {
    if (review.status === '待接管') review.status = '已接管'
    saveLedger(ledger)
    return { ok: false, message: check.note, id: review.id }
  }

  review.status = '已完成'
  review.checkedVersion = required
  review.measuredValue = measured
  review.opinionId = opinion ? opinion.id : null
  review.completedAt = check.checkedAt
  syncReviewToLedger(review)
  saveLedger(ledger)
  return {
    ok: true,
    message: `复核 ${id} 已办结：${review.segment} 按 ${required} 实测 ${measured} 米（图册 ${formatSegmentValue(required, review.segment)}）`,
    id: review.id,
  }
}

/** 台账保留实际核对过的路线版本，不写最新收件版本。 */
function syncReviewToLedger(review: ReviewTask): void {
  const rows = listRows('datapack')
  const index = rows.findIndex((row) => String(row['登记编号'] ?? '') === review.ledgerRef)
  if (index < 0) return
  const label = review.checkedVersion === 'v2' ? 'v2 更正版' : 'v1 原版'
  const next = [...rows]
  next[index] = {
    ...rows[index],
    '生效版本': label,
    '附注': `${review.segment}终点复核已完成：实际核对 ${review.checkedVersion}，实测 ${review.measuredValue} 米`,
  }
  saveRows('datapack', next)
}

/** 待原班按新版重新核对的内容：列明段名和版本。 */
export function recheckItems() {
  const ledger = readLedger()
  const target = latestReceived(ledger)
  const items: Array<{
    segment: string
    version: RouteVersion
    reviewId: number
    datapackId: number
    reason: string
    expectedValue: string
    measuredValue: string
  }> = []
  for (const review of ledger.reviews) {
    if (review.status === '待接管') continue
    const base = review.checkedVersion ?? review.originalVersion
    const changed = changedSegments(base, target)
    if (!changed.some((item) => item.name === review.segment)) continue
    // 已完成但已按新版核对过、且新版之后没有更新的版本时，不用再列。
    if (review.status === '已完成' && base === target) continue
    items.push({
      segment: review.segment,
      version: target,
      reviewId: review.id,
      datapackId: review.datapackId,
      reason:
        review.status === '已完成'
          ? `已按 ${base} 核对过，新版 ${target} 该段高程已更正`
          : `接管时按 ${base} 准备，新版 ${target} 该段高程已更正`,
      expectedValue: formatSegmentValue(target, review.segment),
      measuredValue: review.measuredValue,
    })
  }
  return items
}

/** 图册台账全量：工作台「路线图册」页读取。 */
export function roadbookSnapshot() {
  const ledger = readLedger()
  return { ledger, recheck: recheckItems(), latest: latestReceived(ledger) }
}

export function resetRoadbook() {
  resetLedger()
  // 台账重置时把数据交付台账的相关行也恢复成种子状态。
  const seedRow = SEED_ROWS['datapack']?.find((row) => Number(row.id) === ROADBOOK_DATAPACK_ID)
  if (seedRow) {
    const rows = listRows('datapack')
    const index = rows.findIndex((row) => Number(row.id) === ROADBOOK_DATAPACK_ID)
    if (index >= 0) {
      const next = [...rows]
      next[index] = JSON.parse(JSON.stringify(seedRow))
      saveRows('datapack', next)
    }
  }
  return roadbookSnapshot()
}

export function seedLedger(): RoadbookLedger {
  return ROADBOOK_SEED
}
