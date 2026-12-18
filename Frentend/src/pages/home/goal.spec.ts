import { describe, expect, it } from 'vitest'
import { nextGoal } from './goal'

describe('套装目标', () => {
  it('离开取景后不保留上一页的目标', () => {
    expect(nextGoal('仙人掌', true)).toBe('仙人掌')
    expect(nextGoal('仙人掌', false)).toBe('')
  })
})
