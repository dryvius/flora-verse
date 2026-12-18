import { describe, expect, it } from 'vitest'
import { allowNewCapture, heldKey } from './capture-gate'

describe('待核对收录', () => {
  const intent = { idempotencyKey: 'journal-photo' }

  it('可以离开页面，原键还在，新的收录入口被拦住', () => {
    expect(allowNewCapture(intent)).toBe(false)
    expect(heldKey(intent)).toBe('journal-photo')
    expect(allowNewCapture(null)).toBe(true)
    expect(heldKey(null)).toBeNull()
  })
})
