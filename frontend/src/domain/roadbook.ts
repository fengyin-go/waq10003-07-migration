import type { RouteVersion, RouteVersionInfo, SegmentProfile } from '@/data/roadbook-types'

// 图册版本以主站补发的更正版为准：v1 是外业组已领取的旧版，v2 把东谷终点改为 131 米。
// 现场 public/profile.js 里有一份同样的高程表，两处需一起改。
export const ROADBOOK_VERSIONS: Record<RouteVersion, RouteVersionInfo> = {
  v1: {
    label: 'v1 原版',
    note: '外业组已领取的旧版本',
    segments: [
      { name: '北坡', start: 116, finish: 238 },
      { name: '山脊', start: 238, finish: 351 },
      { name: '东谷', start: 351, finish: 127 },
    ],
  },
  v2: {
    label: 'v2 更正版',
    note: '主站补发，东谷终点改为 131 米',
    segments: [
      { name: '北坡', start: 116, finish: 238 },
      { name: '山脊', start: 238, finish: 351 },
      { name: '东谷', start: 351, finish: 131 },
    ],
  },
}

export function normalizeVersion(raw: unknown): RouteVersion {
  const value = String(raw ?? '').trim().toLowerCase()
  if (value === 'v2' || value === '2' || value === '更正版' || value === '新版' || value === '131') {
    return 'v2'
  }
  return 'v1'
}

export function versionInfo(version: RouteVersion): RouteVersionInfo {
  return ROADBOOK_VERSIONS[version]
}

export function segmentProfile(version: RouteVersion, segment: string): SegmentProfile | undefined {
  return ROADBOOK_VERSIONS[version].segments.find((item) => item.name === segment)
}

/** 两个版本之间高程有变化的段，用来生成「按新版重新核对」清单。 */
export function changedSegments(from: RouteVersion, to: RouteVersion): SegmentProfile[] {
  if (from === to) return []
  return ROADBOOK_VERSIONS[to].segments.filter((next) => {
    const previous = segmentProfile(from, next.name)
    return !previous || previous.start !== next.start || previous.finish !== next.finish
  })
}

export function latestVersion(receiptVersions: RouteVersion[]): RouteVersion {
  return receiptVersions.includes('v2') ? 'v2' : 'v1'
}

export function formatSegmentValue(version: RouteVersion, segment: string): string {
  const profile = segmentProfile(version, segment)
  return profile ? `${profile.start} 至 ${profile.finish} 米` : ''
}
