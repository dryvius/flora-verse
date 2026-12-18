import { describe, expect, it } from 'vitest'
import { plants, useJournal, type Plant } from './journal'

function setup() {
  const journal = useJournal()
  function capture(plant: Plant, path: string) {
    journal.navigate('探索')
    journal.photo.value = path
    journal.confirm(plant)
  }
  return { ...journal, capture }
}

describe('P0 试玩手札', () => {
  it('U01 探索取消保留来源，冒险不打开取景', () => {
    const j = setup()
    expect(j.tab.value).toBe('营地')
    j.navigate('冒险')
    expect(j.exploring.value).toBe(false)
    j.navigate('探索')
    expect(j.exploring.value).toBe(true)
    j.photo.value = 'temp'
    j.navigate(j.tab.value)
    expect(j.tab.value).toBe('冒险')
    expect(j.photo.value).toBe('')
    expect(j.cards.value).toHaveLength(0)
  })

  it('同种多卡分别关联原照，最近发现按首次收录倒序', () => {
    const j = setup()
    j.capture(plants[0], 'a')
    j.confirm(plants[0])
    j.capture(plants[1], 'b')
    j.capture(plants[0], 'c')
    expect(j.cards.value.map(c => c.photo)).toEqual(['a', 'b', 'c'])
    expect(j.recent.value.map(c => c.photo)).toEqual(['b', 'a'])
    expect(j.company.value.map(c => c.photo)).toEqual(['a'])
    expect(setup().cards.value).toHaveLength(0)
  })

  it('U02 满员取消不改位，指定替换后可清空同行并保留卡册', () => {
    const j = setup()
    plants.forEach((plant, index) => {
      j.capture(plant, plant.name)
      if (index) j.toggleCompany()
    })
    expect(j.replacing.value).toBe(true)
    j.replacing.value = false
    j.replace(2)
    expect(j.company.value.map(c => c.id)).toEqual([1, 2, 3])
    j.toggleCompany()
    j.replace(2)
    expect(j.company.value.map(c => c.id)).toEqual([1, 4, 3])
    for (const card of [...j.company.value]) {
      j.selected.value = card
      j.toggleCompany()
    }
    expect(j.company.value).toHaveLength(0)
    expect(j.cards.value).toHaveLength(4)
  })
})
