import { describe, it, expect } from 'vitest'
import { ability, brightness, climate, syncsHand } from './world'

describe('采集与环境', () => {
  it('判断光斑时忽略透明像素和孤立亮点', () => {
    const dark = Array(10).fill([40,40,40,255]).flat()
    expect(brightness([...dark,255,255,255,255])).toBe(40)
    expect(brightness([...dark,255,255,255,0])).toBe(40)
    expect(brightness([...dark,...Array(5).fill([220,220,220,255]).flat()])).toBe(220)
    expect(brightness([])).toBe(0)
  })
  it('按本机时段切换，手选雨景独立于时间', () => {
    expect(climate('随时段',5)).toBe('夜间')
    expect(climate('随时段',6)).toBe('晴天')
    expect(climate('随时段',19)).toBe('夜间')
    expect(climate('雨景',22)).toBe('雨景')
  })
  it('采光、滋养和晨曦穿戴成功后刷新手札', () => {
    expect(syncsHand('collect')).toBe(true)
    expect(syncsHand('nourish')).toBe(true)
    expect(syncsHand('equipDawn')).toBe(true)
    expect(syncsHand('equipBase')).toBe(true)
    expect(syncsHand('observe')).toBe(false)
    expect(syncsHand('turn')).toBe(false)
    expect(syncsHand('skill')).toBe(false)
    expect(syncsHand('forestBroad')).toBe(false)
    expect(syncsHand('forestNeedle')).toBe(false)
    expect(syncsHand('forestSplit')).toBe(false)
  })
  it('角色技能预览可用，未知物种使用通用技能', () => {
    expect(ability('spc_helianthus_annuus')).toContain('阳光馈赠')
    expect(ability('spc_opuntia_dillenii')).toContain('荆棘屏障')
    expect(ability('spc_taraxacum_mongolicum')).toContain('随风而行')
    expect(ability('spc_rosa_rugosa')).toContain('绯红荆棘')
    expect(ability('other')).toContain('林间微光')
  })
})
