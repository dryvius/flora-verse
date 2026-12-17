import type { InstanceListQuery, PageQuery, PageResult } from '@/types/api'
import type { DiscoveredSpeciesView, InstanceCard, InstanceDetailView, SpeciesDetailView } from '@/types/views'

export interface ArchiveChanges {
  nickname?: string
  note?: string
  favorite?: boolean
  featured?: boolean
}

export interface CollectionRepository {
  updateInstance(id: string, changes: ArchiveChanges): Promise<void>
  listDiscoveredSpecies(query: PageQuery): Promise<PageResult<DiscoveredSpeciesView>>
  listInstances(query: InstanceListQuery): Promise<PageResult<InstanceCard>>
  getInstanceDetail(instanceId: string): Promise<InstanceDetailView>
  getSpeciesDetail(speciesId: string): Promise<SpeciesDetailView>
}
