<template>
  <!-- 內文由 renderWikiMarkdown 產生：所有原生 HTML 都已跳脫，只輸出白名單語法 -->
  <div ref="root" class="wiki-content" v-html="html" @click="onClick"></div>
</template>

<script setup>
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import { renderWikiMarkdown } from '@/utils/wikiMarkdown.js'

const props = defineProps({
  content: { type: String, default: '' }
})
const emit = defineEmits(['navigate'])

const router = useRouter()
const root = ref(null)
const html = computed(() => renderWikiMarkdown(props.content))

const cellValue = (td) => {
  const text = (td?.textContent || '').trim()
  const num = Number(text.replace(/[,%+]/g, ''))
  return text !== '' && Number.isFinite(num) ? num : text
}

// 點表頭排序：同一欄再點一次反向
const sortTable = (th) => {
  const table = th.closest('table')
  const tbody = table?.tBodies?.[0]
  if (!tbody) return
  const col = Number(th.dataset.col)
  const dir = th.dataset.dir === 'asc' ? 'desc' : 'asc'
  table.querySelectorAll('th').forEach(h => { delete h.dataset.dir })
  th.dataset.dir = dir
  const rows = Array.from(tbody.rows)
  rows.sort((a, b) => {
    const x = cellValue(a.cells[col])
    const y = cellValue(b.cells[col])
    const r = typeof x === 'number' && typeof y === 'number'
      ? x - y
      : String(x).localeCompare(String(y), 'zh-Hant', { numeric: true })
    return dir === 'asc' ? r : -r
  })
  rows.forEach(r => tbody.appendChild(r))
}

const onClick = (e) => {
  const th = e.target.closest?.('th[data-col]')
  if (th && root.value?.contains(th)) {
    sortTable(th)
    return
  }
  // 站內連結改用路由切換，不重新載入整個網站
  const a = e.target.closest?.('a[data-internal]')
  if (a && root.value?.contains(a)) {
    e.preventDefault()
    emit('navigate')
    router.push(a.getAttribute('href'))
  }
}
</script>

<style scoped>
.wiki-content {
  color: #e6e9f0;
  font-size: 0.98rem;
  line-height: 1.8;
  word-break: break-word;
}
.wiki-content :deep(p) { margin: 0 0 0.9em 0; }
.wiki-content :deep(p:last-child) { margin-bottom: 0; }
.wiki-content :deep(strong) { color: #fff; }
.wiki-content :deep(.wk-h) { color: #e0a3ff; margin: 1.2em 0 0.5em 0; line-height: 1.4; }
.wiki-content :deep(h3.wk-h) { font-size: 1.15rem; }
.wiki-content :deep(h4.wk-h) { font-size: 1.05rem; }
.wiki-content :deep(h5.wk-h) { font-size: 0.98rem; }
.wiki-content :deep(.wk-hr) { border: none; border-top: 1px dashed rgba(255, 255, 255, 0.12); margin: 1.2em 0; }
.wiki-content :deep(.wk-list) { margin: 0 0 0.9em 0; padding-left: 1.5em; }
.wiki-content :deep(.wk-list li) { margin: 0.2em 0; }
.wiki-content :deep(.wk-code) {
  background: rgba(200, 0, 255, 0.12);
  color: #e0a3ff;
  padding: 1px 6px;
  border-radius: 4px;
  font-family: Consolas, 'Courier New', monospace;
  font-size: 0.9em;
}
.wiki-content :deep(.wk-kbd) {
  display: inline-block;
  min-width: 26px;
  padding: 1px 8px;
  margin: 0 2px;
  text-align: center;
  font-family: Consolas, 'Courier New', monospace;
  font-weight: 700;
  font-size: 0.9em;
  color: #fff;
  background: linear-gradient(180deg, #2a2f3d, #171a23);
  border: 1px solid #3a4152;
  border-bottom-width: 3px;
  border-radius: 6px;
  vertical-align: 1px;
}
.wiki-content :deep(.wk-link) { color: #c58bff; text-decoration: underline; text-underline-offset: 3px; }
.wiki-content :deep(.wk-link:hover) { color: #fff; }
.wiki-content :deep(.wk-ext) { font-size: 0.75em; margin-left: 2px; }
.wiki-content :deep(.wk-quote) {
  margin: 0 0 0.9em 0;
  padding: 8px 14px;
  border-left: 3px solid rgba(255, 255, 255, 0.25);
  background: rgba(255, 255, 255, 0.03);
  color: #c3cad6;
}
.wiki-content :deep(.wk-callout) {
  margin: 0 0 0.9em 0;
  padding: 10px 14px;
  border-radius: 8px;
  border: 1px solid;
}
.wiki-content :deep(.wk-callout-title) { font-weight: 700; font-size: 0.88rem; margin-bottom: 2px; }
.wiki-content :deep(.wk-callout-note) { background: rgba(0, 229, 255, 0.06); border-color: rgba(0, 229, 255, 0.3); }
.wiki-content :deep(.wk-callout-note .wk-callout-title) { color: #00e5ff; }
.wiki-content :deep(.wk-callout-tip) { background: rgba(46, 204, 113, 0.07); border-color: rgba(46, 204, 113, 0.35); }
.wiki-content :deep(.wk-callout-tip .wk-callout-title) { color: #2ecc71; }
.wiki-content :deep(.wk-callout-warning) { background: rgba(245, 176, 65, 0.08); border-color: rgba(245, 176, 65, 0.4); }
.wiki-content :deep(.wk-callout-warning .wk-callout-title) { color: #f5b041; }
.wiki-content :deep(.wk-table-wrap) { overflow-x: auto; margin: 0 0 0.9em 0; }
.wiki-content :deep(.wk-table) { border-collapse: collapse; min-width: 60%; font-size: 0.92rem; }
.wiki-content :deep(.wk-table th),
.wiki-content :deep(.wk-table td) {
  padding: 7px 14px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.08);
  text-align: left;
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}
.wiki-content :deep(.wk-table th) {
  color: #8a99ad;
  font-weight: 600;
  background: rgba(255, 255, 255, 0.04);
  cursor: pointer;
  user-select: none;
}
.wiki-content :deep(.wk-table th:hover) { color: #fff; }
.wiki-content :deep(.wk-table th .wk-sort::after) { content: ' ⇅'; font-size: 0.75em; opacity: 0.5; }
.wiki-content :deep(.wk-table th[data-dir="asc"] .wk-sort::after) { content: ' ▲'; opacity: 1; }
.wiki-content :deep(.wk-table th[data-dir="desc"] .wk-sort::after) { content: ' ▼'; opacity: 1; }
.wiki-content :deep(.wk-table tbody tr:nth-child(even)) { background: rgba(255, 255, 255, 0.02); }
.wiki-content :deep(.wk-table tbody tr:hover) { background: rgba(200, 0, 255, 0.08); }
</style>
