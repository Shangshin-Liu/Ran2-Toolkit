// @vitest-environment node
import { describe, it, expect } from 'vitest'
import { reviewWikiProposal } from '../scripts/devWikiReviewApi.js'

// 簡易的 Admin SDK Firestore 模擬：docs 以「集合/文件」為 key
const makeDb = (docs) => {
  const ref = (col, id) => ({ key: `${col}/${id}`, get: async () => ({ exists: !!docs[`${col}/${id}`], data: () => docs[`${col}/${id}`] }) })
  return {
    docs,
    collection: (col) => ({ doc: (id) => ref(col, id) }),
    batch: () => {
      const ops = []
      return {
        set: (r, data, opts) => ops.push(() => { docs[r.key] = opts?.merge ? { ...(docs[r.key] || {}), ...data } : { ...data } }),
        update: (r, data) => ops.push(() => { docs[r.key] = { ...docs[r.key], ...data } }),
        commit: async () => ops.forEach(op => op())
      }
    }
  }
}

const fields = { category: 'trivia', title: '新知識', content: '內容', sourceType: 'player', sourceUrl: '', server: 'all' }

describe('reviewWikiProposal（小小百科本機審核 API）', () => {
  it('採納新增：配發下一個編號、作者為提案人並更新版本', async () => {
    const db = makeDb({
      'metadata/wiki': { seq: 8, lastUpdated: 1 },
      'wiki_proposals/p1': { type: 'create', entryId: '', entryTitle: '新知識', changes: fields, before: {}, reason: '', authorCharId: '丙', status: 'pending' }
    })
    const res = await reviewWikiProposal({ db, id: 'p1', status: 'accepted', now: 100 })
    expect(res.entryId).toBe('W0009')
    expect(db.docs['wiki/W0009']).toMatchObject({ id: 'W0009', title: '新知識', author: '丙', contributors: [], updatedAt: 100 })
    expect(db.docs['metadata/wiki']).toMatchObject({ seq: 9, lastUpdated: 100 })
    expect(db.docs['wiki_proposals/p1']).toMatchObject({ status: 'accepted', entryId: 'W0009', reviewedAt: 100 })
  })

  it('採納修正：套用變更並把提案人加入協作者', async () => {
    const db = makeDb({
      'metadata/wiki': { seq: 8, lastUpdated: 1 },
      'wiki/W0003': { id: 'W0003', ...fields, author: '甲', contributors: ['乙'], updatedAt: 1 },
      'wiki_proposals/p2': { type: 'update', entryId: 'W0003', entryTitle: '新知識', changes: { title: '改過的標題' }, before: { title: '新知識' }, reason: '更正', authorCharId: '丙', status: 'pending' }
    })
    const res = await reviewWikiProposal({ db, id: 'p2', status: 'accepted', now: 200 })
    expect(res.warnings).toEqual([])
    expect(db.docs['wiki/W0003']).toMatchObject({ title: '改過的標題', contributors: ['乙', '丙'], updatedAt: 200, author: '甲' })
    expect(db.docs['metadata/wiki'].lastUpdated).toBe(200)
  })

  it('已處理的提案不能再採納，修改不存在的條目會失敗', async () => {
    const db = makeDb({
      'wiki_proposals/p3': { type: 'create', changes: fields, authorCharId: '丙', status: 'accepted' },
      'wiki_proposals/p4': { type: 'update', entryId: 'W0099', changes: { title: 'x' }, before: { title: 'y' }, reason: 'r', authorCharId: '丙', status: 'pending' }
    })
    await expect(reviewWikiProposal({ db, id: 'p3', status: 'accepted' })).rejects.toThrow('只有待審核的提案可以採納')
    await expect(reviewWikiProposal({ db, id: 'p4', status: 'accepted' })).rejects.toThrow('找不到要修改的條目')
  })

  it('撤回不會寫入條目', async () => {
    const db = makeDb({ 'wiki_proposals/p5': { type: 'create', changes: fields, authorCharId: '丙', status: 'pending' } })
    await reviewWikiProposal({ db, id: 'p5', status: 'withdrawn', note: '重複', now: 5 })
    expect(db.docs['wiki_proposals/p5']).toMatchObject({ status: 'withdrawn', reviewNote: '重複' })
    expect(Object.keys(db.docs).some(k => k.startsWith('wiki/'))).toBe(false)
  })
})
