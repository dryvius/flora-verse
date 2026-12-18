import type { Journal, Species } from '../prototype/cloud'

export const legacyFeatures = [
  ['宽叶与金黄色大花盘', 'spc_helianthus_annuus'],
  ['扁平茎节上有刺座', 'spc_opuntia_dillenii'],
  ['基生裂叶与白色冠毛', 'spc_taraxacum_mongolicum'],
  ['带刺枝条与皱褶小叶', 'spc_rosa_rugosa'],
] as const

export const seasonIds = legacyFeatures.map(feature => feature[1])

export function publishedIds(journal: Pick<Journal, 'species' | 'batches'>): string[] {
  const listed = journal.batches?.length
    ? journal.batches.flatMap(batch => batch.speciesIds)
    : journal.species.map(item => item.id)
  return unique(listed)
}

export function freshPages(previous: unknown, pages: readonly string[]): string[] {
  if (!Array.isArray(previous)) return []
  const known = new Set(previous.filter((id): id is string => typeof id === 'string'))
  return unique(pages).filter(id => !known.has(id))
}

export function medalVersions(versions?: readonly number[]): number[] {
  return [...new Set(versions ?? [])].sort((a, b) => a - b)
}

export function catalogStorageKey(owner: string, preview: boolean): string {
  return 'floraverse.p2.catalog.' + (preview ? 'preview.' : '') + owner
}

export function filterSpecies(species: readonly Species[], query: string): Species[] {
  const term = norm(query)
  if (!term) return [...species]
  return species.filter(item => fields(item).some(value => norm(value).includes(term)))
}

export function featureHints(species: readonly Species[], query: string): (readonly [string, string])[] {
  const visible = new Set(filterSpecies(species, query).map(item => item.id))
  const hints: (readonly [string, string])[] = []
  for (const [text, id] of legacyFeatures) {
    const item = species.find(entry => entry.id === id)
    if (!item || !visible.has(id) || ownFeatures(item).length) continue
    hints.push([text, id])
  }
  for (const item of species) {
    if (!visible.has(item.id)) continue
    for (const text of ownFeatures(item)) hints.push([text, item.id])
  }
  return hints
}

export function seasonSpecies(species: readonly Species[]): Species[] {
  return seasonIds.flatMap(id => {
    const item = species.find(entry => entry.id === id)
    return item ? [item] : []
  })
}

export function keptChoice(choice: string, visible: readonly { id: string }[]): string {
  if (!choice) return ''
  return visible.some(item => item.id === choice) ? choice : ''
}

function fields(item: Species): string[] {
  const legacy = legacyFeatures.find(feature => feature[1] === item.id)
  return [item.chineseName, item.scientificName ?? '', ...(item.commonNames ?? []), ...(item.features ?? []), legacy?.[0] ?? '']
}

function ownFeatures(item: Species): string[] {
  return (item.features ?? []).map(text => text.trim()).filter(text => text.length > 0)
}

function norm(value: string): string {
  return value.trim().toLowerCase()
}

function unique(ids: readonly string[]): string[] {
  const seen = new Set<string>()
  const result: string[] = []
  for (const id of ids) {
    if (seen.has(id)) continue
    seen.add(id)
    result.push(id)
  }
  return result
}
