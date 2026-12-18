import { describe, expect, it } from 'vitest'
import { trailCue } from './trail'

describe('下一步引导', () => {
  it('从收录走到初芽邮戳、森林和可选战斗', () => {
    expect(trailCue({ plants: 0 })?.reward).toContain('初芽邮戳')
    expect(trailCue({ plants: 1, observed: false })?.next).toContain('观察叶片')
    expect(trailCue({ plants: 1, observed: true, stamp: false })?.reward).toContain('初芽邮戳')
    expect(trailCue({ plants: 1, observed: true, stamp: true, forestOffered: true })?.reward).toContain('翡翠邮戳')
    expect(trailCue({ plants: 1, observed: true, stamp: true, forestOffered: true, forestStamp: true })?.next).toContain('可选')
    expect(trailCue({
      plants: 1, observed: true, stamp: true, forestStamp: true, cardBack: true
    })).toBeNull()
  })
})
