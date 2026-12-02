<template>
  <Teleport to="body">
    <transition name="wiki-fade">
      <div v-if="show" class="rv-overlay" @click.self="emit('close')">
        <div class="rv-modal" role="dialog" aria-modal="true" aria-labelledby="rv-title" @keydown.esc="emit('close')">
          <header class="rv-head">
            <h2 id="rv-title" class="rv-title">{{ canReview ? '🛠️ 已提案的知識（審核）' : '📋 已提案的知識' }}</h2>
            <button type="button" class="close-btn" @click="emit('close')" aria-label="關閉">✕</button>
          </header>

          <div class="rv-tabs">
            <button
              v-for="(label, key) in tabs"
              :key="key"
              type="button"
              class="rv-tab"
              :class="{ active: activeTab === key }"
              @click="activeTab = key"
              :data-test="`tab-${key}`"
            >{{ label }}（{{ countOf(key) }}）</button>
            <label class="mine-only"><input type="checkbox" v-model="mineOnly" /> 只看我的提案</label>
          </div>

          <div class="rv-body">
            <div v-if="loading" class="rv-empty">載入中…</div>
            <div v-else-if="loadError" class="rv-empty rv-error">
              ⚠️ {{ loadError }}
              <div><button type="button" class="act" @click="reload">重新讀取</button></div>
            </div>
            <div v-else-if="filtered.length === 0" class="rv-empty">目前沒有提案</div>

            <div v-for="p in paged" :key="p.id" class="rv-item" :class="{ expanded: expandedId === p.id }" :data-test="`proposal-${p.id}`">
              <button type="button" class="rv-summary" @click="toggle(p.id)">
                <span class="arrow">{{ expandedId === p.id ? '▾' : '▸' }}</span>
                <span class="type-pill" :class="`type-${p.type}`" data-test="type-pill">{{ WIKI_PROPOSAL_TYPES[p.type] || p.type }}</span>
                <span class="sum-title">
                  <span v-if="p.entryId" class="entry-no">{{ p.entryId }}</span>
                  {{ titleOf(p) }}
                </span>
                <span class="sum-author">{{ p.authorCharId || '—' }}<span v-if="store.isMine(p.id)" class="mine-tag">我</span></span>
                <span class="sum-time">{{ formatWikiDate(p.createdAt) }}</span>
                <span class="status-pill" :class="`status-${p.status}`">{{ WIKI_PROPOSAL_STATUS[p.status] || p.status }}</span>
              </button>

              <div v-if="expandedId === p.id" class="rv-detail">
                <p v-if="p.reason" class="rv-reason"><span class="label">{{ p.type === 'update' ? '修正理由' : '補充說明' }}</span>{{ p.reason }}</p>

                <div v-for="row in describeWikiChanges(p)" :key="row.key" class="diff-row">
                  <div class="diff-label">{{ row.label }}</div>
                  <template v-if="row.long">
                    <div class="diff-cols" :class="{ single: p.type === 'create' }">
                      <div v-if="p.type === 'update'" class="diff-box before"><div class="box-tag">修改前</div><pre>{{ row.before }}</pre></div>
                      <div class="diff-box after">
                        <div class="box-tag">{{ p.type === 'update' ? '修改後' : '內文預覽' }}</div>
                        <WikiContent v-if="p.type === 'create'" :content="p.changes.content" />
                        <pre v-else>{{ row.after }}</pre>
                      </div>
                    </div>
                  </template>
                  <div v-else class="diff-inline">
                    <template v-if="p.type === 'update'"><span class="before-text">{{ row.before }}</span><span class="to">→</span></template>
                    <span class="after-text">{{ row.after }}</span>
                  </div>
                </div>

                <p v-if="p.reviewNote && p.status !== 'pending'" class="rv-reason"><span class="label">備註</span>{{ p.reviewNote }}</p>
                <p v-if="p.status === 'accepted' && p.entryId && p.type === 'create'" class="rv-meta">已收錄為 {{ p.entryId }}</p>

                <component
                  :is="ReviewActions"
                  v-if="canReview && ReviewActions"
                  :proposal="p"
                  :entry="entriesById[p.entryId] || null"
                  :store="store"
                  @changed="onChanged"
                />
                <div v-else-if="p.status === 'pending' && store.isMine(p.id)" class="rv-actions">
                  <button type="button" class="act act-danger" @click="withdrawMine(p)">
                    {{ confirmingWithdraw === p.id ? '再按一次確認撤回' : '撤回我的提案' }}
                  </button>
                </div>
                <p v-if="actionError" class="rv-error-text">⚠️ {{ actionError }}</p>
              </div>
            </div>
          </div>

          <footer class="rv-pager">
            <span class="pager-count">共 {{ filtered.length }} 筆</span>
            <button type="button" class="act" :disabled="page <= 1" @click="goPage(page - 1)">‹ 上一頁</button>
            <span>{{ page }} / {{ totalPages }}</span>
            <button type="button" class="act" :disabled="page >= totalPages" @click="goPage(page + 1)">下一頁 ›</button>
          </footer>
        </div>
      </div>
    </transition>
  </Teleport>
</template>

<script setup>
import { computed, defineAsyncComponent, ref, watch } from 'vue'
import WikiContent from '@/components/WikiContent.vue'
import { WIKI_PROPOSAL_STATUS, WIKI_PROPOSAL_TYPES, describeWikiChanges, formatWikiDate } from '@/utils/wiki.js'
import { getWikiProposalStore } from '@/services/wikiProposalService.js'
import { useScrollLock } from '@/composables/useScrollLock.js'

const PAGE_SIZE = 10

// 審核操作只在開發模式動態載入，正式建置不包含
const ReviewActions = import.meta.env.DEV
  ? defineAsyncComponent(() => import('./dev/WikiReviewActions.vue'))
  : null

const props = defineProps({
  show: { type: Boolean, default: false },
  canReview: { type: Boolean, default: false },
  entries: { type: Array, default: () => [] },
  store: { type: Object, default: null }
})
const emit = defineEmits(['close', 'changed'])

useScrollLock(() => props.show)

const store = computed(() => props.store || getWikiProposalStore()).value
const entriesById = computed(() => Object.fromEntries(props.entries.map(e => [e.id, e])))

const tabs = { pending: '待審核', accepted: '已採納', withdrawn: '已撤回', all: '全部' }
const proposals = ref([])
const activeTab = ref('pending')
const mineOnly = ref(false)
const expandedId = ref(null)
const confirmingWithdraw = ref(null)
const actionError = ref('')
const loading = ref(false)
const loadError = ref('')

const reload = async () => {
  loading.value = proposals.value.length === 0
  loadError.value = ''
  try {
    proposals.value = await store.list()
  } catch (err) {
    proposals.value = []
    loadError.value = `讀取提案失敗：${err?.code === 'permission-denied' ? '沒有讀取權限' : (err?.message || err)}`
  } finally {
    loading.value = false
  }
}

watch(() => props.show, (v) => {
  if (v) {
    reload()
    confirmingWithdraw.value = null
    actionError.value = ''
  }
}, { immediate: true })

const visible = computed(() => (mineOnly.value ? proposals.value.filter(p => store.isMine(p.id)) : proposals.value))
const countOf = (key) => (key === 'all' ? visible.value.length : visible.value.filter(p => p.status === key).length)
const filtered = computed(() => (activeTab.value === 'all' ? visible.value : visible.value.filter(p => p.status === activeTab.value)))

const page = ref(1)
const totalPages = computed(() => Math.max(1, Math.ceil(filtered.value.length / PAGE_SIZE)))
const paged = computed(() => filtered.value.slice((page.value - 1) * PAGE_SIZE, page.value * PAGE_SIZE))
const goPage = (n) => {
  page.value = Math.min(totalPages.value, Math.max(1, n))
  expandedId.value = null
}
watch([activeTab, mineOnly], () => goPage(1))

const titleOf = (p) => p.changes?.title || p.entryTitle || entriesById.value[p.entryId]?.title || '（無標題）'

const toggle = (id) => {
  expandedId.value = expandedId.value === id ? null : id
  confirmingWithdraw.value = null
  actionError.value = ''
}

const withdrawMine = async (p) => {
  if (confirmingWithdraw.value !== p.id) {
    confirmingWithdraw.value = p.id
    return
  }
  actionError.value = ''
  try {
    await store.withdraw(p.id)
    confirmingWithdraw.value = null
    await reload()
  } catch (err) {
    actionError.value = err?.message || String(err)
  }
}

const onChanged = async () => {
  await reload()
  emit('changed')
}
</script>

<style scoped>
.rv-overlay { position: fixed; inset: 0; z-index: 2100; background: rgba(3, 4, 8, 0.75); display: flex; align-items: center; justify-content: center; padding: 24px; overscroll-behavior: contain; }
.rv-modal { width: min(860px, 100%); height: min(86vh, 820px); display: flex; flex-direction: column; background: #0e1118; border: 1px solid rgba(200, 0, 255, 0.45); border-radius: 14px; overflow: hidden; }
.rv-head { display: flex; justify-content: space-between; align-items: center; padding: 14px 20px; border-bottom: 1px solid rgba(255, 255, 255, 0.08); }
.rv-title { margin: 0; font-size: 1.15rem; color: #e0a3ff; }
.close-btn { background: none; border: 1px solid rgba(255, 255, 255, 0.12); color: #8a99ad; width: 32px; height: 32px; border-radius: 8px; cursor: pointer; }
.close-btn:hover { color: #fff; border-color: #c800ff; }
.rv-tabs { display: flex; gap: 6px; align-items: center; flex-wrap: wrap; padding: 10px 20px; border-bottom: 1px solid rgba(255, 255, 255, 0.06); }
.rv-tab { background: rgba(255, 255, 255, 0.03); border: 1px solid rgba(255, 255, 255, 0.1); color: #8a99ad; border-radius: 999px; padding: 4px 12px; cursor: pointer; font-size: 0.84rem; }
.rv-tab.active { color: #fff; border-color: #c800ff; background: rgba(200, 0, 255, 0.15); }
.mine-only { margin-left: auto; font-size: 0.82rem; color: #8a99ad; display: inline-flex; gap: 4px; align-items: center; }
.rv-body { flex: 1; overflow-y: auto; overscroll-behavior: contain; padding: 10px 20px; }
.rv-empty { text-align: center; color: #8a99ad; padding: 40px 0; }
.rv-error { color: #ff7a9c; }
.rv-item { border: 1px solid rgba(255, 255, 255, 0.07); border-radius: 8px; margin-bottom: 8px; background: rgba(255, 255, 255, 0.02); }
.rv-item.expanded { border-color: rgba(200, 0, 255, 0.4); }
.rv-summary { display: grid; grid-template-columns: 14px auto 1fr auto auto auto; gap: 10px; align-items: center; width: 100%; background: none; border: none; color: inherit; text-align: left; padding: 9px 12px; cursor: pointer; font: inherit; font-size: 0.88rem; }
.arrow { color: #8a99ad; }
.sum-title { color: #fff; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; min-width: 0; }
.entry-no { font-family: Consolas, monospace; color: #c800ff; margin-right: 4px; font-size: 0.82rem; }
.sum-author, .sum-time { color: #8a99ad; font-size: 0.8rem; white-space: nowrap; }
.mine-tag { margin-left: 4px; padding: 0 5px; border-radius: 4px; background: rgba(0, 229, 255, 0.15); color: #00e5ff; font-size: 0.72rem; }
.type-pill { font-size: 0.74rem; padding: 1px 8px; border-radius: 4px; font-weight: 700; white-space: nowrap; }
.type-create { background: rgba(46, 204, 113, 0.15); color: #2ecc71; }
.type-update { background: rgba(245, 176, 65, 0.15); color: #f5b041; }
.status-pill { font-size: 0.74rem; padding: 1px 8px; border-radius: 999px; white-space: nowrap; border: 1px solid; }
.status-pending { color: #f5b041; border-color: rgba(245, 176, 65, 0.5); }
.status-accepted { color: #2ecc71; border-color: rgba(46, 204, 113, 0.5); }
.status-withdrawn { color: #8a99ad; border-color: rgba(138, 153, 173, 0.4); }
.rv-detail { padding: 4px 14px 14px 36px; font-size: 0.88rem; }
.rv-reason { margin: 6px 0; color: #e6e9f0; line-height: 1.6; }
.rv-meta { margin: 6px 0; color: #2ecc71; font-size: 0.84rem; }
.label { display: inline-block; color: #8a99ad; margin-right: 8px; font-size: 0.8rem; }
.diff-row { margin-top: 10px; }
.diff-label { color: #8a99ad; font-size: 0.8rem; margin-bottom: 4px; }
.diff-inline { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
.before-text { color: #ff7a9c; text-decoration: line-through; }
.after-text { color: #2ecc71; word-break: break-all; }
.to { color: #8a99ad; }
.diff-cols { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
.diff-cols.single { grid-template-columns: 1fr; }
.diff-box { border-radius: 8px; padding: 8px 10px; max-height: 260px; overflow: auto; }
.diff-box.before { background: rgba(255, 0, 85, 0.06); border: 1px solid rgba(255, 0, 85, 0.25); }
.diff-box.after { background: rgba(46, 204, 113, 0.05); border: 1px solid rgba(46, 204, 113, 0.25); }
.box-tag { font-size: 0.72rem; color: #8a99ad; margin-bottom: 4px; }
.diff-box pre { margin: 0; white-space: pre-wrap; word-break: break-word; font-family: Consolas, 'Microsoft JhengHei', monospace; font-size: 0.82rem; color: #e6e9f0; }
.rv-actions { margin-top: 10px; }
.act { background: rgba(255, 255, 255, 0.04); border: 1px solid rgba(255, 255, 255, 0.14); color: #e6e9f0; border-radius: 6px; padding: 4px 12px; cursor: pointer; font-size: 0.82rem; }
.act:disabled { opacity: 0.4; cursor: not-allowed; }
.act-danger { color: #ff7a9c; border-color: rgba(255, 0, 85, 0.4); }
.rv-error-text { color: #ff7a9c; margin: 6px 0 0 0; }
.rv-pager { display: flex; gap: 10px; align-items: center; justify-content: flex-end; padding: 10px 20px; border-top: 1px solid rgba(255, 255, 255, 0.08); font-size: 0.85rem; color: #8a99ad; }
.pager-count { margin-right: auto; }
.wiki-fade-enter-active, .wiki-fade-leave-active { transition: opacity 0.18s ease; }
.wiki-fade-enter-from, .wiki-fade-leave-to { opacity: 0; }
@media (max-width: 768px) {
  .rv-overlay { padding: 8px; }
  .rv-summary { grid-template-columns: 14px auto 1fr auto; }
  .sum-author, .sum-time { display: none; }
  .rv-detail { padding-left: 14px; }
  .diff-cols { grid-template-columns: 1fr; }
}
</style>
