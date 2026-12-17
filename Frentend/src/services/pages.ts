import type { PageQuery, PageResult } from '@/types/api'

// Collect complete groups even when a species spans several pages.
export async function allPages<T>(fetchPage: (query: PageQuery) => Promise<PageResult<T>>): Promise<T[]> {
  const rows: T[] = []
  for (let page = 1; ; page++) {
    const result = await fetchPage({ page, pageSize: 50 })
    rows.push(...result.items)
    if (rows.length >= result.total || !result.items.length) return rows
  }
}
