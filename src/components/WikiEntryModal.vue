<template>
  <Teleport to="body">
    <transition name="wiki-fade">
      <div
        v-if="entry"
        class="wiki-overlay"
        @click.self="emit('close')"
        @wheel="guardScroll"
        @touchmove="guardTouch"
        @touchstart="onTouchStart"
      >
        <div
          ref="dialog"
          class="wiki-modal"
          role="dialog"
          aria-modal="true"
          :aria-labelledby="`wiki-modal-title-${entry.id}`"
          tabindex="-1"
          @keydown.esc="emit('close')"
        >
          <header class="wiki-modal-head">
            <div class="head-meta">
              <span class="entry-no">{{ entry.id }}</span>
              <span class="cat-tag">{{ category.icon }} {{ category.label }}</span>
              <span class="server-badge" :class="`server-${entry.server}`">{{ serverLabelOf(entry.server) }}</span>
            </div>
            <button type="button" class="close-btn" @click="emit('close')" aria-label="關閉">✕</button>
          </header>

          <h2 :id="`wiki-modal-title-${entry.id}`" class="wiki-modal-title">{{ entry.title }}</h2>

          <!-- 內文：自己的捲軸，滾到底也不會帶動後方頁面 -->
          <div ref="body" class="wiki-modal-body" data-scroll-area>
            <WikiContent :content="entry.content" @navigate="emit('close')" />
          </div>

          <footer class="wiki-modal-foot">
            <dl class="meta-list">
              <div class="meta-item">
                <dt>來源</dt>
                <dd>
                  <a v-if="entry.sourceUrl" :href="entry.sourceUrl" target="_blank" rel="noopener noreferrer" class="source-link">
                    {{ sourceLabelOf(entry.sourceType) }} ↗
                  </a>
                  <span v-else>{{ sourceLabelOf(entry.sourceType) }}</span>
                </dd>
              </div>
              <div class="meta-item">
                <dt>最後修改</dt>
                <dd>{{ formatWikiDate(entry.updatedAt) }}</dd>
              </div>
              <div class="meta-item">
                <dt>作者</dt>
                <dd>{{ entry.author || '—' }}</dd>
              </div>
              <div class="meta-item">
                <dt>協作者</dt>
                <dd>{{ contributorsText }}</dd>
              </div>
            </dl>

            <div class="foot-actions">
              <button type="button" class="foot-btn" @click="copyLink" data-test="copy-link">
                {{ copied ? '✓ 已複製連結' : '🔗 複製連結' }}
              </button>
              <span v-if="proposalEnabled" class="btn-wrap">
                <button
                  type="button"
                  class="foot-btn foot-btn-accent"
                  :class="{ 'is-disabled': !canPropose }"
                  :disabled="!canPropose"
                  @click="emit('propose', entry)"
                  data-test="propose-edit"
                >✏️ 提案修正</button>
                <span v-if="!canPropose" class="disabled-tip">登入後可使用此功能</span>
              </span>
            </div>
          </footer>
        </div>
      </div>
    </transition>
  </Teleport>
</template>

<script setup>
import { computed, nextTick, ref, watch } from 'vue'
import WikiContent from '@/components/WikiContent.vue'
import { categoryOf, formatWikiDate, serverLabelOf, sourceLabelOf } from '@/utils/wiki.js'
import { useScrollLock } from '@/composables/useScrollLock.js'

const props = defineProps({
  entry: { type: Object, default: null },
  canPropose: { type: Boolean, default: false },
  proposalEnabled: { type: Boolean, default: true }
})
const emit = defineEmits(['close', 'propose'])

const dialog = ref(null)
const body = ref(null)
const copied = ref(false)

useScrollLock(() => !!props.entry)

const category = computed(() => categoryOf(props.entry?.category))
const contributorsText = computed(() => {
  const list = props.entry?.contributors || []
  return list.length ? list.join('、') : '—'
})

watch(() => props.entry?.id, async (id) => {
  copied.value = false
  if (!id) return
  await nextTick()
  if (body.value) body.value.scrollTop = 0
  dialog.value?.focus?.({ preventScroll: true })
})

// ── 滾動鎖定 ──
// 背景頁面已由 useScrollLock 鎖住；這裡再阻擋兩種情況，確保關注內文時後方任何捲軸都不會動：
//   1. 滑鼠／手指不在內文區域
//   2. 內文已經捲到頂或底，繼續往同方向捲
const atEdge = (el, deltaY) => {
  if (el.scrollHeight <= el.clientHeight) return true
  if (deltaY < 0) return el.scrollTop <= 0
  return el.scrollTop + el.clientHeight >= el.scrollHeight - 1
}

// 內文中可以橫向捲動的表格，只在橫向捲動時放行
const insideHorizontal = (target, e) =>
  Math.abs(e.deltaX || 0) > Math.abs(e.deltaY || 0) && target.closest?.('.wk-table-wrap')

const guardScroll = (e) => {
  const area = e.target.closest?.('[data-scroll-area]')
  if (insideHorizontal(e.target, e)) return
  if (!area || atEdge(area, e.deltaY)) e.preventDefault()
}

let touchY = 0
const onTouchStart = (e) => { touchY = e.touches?.[0]?.clientY ?? 0 }
const guardTouch = (e) => {
  const area = e.target.closest?.('[data-scroll-area]')
  const y = e.touches?.[0]?.clientY ?? 0
  const deltaY = touchY - y
  if (!area || atEdge(area, deltaY)) {
    if (e.cancelable) e.preventDefault()
  }
}

const copyLink = async () => {
  try {
    await navigator.clipboard.writeText(window.location.href)
    copied.value = true
    setTimeout(() => { copied.value = false }, 2000)
  } catch (err) {
    console.warn('複製連結失敗：', err)
  }
}
</script>

<style scoped>
.wiki-overlay {
  position: fixed;
  inset: 0;
  z-index: 2000;
  background: rgba(3, 4, 8, 0.72);
  backdrop-filter: blur(3px);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
  overscroll-behavior: contain;
}
.wiki-modal {
  width: min(760px, 100%);
  max-height: min(86vh, 900px);
  display: flex;
  flex-direction: column;
  background: #0e1118;
  border: 1px solid rgba(200, 0, 255, 0.45);
  border-radius: 14px;
  box-shadow: 0 0 30px rgba(200, 0, 255, 0.18), 0 20px 50px rgba(0, 0, 0, 0.6);
  outline: none;
  overflow: hidden;
}
.wiki-modal-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  padding: 14px 20px 0 20px;
}
.head-meta { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; font-size: 0.8rem; }
.entry-no {
  font-family: Consolas, monospace;
  color: #c800ff;
  background: rgba(200, 0, 255, 0.12);
  padding: 1px 8px;
  border-radius: 4px;
}
.cat-tag { color: #8a99ad; }
.close-btn {
  background: none;
  border: 1px solid rgba(255, 255, 255, 0.12);
  color: #8a99ad;
  width: 32px;
  height: 32px;
  border-radius: 8px;
  cursor: pointer;
  flex-shrink: 0;
}
.close-btn:hover { color: #fff; border-color: #c800ff; }
.wiki-modal-title {
  margin: 10px 0 0 0;
  padding: 0 20px 14px 20px;
  font-size: 1.3rem;
  font-weight: 800;
  color: #fff;
  line-height: 1.45;
  border-bottom: 1px solid rgba(255, 255, 255, 0.08);
}
.wiki-modal-body {
  flex: 1 1 auto;
  min-height: 120px;
  overflow-y: auto;
  overscroll-behavior: contain;
  padding: 18px 20px 20px 20px;
}
.wiki-modal-body::-webkit-scrollbar { width: 8px; }
.wiki-modal-body::-webkit-scrollbar-thumb { background: rgba(200, 0, 255, 0.35); border-radius: 4px; }
.wiki-modal-foot {
  border-top: 1px solid rgba(255, 255, 255, 0.08);
  padding: 12px 20px 14px 20px;
  background: rgba(255, 255, 255, 0.02);
}
.meta-list {
  display: grid;
  grid-template-columns: repeat(4, auto);
  justify-content: start;
  gap: 6px 22px;
  margin: 0 0 10px 0;
  font-size: 0.82rem;
}
.meta-item { display: flex; gap: 6px; min-width: 0; }
.meta-item dt { color: #8a99ad; white-space: nowrap; }
.meta-item dd { margin: 0; color: #e6e9f0; word-break: break-all; }
.source-link { color: #c58bff; text-decoration: none; }
.source-link:hover { text-decoration: underline; }
.foot-actions { display: flex; gap: 8px; justify-content: flex-end; flex-wrap: wrap; }
.foot-btn {
  background: rgba(255, 255, 255, 0.03);
  border: 1px solid rgba(255, 255, 255, 0.12);
  color: #e6e9f0;
  border-radius: 8px;
  padding: 6px 14px;
  font-size: 0.85rem;
  cursor: pointer;
}
.foot-btn:hover:not(:disabled) { border-color: #c800ff; color: #fff; }
.foot-btn-accent { border-color: rgba(200, 0, 255, 0.5); color: #e0a3ff; }
.foot-btn.is-disabled { opacity: 0.45; cursor: not-allowed; }
.btn-wrap { position: relative; display: inline-flex; }
.disabled-tip {
  display: none;
  position: absolute;
  bottom: calc(100% + 6px);
  right: 0;
  white-space: nowrap;
  background: #1b1f2a;
  border: 1px solid rgba(255, 255, 255, 0.12);
  padding: 4px 8px;
  border-radius: 6px;
  font-size: 0.75rem;
  color: #e6e9f0;
}
.btn-wrap:hover .disabled-tip { display: block; }

.server-badge { font-size: 0.72rem; padding: 1px 8px; border-radius: 999px; border: 1px solid; white-space: nowrap; }
.server-all { color: #8a99ad; border-color: rgba(138, 153, 173, 0.4); }
.server-tokyo { color: #00e5ff; border-color: rgba(0, 229, 255, 0.5); background: rgba(0, 229, 255, 0.06); }
.server-osaka { color: #ff7700; border-color: rgba(255, 119, 0, 0.5); background: rgba(255, 119, 0, 0.06); }

.wiki-fade-enter-active, .wiki-fade-leave-active { transition: opacity 0.18s ease; }
.wiki-fade-enter-active .wiki-modal, .wiki-fade-leave-active .wiki-modal { transition: transform 0.18s ease; }
.wiki-fade-enter-from, .wiki-fade-leave-to { opacity: 0; }
.wiki-fade-enter-from .wiki-modal { transform: translateY(12px) scale(0.98); }

@media (max-width: 768px) {
  .wiki-overlay { padding: 10px; align-items: flex-end; }
  .wiki-modal { max-height: 92vh; }
  .wiki-modal-title { font-size: 1.12rem; padding: 0 16px 12px 16px; }
  .wiki-modal-head { padding: 12px 16px 0 16px; }
  .wiki-modal-body { padding: 14px 16px 16px 16px; }
  .wiki-modal-foot { padding: 10px 16px 12px 16px; }
  .meta-list { grid-template-columns: repeat(2, auto); }
  .foot-actions { justify-content: stretch; }
  .foot-btn { flex: 1; }
}
</style>
