<template>
  <Teleport to="body">
    <transition name="wiki-fade">
      <div v-if="show" class="wp-overlay" @click.self="close">
        <div class="wp-modal" role="dialog" aria-modal="true" aria-labelledby="wp-title" @keydown.esc="close">
          <header class="wp-head">
            <h2 id="wp-title" class="wp-title">{{ isUpdate ? '✏️ 提案修正' : '💡 提供新知識' }}</h2>
            <button type="button" class="close-btn" @click="close" aria-label="關閉">✕</button>
          </header>

          <div class="wp-body">
            <p class="wp-intro">
              <template v-if="isUpdate">
                針對 <b class="entry-no">{{ entry?.id }}</b>「{{ entry?.title }}」提出修正，只需要修改有問題的欄位。
                採納後你會被列入這則知識的協作者。
              </template>
              <template v-else>
                發現新的小撇步嗎？送出後會進入「待審核」，採納後就會出現在小小百科，並由你擔任作者。
              </template>
            </p>

            <div class="wp-grid">
              <label class="field">
                <span class="field-label">分類</span>
                <select v-model="form.category" class="input" data-test="f-category">
                  <option value="" disabled>請選擇</option>
                  <option v-for="c in WIKI_CATEGORIES" :key="c.id" :value="c.id">{{ c.icon }} {{ c.label }}</option>
                </select>
              </label>
              <label class="field">
                <span class="field-label">適用伺服器</span>
                <select v-model="form.server" class="input" data-test="f-server">
                  <option v-for="s in WIKI_SERVERS" :key="s.id" :value="s.id">{{ s.label }}</option>
                </select>
              </label>
            </div>

            <label class="field">
              <span class="field-label">標題 <small>{{ form.title.length }}/{{ WIKI_LIMITS.title }}</small></span>
              <input v-model="form.title" class="input" :maxlength="WIKI_LIMITS.title" placeholder="例如：背包最多可以擴充到幾格？" data-test="f-title" />
            </label>

            <div class="field">
              <div class="field-label content-label">
                <span>內文 <small>{{ form.content.length }}/{{ WIKI_LIMITS.content }}</small></span>
                <span class="tab-switch" role="tablist">
                  <button type="button" role="tab" :aria-selected="tab === 'edit'" :class="{ active: tab === 'edit' }" @click="tab = 'edit'">編輯</button>
                  <button type="button" role="tab" :aria-selected="tab === 'preview'" :class="{ active: tab === 'preview' }" @click="tab = 'preview'" data-test="tab-preview">預覽</button>
                </span>
              </div>
              <textarea
                v-show="tab === 'edit'"
                v-model="form.content"
                class="input textarea"
                :maxlength="WIKI_LIMITS.content"
                rows="10"
                placeholder="第一句先寫結論，再補充細節。支援 Markdown 語法，可點下方「語法說明」。"
                data-test="f-content"
              ></textarea>
              <div v-show="tab === 'preview'" class="preview-box">
                <WikiContent v-if="form.content.trim()" :content="form.content" />
                <p v-else class="muted">尚未填寫內文</p>
              </div>
              <details class="syntax-help">
                <summary>語法說明</summary>
                <table>
                  <tbody>
                    <tr><td><code>**重點**</code></td><td>粗體</td></tr>
                    <tr><td><code>- 項目</code>／<code>1. 項目</code></td><td>清單</td></tr>
                    <tr><td><code>[[V]]</code></td><td>鍵盤按鍵</td></tr>
                    <tr><td><code>[文字](https://…)</code></td><td>連結（站內頁面可寫 <code>/simulator</code>）</td></tr>
                    <tr><td><code>| 欄 | 欄 |</code><br><code>|---|---|</code></td><td>表格（數字欄可點表頭排序）</td></tr>
                    <tr><td><code>&gt; [!TIP]</code>／<code>[!NOTE]</code>／<code>[!WARNING]</code></td><td>小撇步／補充／注意提示框，下一行起以 <code>&gt; </code> 開頭寫內容</td></tr>
                    <tr><td><code>## 小標題</code></td><td>段落標題</td></tr>
                  </tbody>
                </table>
              </details>
            </div>

            <div class="wp-grid">
              <label class="field">
                <span class="field-label">來源</span>
                <select v-model="form.sourceType" class="input" data-test="f-source">
                  <option value="" disabled>請選擇</option>
                  <option v-for="s in WIKI_SOURCE_TYPES" :key="s.id" :value="s.id">{{ s.label }}</option>
                </select>
              </label>
              <label class="field">
                <span class="field-label">來源網址 <small>選填</small></span>
                <input v-model="form.sourceUrl" class="input" placeholder="https://" data-test="f-url" />
              </label>
            </div>

            <label class="field">
              <span class="field-label">{{ isUpdate ? '修正理由' : '補充說明' }} <small>{{ isUpdate ? '必填' : '選填，只給審核者看' }}</small></span>
              <textarea v-model="reason" class="input" rows="2" :maxlength="WIKI_LIMITS.reason" data-test="f-reason"
                :placeholder="isUpdate ? '例如：2026/12 改版後擴充上限已調整' : ''"></textarea>
            </label>

            <p class="wp-author">提案人：<b>{{ authorCharId || '（未登入）' }}</b></p>

            <ul v-if="errors.length" class="wp-errors" data-test="errors">
              <li v-for="(e, i) in errors" :key="i">⚠️ {{ e }}</li>
            </ul>
            <p v-if="done" class="wp-done" data-test="done">✅ 已送出，可以在「已提案的知識」查看審核進度。</p>
          </div>

          <footer class="wp-foot">
            <button type="button" class="btn" @click="close">{{ done ? '關閉' : '取消' }}</button>
            <button v-if="!done" type="button" class="btn btn-primary" :disabled="submitting" @click="submit" data-test="submit">
              {{ submitting ? '送出中…' : '送出提案' }}
            </button>
          </footer>
        </div>
      </div>
    </transition>
  </Teleport>
</template>

<script setup>
import { computed, reactive, ref, watch } from 'vue'
import WikiContent from '@/components/WikiContent.vue'
import {
  WIKI_CATEGORIES, WIKI_LIMITS, WIKI_SERVERS, WIKI_SOURCE_TYPES,
  buildWikiProposal, pickEditable, validateWikiProposal
} from '@/utils/wiki.js'
import { getWikiProposalStore } from '@/services/wikiProposalService.js'
import { useScrollLock } from '@/composables/useScrollLock.js'

const props = defineProps({
  show: { type: Boolean, default: false },
  // 有傳入條目時為「提案修正」，否則為「提供新知識」
  entry: { type: Object, default: null },
  authorCharId: { type: String, default: '' },
  store: { type: Object, default: null }
})
const emit = defineEmits(['close', 'submitted'])

useScrollLock(() => props.show)

const isUpdate = computed(() => !!props.entry)
const emptyForm = () => ({ category: '', title: '', content: '', sourceType: '', sourceUrl: '', server: 'all' })
const form = reactive(emptyForm())
const reason = ref('')
const tab = ref('edit')
const errors = ref([])
const submitting = ref(false)
const done = ref(false)

watch(() => [props.show, props.entry?.id], () => {
  if (!props.show) return
  Object.assign(form, props.entry ? pickEditable(props.entry) : emptyForm())
  if (props.entry && !form.server) form.server = 'all'
  reason.value = ''
  tab.value = 'edit'
  errors.value = []
  done.value = false
}, { immediate: true })

const close = () => {
  if (submitting.value) return
  emit('close')
}

const submit = async () => {
  if (submitting.value) return
  const proposal = buildWikiProposal({
    type: isUpdate.value ? 'update' : 'create',
    form,
    entry: props.entry,
    reason: reason.value,
    authorCharId: props.authorCharId
  })
  errors.value = validateWikiProposal(proposal)
  if (errors.value.length) return

  submitting.value = true
  try {
    const saved = await (props.store || getWikiProposalStore()).submit(proposal)
    done.value = true
    emit('submitted', saved)
  } catch (err) {
    errors.value = err.validationErrors || [
      err?.code === 'permission-denied' ? '送出失敗：資料格式未通過伺服器檢查' : (err?.message || String(err))
    ]
  } finally {
    submitting.value = false
  }
}
</script>

<style scoped>
.wp-overlay {
  position: fixed; inset: 0; z-index: 2100;
  background: rgba(3, 4, 8, 0.75);
  display: flex; align-items: center; justify-content: center;
  padding: 24px;
  overscroll-behavior: contain;
}
.wp-modal {
  width: min(720px, 100%);
  max-height: 90vh;
  display: flex; flex-direction: column;
  background: #0e1118;
  border: 1px solid rgba(200, 0, 255, 0.45);
  border-radius: 14px;
  box-shadow: 0 0 30px rgba(200, 0, 255, 0.18);
  overflow: hidden;
}
.wp-head { display: flex; justify-content: space-between; align-items: center; padding: 14px 20px; border-bottom: 1px solid rgba(255, 255, 255, 0.08); }
.wp-title { margin: 0; font-size: 1.2rem; color: #e0a3ff; }
.close-btn { background: none; border: 1px solid rgba(255, 255, 255, 0.12); color: #8a99ad; width: 32px; height: 32px; border-radius: 8px; cursor: pointer; }
.close-btn:hover { color: #fff; border-color: #c800ff; }
.wp-body { overflow-y: auto; overscroll-behavior: contain; padding: 16px 20px; display: flex; flex-direction: column; gap: 12px; }
.wp-intro { margin: 0; color: #8a99ad; font-size: 0.88rem; line-height: 1.6; }
.entry-no { color: #c800ff; font-family: Consolas, monospace; }
.wp-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
.field { display: flex; flex-direction: column; gap: 5px; }
.field-label { font-size: 0.85rem; color: #c3cad6; font-weight: 600; }
.field-label small { color: #8a99ad; font-weight: 400; margin-left: 4px; }
.content-label { display: flex; justify-content: space-between; align-items: center; }
.input {
  background: rgba(0, 0, 0, 0.35);
  border: 1px solid rgba(255, 255, 255, 0.12);
  border-radius: 8px;
  color: #fff;
  padding: 8px 10px;
  font-size: 0.92rem;
  font-family: inherit;
  outline: none;
}
.input:focus { border-color: #c800ff; }
select.input option { background: #0e1118; }
.textarea { resize: vertical; min-height: 180px; line-height: 1.6; font-family: Consolas, 'Microsoft JhengHei', monospace; }
.preview-box { min-height: 180px; max-height: 360px; overflow-y: auto; border: 1px dashed rgba(200, 0, 255, 0.4); border-radius: 8px; padding: 12px 14px; }
.muted { color: #8a99ad; margin: 0; }
.tab-switch { display: inline-flex; border: 1px solid rgba(255, 255, 255, 0.12); border-radius: 6px; overflow: hidden; }
.tab-switch button { background: none; border: none; color: #8a99ad; padding: 3px 12px; cursor: pointer; font-size: 0.8rem; }
.tab-switch button.active { background: rgba(200, 0, 255, 0.18); color: #fff; }
.syntax-help { font-size: 0.82rem; color: #8a99ad; }
.syntax-help summary { cursor: pointer; }
.syntax-help table { margin-top: 6px; border-collapse: collapse; }
.syntax-help td { padding: 3px 10px 3px 0; vertical-align: top; }
.syntax-help code { color: #e0a3ff; background: rgba(200, 0, 255, 0.1); padding: 0 4px; border-radius: 3px; }
.wp-author { margin: 0; font-size: 0.85rem; color: #8a99ad; }
.wp-author b { color: #fff; }
.wp-errors { margin: 0; padding: 10px 14px; list-style: none; background: rgba(255, 0, 85, 0.08); border: 1px solid rgba(255, 0, 85, 0.35); border-radius: 8px; color: #ff7a9c; font-size: 0.86rem; }
.wp-done { margin: 0; padding: 10px 14px; background: rgba(46, 204, 113, 0.08); border: 1px solid rgba(46, 204, 113, 0.35); border-radius: 8px; color: #2ecc71; font-size: 0.88rem; }
.wp-foot { display: flex; justify-content: flex-end; gap: 10px; padding: 12px 20px; border-top: 1px solid rgba(255, 255, 255, 0.08); }
.btn { background: rgba(255, 255, 255, 0.04); border: 1px solid rgba(255, 255, 255, 0.14); color: #e6e9f0; border-radius: 8px; padding: 7px 16px; cursor: pointer; }
.btn-primary { background: rgba(200, 0, 255, 0.2); border-color: #c800ff; color: #fff; }
.btn:disabled { opacity: 0.5; cursor: not-allowed; }
.wiki-fade-enter-active, .wiki-fade-leave-active { transition: opacity 0.18s ease; }
.wiki-fade-enter-from, .wiki-fade-leave-to { opacity: 0; }
@media (max-width: 768px) {
  .wp-overlay { padding: 10px; }
  .wp-grid { grid-template-columns: 1fr; }
}
</style>
