import { describe, expect, it } from 'vitest'
import { journalPhase } from './ledger'

describe('手札状态', () => {
  it('加载中和失败都不是空档', () => {
    expect(journalPhase({ authenticated: true, loaded: false, failed: false, count: 0 })).toBe('loading')
    expect(journalPhase({ authenticated: true, loaded: false, failed: true, count: 0 })).toBe('failed')
    expect(journalPhase({ authenticated: true, loaded: true, failed: false, count: 0 })).toBe('empty')
    expect(journalPhase({ authenticated: true, loaded: true, failed: true, count: 2 })).toBe('ready')
    expect(journalPhase({ authenticated: false, loaded: false, failed: true, count: 0 })).toBe('guest')
  })
})
