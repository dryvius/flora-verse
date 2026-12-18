import { beforeEach, describe, expect, it } from 'vitest'
import { resetUniMock } from '@/test/uni-mock'
import { readStorage } from '@/utils/storage'
import { discardPlace, PLACE_KEY, savePlace, takePlace, type HomePlace } from './place'

const place: HomePlace = { owner: 'usr_a', tab: '收藏', section: '套装', chapter: 'forest' }

describe('过期后来源', () => {
  beforeEach(resetUniMock)

  it('只记下账号、分区和章节，同账号可回到该处', () => {
    savePlace(place)
    expect(Object.keys(readStorage<HomePlace>(PLACE_KEY) ?? {}).sort()).toEqual(['chapter', 'owner', 'section', 'tab'])
    expect(takePlace('usr_a')).toEqual(place)
    expect(readStorage(PLACE_KEY)).toBeNull()
  })

  it('换号丢弃来源，不保留上一账号的位置', () => {
    savePlace(place)
    expect(takePlace('usr_b')).toBeNull()
    expect(readStorage(PLACE_KEY)).toBeNull()
    discardPlace()
  })
})
