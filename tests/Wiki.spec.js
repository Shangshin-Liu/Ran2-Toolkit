import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { reactive, ref } from 'vue'
import { WIKI_SEED_ENTRIES } from '@/data/wikiSeed.js'

const mockRoute = reactive({ params: {}, meta: { title: '小小百科' } })
const push = vi.fn((loc) => { mockRoute.params = { ...(loc.params || {}) } })
const replace = vi.fn((loc) => { mockRoute.params = { ...(loc.params || {}) } })
const back = vi.fn()

vi.mock('vue-router', () => ({
  useRoute: () => mockRoute,
  useRouter: () => ({ push, replace, back })
}))
vi.mock('@/firebase.js', () => ({ db: {}, messaging: null }))
vi.mock('firebase/firestore', () => ({
  collection: vi.fn(), doc: vi.fn(), getDoc: vi.fn(), getDocs: vi.fn(), query: vi.fn(), where: vi.fn(),
  orderBy: vi.fn(), limit: vi.fn(), writeBatch: vi.fn(), updateDoc: vi.fn(), serverTimestamp: vi.fn()
}))
const loggedIn = ref(false)
vi.mock('@/composables/useAuth.js', () => ({
  useAuth: () => ({ isLoggedIn: loggedIn, currentUser: ref({ charId: '測試角色' }) })
}))
vi.mock('@/services/wikiService.js', () => ({
  loadWikiEntries: vi.fn(async () => ({ entries: WIKI_SEED_ENTRIES, mode: 'local' }))
}))

import Wiki from '@/views/Wiki.vue'

let mounted = []
const mountWiki = async () => {
  const wrapper = mount(Wiki, { attachTo: document.body })
  mounted.push(wrapper)
  await flushPromises()
  return wrapper
}

describe('Wiki.vue', () => {
  beforeEach(() => {
    mockRoute.params = {}
    loggedIn.value = false
    push.mockClear()
    replace.mockClear()
  })
  afterEach(() => {
    mounted.forEach(w => w.unmount())
    mounted = []
  })

  it('所有分類使用統一的列表顯示，只顯示標題不顯示內文', async () => {
    const wrapper = await mountWiki()
    const rows = wrapper.findAll('.wiki-row')
    expect(rows).toHaveLength(WIKI_SEED_ENTRIES.length)
    expect(wrapper.find('[data-test="row-W0008"]').text()).toContain('聊天巨集也能一鍵廣播')
    expect(wrapper.text()).not.toContain('發到廣播頻道')
  })

  it('搜尋與分類篩選', async () => {
    const wrapper = await mountWiki()
    await wrapper.find('.search-input').setValue('背包')
    expect(wrapper.findAll('.wiki-row')).toHaveLength(1)
    await wrapper.find('.search-input').setValue('')
    await wrapper.find('[data-test="category-select"]').setValue('data')
    expect(wrapper.findAll('.wiki-row').map(r => r.attributes('data-test'))).toEqual(['row-W0007'])
  })

  it('伺服器篩選為新大阪時隱藏僅限新東京的條目', async () => {
    const wrapper = await mountWiki()
    await wrapper.findAll('.server-btn').find(b => b.text() === '新大阪').trigger('click')
    expect(wrapper.find('[data-test="row-W0002"]').exists()).toBe(false)
  })

  it('點標題會改變網址，網址帶編號時以浮動視窗顯示內文', async () => {
    const wrapper = await mountWiki()
    await wrapper.find('[data-test="row-W0007"]').trigger('click')
    expect(push).toHaveBeenCalledWith({ name: 'Wiki', params: { id: 'W0007' } })
    await flushPromises()
    const modal = document.body.querySelector('.wiki-modal')
    expect(modal).not.toBeNull()
    expect(modal.querySelector('.wiki-modal-title').textContent).toContain('101')
    expect(modal.querySelector('table.wk-table')).not.toBeNull()
    expect(modal.textContent).toContain('網路文章')
    expect(modal.textContent).toContain('站長整理')
    expect(document.body.style.overflow).toBe('hidden')
  })

  it('網址指向不存在的編號時回到列表', async () => {
    mockRoute.params = { id: 'W9999' }
    const wrapper = await mountWiki()
    expect(replace).toHaveBeenCalledWith({ name: 'Wiki' })
  })

  it('未登入時無法提案修正，表單開啟中登出會自動關閉', async () => {
    mockRoute.params = { id: 'W0003' }
    const wrapper = await mountWiki()
    const btn = document.body.querySelector('[data-test="propose-edit"]')
    expect(btn.disabled).toBe(true)
    expect(document.body.querySelector('.wiki-modal').textContent).toContain('登入後可使用此功能')

    loggedIn.value = true
    await flushPromises()
    expect(document.body.querySelector('[data-test="propose-edit"]').disabled).toBe(false)
    document.body.querySelector('[data-test="propose-edit"]').click()
    await flushPromises()
    expect(document.body.querySelector('.wp-title').textContent).toContain('提案修正')

    loggedIn.value = false
    await flushPromises()
    expect(document.body.querySelector('.wp-modal')).toBeNull()
  })

  it('未登入時無法提供新知識，登入後可以開啟表單', async () => {
    const wrapper = await mountWiki()
    expect(wrapper.find('[data-test="btn-create"]').attributes('disabled')).toBeDefined()
    loggedIn.value = true
    await flushPromises()
    await wrapper.find('[data-test="btn-create"]').trigger('click')
    await flushPromises()
    expect(document.body.querySelector('.wp-modal')).not.toBeNull()
    expect(document.body.querySelector('.wp-title').textContent).toContain('提供新知識')
  })
})
