import { AuthStatus } from '@/enums/auth-status'
import { useUserStore } from '@/stores/user-store'

export const LOGIN_REQUIRED_MESSAGE = '请先登录'

export function hasAuthenticatedSession(): boolean {
  return useUserStore().authStatus === AuthStatus.Authenticated
}
