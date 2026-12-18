import { computed, ref } from 'vue'
import type { Journal } from '../prototype/cloud'

export const destinations = ['营地', '收藏', '探索', '冒险', '好友'] as const
export type Destination = typeof destinations[number]
export type Screen = Exclude<Destination, '探索'>

export function recentDiscoveries(book?: Journal) {
  const seen = new Set<string>()
  return (book?.instances ?? []).filter(card => {
    if (seen.has(card.speciesId)) return false
    seen.add(card.speciesId)
    return true
  }).reverse().slice(0, 3)
}

export function useJourney() {
  const tab = ref<Screen>('营地')
  const exploring = ref(false)
  const section = ref('卡册')
  const scroll = ref<Record<string, number>>({})
  const position = computed(() => tab.value === '收藏' ? section.value : tab.value)

  function visit(next: Destination) {
    exploring.value = next === '探索'
    if (next !== '探索') tab.value = next
  }
  function resetJourney() {
    visit('营地')
    section.value = '卡册'
    scroll.value = {}
  }
  return { tab, exploring, section, scroll, position, visit, resetJourney }
}
