import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it } from 'vitest'
import { AuthStatus } from '@/enums/auth-status'
import { useUserStore } from '@/stores/user-store'
import { resetUniMock } from '@/test/uni-mock'
import { hasAuthenticatedSession } from '@/utils/private-access'

describe('私有页面登录态', () => {
  beforeEach((): void => {
    resetUniMock()
    setActivePinia(createPinia())
  })

  it.each([AuthStatus.Guest, AuthStatus.Bootstrapping, AuthStatus.Unavailable])('拒绝未确认的身份 %s', status => {
    useUserStore().authStatus = status
    expect(hasAuthenticatedSession()).toBe(false)
  })

  it('只允许当前已认证身份，退出后立即失效', () => {
    const store = useUserStore()
    store.authStatus = AuthStatus.Authenticated
    expect(hasAuthenticatedSession()).toBe(true)
    store.authStatus = AuthStatus.Guest
    expect(hasAuthenticatedSession()).toBe(false)
  })
})
