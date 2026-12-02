// 小小百科提案（提供新知識／提案修正）的資料存取層
//
// 與配點模擬的技能修正提案共用 skillProposalService 的實作，只換集合名稱、驗證與欄位白名單：
//   - 提案存放在 Firestore 的 wiki_proposals，撤回密鑰在前端讀不到的 wiki_proposal_secrets
//   - 任何登入的玩家都可以提案；只有持有撤回密鑰的提案人能撤回自己「待審核」的提案
//   - 採納由站長在本機 dev server 的審核 API（scripts/devWikiReviewApi.js）以 Admin SDK 執行
//   - 在 .env.local 設定 VITE_PROPOSAL_STORE=local 可改用瀏覽器 localStorage 離線試用

import { FirestoreProposalStore, LocalProposalStore } from '@/services/skillProposalService.js'
import { validateWikiProposal, WIKI_PROPOSAL_STATUS, WIKI_EDITABLE_FIELDS } from '@/utils/wiki.js'

export const WIKI_PROPOSALS_COLLECTION = 'wiki_proposals'
export const WIKI_PROPOSAL_SECRETS_COLLECTION = 'wiki_proposal_secrets'

const pickFields = (changes = {}) =>
  Object.fromEntries(WIKI_EDITABLE_FIELDS.filter(k => k in changes).map(k => [k, String(changes[k] ?? '')]))

// 寫入 Firestore 的欄位（與 firestore.rules 的白名單一致）
export const pickWikiProposalFields = (p) => ({
  type: p.type,
  entryId: p.type === 'create' ? '' : (p.entryId || ''),
  entryTitle: p.entryTitle || '',
  changes: pickFields(p.changes),
  before: p.type === 'create' ? {} : pickFields(p.before),
  reason: p.reason || '',
  authorCharId: p.authorCharId || ''
})

export const WIKI_PROPOSAL_OPTIONS = {
  collection: WIKI_PROPOSALS_COLLECTION,
  secretsCollection: WIKI_PROPOSAL_SECRETS_COLLECTION,
  secretsKey: 'ran2_wiki_proposal_secrets',
  lastSubmitKey: 'ran2_wiki_proposal_last_submit',
  localKey: 'ran2_dev_wiki_proposals',
  localSecretsKey: 'ran2_dev_wiki_proposal_secrets',
  // 審核 API 只在開發模式存在；正式建置時為空字串，打包檔不會出現這個路徑
  reviewApiPath: import.meta.env.DEV ? '/__dev/wiki-proposals/review' : '',
  validate: validateWikiProposal,
  pickFields: pickWikiProposalFields,
  statuses: WIKI_PROPOSAL_STATUS
}

// 提案功能開關：預設啟用；需要暫時關閉時設定 VITE_DISABLE_WIKI_PROPOSAL=true 後重新建置
export const isWikiProposalEnabled = () => import.meta.env.VITE_DISABLE_WIKI_PROPOSAL !== 'true'

// 審核只在開發模式提供；想在 dev 模式預覽一般使用者畫面可設定 VITE_HIDE_PROPOSAL_REVIEW=true
export const isWikiReviewEnabled = () =>
  !!import.meta.env.DEV && import.meta.env.VITE_HIDE_PROPOSAL_REVIEW !== 'true'

let defaultStore = null
export const getWikiProposalStore = () => {
  if (!defaultStore) {
    defaultStore = import.meta.env.VITE_PROPOSAL_STORE === 'local'
      ? new LocalProposalStore(globalThis.localStorage, undefined, undefined, WIKI_PROPOSAL_OPTIONS)
      : new FirestoreProposalStore(globalThis.localStorage, WIKI_PROPOSAL_OPTIONS)
  }
  return defaultStore
}
