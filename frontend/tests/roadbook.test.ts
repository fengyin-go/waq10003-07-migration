import { beforeEach, describe, expect, it } from 'vitest'

import {
  ROADBOOK_DATAPACK_ID,
  assignReview,
  completeReview,
  deliverOpinion,
  receiveCopy,
  recheckItems,
  resetRoadbook,
  roadbookSnapshot,
  takeOverReview,
} from '@/api/roadbook-service'
import { listRows } from '@/data/local-store'
import { loadLegacyLedger, resetLedger } from '@/data/roadbook-store'
import { ROADBOOK_VERSIONS } from '@/domain/roadbook'

function addOpinion(segment: string, version: 'v1' | 'v2', measuredValue: string) {
  const ledger = roadbookSnapshot().ledger
  const id = Math.max(0, ...ledger.opinions.map((row) => row.id)) + 1
  ledger.opinions.push({
    id,
    segment,
    version,
    measuredValue,
    author: '外业组',
    note: '',
    state: '未交回',
    createdAt: '2026-12-09',
    deliveredAt: '',
  })
  return id
}

describe('现场路线图册与数据交付台账', () => {
  beforeEach(() => {
    resetLedger()
    resetRoadbook()
  })

  it('图册版本：v1 东谷 127 米，v2 更正为 131 米', () => {
    expect(ROADBOOK_VERSIONS.v1.segments.find((item) => item.name === '东谷')).toEqual({
      name: '东谷',
      start: 351,
      finish: 127,
    })
    expect(ROADBOOK_VERSIONS.v2.segments.find((item) => item.name === '东谷')).toEqual({
      name: '东谷',
      start: 351,
      finish: 131,
    })
  })

  it('旧版本现场意见后到也不能完成 v2 核对', () => {
    const result = deliverOpinion(1)
    expect(result.ok).toBe(true)
    expect(result.message).toContain('127')

    const done = completeReview(1)
    expect(done.ok).toBe(false)
    expect(done.message).toContain('不足以完成 v2 核对')
    const review = roadbookSnapshot().ledger.reviews.find((row) => row.id === 1)!
    expect(review.status).toBe('已接管')
    expect(review.checkedVersion).toBeNull()
    expect(review.checks.at(-1)?.sufficient).toBe(false)
    // 现场意见保留原实测值
    expect(roadbookSnapshot().ledger.opinions.find((row) => row.id === 1)?.measuredValue).toBe('127')
  })

  it('补收 v2 现场意见后按新版办结，台账与复核都记录实际核对版本', () => {
    const opinionId = addOpinion('东谷', 'v2', '131')
    expect(deliverOpinion(opinionId).ok).toBe(true)

    const result = completeReview(1)
    expect(result.ok).toBe(true)

    const review = roadbookSnapshot().ledger.reviews.find((row) => row.id === 1)!
    expect(review.status).toBe('已完成')
    expect(review.checkedVersion).toBe('v2')
    expect(review.measuredValue).toBe('131')

    const row = listRows('datapack').find((item) => Number(item.id) === ROADBOOK_DATAPACK_ID)!
    expect(row['生效版本']).toBe('v2 更正版')
    expect(String(row['附注'])).toContain('实际核对 v2')
  })

  it('待按新版重新核对的内容列明段名和版本，已核过的保留原实测值', () => {
    // 先用 v1 意见在 v1 下办结不了 v2，改造成已按 v1 办结的历史记录
    const ledger = roadbookSnapshot().ledger
    ledger.reviews.push({
      id: 9,
      datapackId: ROADBOOK_DATAPACK_ID,
      segment: '东谷',
      requiredVersion: 'v1',
      originalVersion: 'v1',
      status: '已完成',
      assignedTo: '外业组',
      checkedVersion: 'v1',
      measuredValue: '127',
      opinionId: 1,
      createdAt: '2026-09-05',
      completedAt: '2026-09-06',
      checks: [],
      ledgerRef: 'DATA-0004',
    })
    const items = recheckItems()
    const item = items.find((row) => row.reviewId === 9)
    expect(item).toBeDefined()
    expect(item!.segment).toBe('东谷')
    expect(item!.version).toBe('v2')
    expect(item!.measuredValue).toBe('127')
    expect(item!.expectedValue).toContain('131')
  })

  it('重复收到同一份资料不重复登记、不多派复核', () => {
    receiveCopy({ copyId: 'MAIN-V2', version: 'v2', source: '主站补发' })
    const after = roadbookSnapshot()
    expect(after.ledger.receipts.filter((row) => row.copyId === 'MAIN-V2')).toHaveLength(1)
    expect(after.ledger.reviews).toHaveLength(1)

    const assigned = assignReview({ datapackId: ROADBOOK_DATAPACK_ID, segment: '东谷' })
    expect(assigned.id).toBe(1)
    expect(roadbookSnapshot().ledger.reviews).toHaveLength(1)

    const takeover = takeOverReview(1, '接班人')
    expect(takeover.ok).toBe(true)
    expect(roadbookSnapshot().ledger.reviews.filter((row) => row.datapackId === ROADBOOK_DATAPACK_ID)).toHaveLength(1)
  })

  it('收件结果同步数据交付台账只更新同一行', () => {
    receiveCopy({ copyId: 'FIELD-V3', version: 'v1', source: '外业组领取' })
    const rows = listRows('datapack').filter((row) => Number(row.id) === ROADBOOK_DATAPACK_ID)
    expect(rows).toHaveLength(1)
    expect(String(rows[0]['附注'])).toContain('FIELD-V3')
    expect(rows[0]['生效版本']).toBe('v1 原版')
  })

  it('兼容历史收件记录：旧字段名与布尔交回状态可读', () => {
    const legacy = loadLegacyLedger({
      receipts: [
        { 收件编号: 'OLD-1', 版本: 'v1', 日期: '2026-08-01', 来源: '旧台账' },
        { 副本编号: 'OLD-2', version: 'v2', receivedAt: '2026-11-01' },
      ],
      opinions: [{ 段名: '东谷', 版本: 'v1', 实测值: '127', delivered: false }],
    })
    expect(legacy.receipts).toHaveLength(2)
    expect(legacy.receipts[0].copyId).toBe('OLD-1')
    expect(legacy.receipts[1].version).toBe('v2')
    expect(legacy.opinions[0].state).toBe('未交回')
  })
})
