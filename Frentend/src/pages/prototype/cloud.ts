import type { World } from '../home/world'
import { request } from '@/api/http'
import { API_ENDPOINTS } from '@/api/endpoints'
import { useUserStore } from '@/stores/user-store'
import { getAccessToken } from '@/utils/token-storage'
import { BusinessError } from '@/utils/business-error'
import { currentSessionEpoch, notifySessionExpired } from '@/utils/session-bridge'
import { endsProtectedSession, SESSION_EXPIRED_MESSAGE } from '@/utils/session-error'
import { readStorage, removeStorage, writeStorage } from '@/utils/storage'

export type Species = {
  id: string; chineseName: string; description: string
  scientificName?: string; commonNames?: string[]; features?: string[]
}
export type Companion = {
  id: string; speciesId: string; nickname: string | null; campSlot: number | null
  growth: number; capturedAt: string; species: { chineseName: string }
  capture: { id: string; sourceAssetId: string | null; idempotencyKey: string }
  dawnEquipped?: boolean
}
export type CatalogBatch = { version: number; speciesIds: string[] }
export type Journal = {
  world: World
  owner: string; species: Species[]; instances: Companion[]
  drafts: { id: string; createdAt: string }[]
  catalogVersion?: number
  batches?: CatalogBatch[]
  earnedCatalogVersions?: number[]
  catalogPreview?: boolean
}
export type Pending = { idempotencyKey: string; sourceAssetId: string; speciesId: string }
const url = '/api/v1/journal'
const pendingKey = (owner: string) => 'floraverse.p2.pending.' + owner

interface UploadBody {
  code?: unknown
  message?: unknown
  data?: { id?: unknown }
}

function readUpload(statusCode: number, raw: string): string | BusinessError {
  let body: UploadBody = {}
  try {
    body = JSON.parse(raw) as UploadBody
  } catch {
    body = {}
  }
  const code = typeof body.code === 'string' ? body.code : ''
  if (statusCode === 201 && code === 'OK' && typeof body.data?.id === 'string') return body.data.id
  if (endsProtectedSession(statusCode, code)) {
    return new BusinessError(code || 'UNAUTHORIZED', SESSION_EXPIRED_MESSAGE, { statusCode })
  }
  return new BusinessError('UPLOAD_FAILED', '上传失败，请检查登录和文件格式（JPEG、PNG，最大 5 MB）', { statusCode })
}

export function upload(path: string, draft: boolean): Promise<string> {
  const token = getAccessToken()
  if (!token) throw new Error(SESSION_EXPIRED_MESSAGE)
  const epoch = currentSessionEpoch()
  return new Promise((resolve, reject) => {
    uni.uploadFile({
      url: import.meta.env.VITE_API_BASE_URL.replace(/\/$/, '') + url + '/photos?draft=' + Number(draft),
      filePath: path, name: 'file',
      header: { Authorization: 'Bearer ' + token },
      success: res => {
        const raw = typeof res.data === 'string' ? res.data : ''
        const outcome = readUpload(res.statusCode ?? 0, raw)
        if (typeof outcome === 'string') {
          if (useUserStore().currentAuthEpoch() !== epoch || getAccessToken() !== token) {
            reject(new Error('上传已取消'))
            return
          }
          resolve(outcome)
          return
        }
        if (!endsProtectedSession(res.statusCode ?? 0, outcome.code)) {
          reject(outcome)
          return
        }
        void notifySessionExpired(epoch, token).then(
          () => { reject(outcome) },
          () => { reject(outcome) }
        )
      },
      fail: () => reject(new Error('照片上传失败，请检查网络后重试'))
    })
  })
}

export function pending(owner: string) {
  return readStorage<Pending>(pendingKey(owner))
}

export async function fetchJournal(owner: string) {
  const journal = await request<Journal>({ url })
  if (journal.owner !== owner) throw new Error('账号已变更，请重新登录')
  const intent = pending(owner)
  if (intent && journal.instances.some(c => c.capture.idempotencyKey === intent.idempotencyKey)) {
    removeStorage(pendingKey(owner))
  }
  return journal
}

export async function submit(owner: string, sourceAssetId: string, speciesId: string) {
  const current = pending(owner)
  if (current && (current.sourceAssetId !== sourceAssetId || current.speciesId !== speciesId))
    throw new Error('请先核对上次提交')
  const data = current ?? { sourceAssetId, speciesId, idempotencyKey: 'journal-' + sourceAssetId }
  writeStorage(pendingKey(owner), data)
  try {
    return await request<{ instance: { id: string } }>({ url: API_ENDPOINTS.captures, method: 'POST', data })
  } catch (error) {
    if (error instanceof BusinessError && (error.statusCode === 404 || error.statusCode === 400)) {
      removeStorage(pendingKey(owner))
    }
    throw error
  }
}

export const readPhoto = (id: string) =>
  request<{ src: string }>({ url: url + '/photos/' + encodeURIComponent(id) })
export const saveTeam = (ids: string[]) => request({ url: url + '/team', method: 'PUT', data: { ids } })
export const saveName = (id: string, nickname: string) =>
  request({ url: url + '/instances/' + encodeURIComponent(id), method: 'PUT', data: { nickname } })

export function progress(journal: Journal) {
  const found = new Set(journal.instances.map(item => item.speciesId))
  return journal.species.filter(item => found.has(item.id))
}
