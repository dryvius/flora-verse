import { describe, expect, it } from 'vitest'
import { catalogStorageKey, featureHints, filterSpecies, freshPages, keptChoice, medalVersions, publishedIds, seasonIds, seasonSpecies } from './catalog'
import type { Journal } from '../prototype/cloud'

function book(partial: Pick<Journal, 'species'> & Partial<Journal>): Pick<Journal, 'species' | 'batches'> {
  return partial
}

describe('目录增量', () => {
  it('旧接口按物种去重，首次同步不提示新增页', () => {
    const pages = publishedIds(book({
      species: [
        { id: 'rose', chineseName: '玫瑰', description: '' },
        { id: 'rose', chineseName: '玫瑰', description: '' },
        { id: 'sun', chineseName: '向日葵', description: '' },
      ],
    }))
    expect(pages).toEqual(['rose', 'sun'])
    expect(freshPages(null, pages)).toEqual([])
  })

  it('第二批只计入新物种，重复出现的目录身份不加页', () => {
    const previous = ['spc_helianthus_annuus', 'spc_rosa_rugosa']
    const clover = 'spc_trifolium_repens'
    const pages = publishedIds(book({
      species: [],
      catalogVersion: 2,
      batches: [
        { version: 1, speciesIds: [...previous, previous[0]!] },
        { version: 2, speciesIds: [previous[0]!, clover, clover] },
      ],
    }))
    expect(pages).toEqual([...previous, clover])
    expect(freshPages(previous, pages)).toEqual([clover])
  })

  it('下架物种退出分母，已获得的纪念章按版本保留', () => {
    const sunflower = 'spc_helianthus_annuus'
    const pages = publishedIds(book({
      species: [{ id: sunflower, chineseName: '向日葵', description: '' }, { id: 'spc_rosa_rugosa', chineseName: '玫瑰', description: '' }],
      batches: [
        { version: 1, speciesIds: [sunflower] },
        { version: 2, speciesIds: [] },
      ],
    }))
    expect(pages).toEqual([sunflower])
    expect(freshPages([sunflower, 'spc_rosa_rugosa'], pages)).toEqual([])
    expect(medalVersions([2, 1, 1])).toEqual([1, 2])
    expect(medalVersions()).toEqual([])
  })
})

describe('物种检索', () => {
  const rose = {
    id: 'spc_rosa_rugosa', chineseName: '玫瑰', description: '',
    scientificName: 'Rosa rugosa', commonNames: ['  刺玫  '],
  }
  const clover = {
    id: 'spc_trifolium_repens', chineseName: '白车轴草', description: '',
    scientificName: 'Trifolium repens', commonNames: ['三叶草'], features: ['三出复叶'],
  }
  const cactus = { id: 'spc_opuntia_dillenii', chineseName: '仙人掌', description: '' }

  it('忽略大小写和首尾空白，匹配中文名、别名、学名与特征', () => {
    const species = [rose, clover]
    expect(filterSpecies(species, '  ROSA  ').map(item => item.id)).toEqual([rose.id])
    expect(filterSpecies(species, ' 刺玫 ').map(item => item.id)).toEqual([rose.id])
    expect(filterSpecies(species, '三叶草').map(item => item.id)).toEqual([clover.id])
    expect(filterSpecies(species, '三出').map(item => item.id)).toEqual([clover.id])
    expect(filterSpecies(species, '   ').map(item => item.id)).toEqual([rose.id, clover.id])
  })

  it('旧接口四种特征仍能筛选候选和提示', () => {
    const species = [cactus, rose]
    expect(filterSpecies(species, '刺座').map(item => item.id)).toEqual([cactus.id])
    expect(featureHints(species, '刺座')).toEqual([['扁平茎节上有刺座', cactus.id]])
    expect(featureHints(species, '玫瑰').map(item => item[0])).toEqual(['带刺枝条与皱褶小叶'])
    expect(featureHints(species, '').map(item => item[1])).toEqual([cactus.id, rose.id])
  })

  it('自带特征时用新提示，旧文案仍可检索', () => {
    const detailed = { ...rose, features: ['重瓣'] }
    expect(filterSpecies([detailed], '皱褶').map(item => item.id)).toEqual([rose.id])
    expect(featureHints([detailed], '皱褶')).toEqual([['重瓣', rose.id]])
    expect(featureHints([detailed, clover], '三出')).toEqual([['三出复叶', clover.id]])
  })

  it('候选被隐藏后清空选择', () => {
    expect(keptChoice(rose.id, [rose])).toBe(rose.id)
    expect(keptChoice(rose.id, [clover])).toBe('')
    expect(keptChoice('', [rose])).toBe('')
  })
})

describe('初遇四季', () => {
  it('固定原四个物种，重复与新增都不进入套装', () => {
    const four = seasonIds.map(id => ({ id, chineseName: id, description: '' }))
    const extra = { id: 'spc_trifolium_repens', chineseName: '白车轴草', description: '' }
    expect(seasonSpecies([four[2]!, extra, four[0]!, four[0]!, four[3]!, four[1]!]).map(item => item.id))
      .toEqual([...seasonIds])
    expect(seasonSpecies([extra])).toEqual([])
  })
})

describe('预演缓存', () => {
  it('预演新增页与正式目录分键', () => {
    expect(catalogStorageKey('user', false)).toBe('floraverse.p2.catalog.user')
    expect(catalogStorageKey('user', true)).toBe('floraverse.p2.catalog.preview.user')
  })
})
