/**
 * 上傳小小百科種子資料 (scripts/upload_wiki.js)
 *
 *   node scripts/upload_wiki.js           只建立 Firestore 尚未存在的條目（不覆蓋玩家提案修改過的內容）
 *   node scripts/upload_wiki.js --force   以種子資料覆蓋同編號的條目
 *
 * 會一併更新 metadata/wiki：
 *   - lastUpdated：本次寫入時間；寫入的條目 updatedAt 也設為同一個值，前端才會增量下載到
 *   - seq：已使用的最大編號，之後「提供新知識」採納時從下一號開始配發
 *   - schemaVersion：資料格式版本，格式改版時調整此值會讓所有前端重新整包下載
 */
import { db } from './firebaseAdmin.js'
import { WIKI_SEED_ENTRIES } from '../src/data/wikiSeed.js'

const SCHEMA_VERSION = '1'
const force = process.argv.includes('--force')

const run = async () => {
  const now = Date.now()
  const batch = db.batch()
  let written = 0
  let maxSeq = 0

  for (const entry of WIKI_SEED_ENTRIES) {
    maxSeq = Math.max(maxSeq, Number(entry.id.slice(1)) || 0)
    const ref = db.collection('wiki').doc(entry.id)
    const snap = await ref.get()
    if (snap.exists && !force) {
      console.log(` - 略過（已存在）：${entry.id} ${entry.title}`)
      continue
    }
    batch.set(ref, { ...entry, updatedAt: now })
    written++
    console.log(` - 已排入：${entry.id} ${entry.title}`)
  }

  const metaRef = db.collection('metadata').doc('wiki')
  const metaSnap = await metaRef.get()
  const meta = metaSnap.exists ? metaSnap.data() : {}
  const seq = Math.max(Number(meta.seq || 0), maxSeq)
  batch.set(metaRef, {
    seq,
    schemaVersion: SCHEMA_VERSION,
    ...(written > 0 || !metaSnap.exists ? { lastUpdated: now } : {})
  }, { merge: true })

  await batch.commit()
  console.log(`🎉 完成：寫入 ${written} 則條目，目前編號已用到 ${seq}。`)
  process.exit(0)
}

run().catch(err => {
  console.error('❌ 上傳失敗：', err)
  process.exit(1)
})
