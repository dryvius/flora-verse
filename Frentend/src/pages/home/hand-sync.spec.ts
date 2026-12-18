import { describe, expect, it } from 'vitest'
import { createHandSync } from './hand-sync'

describe('后台刷新', () => {
  it('刷新期间仍可开始操作，旧回包不能覆盖', () => {
    const sync = createHandSync()
    const background = sync.background()
    const action = sync.action()
    expect(sync.background()).toBeNull()
    expect(sync.fresh(background ?? -1)).toBe(false)
    expect(sync.fresh(action ?? -1)).toBe(true)
    expect(sync.end(action ?? -1)).toBe(true)
    expect(sync.background()).not.toBeNull()
  })

  it('两次后台拉取编号不同，先返回的结果不能覆盖后一次', () => {
    const sync = createHandSync()
    const first = sync.background()
    const second = sync.background()
    expect(first).not.toBe(second)
    expect(sync.fresh(first ?? -1)).toBe(false)
    expect(sync.fresh(second ?? -1)).toBe(true)
  })

  it('切账号后旧操作不再挡住拉取，旧结束也不能解锁新操作', () => {
    const sync = createHandSync()
    const action = sync.action()
    expect(sync.background()).toBeNull()
    sync.reset()
    expect(sync.fresh(action ?? -1)).toBe(false)
    expect(sync.background()).not.toBeNull()
    const newer = sync.action()
    expect(newer).not.toBeNull()
    expect(sync.end(action ?? -1)).toBe(false)
    expect(sync.fresh(newer ?? -1)).toBe(true)
    expect(sync.end(newer ?? -1)).toBe(true)
  })
})
