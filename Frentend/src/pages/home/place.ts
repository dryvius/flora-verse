import type { ForestChapter } from './forest'
import type { Screen } from './journey'
import { readStorage, removeStorage, writeStorage } from '@/utils/storage'

export const PLACE_KEY = 'floraverse.home.place'

const TABS: readonly Screen[] = ['营地', '收藏', '冒险', '好友']
const SECTIONS: readonly string[] = ['卡册', '图鉴', '套装', '相遇']
const CHAPTERS: readonly ForestChapter[] = ['meadow', 'forest']

export interface HomePlace {
  owner: string
  tab: Screen
  section: string
  chapter: ForestChapter
}

export function savePlace(place: HomePlace): void {
  const stored: HomePlace = {
    owner: place.owner,
    tab: place.tab,
    section: place.section,
    chapter: place.chapter
  }
  writeStorage(PLACE_KEY, stored)
}

export function takePlace(owner: string): HomePlace | null {
  const raw = readStorage<Partial<HomePlace>>(PLACE_KEY)
  removeStorage(PLACE_KEY)
  if (!raw || raw.owner !== owner) return null
  if (!TABS.includes(raw.tab as Screen)) return null
  if (!SECTIONS.includes(raw.section ?? '')) return null
  if (!CHAPTERS.includes(raw.chapter as ForestChapter)) return null
  return {
    owner,
    tab: raw.tab as Screen,
    section: raw.section ?? '卡册',
    chapter: raw.chapter as ForestChapter
  }
}

export function discardPlace(): void {
  removeStorage(PLACE_KEY)
}
