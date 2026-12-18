import { describe, expect, it } from 'vitest'
import { maturityMs, plants, useJournal, type Archive } from './journal'

function device() {
  let saved: Archive | undefined
  return () => {
    const journal = useJournal(data => { saved = JSON.parse(JSON.stringify(data)) })
    if (saved) journal.restore(saved)
    return journal
  }
}

function capture(j: ReturnType<typeof useJournal>, photo: string) {
  j.navigate('探索')
  j.photo.value = photo
  return j.confirm(plants[0])
}

describe('P1 向日葵', () => {
  it('C01/C02 重启后同种独立昵称、相遇与照片，重复提交不发卡', () => {
    const open = device()
    const j = open()
    capture(j, 'a')
    j.rename('朝阳')
    expect(j.confirm(plants[0])).toBe(false)
    expect(open().cards.value).toMatchObject([{ photo: 'a', nickname: '朝阳' }])
    capture(j, 'b')
    j.rename('小满')
    const restored = open()
    expect(restored.cards.value).toMatchObject([
      { photo: 'a', nickname: '朝阳', sequence: 1, bonus: 30000 },
      { photo: 'b', nickname: '小满', sequence: 2, bonus: 0 }
    ])
    expect(restored.company.value.map(c => c.id)).toEqual([1])
    expect(restored.recent.value.map(c => c.photo)).toEqual(['a'])
  })

  it('C03 取消无记录，草稿重开后确认才计入收藏', () => {
    const open = device()
    const j = open()
    j.navigate('探索')
    j.photo.value = 'discard'
    j.navigate('收藏')
    expect(open().drafts.value).toHaveLength(0)
    j.navigate('探索')
    j.saveDraft({ photo: 'pending', pickedAt: 123 })
    const resumed = open()
    expect(resumed.cards.value).toHaveLength(0)
    resumed.navigate('探索')
    resumed.photo.value = 'pending'
    resumed.confirm(plants[0], resumed.drafts.value[0]!)
    expect(open().drafts.value).toHaveLength(0)
    expect(open().cards.value).toMatchObject([{ photo: 'pending', pickedAt: 123 }])
  })

  it('G01 未同行离线成长，时钟回拨不倒退，复读封顶', () => {
    const open = device()
    const j = open()
    capture(j, 'a')
    j.toggleCompany()
    const start = j.selected.value!.confirmedAt
    j.tick(start + maturityMs / 2)
    const next = open()
    next.tick(start)
    expect(next.cards.value[0]?.growth).toBe(50)
    next.tick(start + maturityMs * 2)
    expect(open().cards.value[0]?.growth).toBe(100)
    expect(open().company.value).toHaveLength(0)
  })

  it('写入失败保留提交，重试只生成一条相遇', () => {
    let fail = true
    const j = useJournal(() => { if (fail) throw new Error('quota') })
    expect(capture(j, 'a')).toBe(false)
    expect(j.photo.value).toBe('a')
    expect(j.cards.value).toHaveLength(0)
    fail = false
    expect(j.confirm(plants[0])).toBe(true)
    expect(j.cards.value).toHaveLength(1)
  })
})
