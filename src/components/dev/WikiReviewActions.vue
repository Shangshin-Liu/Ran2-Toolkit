<!--
  小小百科提案：站長審核操作（僅開發模式）
  只會在 import.meta.env.DEV 時被動態載入，正式建置不會包含任何程式碼或文字。
-->
<template>
  <div class="dev-review">
    <div v-if="proposal.status === 'pending' && stale.length" class="card-stale">
      ⚠️ 提案送出後，條目已被修改：{{ stale.join('、') }}。採納會以提案內容覆蓋這些欄位。
    </div>
    <div v-if="proposal.status !== 'accepted'" class="card-actions">
      <input v-model="note" class="note-input" placeholder="備註（選填，會顯示給提案人）" :disabled="busy" />
      <template v-if="proposal.status === 'pending'">
        <button type="button" class="act act-accept" :disabled="busy" @click="review('accepted')" :data-test="`accept-${proposal.id}`">
          {{ proposal.type === 'create' ? '採納並收錄' : '採納修正' }}
        </button>
        <button type="button" class="act act-reject" :disabled="busy" @click="review('withdrawn')">撤回</button>
      </template>
      <button v-else type="button" class="act" :disabled="busy" @click="review('pending')">改回待審核</button>
    </div>
    <div v-if="message" class="card-ok">✅ {{ message }}</div>
    <div v-if="error" class="card-error">⚠️ {{ error }}</div>
  </div>
</template>

<script setup>
import { computed, ref } from 'vue'
import { checkWikiStale } from '@/utils/wiki.js'

const props = defineProps({
  proposal: { type: Object, required: true },
  entry: { type: Object, default: null },
  store: { type: Object, required: true }
})
const emit = defineEmits(['changed'])

const note = ref('')
const busy = ref(false)
const error = ref('')
const message = ref('')
const stale = computed(() => checkWikiStale(props.entry, props.proposal))

const review = async (status) => {
  if (busy.value) return
  busy.value = true
  error.value = ''
  message.value = ''
  try {
    const result = await props.store.review(props.proposal.id, status, note.value)
    note.value = ''
    if (status === 'accepted') {
      message.value = `已寫入 ${result?.entryId || ''}${result?.warnings?.length ? `（${result.warnings.join('；')}）` : ''}`
    }
    emit('changed')
  } catch (err) {
    error.value = err.message
  } finally {
    busy.value = false
  }
}
</script>

<style scoped>
.card-stale { margin-top: 8px; padding: 6px 10px; border-radius: 6px; background: rgba(255, 200, 0, 0.08); color: #ffcc00; font-size: 0.82rem; }
.card-actions { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; margin-top: 10px; }
.note-input { flex: 1 1 200px; background: rgba(0, 0, 0, 0.35); border: 1px solid rgba(255, 255, 255, 0.12); border-radius: 6px; color: #fff; padding: 5px 8px; font-size: 0.82rem; }
.act { background: rgba(255, 255, 255, 0.04); border: 1px solid rgba(255, 255, 255, 0.14); color: #e6e9f0; border-radius: 6px; padding: 4px 12px; cursor: pointer; font-size: 0.82rem; }
.act:disabled { opacity: 0.4; cursor: not-allowed; }
.act-accept { color: #2ecc71; border-color: rgba(46, 204, 113, 0.5); }
.act-reject { color: #ff7a9c; border-color: rgba(255, 0, 85, 0.4); }
.card-ok { margin-top: 6px; color: #2ecc71; font-size: 0.82rem; }
.card-error { margin-top: 6px; color: #ff7a9c; font-size: 0.82rem; }
</style>
