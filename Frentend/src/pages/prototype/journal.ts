import { computed, ref } from 'vue'

export const plants = [
  { species: 'sunflower', number: '001', name: '向日葵', icon: '🌻' },
  { species: 'cactus', number: '002', name: '仙人掌', icon: '🌵' },
  { species: 'dandelion', number: '003', name: '蒲公英', icon: '🌼' },
  { species: 'rose', number: '004', name: '玫瑰', icon: '🌹' }
] as const

export type Plant = typeof plants[number]
export type Draft = { photo: string; pickedAt: number }
export type Encounter = Draft & { id: number; species: Plant['species']; confirmedAt: number }
type Partner = { encounterId: number; nickname: string; bonus: number }
export type Card = Plant & Encounter & Partner & { growth: number; sequence: number }
export type Archive = {
  encounters: Encounter[]
  partners: Partner[]
  team: number[]
  drafts: Draft[]
  clock: number
}
export const maturityMs = 5 * 60_000
export const tabs = ['营地', '收藏', '探索', '冒险', '好友'] as const
type Tab = typeof tabs[number]

export function useJournal(write: (archive: Archive) => void = () => {}) {
  const tab = ref<Exclude<Tab, '探索'>>('营地')
  const exploring = ref(false)
  const photo = ref('')
  const selectedId = ref<number>()
  const replacing = ref(false)
  const error = ref('')
  const archive = ref<Archive>({ encounters: [], partners: [], team: [], drafts: [], clock: 0 })
  const drafts = computed(() => archive.value.drafts)
  const cards = computed<Card[]>(() => {
    const { encounters, partners, clock } = archive.value
    const counts = new Map<string, number>()
    return encounters.map((event, index) => {
      const plant = plants.find(p => p.species === event.species)!
      const partner = partners[index]!
      const sequence = (counts.get(event.species) ?? 0) + 1
      counts.set(event.species, sequence)
      const elapsed = Math.max(0, clock - event.confirmedAt) + partner.bonus
      const growth = Math.min(100, Math.floor(elapsed * 100 / maturityMs))
      return { ...event, ...plant, ...partner, sequence, growth }
    })
  })
  const company = computed(() => archive.value.team.map(id => cards.value[id - 1]!))
  const selected = computed({
    get: () => cards.value.find(c => c.id === selectedId.value),
    set: (card: Card | undefined) => { selectedId.value = card?.id }
  })
  const recent = computed(() => cards.value.filter(card => card.sequence === 1).reverse())

  function restore(data: Archive) {
    if (!Array.isArray(data.encounters) || !Array.isArray(data.partners) ||
      !Array.isArray(data.team) || !Array.isArray(data.drafts) ||
      data.encounters.length !== data.partners.length || !Number.isFinite(data.clock) ||
      data.team.length > 3 || new Set(data.team).size !== data.team.length ||
      data.team.some(id => !Number.isInteger(id) || !data.encounters[id - 1]) ||
      data.drafts.some(d => !d.photo || !Number.isFinite(d.pickedAt)) ||
      data.encounters.some((e, i) => e.id !== i + 1 || !e.photo || !Number.isFinite(e.confirmedAt) ||
        !plants.some(p => p.species === e.species) || data.partners[i]?.encounterId !== e.id ||
        !Number.isFinite(data.partners[i]?.bonus))) throw new Error('无效手札')
    archive.value = data
  }

  function commit(change: Partial<Archive>) {
    const next = { ...archive.value, ...change }
    try {
      write(next)
      archive.value = next
      error.value = ''
      return true
    } catch {
      error.value = '手札未保存，请检查本机空间后重试。'
      return false
    }
  }

  function tick(now = Date.now()) {
    if (now > archive.value.clock && cards.value.some(c => c.growth < 100)) commit({ clock: now })
  }

  function navigate(next: Tab) {
    selectedId.value = undefined
    replacing.value = false
    photo.value = ''
    exploring.value = next === '探索'
    if (next !== '探索') tab.value = next
  }

  function saveDraft(draft: Draft) {
    if (!exploring.value || !draft.photo || !commit({ drafts: [...drafts.value, draft] })) return false
    navigate('收藏')
    return true
  }

  function confirm(plant: Plant, source = { photo: photo.value, pickedAt: Date.now() }) {
    if (!exploring.value || !photo.value || !source.photo) return false
    const { encounters, partners, team, clock } = archive.value
    const confirmedAt = Math.max(Date.now(), clock)
    const id = encounters.length + 1
    const event = { ...source, id, species: plant.species, confirmedAt }
    const updated = partners.map(p => team.includes(p.encounterId)
      ? { ...p, bonus: Math.min(maturityMs, p.bonus + 30_000) } : p)
    updated.push({ encounterId: id, nickname: '', bonus: 0 })
    if (!commit({
      encounters: [...encounters, event], partners: updated, clock: confirmedAt,
      team: id === 1 ? [id] : team,
      drafts: drafts.value.filter(d => d.photo !== source.photo)
    })) return false
    navigate(tab.value)
    selectedId.value = id
    return true
  }

  function rename(name: string) {
    if (!selected.value) return
    commit({ partners: archive.value.partners.map(p => p.encounterId === selectedId.value
      ? { ...p, nickname: name.trim().slice(0, 12) } : p) })
  }

  function toggleCompany() {
    const card = selected.value
    if (!card) return
    const team = archive.value.team
    if (team.includes(card.id)) commit({ team: team.filter(id => id !== card.id) })
    else if (team.length < 3) commit({ team: [...team, card.id] })
    else replacing.value = true
  }

  function replace(id: number) {
    const team = archive.value.team
    const card = selected.value
    if (!replacing.value || !card || !team.includes(id) || team.includes(card.id)) return
    if (commit({ team: team.map(old => old === id ? card.id : old) })) replacing.value = false
  }

  return { tab, exploring, photo, cards, company, selected, selectedId, replacing, recent,
    drafts, error, restore, tick, navigate, saveDraft, confirm, rename, toggleCompany, replace }
}
