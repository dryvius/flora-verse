import { describe, expect, it } from 'vitest'
import { dawnCard, seedlingHint, showDawnCard, wearsDawn, type DawnPartner, type DawnWorld } from './dawn'

const sunflower: DawnPartner = { speciesId: 'spc_helianthus_annuus', growth: 100 }
const rose: DawnPartner = { speciesId: 'spc_rosa_rugosa', growth: 100 }
const offered: DawnWorld = { sunlightTotal: 1, dawnUnlocked: false, stamp: false }

describe('晨曦向日葵', () => {
  it('旧接口不显示形态卡，只有向日葵在新字段下显示', () => {
    expect(showDawnCard(sunflower.speciesId, { stamp: true })).toBe(false)
    expect(showDawnCard(sunflower.speciesId, undefined)).toBe(false)
    expect(showDawnCard(rose.speciesId, offered)).toBe(false)
    expect(showDawnCard(sunflower.speciesId, { sunlightTotal: 0 })).toBe(false)
    expect(showDawnCard(sunflower.speciesId, { dawnUnlocked: false })).toBe(false)
    expect(showDawnCard(sunflower.speciesId, { sunlightTotal: 0, dawnUnlocked: false })).toBe(true)
  })

  it('展示累计采光 3 次、剩余、邮戳替代途径和永久解锁', () => {
    const card = dawnCard(sunflower, { sunlightTotal: 1, dawnUnlocked: false, stamp: false }, false)
    expect(card?.progress).toBe('账号累计采光 1 / 3')
    expect(card?.remaining).toBe('剩余 2 次')
    expect(card?.alternate).toBe('替代途径 · 初芽原野邮戳')
    expect(card?.permanence).toBe('永久解锁 · 未达成')
    expect(card?.note).toBe('累计采光满 3 次或获得初芽原野邮戳后永久解锁。')
    expect(card?.action).toBeUndefined()

    const stamped = dawnCard(sunflower, { sunlightTotal: 1, dawnUnlocked: true, stamp: true }, false)
    expect(stamped?.progress).toBe('账号累计采光 1 / 3')
    expect(stamped?.remaining).toBe('已解锁，无需再采光')
    expect(stamped?.alternate).toContain('初芽原野邮戳')
    expect(stamped?.alternate).toContain('已获得')
    expect(stamped?.permanence).toBe('永久解锁 · 已达成')
    expect(stamped?.note).toContain('不消耗日光')
  })

  it('采光次数按非负整数计，超过目标后改记累计次数', () => {
    expect(dawnCard(sunflower, { sunlightTotal: 3.9, dawnUnlocked: false }, false)?.progress).toBe('账号累计采光 3 / 3')
    expect(dawnCard(sunflower, { sunlightTotal: 3.9, dawnUnlocked: false }, false)?.remaining).toBe('剩余 0 次')
    expect(dawnCard(sunflower, { sunlightTotal: 5, dawnUnlocked: true }, false)?.progress).toBe('账号累计采光 5 次')
    expect(dawnCard(sunflower, { sunlightTotal: 5, dawnUnlocked: false, stamp: true }, false)?.remaining).toBe('已解锁，无需再采光')
    expect(dawnCard(sunflower, { sunlightTotal: -2, dawnUnlocked: false }, false)?.progress).toBe('账号累计采光 0 / 3')
    expect(dawnCard(sunflower, { sunlightTotal: Number.NaN, dawnUnlocked: true }, false)?.progress).toBe('账号累计采光 0 / 3')
  })

  it('解锁后的成熟体可切换，幼苗回看不给穿戴动作', () => {
    const wear = dawnCard({ ...sunflower, dawnEquipped: false }, { sunlightTotal: 3, dawnUnlocked: true }, false)
    expect(wear?.action).toBe('equipDawn')
    expect(wear?.actionLabel).toBe('穿上晨曦')
    const base = dawnCard({ ...sunflower, dawnEquipped: true }, { sunlightTotal: 3, dawnUnlocked: true }, false)
    expect(base?.action).toBe('equipBase')
    expect(base?.actionLabel).toBe('换回原貌')
    const lookback = dawnCard({ ...sunflower, dawnEquipped: true }, { sunlightTotal: 3, dawnUnlocked: true }, true)
    expect(lookback?.action).toBeUndefined()
    expect(lookback?.note).toContain('回看幼苗不会更改穿戴')
    const seedling = dawnCard({ ...sunflower, growth: 40, dawnEquipped: true }, { sunlightTotal: 3, dawnUnlocked: true }, false)
    expect(seedling?.action).toBeUndefined()
    expect(seedling?.note).toContain('成熟后可自由切换原貌和晨曦')
  })

  it('只有已穿戴的成熟向日葵显示晨曦，回看时不显示', () => {
    expect(wearsDawn({ ...sunflower, dawnEquipped: true })).toBe(true)
    expect(wearsDawn({ ...sunflower, dawnEquipped: true }, true)).toBe(false)
    expect(wearsDawn({ ...sunflower, growth: 99, dawnEquipped: true })).toBe(false)
    expect(wearsDawn({ ...sunflower, dawnEquipped: false })).toBe(false)
    expect(wearsDawn(sunflower)).toBe(false)
    expect(wearsDawn({ ...rose, dawnEquipped: true })).toBe(false)
  })

  it('所有未成熟伙伴提示离线也成长', () => {
    expect(seedlingHint(0)).toBe('离线也成长')
    expect(seedlingHint(99)).toBe('离线也成长')
    expect(seedlingHint(100)).toBeUndefined()
  })
})
