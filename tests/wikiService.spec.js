import { describe, it, expect, vi } from 'vitest'

vi.mock('@/firebase.js', () => ({ db: {}, messaging: null }))
vi.mock('firebase/firestore', () => ({
  collection: vi.fn(), doc: vi.fn(), getDoc: vi.fn(), getDocs: vi.fn(), query: vi.fn(), where: vi.fn()
}))

import { createFirestoreWikiProvider, WIKI_CACHE_KEY } from '@/services/wikiService.js'

const memoryStorage = () => {
  const data = {}
  return {
    getItem: (k) => (k in data ? data[k] : null),
    setItem: (k, v) => { data[k] = String(v) },
    removeItem: (k) => { delete data[k] },
    data
  }
}

const e = (id, updatedAt, extra = {}) => ({ id, title: id, updatedAt, ...extra })

describe('小小百科快取與增量更新', () => {
  it('沒有快取時整包下載並寫入快取', async () => {
    const storage = memoryStorage()
    const getAll = vi.fn(async () => [e('W0002', 10), e('W0001', 10), e('W0003', 10, { deleted: true })])
    const provider = createFirestoreWikiProvider({ storage, getMeta: async () => ({ lastUpdated: 10, schemaVersion: '1' }), getAll, getChangedSince: vi.fn() })
    const res = await provider.fetchEntries()
    expect(res.mode).toBe('full')
    expect(res.entries.map(x => x.id)).toEqual(['W0001', 'W0002'])
    expect(JSON.parse(storage.data[WIKI_CACHE_KEY]).lastUpdated).toBe(10)
  })

  it('版本相同時直接使用快取，不讀取條目', async () => {
    const storage = memoryStorage()
    const meta = async () => ({ lastUpdated: 10, schemaVersion: '1' })
    await createFirestoreWikiProvider({ storage, getMeta: meta, getAll: async () => [e('W0001', 10)] }).fetchEntries()
    const getAll = vi.fn()
    const getChangedSince = vi.fn()
    const res = await createFirestoreWikiProvider({ storage, getMeta: meta, getAll, getChangedSince }).fetchEntries()
    expect(res.mode).toBe('cache')
    expect(getAll).not.toHaveBeenCalled()
    expect(getChangedSince).not.toHaveBeenCalled()
  })

  it('雲端有異動時只下載變更的條目，並移除已下架條目', async () => {
    const storage = memoryStorage()
    await createFirestoreWikiProvider({
      storage,
      getMeta: async () => ({ lastUpdated: 10, schemaVersion: '1' }),
      getAll: async () => [e('W0001', 10), e('W0002', 10)]
    }).fetchEntries()

    const getAll = vi.fn()
    const getChangedSince = vi.fn(async () => [e('W0001', 20, { title: '改過' }), e('W0002', 20, { deleted: true }), e('W0003', 20)])
    const res = await createFirestoreWikiProvider({
      storage, getMeta: async () => ({ lastUpdated: 20, schemaVersion: '1' }), getAll, getChangedSince
    }).fetchEntries()

    expect(getChangedSince).toHaveBeenCalledWith(10)
    expect(getAll).not.toHaveBeenCalled()
    expect(res.mode).toBe('incremental')
    expect(res.entries.map(x => `${x.id}:${x.title}`)).toEqual(['W0001:改過', 'W0003:W0003'])
    expect(JSON.parse(storage.data[WIKI_CACHE_KEY]).lastUpdated).toBe(20)
  })

  it('資料格式版本改變時整包重新下載', async () => {
    const storage = memoryStorage()
    await createFirestoreWikiProvider({ storage, getMeta: async () => ({ lastUpdated: 10, schemaVersion: '1' }), getAll: async () => [e('W0001', 10)] }).fetchEntries()
    const getAll = vi.fn(async () => [e('W0001', 30)])
    const res = await createFirestoreWikiProvider({ storage, getMeta: async () => ({ lastUpdated: 30, schemaVersion: '2' }), getAll, getChangedSince: vi.fn() }).fetchEntries()
    expect(res.mode).toBe('full')
    expect(getAll).toHaveBeenCalled()
  })

  it('讀取版本失敗時先使用快取', async () => {
    const storage = memoryStorage()
    await createFirestoreWikiProvider({ storage, getMeta: async () => ({ lastUpdated: 10, schemaVersion: '1' }), getAll: async () => [e('W0001', 10)] }).fetchEntries()
    const res = await createFirestoreWikiProvider({ storage, getMeta: async () => { throw new Error('offline') }, getAll: vi.fn() }).fetchEntries()
    expect(res.mode).toBe('cache')
    expect(res.entries).toHaveLength(1)
  })
})
