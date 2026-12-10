import { SEED_ROWS } from './seed'
import type { EntryRow } from './types'

// 本地持久化：数据放在 localStorage 里，刷新、关掉再打开都还在。
const STORAGE_KEY = 'survey-station:entries'

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T
}

function readStorage(): Record<string, EntryRow[]> {
  const fallback = clone(SEED_ROWS)
  if (typeof window === 'undefined' || !window.localStorage) {
    return fallback
  }
  const raw = window.localStorage.getItem(STORAGE_KEY)
  if (!raw) {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(fallback))
    return fallback
  }
  try {
    const parsed = JSON.parse(raw) as Record<string, EntryRow[]>
    const merged = mergeLegacy(parsed)
    if (JSON.stringify(merged) !== JSON.stringify(parsed)) {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(merged))
    }
    return merged
  } catch {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(fallback))
    return fallback
  }
}

/** 兼容升级前已存下的老数据：图册功能依赖的原数据交付单行如果缺失就补回种子行，
 *  已有记录的字段一律保留原值。 */
function mergeLegacy(parsed: Record<string, EntryRow[]>): Record<string, EntryRow[]> {
  const fallback = clone(SEED_ROWS)
  const merged = { ...fallback, ...parsed }
  const seedPacks = SEED_ROWS['datapack'] ?? []
  const rows = merged['datapack'] ?? []
  const missing = seedPacks.filter(
    (seed) => !rows.some((row) => Number(row.id) === Number(seed.id)),
  )
  if (missing.length) {
    merged['datapack'] = [...rows, ...clone(missing)].sort(
      (a, b) => Number(a.id) - Number(b.id),
    )
  }
  return merged
}

/** 供兼容测试使用：把一份旧形状的持久化数据并入当前种子。 */
export function readLegacyState(raw: unknown): Record<string, EntryRow[]> {
  return mergeLegacy((raw ?? {}) as Record<string, EntryRow[]>)
}

let cache: Record<string, EntryRow[]> | null = null

export function allRows(): Record<string, EntryRow[]> {
  if (cache === null) {
    cache = readStorage()
  }
  return cache
}

export function listRows(key: string): EntryRow[] {
  return allRows()[key] ?? []
}

export function saveRows(key: string, rows: EntryRow[]): void {
  const next = { ...allRows(), [key]: rows }
  cache = next
  if (typeof window !== 'undefined' && window.localStorage) {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
  }
}

export function resetRows(key: string): EntryRow[] {
  const rows = clone(SEED_ROWS[key] ?? [])
  saveRows(key, rows)
  return rows
}

export function storageKey(): string {
  return STORAGE_KEY
}
