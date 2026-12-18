import { describe, expect, it } from 'vitest'
import { keepPolling } from '@/utils/session-poll'

describe('会话轮询', () => {
  it('离开前台或账号已退出时停止', () => {
    expect(keepPolling('usr_a', true)).toBe(true)
    expect(keepPolling('usr_a', false)).toBe(false)
    expect(keepPolling(undefined, true)).toBe(false)
    expect(keepPolling('', true)).toBe(false)
  })
})
