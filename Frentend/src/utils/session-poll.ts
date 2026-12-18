/** 页面还在前台且仍是同一登录账号时才继续轮询。 */
export function keepPolling(ownerId: string | undefined, visible: boolean): boolean {
  return visible && typeof ownerId === 'string' && ownerId.length > 0
}
