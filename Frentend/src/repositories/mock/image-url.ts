import type { MockDatabase } from '@/repositories/mock/types'

const DEFAULT_PLANT_IMAGE_URL = '/static/plants/EpipremnumAureum.jpg'

export function resolveMockImageUrl(db: MockDatabase, imageKey: string): string {
  const uploaded = db.images.find((item) => item.imageKey === imageKey)
  if (uploaded) {
    return uploaded.localPath
  }
  if (imageKey === 'species-cover:spc_epipremnum_aureum') return DEFAULT_PLANT_IMAGE_URL
  const species = db.species.find(item => item.representativeImageKey === imageKey)
  const latest = species && db.instances.slice().reverse().find(item => item.speciesId === species.id && item.coverImageKey !== imageKey)
  return db.images.find(item => item.imageKey === latest?.coverImageKey)?.localPath ?? ''
}
