export type JournalPhase = 'guest' | 'loading' | 'failed' | 'empty' | 'ready'

export const LEDGER_COPY = {
  loading: '正在读取手札',
  failed: '手札没有读到，请重新同步',
  retry: '重新同步',
  emptyCamp: '拍下第一株植物',
  emptyBook: '还没有正式收藏，试着记录第一株植物。',
  adventureLoading: '正在读取冒险进度',
  adventureFailed: '冒险进度没有读到，请重新同步',
  frameLoading: '手札还在读取，确认收录前请稍候',
  frameFailed: '手札没有读到，请先重新同步再确认收录'
} as const

export function journalPhase(input: {
  authenticated: boolean
  loaded: boolean
  failed: boolean
  count: number
}): JournalPhase {
  if (!input.authenticated) return 'guest'
  if (!input.loaded) return input.failed ? 'failed' : 'loading'
  if (input.count === 0) return 'empty'
  return 'ready'
}
