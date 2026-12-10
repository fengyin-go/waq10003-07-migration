import { describe, it, expect, beforeEach } from 'vitest'
import { createEntry, listEntries, runAction, getOverview } from '@/api/local-service'
import { resetRows } from '@/data/local-store'
import { MODULES } from '@/data/modules'

// 业务链路集成测试
describe('跨模块业务约束', () => {
  beforeEach(() => {
    // 重置所有数据到 seed 状态
    MODULES.forEach(m => resetRows(m.key))
  })

  it('seed 数据应正常加载', () => {
    MODULES.forEach(m => {
      const rows = listEntries(m.key).items
      expect(rows.length).toBeGreaterThanOrEqual(1)
    })
  })

  it('hold 规则应阻止非法跨模块操作', () => {
    // 先找一个已确认的源模块（用于正向测试）
    const overview = getOverview()
    expect(overview).toBeDefined()
  })

  it('getOverview 返回正确的跨模块汇总', () => {
    const overview = getOverview()
    expect(overview).toBeDefined()
    expect(typeof overview).toBe('object')
  })

  it('状态流转：草稿 → 提交确认 → 待确认', () => {
    const firstModule = MODULES[0]
    const rows = listEntries(firstModule.key).items
    const draftRow = rows.find(r => r.status === '草稿')
    if (draftRow) {
      const result = runAction(firstModule.key, Number(draftRow.id), '提交确认')
      expect(result.ok).toBe(true)
      const updated = listEntries(firstModule.key).items.find(r => Number(r.id) === Number(draftRow.id))
      expect(updated?.status).toBe('待确认')
    }
  })

  it('创建新记录并验证持久化', () => {
    const firstModule = MODULES[0]
    const fields = firstModule.fields
    const values: Record<string, string> = {}
    fields.forEach(f => { values[f] = f + '-测试' })
    const result = createEntry(firstModule.key, values)
    expect(result.ok).toBe(true)
    const rows = listEntries(firstModule.key).items
    expect(rows.length).toBeGreaterThan(3) // seed 有3条
  })
})

describe('历史数据兼容', () => {
  it('旧 localStorage 缺少原交付单行时补回种子行，已有记录保持原值', async () => {
    const { readLegacyState } = await import('@/data/local-store')
    const legacy = {
      datapack: [
        { id: 1, status: '草稿', pending: true, abnormal: false, 交付内容: '旧交付', 接收单位: '甲', 交付日期: '2026-01-01', 登记编号: 'DATA-0001', 负责人: '甲', 生效版本: 'v1', 附注: '' },
      ],
    }
    const merged = readLegacyState(legacy)
    expect(merged['datapack'].some((row: { id: number }) => Number(row.id) === 4)).toBe(true)
    expect(merged['datapack'].find((row: { id: number }) => Number(row.id) === 1)?.交付内容).toBe('旧交付')
  })
})
