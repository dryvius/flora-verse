import { request } from '@/api/http'

export type Fighter = {
  id: string; name: string; speciesId: string; skill: string; focus: number
}
export type Battle = {
  team: Fighter[]; pollution: number; energy: number; thorn: boolean
  round: number; actor: number; target: number; result: 'playing' | 'won' | 'lost'; log: string[]
}
export type World = {
  revision: number; sunlight: number; remaining: number; observed: boolean
  angle: number; stamp: boolean; cardBack: boolean; battle: Battle | null
  sunlightTotal?: number; dawnUnlocked?: boolean
  forestStep?: number; forestStamp?: boolean
}
export type Action = {
  action: 'collect' | 'nourish' | 'observe' | 'turn' | 'start' | 'cleanse' | 'guard' | 'skill' | 'auto' | 'equipDawn' | 'equipBase' | 'forestBroad' | 'forestNeedle' | 'forestSplit'
  ids?: string[]
  light?: number
}
const journalActions: ReadonlySet<Action['action']> = new Set(['collect', 'nourish', 'equipDawn', 'equipBase'])
/** 这些动作会改手札里的伙伴或累计采光，成功后需要整本刷新。 */
export function syncsHand(action: Action['action']): boolean {
  return journalActions.has(action)
}
export function perform(revision: number, input: Action) {
  return request<World>({ url: '/api/v1/journal/adventure', method: 'POST', data: { revision, ...input } })
}

export function brightness(pixels: ArrayLike<number>) {
  const values: number[] = []
  for (let i = 0; i + 3 < pixels.length; i += 4) {
    if (pixels[i+3]! > 0) values.push((pixels[i]! * 299 + pixels[i+1]! * 587 + pixels[i+2]! * 114) / 1000)
  }
  values.sort((a,b) => a-b)
  return Math.round(values[Math.floor(values.length * 0.85)] ?? 0)
}

export const skills: Record<string, string> = {
  spc_helianthus_annuus: '阳光馈赠 · 净化 4，回复 2 点能量。首次行动额外供能。',
  spc_opuntia_dillenii: '荆棘屏障 · 净化 3，挡住本轮侵蚀。防护时反击 2。',
  spc_taraxacum_mongolicum: '随风而行 · 净化 4，队友抢先行动。首次受侵蚀时闪避。',
  spc_rosa_rugosa: '绯红荆棘 · 首次净化 5，后续净化 7。荆棘每轮额外净化 1。'
}

export const ability = (id: string) => skills[id] || '林间微光 · 净化 4。'
export const climateOptions = ['随时段', '晴天', '雨景', '夜间'] as const
export function climate(setting: string, hour: number) {
  if (setting === '随时段') return hour < 6 || hour >= 19 ? '夜间' : '晴天'
  return setting
}
