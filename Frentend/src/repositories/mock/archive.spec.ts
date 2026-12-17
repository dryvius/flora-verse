import { beforeEach, afterEach, expect, it, vi } from 'vitest'
import { ConfirmationType } from '@/enums/confirmation-type'
import { RecognitionStatus } from '@/enums/recognition-status'
import { getRepositories } from '@/repositories/create-repository'
import { allPages } from '@/services/pages'
import { groupInstancesBySpecies } from '@/services/collection-service'
import { resetUniMock } from '@/test/uni-mock'
import { getMockDb, mutateMockDb, setCollectionOwner } from './store'

vi.mock('@/utils/delay', () => ({ delay: async () => {} }))
const repo = getRepositories()
const user = { id: 'a', displayName: 'A', avatarKey: '', createdAt: '' }
const save = vi.fn()

beforeEach(() => {
  resetUniMock()
  setCollectionOwner(null)
  setCollectionOwner(user)
  save.mockReset().mockImplementation(options => options.success({ savedFilePath: 'saved.jpg' }))
  Object.assign(uni, { saveFile: save })
})
afterEach(() => setCollectionOwner(null))

async function prepare(index = 0) {
  const image = await repo.image.upload('temp.jpg')
  const task = await repo.recognition.createTask(image)
  mutateMockDb(db => {
    db.tasks.find(row => row.id === task.id)!.status = RecognitionStatus.Succeeded
  })
  return {
    recognitionTaskId: task.id,
    imageKey: image.imageKey,
    speciesId: getMockDb().species[index]!.id,
    confirmationType: ConfirmationType.ManualSearch,
    idempotencyKey: task.id
  }
}

it('only saves confirmed photos, retries failures and keeps confirmations idempotent', async () => {
  const input = await prepare()
  expect(save).not.toHaveBeenCalled()
  save.mockImplementationOnce(options => options.fail())
  await expect(repo.capture.create(input)).rejects.toThrow('保存失败')
  expect(getMockDb().instances).toHaveLength(0)
  const first = await repo.capture.create(input)
  expect(first.isFirstDiscovery).toBe(true)
  expect(await repo.capture.create(input)).toEqual(first)
  expect((await repo.capture.create(await prepare())).isFirstDiscovery).toBe(false)
  expect(getMockDb().discoveries[0]?.instanceCount).toBe(2)
  expect(getMockDb().images).toHaveLength(2)
})

it('keeps notes, likes and a lower-power pinned plant private across account switches', async () => {
  const { instance } = await repo.capture.create(await prepare())
  await repo.capture.create(await prepare(3))
  await repo.collection.updateInstance(instance.id, { nickname: '  小绿 ', note: '春天', favorite: true, featured: true })
  expect((await repo.home.getOverview()).featuredPlant?.instanceId).toBe(instance.id)
  setCollectionOwner({ ...user, id: 'b' })
  expect(getMockDb().images).toHaveLength(0)
  await expect(repo.collection.getInstanceDetail(instance.id)).rejects.toThrow()
  setCollectionOwner(user)
  expect(await repo.collection.getInstanceDetail(instance.id)).toMatchObject({
    nickname: '小绿', note: '春天', favorite: true, featured: true, coverImageUrl: 'saved.jpg'
  })
  await repo.collection.updateInstance(instance.id, { featured: false })
  expect((await repo.home.getOverview()).featuredPlant?.instanceId).not.toBe(instance.id)
})

it('groups all records across the first fifty items', async () => {
  const { instance } = await repo.capture.create(await prepare())
  mutateMockDb(db => {
    const original = db.instances[0]!
    for (let i = 0; i < 51; i++) db.instances.push({ ...original, id: instance.id + i })
  })
  const rows = await allPages(query => repo.collection.listInstances(query))
  expect(groupInstancesBySpecies(rows)[0]?.instanceCount).toBe(52)
})
