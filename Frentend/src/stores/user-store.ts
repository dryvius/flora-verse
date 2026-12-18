import { defineStore, getActivePinia } from 'pinia'
import { ref, type Ref } from 'vue'
import { AuthStatus } from '@/enums/auth-status'
import { getCurrentUser } from '@/services/user-service'
import type { UserProfile } from '@/types/user'
import { BusinessError } from '@/utils/business-error'
import { bindSessionGuard } from '@/utils/session-bridge'
import { isSessionInvalidError, SESSION_EXPIRED_MESSAGE } from '@/utils/session-error'
import { clearAccessToken, getAccessToken, setAccessToken } from '@/utils/token-storage'

import { setCollectionOwner } from '@/repositories/mock/store'
import { useCaptureSessionStore } from '@/stores/capture-session-store'

const LOGOUT_FAILED = 'LOGOUT_FAILED'
const LOGOUT_FAILED_MESSAGE = '退出登录未能完成，请稍后再试'

interface UserStore {
  profile: Ref<UserProfile | null>
  bootstrapped: Ref<boolean>
  authStatus: Ref<AuthStatus>
  sessionNotice: Ref<string>
  currentAuthEpoch: () => number
  bootstrap: () => Promise<void>
  confirmSession: (accessToken: string) => Promise<number>
  expireSession: (epoch: number, tokenAtStart: string | null) => Promise<boolean>
  logout: () => Promise<void>
}

export const useUserStore = defineStore('user', (): UserStore => {
  const profile = ref<UserProfile | null>(null)
  const bootstrapped = ref(false)
  const authStatus = ref<AuthStatus>(AuthStatus.Guest)
  const sessionNotice = ref('')
  let bootstrapPromise: Promise<void> | null = null
  let authGeneration = 0
  let expiredFrom = -1

  function bootstrap(): Promise<void> {
    if (bootstrapPromise) {
      return bootstrapPromise
    }
    const generation = authGeneration
    const gate: {
      resolve: (value: void) => void
      reject: (reason: unknown) => void
    } = {
      resolve: () => undefined,
      reject: () => undefined
    }
    const pending = new Promise<void>((resolve, reject) => {
      gate.resolve = resolve
      gate.reject = reject
    })
    bootstrapPromise = pending
    void executeBootstrap(generation).then(
      () => {
        gate.resolve()
      },
      (error: unknown) => {
        gate.reject(error)
      }
    )
    void pending.then(
      () => {
        releaseBootstrap(pending)
      },
      () => {
        releaseBootstrap(pending)
      }
    )
    return pending
  }

  function releaseBootstrap(pending: Promise<void>): void {
    if (bootstrapPromise === pending) {
      bootstrapPromise = null
    }
  }

  function isCurrentGeneration(generation: number): boolean {
    return generation === authGeneration
  }

  function invalidateAuthGeneration(): void {
    setCollectionOwner(null)
    useCaptureSessionStore().reset()
    authGeneration += 1
  }

  async function executeBootstrap(generation: number): Promise<void> {
    authStatus.value = AuthStatus.Bootstrapping
    try {
      if (!getAccessToken()) setCollectionOwner(null)
      const nextProfile = await getCurrentUser()
      if (!isCurrentGeneration(generation)) {
        return
      }
      setCollectionOwner(getAccessToken() ? nextProfile : null)
      profile.value = nextProfile
      bootstrapped.value = true
      authStatus.value = getAccessToken() ? AuthStatus.Authenticated : AuthStatus.Guest
    } catch (error) {
      if (!isCurrentGeneration(generation)) {
        return
      }
      if (isSessionInvalidError(error)) {
        await recoverGuestSession(generation)
        return
      }
      profile.value = null
      bootstrapped.value = false
      authStatus.value = getAccessToken() ? AuthStatus.Unavailable : AuthStatus.Guest
      throw error
    }
  }

  async function recoverGuestSession(generation: number): Promise<void> {
    clearAccessToken()
    setCollectionOwner(null)
    useCaptureSessionStore().reset()
    authStatus.value = AuthStatus.Guest
    profile.value = null
    const mockProfile = await getCurrentUser()
    if (!isCurrentGeneration(generation)) {
      return
    }
    profile.value = mockProfile
    bootstrapped.value = true
    authStatus.value = AuthStatus.Guest
  }

  function currentAuthEpoch(): number {
    return authGeneration
  }

  async function expireSession(epoch: number, tokenAtStart: string | null): Promise<boolean> {
    if (!isCurrentGeneration(epoch) || getAccessToken() !== tokenAtStart) {
      return false
    }
    clearAccessToken()
    if (getAccessToken()) {
      return false
    }
    expiredFrom = epoch
    invalidateAuthGeneration()
    const generation = authGeneration
    bootstrapPromise = null
    sessionNotice.value = SESSION_EXPIRED_MESSAGE
    authStatus.value = AuthStatus.Guest
    profile.value = null
    bootstrapped.value = false
    const mockProfile = await getCurrentUser()
    if (!isCurrentGeneration(generation)) {
      return true
    }
    profile.value = mockProfile
    bootstrapped.value = true
    authStatus.value = AuthStatus.Guest
    return true
  }

  async function confirmSession(accessToken: string): Promise<number> {
    sessionNotice.value = ''
    setAccessToken(accessToken)
    invalidateAuthGeneration()
    const generation = authGeneration
    bootstrapPromise = null
    await bootstrap()
    if (isCurrentGeneration(generation)) {
      return generation
    }
    if (expiredFrom === generation && isCurrentGeneration(generation + 1)) {
      return generation + 1
    }
    return generation
  }

  async function logout(): Promise<void> {
    sessionNotice.value = ''
    try {
      clearAccessToken()
      if (getAccessToken()) {
        throw new Error(LOGOUT_FAILED)
      }
    } catch {
      throw new BusinessError(LOGOUT_FAILED, LOGOUT_FAILED_MESSAGE)
    }
    invalidateAuthGeneration()
    const generation = authGeneration
    bootstrapPromise = null
    authStatus.value = AuthStatus.Guest
    profile.value = null
    bootstrapped.value = false
    const mockProfile = await getCurrentUser()
    if (!isCurrentGeneration(generation)) {
      return
    }
    profile.value = mockProfile
    bootstrapped.value = true
    authStatus.value = AuthStatus.Guest
  }

  return {
    profile,
    bootstrapped,
    authStatus,
    sessionNotice,
    currentAuthEpoch,
    bootstrap,
    confirmSession,
    expireSession,
    logout
  }
})

bindSessionGuard({
  epoch: (): number => (getActivePinia() ? useUserStore().currentAuthEpoch() : 0),
  expire: (epoch: number, token: string | null): Promise<boolean> => {
    if (!getActivePinia()) {
      return Promise.resolve(false)
    }
    return useUserStore().expireSession(epoch, token)
  }
})
