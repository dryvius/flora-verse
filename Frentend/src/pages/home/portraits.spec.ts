import { describe, expect, it } from 'vitest'
import { portraitClass } from './portraits'

const drawn = [
  'spc_helianthus_annuus',
  'spc_opuntia_dillenii',
  'spc_taraxacum_mongolicum',
  'spc_rosa_rugosa',
] as const

describe('物种立绘', () => {
  it('四种已补图物种与向导返回类名', () => {
    for (const species of drawn) expect(portraitClass(species)).toBe(species)
    expect(portraitClass('guide')).toBe('guide')
  })

  it('未知物种与原型链名称不算已补图', () => {
    expect(portraitClass('spc_unknown')).toBeUndefined()
    expect(portraitClass('constructor')).toBeUndefined()
    expect(portraitClass('toString')).toBeUndefined()
  })
})
