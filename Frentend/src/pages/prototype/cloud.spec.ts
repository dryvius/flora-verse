import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it } from 'vitest'
import { DEMO_USER_ID } from '@/constants/app'
import { AuthStatus } from '@/enums/auth-status'
import { useUserStore } from '@/stores/user-store'
import { getCapturedRequests, resetUniMock, setRequestHandler, setUploadHandler } from '@/test/uni-mock'
import { getAccessToken, setAccessToken } from '@/utils/token-storage'
import { SESSION_EXPIRED_MESSAGE } from '@/utils/session-error'
import { fetchJournal, pending, progress, submit, upload } from './cloud'
import type { Journal } from './cloud'

describe('P2 私人手札', () => {
  beforeEach(resetUniMock)

  it('C04 断网后同键重发，回读确认前不清空请求身份', async () => {
    await expect(submit('A', 'photo', 'rose')).rejects.toThrow()
    expect(pending('B')).toBeNull()
    await expect(submit('A', 'photo', 'other')).rejects.toThrow('核对')
    setRequestHandler(req => req.success?.({
      statusCode: 200, data: { code: 'OK', data: { owner: 'A', instances: [
        { capture: { idempotencyKey: 'journal-photo' } }
      ] } }
    }))
    await submit('A', 'photo', 'rose')
    expect(getCapturedRequests()[0]?.data).toEqual(getCapturedRequests()[1]?.data)
    expect(pending('A')).not.toBeNull()
    await fetchJournal('A')
    expect(pending('A')).toBeNull()
  })

  it('上传 401 使当前会话失效，网络失败不退出', async (): Promise<void> => {
    setActivePinia(createPinia())
    setAccessToken('live-token')
    const store = useUserStore()
    setUploadHandler((options): void => {
      options.success?.({
        statusCode: 401,
        data: JSON.stringify({ code: 'UNAUTHORIZED', message: 'expired' })
      })
    })

    await expect(upload('flower.jpg', true)).rejects.toThrow(SESSION_EXPIRED_MESSAGE)

    expect(getCapturedRequests()[0]?.header.Authorization).toBe('Bearer live-token')
    expect(getAccessToken()).toBeNull()
    expect(store.authStatus).toBe(AuthStatus.Guest)
    expect(store.sessionNotice).toBe(SESSION_EXPIRED_MESSAGE)
    expect(store.profile?.id).toBe(DEMO_USER_ID)

    setAccessToken('live-token')
    store.sessionNotice = ''
    setUploadHandler((options): void => {
      options.fail?.({ errMsg: 'uploadFile:fail' })
    })
    await expect(upload('flower.jpg', false)).rejects.toThrow('网络')
    expect(getAccessToken()).toBe('live-token')
    expect(store.sessionNotice).toBe('')
  })

  it('换会话后的旧上传成功不会被当成新照片', async (): Promise<void> => {
    setActivePinia(createPinia())
    setAccessToken('old-token')
    const store = useUserStore()
    let finish: ((result: { statusCode?: number; data: string }) => void) | undefined
    setUploadHandler((options): void => {
      finish = options.success
    })
    const pendingUpload = upload('flower.jpg', true)
    setRequestHandler((options): void => {
      options.success?.({
        statusCode: 200,
        data: {
          code: 'OK',
          message: 'success',
          requestId: 'req_me',
          data: {
            id: 'usr_real',
            nickname: '星辰',
            avatarAssetId: 'ast',
            status: 'ACTIVE',
            createdAt: '2026-11-26T06:00:00.000Z'
          }
        }
      })
    })
    await store.confirmSession('fresh-token')
    finish?.({ statusCode: 201, data: JSON.stringify({ code: 'OK', data: { id: 'photo-old' } }) })

    await expect(pendingUpload).rejects.toThrow('上传已取消')
    expect(getAccessToken()).toBe('fresh-token')
    expect(store.authStatus).toBe(AuthStatus.Authenticated)
    expect(store.profile?.id).toBe('usr_real')
  })

  it('D01 不展示其他账号的回包', async () => {
    setRequestHandler(req => req.success?.({
      statusCode: 200, data: { code: 'OK', data: { owner: 'B' } }
    }))
    await expect(fetchJournal('A')).rejects.toThrow('账号已变更')
  })

  it('C06/C07 只按目录身份点亮，重复或下架物种不多计', () => {
    const journal = {
      species: [{id:'rose'}, {id:'sunflower'}],
      instances: [{speciesId:'rose'}, {speciesId:'rose'}, {speciesId:'retired'}]
    } as Journal
    expect(progress(journal)).toEqual([{id:'rose'}])
  })
})
