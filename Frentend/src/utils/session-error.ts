import { SESSION_INVALID_ERROR_CODES } from '@/constants/api-contract'
import { BusinessError } from '@/utils/business-error'

const SESSION_INVALID_CODES: ReadonlySet<string> = new Set(SESSION_INVALID_ERROR_CODES)

export const SESSION_EXPIRED_MESSAGE = '登录已失效，请重新登录'

export function isSessionInvalidError(error: unknown): boolean {
  return error instanceof BusinessError && SESSION_INVALID_CODES.has(error.code)
}

/** 受保护请求：HTTP 401，或服务端明确宣告会话失效。登录接口不走这里。 */
export function endsProtectedSession(statusCode: number, code: string): boolean {
  return statusCode === 401 || SESSION_INVALID_CODES.has(code)
}
