/** 晨曦向日葵。累计采光和永久解锁必须同时出现，半旧接口不展示形态卡。 */
export const DAWN_SPECIES_ID = 'spc_helianthus_annuus'
export const DAWN_SUNLIGHT_GOAL = 3
export const OFFLINE_GROWTH_HINT = '离线也成长'

export type DawnWorld = {
  sunlightTotal?: number
  dawnUnlocked?: boolean
  stamp?: boolean
}

export type DawnPartner = {
  speciesId: string
  growth: number
  dawnEquipped?: boolean
}

export type DawnSwitch = 'equipDawn' | 'equipBase'

export type DawnCard = {
  title: string
  progress: string
  remaining: string
  alternate: string
  permanence: string
  note: string
  action?: DawnSwitch
  actionLabel?: string
}

export function seedlingHint(growth: number): string | undefined {
  return growth < 100 ? OFFLINE_GROWTH_HINT : undefined
}

export function showDawnCard(speciesId: string, world: DawnWorld | undefined): boolean {
  return speciesId === DAWN_SPECIES_ID && dawnFieldsPresent(world)
}

/** 已穿戴的成熟向日葵才画晨曦。回看幼苗时为假，且不改穿戴字段。 */
export function wearsDawn(partner: DawnPartner, reviewing = false): boolean {
  if (reviewing) return false
  if (partner.speciesId !== DAWN_SPECIES_ID) return false
  if (partner.growth !== 100) return false
  return partner.dawnEquipped === true
}

export function dawnCard(partner: DawnPartner, world: DawnWorld | undefined, reviewing: boolean): DawnCard | undefined {
  if (!showDawnCard(partner.speciesId, world) || !world) return undefined
  const collected = sunlightCount(world.sunlightTotal)
  const unlocked = world.dawnUnlocked === true
  const action = dawnSwitch(partner, unlocked, reviewing)
  return {
    title: '晨曦向日葵',
    progress: collected > DAWN_SUNLIGHT_GOAL
      ? `账号累计采光 ${collected} 次`
      : `账号累计采光 ${collected} / ${DAWN_SUNLIGHT_GOAL}`,
    remaining: world.stamp === true
      ? '已解锁，无需再采光'
      : `剩余 ${Math.max(0, DAWN_SUNLIGHT_GOAL - collected)} 次`,
    alternate: world.stamp === true ? '替代途径 · 初芽原野邮戳 · 已获得' : '替代途径 · 初芽原野邮戳',
    permanence: unlocked ? '永久解锁 · 已达成' : '永久解锁 · 未达成',
    note: dawnNote(partner, unlocked, reviewing),
    action,
    actionLabel: action === 'equipDawn' ? '穿上晨曦' : action === 'equipBase' ? '换回原貌' : undefined,
  }
}

function dawnFieldsPresent(world: DawnWorld | undefined): boolean {
  if (!world) return false
  return typeof world.sunlightTotal === 'number' && typeof world.dawnUnlocked === 'boolean'
}

function sunlightCount(value: number | undefined): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 0
  return Math.max(0, Math.floor(value))
}

function dawnSwitch(partner: DawnPartner, unlocked: boolean, reviewing: boolean): DawnSwitch | undefined {
  if (!unlocked || reviewing) return undefined
  if (partner.speciesId !== DAWN_SPECIES_ID || partner.growth !== 100) return undefined
  return partner.dawnEquipped === true ? 'equipBase' : 'equipDawn'
}

function dawnNote(partner: DawnPartner, unlocked: boolean, reviewing: boolean): string {
  if (reviewing && partner.growth === 100) return '回看幼苗不会更改穿戴。'
  if (!unlocked) return '累计采光满 3 次或获得初芽原野邮戳后永久解锁。'
  if (partner.growth < 100) return '成熟后可自由切换原貌和晨曦，不消耗日光。'
  return '可自由切换原貌和晨曦，不消耗日光。'
}
