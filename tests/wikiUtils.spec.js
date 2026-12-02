import { describe, it, expect } from 'vitest'
import {
  addContributor, applyWikiProposal, buildWikiProposal, checkWikiStale, describeWikiChanges,
  formatWikiId, matchesWikiSearch, validateWikiProposal
} from '@/utils/wiki.js'
import { WIKI_SEED_ENTRIES } from '@/data/wikiSeed.js'

const form = () => ({
  category: 'item', title: '背包上限', content: '最多 **72 格**', sourceType: 'player', sourceUrl: '', server: 'all'
})
const entry = () => ({ id: 'W0003', ...form(), author: '甲', contributors: ['乙'], updatedAt: 1, createdAt: 1 })

describe('小小百科資料工具', () => {
  it('種子資料欄位皆合法且編號唯一', () => {
    const ids = new Set()
    for (const e of WIKI_SEED_ENTRIES) {
      expect(ids.has(e.id)).toBe(false)
      ids.add(e.id)
      const errors = validateWikiProposal(buildWikiProposal({ type: 'create', form: e, authorCharId: e.author }))
      expect(errors).toEqual([])
    }
  })

  it('新增提案需要全部欄位，理由選填', () => {
    const p = buildWikiProposal({ type: 'create', form: form(), authorCharId: '丙' })
    expect(validateWikiProposal(p)).toEqual([])
    const bad = buildWikiProposal({ type: 'create', form: { ...form(), title: '', category: 'xx' }, authorCharId: '丙' })
    const errors = validateWikiProposal(bad)
    expect(errors).toContain('請填寫標題')
    expect(errors).toContain('請選擇分類')
  })

  it('修改提案只記錄有變動的欄位，理由必填', () => {
    const p = buildWikiProposal({ type: 'update', form: { ...form(), title: '背包最多幾格' }, entry: entry(), authorCharId: '丙' })
    expect(p.changes).toEqual({ title: '背包最多幾格' })
    expect(p.before).toEqual({ title: '背包上限' })
    expect(validateWikiProposal(p)).toContain('請填寫修正理由')
    const noChange = buildWikiProposal({ type: 'update', form: form(), entry: entry(), reason: 'x', authorCharId: '丙' })
    expect(validateWikiProposal(noChange)).toContain('內容沒有任何修改')
  })

  it('來源網址只接受 http(s)', () => {
    const p = buildWikiProposal({ type: 'create', form: { ...form(), sourceUrl: 'javascript:alert(1)' }, authorCharId: '丙' })
    expect(validateWikiProposal(p)).toContain('來源網址需以 http:// 或 https:// 開頭')
  })

  it('採納修改：協作者依序加入、不重複、作者不列入', () => {
    expect(addContributor(entry(), '丙')).toEqual(['乙', '丙'])
    expect(addContributor(entry(), '乙')).toEqual(['乙'])
    expect(addContributor(entry(), '甲')).toEqual(['乙'])
    const p = buildWikiProposal({ type: 'update', form: { ...form(), content: '72 格' }, entry: entry(), reason: '更正', authorCharId: '丙' })
    const next = applyWikiProposal({ proposal: p, entry: entry(), now: 99 })
    expect(next.content).toBe('72 格')
    expect(next.contributors).toEqual(['乙', '丙'])
    expect(next.updatedAt).toBe(99)
    expect(next.author).toBe('甲')
  })

  it('採納新增：作者為提案人，最後修改日期為建立時間', () => {
    const p = buildWikiProposal({ type: 'create', form: form(), authorCharId: '丙' })
    const created = applyWikiProposal({ proposal: p, id: formatWikiId(12), now: 50 })
    expect(created).toMatchObject({ id: 'W0012', author: '丙', contributors: [], createdAt: 50, updatedAt: 50 })
  })

  it('偵測提案送出後條目又被修改', () => {
    const p = buildWikiProposal({ type: 'update', form: { ...form(), title: '新標題' }, entry: entry(), reason: 'x', authorCharId: '丙' })
    expect(checkWikiStale(entry(), p)).toEqual([])
    expect(checkWikiStale({ ...entry(), title: '別人改過' }, p)).toEqual(['標題'])
  })

  it('差異說明會轉換列舉文字', () => {
    const p = buildWikiProposal({ type: 'update', form: { ...form(), category: 'trivia' }, entry: entry(), reason: 'x', authorCharId: '丙' })
    expect(describeWikiChanges(p)[0]).toMatchObject({ label: '分類', before: '道具', after: '冷知識' })
  })

  it('搜尋可比對編號、標題與內文', () => {
    expect(matchesWikiSearch(entry(), 'w0003')).toBe(true)
    expect(matchesWikiSearch(entry(), '72')).toBe(true)
    expect(matchesWikiSearch(entry(), '星座')).toBe(false)
  })
})
