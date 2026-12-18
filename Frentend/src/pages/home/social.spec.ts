import { computed, effectScope, ref, type EffectScope, type Ref } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { BusinessError } from '@/utils/business-error'
import { bindSessionGuard } from '@/utils/session-bridge'
import { getCapturedRequests, resetUniMock, setRequestHandler } from '@/test/uni-mock'
import { compare, reminders, socialBackoff, socialFault, useSocial, SOCIAL_BASE_MS, SOCIAL_MAX_MS, type Contact, type Social } from './social'
import type { Companion } from '../prototype/cloud'

const pageHooks = vi.hoisted((): { show: Array<() => void>; hide: Array<() => void>; unload: Array<() => void> } => ({
  show: [],
  hide: [],
  unload: []
}))

vi.mock('@dcloudio/uni-app', () => ({
  onShow: (hook: () => void): void => {
    pageHooks.show.push(hook)
  },
  onHide: (hook: () => void): void => {
    pageHooks.hide.push(hook)
  },
  onUnload: (hook: () => void): void => {
    pageHooks.unload.push(hook)
  }
}))

const cards = ['玫瑰','蒲公英','仙人掌'].map((chineseName,i)=>({
  id:String(i),speciesId:'species'+i,species:{chineseName}
})) as Companion[]
const contact = {
  id:'link',status:'friends',mine:{display:['0','1'],muted:false,defense:[]},
  display:[{speciesId:'species0',name:'玫瑰',mature:true},{speciesId:'other',name:'向日葵',mature:false}],
  sessions:[]
} as unknown as Contact

describe('好友可见范围',()=>{
  it('仅比较双方已授权集合，隐藏收藏不参与计数',()=>{
    expect(compare(contact,cards)).toEqual({common:['玫瑰'],mine:['蒲公英'],theirs:['向日葵']})
    expect(compare({...contact,display:[]},cards)).toBeNull()
    expect(compare(contact,[])).toBeNull()
  })
  it('无邀请、已关闭提醒和等待对方时不显示待办',()=>{
    expect(reminders([contact])).toEqual([])
    const invite={...contact,status:'incoming' as const}
    expect(reminders([invite])).toEqual([invite])
    expect(reminders([{...invite,mine:{...invite.mine,muted:true}}])).toEqual([])
  })
  it('瞬时故障按指数退避，隐藏语义上的 401 与业务错误不重试', () => {
    expect(socialBackoff(0)).toBe(SOCIAL_BASE_MS)
    expect(socialBackoff(1)).toBe(SOCIAL_BASE_MS * 2)
    expect(socialBackoff(8)).toBe(SOCIAL_MAX_MS)
    expect(socialFault(new BusinessError('NETWORK_ERROR', '网络异常', { statusCode: null }))).toBe('retry')
    expect(socialFault(new BusinessError('BAD_GATEWAY', '网关', { statusCode: 503 }))).toBe('retry')
    expect(socialFault(new BusinessError('UNAUTHORIZED', '登录已失效', { statusCode: 401 }))).toBe('stop')
    expect(socialFault(new BusinessError('VALIDATION_ERROR', '格式不对', { statusCode: 400 }))).toBe('manual')
  })
})

type Outcome = 'network' | 'unauthorized' | Social

const outcomes: Outcome[] = []
const waiting: Array<(outcome: Outcome) => void> = []
let scope: EffectScope | undefined

function sheet(owner: string): Social {
  return { owner, code: null, contacts: [], rewards: [] }
}

function reply(options: { success?: (result: { statusCode?: number; data?: unknown }) => void; fail?: (error: { errMsg: string }) => void }, outcome: Outcome): void {
  if (outcome === 'network') {
    options.fail?.({ errMsg: 'request:fail' })
    return
  }
  if (outcome === 'unauthorized') {
    options.success?.({
      statusCode: 401,
      data: { code: 'UNAUTHORIZED', message: '登录已失效', data: null }
    })
    return
  }
  options.success?.({
    statusCode: 200,
    data: { code: 'OK', message: 'success', data: outcome }
  })
}

function socialGets(): number {
  return getCapturedRequests().filter((item): boolean => item.method === 'GET' && item.url.endsWith('/api/v1/social')).length
}

async function drain(): Promise<void> {
  for (let i = 0; i < 12; i += 1) await Promise.resolve()
}

function provide(outcome: Outcome): void {
  const waiter = waiting.shift()
  if (waiter) {
    waiter(outcome)
    return
  }
  outcomes.push(outcome)
}

function mount(ownerId: Ref<string | undefined>, shown: Ref<boolean>): ReturnType<typeof useSocial> {
  scope = effectScope()
  const api = scope.run(() => useSocial(computed(() => ownerId.value), computed(() => shown.value)))
  if (!api) throw new Error('useSocial 未挂载')
  pageHooks.show.at(-1)?.()
  return api
}

describe('好友重试时钟', () => {
  beforeEach((): void => {
    vi.useFakeTimers()
    outcomes.length = 0
    waiting.length = 0
    pageHooks.show.length = 0
    pageHooks.hide.length = 0
    pageHooks.unload.length = 0
    resetUniMock()
    ;(globalThis as unknown as { uni: { showToast: (input: unknown) => void } }).uni.showToast = (): void => {}
    bindSessionGuard({
      epoch: (): number => 0,
      expire: (): Promise<boolean> => Promise.resolve(false)
    })
    setRequestHandler((options): void => {
      const next = outcomes.shift()
      if (next) {
        reply(options, next)
        return
      }
      waiting.push((outcome): void => {
        reply(options, outcome)
      })
    })
  })

  afterEach((): void => {
    pageHooks.unload.at(-1)?.()
    scope?.stop()
    scope = undefined
    vi.useRealTimers()
  })

  it('瞬时失败后由退避定时器恢复，并清掉问题', async (): Promise<void> => {
    const ownerId = ref<string | undefined>('acct-a')
    const shown = ref(true)
    const api = mount(ownerId, shown)
    await drain()
    expect(waiting).toHaveLength(1)
    provide('network')
    await drain()
    expect(api.problem.value).toContain('网络')
    await vi.advanceTimersByTimeAsync(SOCIAL_BASE_MS)
    await drain()
    expect(waiting).toHaveLength(1)
    provide(sheet('acct-a'))
    await drain()
    expect(api.problem.value).toBe('')
    expect(api.social.value?.owner).toBe('acct-a')
  })

  it('手动成功后旧退避不再发出请求', async (): Promise<void> => {
    const ownerId = ref<string | undefined>('acct-a')
    const shown = ref(true)
    const api = mount(ownerId, shown)
    await drain()
    provide('network')
    await drain()
    expect(api.problem.value).not.toBe('')
    provide(sheet('acct-a'))
    await api.sync()
    await drain()
    expect(api.problem.value).toBe('')
    const after = socialGets()
    await vi.advanceTimersByTimeAsync(SOCIAL_BASE_MS)
    await drain()
    expect(socialGets()).toBe(after + 1)
  })

  it('离开好友或冒险后，在途失败不再重启重试', async (): Promise<void> => {
    const ownerId = ref<string | undefined>('acct-a')
    const shown = ref(true)
    mount(ownerId, shown)
    await drain()
    expect(waiting).toHaveLength(1)
    shown.value = false
    provide('network')
    await drain()
    const after = socialGets()
    await vi.advanceTimersByTimeAsync(SOCIAL_MAX_MS)
    await drain()
    expect(socialGets()).toBe(after)
    expect(waiting).toHaveLength(0)
  })

  it('换号后旧请求失败不会给新账号排重试', async (): Promise<void> => {
    const ownerId = ref<string | undefined>('acct-a')
    const shown = ref(true)
    const api = mount(ownerId, shown)
    await drain()
    expect(waiting).toHaveLength(1)
    ownerId.value = 'acct-b'
    await drain()
    expect(waiting).toHaveLength(2)
    provide('network')
    provide(sheet('acct-b'))
    await drain()
    expect(api.social.value?.owner).toBe('acct-b')
    expect(api.problem.value).toBe('')
    const after = socialGets()
    await vi.advanceTimersByTimeAsync(SOCIAL_BASE_MS)
    await drain()
    expect(socialGets()).toBe(after + 1)
  })

  it('401 停止轮询，时钟前进也不再请求', async (): Promise<void> => {
    const ownerId = ref<string | undefined>('acct-a')
    const shown = ref(true)
    const api = mount(ownerId, shown)
    await drain()
    provide('unauthorized')
    await drain()
    expect(api.social.value).toBeUndefined()
    expect(api.problem.value).toBe('')
    const after = socialGets()
    await vi.advanceTimersByTimeAsync(SOCIAL_MAX_MS)
    await drain()
    expect(socialGets()).toBe(after)
  })
})
