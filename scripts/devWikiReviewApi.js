// 小小百科提案：本機審核 API（只存在於 `npm run dev` 的開發伺服器）
//
// 與技能修正提案相同，前端 SDK 受 firestore.rules 限制無法採納提案，必須以 Admin SDK 執行。
// 小小百科以 Firestore 的 wiki 集合為正式資料，採納時直接寫入，不需要再另外上傳：
//
//   提供新知識（create）採納：
//     1. 由 metadata/wiki.seq 配發下一個百科編號（W0001…）
//     2. 建立 wiki/{編號}：作者＝提案人，協作者為空，最後修改日期＝現在
//   提案修正（update）採納：
//     1. 把修改套用到 wiki/{編號}，提案人加入協作者（依序、不重複、作者本人不列入）
//     2. 最後修改日期＝現在
//   兩者都會在同一個批次更新 metadata/wiki.lastUpdated，前端藉此只下載有異動的條目。
//
// 這個外掛設定了 apply: 'serve'，`vite build` 不會包含它；正式站沒有這個 API。

import { applyWikiProposal, checkWikiStale, formatWikiId, validateWikiProposal } from '../src/utils/wiki.js'
import { checkReviewRequest, getAdminDb, httpError, readBody } from './devProposalReviewApi.js'

export const WIKI_REVIEW_API_PATH = '/__dev/wiki-proposals/review'
const PROPOSALS = 'wiki_proposals'
const ENTRIES = 'wiki'
const NOTE_LIMIT = 500

/**
 * 執行審核（純邏輯，方便測試）
 * @param {object} args
 * @param {object} args.db  Admin SDK 的 Firestore 實例
 * @param {string} args.id  提案 ID
 * @param {'accepted'|'withdrawn'|'pending'} args.status
 * @param {string} [args.note]
 */
export async function reviewWikiProposal({ db, id, status, note = '', now = Date.now() }) {
  if (typeof id !== 'string' || !id || id.includes('/')) throw httpError(400, '提案 ID 不正確')
  if (!['accepted', 'withdrawn', 'pending'].includes(status)) throw httpError(400, `未知的狀態：${status}`)
  const reviewNote = String(note || '').trim().slice(0, NOTE_LIMIT)

  const proposalRef = db.collection(PROPOSALS).doc(id)
  const snap = await proposalRef.get()
  if (!snap.exists) throw httpError(404, '找不到該提案')
  const proposal = { id, ...snap.data() }

  const batch = db.batch()
  const proposalUpdate = { status, reviewNote, reviewedAt: status === 'pending' ? null : now }
  const warnings = []
  let entryId = proposal.entryId || ''

  if (status === 'accepted') {
    if (proposal.status !== 'pending') throw httpError(409, '只有待審核的提案可以採納')
    const errors = validateWikiProposal(proposal)
    if (errors.length) throw httpError(422, `提案內容驗證失敗：${errors.join('；')}`)

    const metaRef = db.collection('metadata').doc('wiki')
    const metaSnap = await metaRef.get()
    const meta = metaSnap.exists ? metaSnap.data() : {}

    if (proposal.type === 'create') {
      const seq = Number(meta.seq || 0) + 1
      entryId = formatWikiId(seq)
      const existing = await db.collection(ENTRIES).doc(entryId).get()
      if (existing.exists) throw httpError(409, `百科編號 ${entryId} 已存在，請檢查 metadata/wiki.seq`)
      const entry = applyWikiProposal({ proposal, id: entryId, now })
      batch.set(db.collection(ENTRIES).doc(entryId), entry)
      batch.set(metaRef, { lastUpdated: now, seq }, { merge: true })
      proposalUpdate.entryId = entryId
    } else {
      const entryRef = db.collection(ENTRIES).doc(entryId)
      const entrySnap = await entryRef.get()
      if (!entrySnap.exists || entrySnap.data().deleted) throw httpError(404, `找不到要修改的條目 ${entryId}`)
      const current = { id: entryId, ...entrySnap.data() }
      const stale = checkWikiStale(current, proposal)
      if (stale.length) warnings.push(`提案送出後條目已被修改過：${stale.join('、')}，已用提案內容覆蓋這些欄位`)
      batch.set(entryRef, applyWikiProposal({ proposal, entry: current, now }))
      batch.set(metaRef, { lastUpdated: now }, { merge: true })
    }
  } else if (status === 'withdrawn') {
    if (proposal.status !== 'pending') throw httpError(409, '只有待審核的提案可以撤回')
  } else if (proposal.status !== 'withdrawn') {
    // 已採納的提案已經寫入小小百科，無法單純改回待審核
    throw httpError(409, '只有已撤回的提案可以改回待審核')
  }

  batch.update(proposalRef, proposalUpdate)
  await batch.commit()

  return { id, status, type: proposal.type, entryId, title: proposal.changes?.title || proposal.entryTitle || '', warnings }
}

export function wikiReviewPlugin() {
  return {
    name: 'ran2-wiki-review-api',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use(WIKI_REVIEW_API_PATH, async (req, res) => {
        const send = (code, body) => {
          res.statusCode = code
          res.setHeader('Content-Type', 'application/json; charset=utf-8')
          res.end(JSON.stringify(body))
        }
        const denied = checkReviewRequest(req)
        if (denied) return send(denied.status, { success: false, error: denied.message })
        try {
          const { id, status, note } = await readBody(req)
          const db = await getAdminDb()
          const result = await reviewWikiProposal({ db, id, status, note })
          console.log(`[小小百科審核] ${result.entryId || id} ${result.title} → ${status}`)
          send(200, { success: true, ...result })
        } catch (err) {
          if (!err.httpStatus) console.error('[小小百科審核] 失敗：', err)
          send(err.httpStatus || 500, { success: false, error: err.message })
        }
      })
    }
  }
}
