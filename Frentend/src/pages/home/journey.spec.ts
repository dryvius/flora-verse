import { describe, expect, it } from 'vitest'
import { destinations, recentDiscoveries, useJourney } from './journey'
import type { Journal } from '../prototype/cloud'

describe('五入口', () => {
  it('探索覆盖来源，返回后仍在原套装位置', () => {
    const j = useJourney()
    expect(destinations).toEqual(['营地','收藏','探索','冒险','好友'])
    expect(j.tab.value).toBe('营地')
    j.visit('收藏')
    j.section.value = '套装'
    j.scroll.value[j.position.value] = 240
    j.visit('探索')
    expect(j.exploring.value).toBe(true)
    expect(j.tab.value).toBe('收藏')
    j.visit('冒险')
    expect(j.exploring.value).toBe(false)
    j.visit('收藏')
    expect(j.position.value).toBe('套装')
    expect(j.scroll.value[j.position.value]).toBe(240)
  })
  it('切账号清理导航和滚动位置', () => {
    const j = useJourney()
    j.visit('好友')
    j.scroll.value['好友'] = 60
    j.visit('探索')
    j.resetJourney()
    expect(j.tab.value).toBe('营地')
    expect(j.exploring.value).toBe(false)
    expect(j.scroll.value).toEqual({})
  })
  it('最近发现按首次相遇倒序，重拍不置顶', () => {
    const instances = ['rose', 'cactus', 'sunflower', 'dandelion', 'rose'].map(speciesId => ({speciesId}))
    expect(recentDiscoveries({instances} as Journal).map(c => c.speciesId))
      .toEqual(['dandelion','sunflower','cactus'])
  })
})
