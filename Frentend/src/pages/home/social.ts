import { computed, ref, watch, type ComputedRef } from 'vue'
import { onHide, onShow, onUnload } from '@dcloudio/uni-app'
import { BusinessError } from '@/utils/business-error'
import { ERROR_CODES } from '@/constants/error-codes'
import { request } from '@/api/http'
import { keepPolling } from '@/utils/session-poll'
import { isSessionInvalidError } from '@/utils/session-error'
import type { Companion } from '../prototype/cloud'

export type Face = { speciesId:string; name:string; mature:boolean }
export type Session = {
  id:string; kind:'flowers'|'marsh'|'duel'; status:string; startedByMe:boolean; myTurn:boolean
  expiresAt:string; steps:string[]; teams:Face[][]
  flowers:{mine:boolean; color:string; face:Face}[]
  report:null | {seed:number;rules:number;winner:number;log:string[]}
}
export type Contact = {
  id:string; revision:number; name:string; status:'incoming'|'outgoing'|'friends'; expiresAt:string
  mine:{display:string[];defense:string[];muted:boolean}; display:Face[]; canDuel:boolean; sessions:Session[]
}
export type Social = {
  owner:string; code:null|{code:string;expiresAt:string}; contacts:Contact[]
  rewards:{kind:string;sessionId:string;createdAt:string}[]
}
export type Operation = {
  action:'accept'|'reject'|'block'|'remove'|'report'|'mute'|'display'|'defense'|'flowers'|'marsh'|'duel'|'join'|'decline'|'exit'|'fill'|'move'
  ids?:string[]; sessionId?:string; choice?:string
}
export type Change = Operation & { linkId:string; revision:number }
export type Preview = {name:string;expiresAt:string;code:string}
export const SOCIAL_BASE_MS = 5000
export const SOCIAL_MAX_MS = 60000
export type SocialFault = 'stop' | 'retry' | 'manual'

export function socialBackoff(attempt: number): number {
  const step = Math.max(0, Math.floor(attempt))
  return Math.min(SOCIAL_BASE_MS * 2 ** step, SOCIAL_MAX_MS)
}

export function socialFault(error: unknown): SocialFault {
  if (!(error instanceof BusinessError)) return 'manual'
  if (error.statusCode === 401 || isSessionInvalidError(error)) return 'stop'
  if (error.code === ERROR_CODES.NETWORK_ERROR || error.statusCode === null || error.statusCode >= 500) return 'retry'
  return 'manual'
}
export const labels: Record<string,string> = {flowers:'七色花语',marsh:'迷雾湿地',duel:'好友切磋'}
export function compare(contact: Contact, cards: Companion[]) {
  const mine = new Map(cards.filter(c => contact.mine.display.includes(c.id))
    .map(c => [c.speciesId, c.species.chineseName]))
  const theirs = new Map(contact.display.map(c => [c.speciesId, c.name]))
  if (!mine.size || !theirs.size) return null
  return {
    common: [...mine].filter(([id]) => theirs.has(id)).map(([,name]) => name),
    mine: [...mine].filter(([id]) => !theirs.has(id)).map(([,name]) => name),
    theirs: [...theirs].filter(([id]) => !mine.has(id)).map(([,name]) => name)
  }
}
export function reminders(contacts:Contact[]) {
  return contacts.filter(c => !c.mine.muted && (c.status==='incoming' ||
    c.sessions.some(s => s.myTurn || (s.status==='invited'&&!s.startedByMe))))
}
export function useSocial(owner: ComputedRef<string | undefined>, visible: ComputedRef<boolean>) {
  const social=ref<Social>()
  const problem=ref('')
  const pending=ref(false)
  const preview=ref<Preview>()
  const attention=computed(()=>reminders(social.value?.contacts ?? []))
  const wetlands=computed(()=>(social.value?.contacts ?? []).filter(c=>c.sessions.some(s=>s.kind==='marsh'&&s.status==='active')))
  let epoch=0
  let active=false
  let attempt=0
  let timer: ReturnType<typeof setInterval> | undefined
  let retryTimer: ReturnType<typeof setTimeout> | undefined
  const base='/api/v1/social'
  function disarm(): void {
    clearTimeout(retryTimer)
    retryTimer = undefined
  }
  function schedule(ms: number): void {
    disarm()
    if (!active || !visible.value || !owner.value) return
    retryTimer = setTimeout(() => { void sync() }, ms)
  }

  async function sync(path='', data:Record<string,unknown>={}): Promise<void> {
    if (!owner.value || !active || pending.value) return
    disarm()
    const ticket=++epoch
    const id=owner.value
    if(path) pending.value=true
    if(path!=='preview' && path) preview.value=undefined
    try {
      if(path) {
        const result=await request<Preview>({url:base+'/'+path,method:'POST',data})
        if(ticket!==epoch) return
        if(path==='preview') preview.value={...result,code:String(data.code)}
      }
      const result=await request<Social>({url:base})
      if(ticket!==epoch)return
      if(result.owner!==id)throw new Error('账号已更换，请重新打开好友手札')
      if (preview.value && Date.parse(preview.value.expiresAt) <= Date.now()) preview.value=undefined
      social.value=result
      problem.value=''
      attempt=0
      disarm()
      if (data.action==='report') uni.showToast({ title:'举报已登记',icon:'none' })
    } catch(e) {
      if(ticket!==epoch || !active) return
      const fault = socialFault(e)
      if (fault === 'stop' || !owner.value || owner.value !== id) {
        stop()
        return
      }
      preview.value=undefined
      social.value=undefined
      if (path==='change' && e instanceof BusinessError && e.statusCode===409) {
        uni.showToast({ title:'进度已变化，正在刷新',icon:'none' })
        pending.value=false
        await sync()
        return
      }
      problem.value=e instanceof Error ? e.message : '好友信息未同步'
      if (fault === 'retry') schedule(socialBackoff(attempt++))
    } finally {
      if(ticket===epoch) pending.value=false
    }
  }
  function clear() {
    epoch++
    disarm()
    attempt=0
    social.value=undefined
    preview.value=undefined
    pending.value=false
    problem.value=''
  }
  function stop() {
    active=false
    disarm()
    clearInterval(timer)
    timer=undefined
    clear()
  }
  function arm(): void {
    clearInterval(timer)
    timer = undefined
    if (!active || !owner.value) return
    timer = setInterval(() => {
      if (keepPolling(owner.value, visible.value) && !problem.value) void sync()
    }, 5000)
  }
  watch(owner,()=>{
    clear()
    if (!owner.value) {
      clearInterval(timer)
      timer = undefined
      return
    }
    void sync()
    arm()
  },{flush:'sync'})
  watch(visible,()=>{
    preview.value=undefined
    if (!visible.value) {
      disarm()
      return
    }
    if(!pending.value) social.value=undefined
    void sync()
  }, { flush:'sync' })
  onShow(()=>{
    active=true
    void sync()
    arm()
  })
  onHide(stop)
  onUnload(stop)
  return {social,problem,pending,preview,attention,wetlands,sync}
}
