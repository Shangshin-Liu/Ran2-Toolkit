<template>
  <div class="wiki-page">
    <!-- 頂部標題與操作 -->
    <header class="wiki-header">
      <div>
        <h1 class="wiki-title">📖 小小百科</h1>
        <p class="wiki-subtitle">玩家整理的冷知識與小撇步 · 點標題查看內容，發現新知識也歡迎分享</p>
      </div>
      <div v-if="proposalEnabled" class="wiki-header-actions">
        <span class="btn-wrap">
          <button
            type="button"
            class="action-btn action-accent"
            :class="{ 'is-disabled': !isLoggedIn }"
            :disabled="!isLoggedIn"
            @click="openCreate"
            data-test="btn-create"
          >💡 提供新知識</button>
          <span v-if="!isLoggedIn" class="disabled-tip">登入後可使用此功能</span>
        </span>
        <button type="button" class="action-btn" @click="showPanel = true" data-test="btn-proposals">📋 已提案的知識</button>
      </div>
    </header>

    <!-- 搜尋、分類、伺服器篩選 -->
    <section class="wiki-toolbar" aria-label="搜尋與篩選">
      <div class="search-box">
        <span class="search-icon" aria-hidden="true">🔍</span>
        <input
          v-model="searchQuery"
          type="search"
          class="search-input"
          placeholder="搜尋標題、內文或編號，例如：背包、101、W0003"
          aria-label="搜尋小小百科"
        />
        <button v-if="searchQuery" type="button" class="search-clear" @click="searchQuery = ''" aria-label="清除搜尋">✕</button>
      </div>

      <select v-model="activeCategory" class="category-select" aria-label="分類篩選" data-test="category-select">
        <option value="all">全部分類（{{ countFor('all') }}）</option>
        <option v-for="cat in WIKI_CATEGORIES" :key="cat.id" :value="cat.id">
          {{ cat.icon }} {{ cat.label }}（{{ countFor(cat.id) }}）
        </option>
      </select>

      <div class="server-filter" role="group" aria-label="伺服器篩選">
        <button
          v-for="opt in serverOptions"
          :key="opt.id"
          type="button"
          class="server-btn"
          :class="{ active: activeServer === opt.id }"
          @click="activeServer = opt.id"
        >{{ opt.label }}</button>
      </div>
    </section>

    <!-- 條目列表：固定高度，條目多時在框內捲動 -->
    <section class="wiki-list-panel" aria-label="知識列表">
      <div class="list-status">
        <span>共 {{ filtered.length }} 則</span>
        <span v-if="loadError" class="status-error">⚠️ {{ loadError }}</span>
      </div>

      <div class="wiki-list" data-test="wiki-list">
        <p v-if="loading" class="list-empty">載入中…</p>
        <p v-else-if="!filtered.length" class="list-empty">
          {{ entries.length ? '找不到符合條件的知識，換個關鍵字或分類試試看？' : '目前還沒有任何知識，歡迎成為第一個分享的人！' }}
        </p>
        <template v-else>
        <button
          v-for="entry in filtered"
          :key="entry.id"
          type="button"
          class="wiki-row"
          :class="{ active: selectedEntry?.id === entry.id }"
          :data-test="`row-${entry.id}`"
          @click="openEntry(entry)"
        >
          <span class="row-no">{{ entry.id }}</span>
          <span class="row-cat" :title="categoryOf(entry.category).label">{{ categoryOf(entry.category).icon }} {{ categoryOf(entry.category).label }}</span>
          <span class="row-title">{{ entry.title }}</span>
          <span class="server-badge" :class="`server-${entry.server}`">{{ serverLabelOf(entry.server) }}</span>
          <span class="row-date">{{ formatWikiDate(entry.updatedAt) }}</span>
        </button>
        </template>
      </div>
    </section>

    <WikiEntryModal
      :entry="selectedEntry"
      :can-propose="isLoggedIn"
      :proposal-enabled="proposalEnabled"
      @close="closeEntry"
      @propose="openUpdate"
    />

    <WikiProposalModal
      :show="showProposal"
      :entry="proposalTarget"
      :author-char-id="currentUser?.charId || ''"
      @close="showProposal = false"
    />

    <WikiProposalPanel
      :show="showPanel"
      :can-review="canReview"
      :entries="entries"
      @close="showPanel = false"
      @changed="reloadEntries"
    />

    <transition name="toast">
      <div v-if="toast" class="wiki-toast" role="status">{{ toast }}</div>
    </transition>
  </div>
</template>

<script setup>
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import WikiEntryModal from '@/components/WikiEntryModal.vue'
import WikiProposalModal from '@/components/WikiProposalModal.vue'
import WikiProposalPanel from '@/components/WikiProposalPanel.vue'
import { WIKI_CATEGORIES, categoryOf, formatWikiDate, matchesWikiSearch, serverLabelOf } from '@/utils/wiki.js'
import { loadWikiEntries } from '@/services/wikiService.js'
import { isWikiProposalEnabled, isWikiReviewEnabled } from '@/services/wikiProposalService.js'
import { useAuth } from '@/composables/useAuth.js'

const route = useRoute()
const router = useRouter()
const { isLoggedIn, currentUser } = useAuth()

const proposalEnabled = isWikiProposalEnabled()
const canReview = isWikiReviewEnabled()

const entries = ref([])
const loading = ref(true)
const loadError = ref('')
const searchQuery = ref('')
const activeCategory = ref('all')
const activeServer = ref('all')
const showProposal = ref(false)
const proposalTarget = ref(null)
const showPanel = ref(false)
const toast = ref('')

const serverOptions = [
  { id: 'all', label: '全部伺服器' },
  { id: 'tokyo', label: '新東京' },
  { id: 'osaka', label: '新大阪' }
]

// ── 資料載入（快取＋增量更新，見 wikiService）──
const reloadEntries = async () => {
  loadError.value = ''
  try {
    const { entries: list } = await loadWikiEntries()
    entries.value = list
  } catch (err) {
    console.error('讀取小小百科失敗：', err)
    loadError.value = '讀取資料失敗，請稍後重新整理'
  } finally {
    loading.value = false
  }
}
onMounted(reloadEntries)

// ── 篩選 ──
// 「全伺服器」的條目在任何伺服器篩選下都會顯示
const matchesServer = (e) => activeServer.value === 'all' || e.server === 'all' || e.server === activeServer.value
const baseFiltered = computed(() => entries.value.filter(e => matchesServer(e) && matchesWikiSearch(e, searchQuery.value)))
const filtered = computed(() =>
  activeCategory.value === 'all' ? baseFiltered.value : baseFiltered.value.filter(e => e.category === activeCategory.value)
)
const countFor = (catId) =>
  catId === 'all' ? baseFiltered.value.length : baseFiltered.value.filter(e => e.category === catId).length

// ── 內文視窗：以網址 /wiki/:id 表示目前開啟的條目，方便直接分享 ──
const routeId = computed(() => (typeof route.params.id === 'string' ? route.params.id : ''))
const selectedEntry = computed(() => (routeId.value ? entries.value.find(e => e.id === routeId.value) || null : null))
let openedFromList = false

const openEntry = (entry) => {
  if (routeId.value === entry.id) return
  openedFromList = !routeId.value
  router.push({ name: 'Wiki', params: { id: entry.id } })
}

const closeEntry = () => {
  if (!routeId.value) return
  // 從列表開啟的用「上一頁」關閉，瀏覽器返回鍵也能關閉視窗；從分享連結進來的直接換回列表網址
  if (openedFromList && window.history.state?.back === '/wiki') router.back()
  else router.replace({ name: 'Wiki' })
  openedFromList = false
}

const showToast = (msg) => {
  toast.value = msg
  setTimeout(() => { if (toast.value === msg) toast.value = '' }, 3000)
}

// 分享連結指向不存在的條目時提示並回到列表
watch([routeId, loading], ([id, isLoading]) => {
  if (!id || isLoading || loadError.value) return
  if (!entries.value.some(e => e.id === id)) {
    showToast(`找不到編號 ${id} 的知識`)
    router.replace({ name: 'Wiki' })
  }
}, { immediate: true })

// 開啟條目時把分頁標題換成條目標題
watch(selectedEntry, async (entry) => {
  await nextTick()
  document.title = entry ? `亂2萬事通 | ${entry.title}` : `亂2萬事通 | ${route.meta?.title || '小小百科'}`
})

// ── 提案（僅限登入）──
// 表單開著時登出，直接關閉表單，避免以未登入狀態送出
watch(isLoggedIn, (v) => {
  if (!v) showProposal.value = false
})

const openCreate = () => {
  if (!isLoggedIn.value) return
  proposalTarget.value = null
  showProposal.value = true
}
const openUpdate = (entry) => {
  if (!isLoggedIn.value) return
  proposalTarget.value = entry
  showProposal.value = true
}
</script>

<style scoped>
.wiki-page {
  --wk-accent: #c800ff;
  --wk-accent-rgb: 200, 0, 255;
  --wk-text: #e6e9f0;
  --wk-muted: #8a99ad;
  --wk-border: rgba(255, 255, 255, 0.08);
  color: var(--wk-text);
}

.wiki-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  flex-wrap: wrap;
  gap: 16px;
  margin-bottom: 18px;
  padding-bottom: 14px;
  border-bottom: 1px solid var(--wk-border);
}
.wiki-title {
  font-size: 1.7rem;
  font-weight: 800;
  color: var(--wk-accent);
  text-shadow: 0 0 12px rgba(var(--wk-accent-rgb), 0.4);
  margin: 0 0 6px 0;
}
.wiki-subtitle { margin: 0; color: var(--wk-muted); font-size: 0.92rem; }
.wiki-header-actions { display: flex; gap: 8px; flex-wrap: wrap; }
.action-btn {
  background: rgba(255, 255, 255, 0.03);
  border: 1px solid var(--wk-border);
  color: var(--wk-text);
  padding: 8px 14px;
  border-radius: 8px;
  cursor: pointer;
  font-size: 0.88rem;
  transition: all 0.2s;
}
.action-btn:hover:not(:disabled) { border-color: var(--wk-accent); color: #fff; }
.action-accent { border-color: rgba(var(--wk-accent-rgb), 0.55); background: rgba(var(--wk-accent-rgb), 0.12); }
.action-btn.is-disabled { opacity: 0.45; cursor: not-allowed; }
.btn-wrap { position: relative; display: inline-flex; }
.disabled-tip {
  display: none;
  position: absolute;
  top: calc(100% + 6px);
  left: 50%;
  transform: translateX(-50%);
  white-space: nowrap;
  background: #1b1f2a;
  border: 1px solid rgba(255, 255, 255, 0.12);
  padding: 4px 8px;
  border-radius: 6px;
  font-size: 0.75rem;
  z-index: 5;
}
.btn-wrap:hover .disabled-tip { display: block; }

/* ── 搜尋列 ── */
.wiki-toolbar { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; margin-bottom: 14px; }
.search-box { flex: 1 1 300px; position: relative; display: flex; align-items: center; }
.search-icon { position: absolute; left: 12px; opacity: 0.6; pointer-events: none; }
.search-input {
  width: 100%;
  padding: 10px 36px 10px 38px;
  background: rgba(0, 0, 0, 0.35);
  border: 1px solid var(--wk-border);
  border-radius: 10px;
  color: #fff;
  font-size: 0.96rem;
  outline: none;
  transition: border-color 0.2s, box-shadow 0.2s;
}
.search-input:focus, .category-select:focus { border-color: var(--wk-accent); box-shadow: 0 0 10px rgba(var(--wk-accent-rgb), 0.25); }
.search-input::-webkit-search-cancel-button { display: none; }
.search-clear { position: absolute; right: 8px; background: none; border: none; color: var(--wk-muted); cursor: pointer; }
.category-select {
  flex: 0 0 auto;
  min-width: 170px;
  padding: 10px 12px;
  background: rgba(0, 0, 0, 0.35);
  border: 1px solid var(--wk-border);
  border-radius: 10px;
  color: #fff;
  font-size: 0.92rem;
  outline: none;
  cursor: pointer;
}
.category-select option { background: #0e1118; }
.server-filter { display: inline-flex; border: 1px solid var(--wk-border); border-radius: 10px; overflow: hidden; }
.server-btn { background: transparent; border: none; color: var(--wk-muted); padding: 9px 14px; cursor: pointer; font-size: 0.88rem; }
.server-btn + .server-btn { border-left: 1px solid var(--wk-border); }
.server-btn.active { background: rgba(var(--wk-accent-rgb), 0.15); color: #fff; }

/* ── 列表 ── */
.wiki-list-panel {
  background: rgba(14, 17, 24, 0.78);
  border: 1px solid var(--wk-border);
  border-radius: 12px;
  overflow: hidden;
}
.list-status {
  display: flex;
  justify-content: space-between;
  gap: 10px;
  padding: 10px 16px;
  font-size: 0.82rem;
  color: var(--wk-muted);
  border-bottom: 1px solid var(--wk-border);
}
.status-error { color: #ff7a9c; }
.wiki-list {
  height: clamp(360px, calc(100vh - 360px), 680px);
  overflow-y: auto;
  overscroll-behavior: contain;
  padding: 6px;
}
.wiki-list::-webkit-scrollbar { width: 8px; }
.wiki-list::-webkit-scrollbar-thumb { background: rgba(var(--wk-accent-rgb), 0.3); border-radius: 4px; }
.list-empty { text-align: center; color: var(--wk-muted); padding: 60px 20px; margin: 0; }
.wiki-row {
  display: grid;
  grid-template-columns: 64px 104px 1fr auto 92px;
  gap: 12px;
  align-items: center;
  width: 100%;
  padding: 11px 12px;
  background: none;
  border: none;
  border-left: 3px solid transparent;
  border-radius: 8px;
  color: inherit;
  text-align: left;
  cursor: pointer;
  font: inherit;
  transition: background 0.15s, border-color 0.15s;
}
.wiki-row + .wiki-row { margin-top: 2px; }
.wiki-row:hover, .wiki-row:focus-visible { background: rgba(var(--wk-accent-rgb), 0.08); border-left-color: rgba(var(--wk-accent-rgb), 0.6); outline: none; }
.wiki-row.active { background: rgba(var(--wk-accent-rgb), 0.14); border-left-color: var(--wk-accent); }
.row-no { font-family: Consolas, monospace; font-size: 0.82rem; color: var(--wk-accent); }
.row-cat { font-size: 0.8rem; color: var(--wk-muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.row-title { font-size: 1rem; font-weight: 600; color: #fff; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; min-width: 0; }
.row-date { font-size: 0.78rem; color: var(--wk-muted); text-align: right; font-variant-numeric: tabular-nums; }

.server-badge { font-size: 0.72rem; padding: 1px 8px; border-radius: 999px; border: 1px solid; white-space: nowrap; }
.server-all { color: #8a99ad; border-color: rgba(138, 153, 173, 0.4); }
.server-tokyo { color: #00e5ff; border-color: rgba(0, 229, 255, 0.5); background: rgba(0, 229, 255, 0.06); }
.server-osaka { color: #ff7700; border-color: rgba(255, 119, 0, 0.5); background: rgba(255, 119, 0, 0.06); }

.wiki-toast {
  position: fixed;
  left: 50%;
  bottom: 30px;
  transform: translateX(-50%);
  background: #1b1f2a;
  border: 1px solid rgba(var(--wk-accent-rgb), 0.5);
  color: #fff;
  padding: 10px 18px;
  border-radius: 10px;
  z-index: 2200;
}
.toast-enter-active, .toast-leave-active { transition: opacity 0.2s; }
.toast-enter-from, .toast-leave-to { opacity: 0; }

@media (max-width: 768px) {
  .wiki-title { font-size: 1.4rem; }
  .category-select { flex: 1 1 auto; }
  .server-filter { width: 100%; }
  .server-btn { flex: 1; }
  .wiki-list { height: clamp(320px, calc(100vh - 380px), 600px); }
  .wiki-row {
    grid-template-columns: auto 1fr auto;
    grid-template-areas:
      "no cat server"
      "title title title";
    row-gap: 4px;
  }
  .row-no { grid-area: no; }
  .row-cat { grid-area: cat; }
  .server-badge { grid-area: server; justify-self: end; }
  .row-title { grid-area: title; white-space: normal; }
  .row-date { display: none; }
}
</style>
