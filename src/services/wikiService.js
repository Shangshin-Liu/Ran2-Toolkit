// 小小百科條目的讀取與本地快取（增量更新）
//
// 小百科資料不常異動，做法比照任務指南、配點模擬：第一次讀取後存在 localStorage，之後先比對版本。
// 不同的是這裡只下載「有異動的條目」，不必每次都整包重抓：
//
//   1. 讀取 metadata/wiki（1 筆）：{ lastUpdated, schemaVersion }
//   2. 本地快取的 lastUpdated 與雲端相同 → 直接使用快取，不再讀取任何條目
//   3. 雲端比較新 → 只查詢 wiki 中 updatedAt > 本地 lastUpdated 的條目並合併進快取
//      - 條目被標記 deleted: true 時從快取移除（雲端不直接刪除文件，前端才能得知要移除）
//   4. 沒有快取、快取格式不符，或 schemaVersion 不同（資料格式改版）→ 整包重新下載
//
// 每一筆條目的 updatedAt 與 metadata/wiki.lastUpdated 由審核 API／上傳腳本在同一個批次寫入，
// 因此「updatedAt > 本地 lastUpdated」恰好就是本地還沒有的異動。

import { collection, doc, getDoc, getDocs, query, where } from 'firebase/firestore'
import { db } from '@/firebase.js'

export const WIKI_COLLECTION = 'wiki'
export const WIKI_META_DOC = 'wiki'
export const WIKI_CACHE_KEY = 'ran2_wiki_cache'
// 前端快取格式版本；快取結構改變時調高，舊快取會被捨棄
export const WIKI_CACHE_FORMAT = 1

const sortEntries = (list) =>
  [...list].sort((a, b) => String(a.id).localeCompare(String(b.id), 'en', { numeric: true }))

const readCache = (storage) => {
  try {
    const raw = storage.getItem(WIKI_CACHE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    if (parsed?.format !== WIKI_CACHE_FORMAT || !Array.isArray(parsed.entries)) return null
    return parsed
  } catch {
    return null
  }
}

const writeCache = (storage, payload) => {
  try {
    storage.setItem(WIKI_CACHE_KEY, JSON.stringify({ format: WIKI_CACHE_FORMAT, ...payload }))
  } catch (err) {
    console.warn('寫入小小百科快取失敗：', err)
  }
}

const docsToEntries = (snap) => {
  const list = []
  snap.forEach(d => list.push({ ...d.data(), id: d.data().id || d.id }))
  return list
}

/**
 * Firestore 來源
 * @param {object} deps  可替換的依賴（單元測試用）
 */
export const createFirestoreWikiProvider = (deps = {}) => {
  const api = {
    getMeta: async () => {
      const snap = await getDoc(doc(db, 'metadata', WIKI_META_DOC))
      return snap.exists() ? snap.data() : null
    },
    getAll: async () => docsToEntries(await getDocs(collection(db, WIKI_COLLECTION))),
    getChangedSince: async (since) =>
      docsToEntries(await getDocs(query(collection(db, WIKI_COLLECTION), where('updatedAt', '>', since)))),
    storage: globalThis.localStorage,
    ...deps
  }

  return {
    name: 'firestore',
    async fetchEntries() {
      const cache = readCache(api.storage)

      let meta = null
      try {
        meta = await api.getMeta()
      } catch (err) {
        console.warn('讀取 metadata/wiki 失敗：', err)
        // 連不上雲端時先用快取，至少還能閱讀
        if (cache) return { entries: cache.entries, mode: 'cache' }
      }

      const remoteUpdated = Number(meta?.lastUpdated || 0)
      const remoteSchema = String(meta?.schemaVersion || '')

      if (cache && cache.schemaVersion === remoteSchema && remoteUpdated > 0) {
        if (cache.lastUpdated === remoteUpdated) {
          return { entries: cache.entries, mode: 'cache' }
        }
        if (cache.lastUpdated > 0 && cache.lastUpdated < remoteUpdated) {
          const changed = await api.getChangedSince(cache.lastUpdated)
          const map = new Map(cache.entries.map(e => [e.id, e]))
          for (const e of changed) {
            if (e.deleted) map.delete(e.id)
            else map.set(e.id, e)
          }
          const entries = sortEntries([...map.values()])
          writeCache(api.storage, { lastUpdated: remoteUpdated, schemaVersion: remoteSchema, entries })
          return { entries, mode: 'incremental', changed: changed.length }
        }
      }

      const entries = sortEntries((await api.getAll()).filter(e => !e.deleted))
      if (remoteUpdated > 0) {
        writeCache(api.storage, { lastUpdated: remoteUpdated, schemaVersion: remoteSchema, entries })
      }
      return { entries, mode: 'full' }
    }
  }
}

/**
 * 本地種子資料（.env.local 設定 VITE_WIKI_SOURCE=local 時使用，方便尚未上傳資料前預覽）
 * 使用動態 import，正式建置不設定此變數時不會把種子資料打包進主程式
 */
export const LocalSeedWikiProvider = {
  name: 'local',
  async fetchEntries() {
    const { WIKI_SEED_ENTRIES } = await import('@/data/wikiSeed.js')
    return { entries: sortEntries(WIKI_SEED_ENTRIES), mode: 'local' }
  }
}

let activeProvider = null

export function setWikiDataProvider(provider) {
  if (provider && typeof provider.fetchEntries === 'function') activeProvider = provider
}

export async function loadWikiEntries() {
  if (!activeProvider) {
    activeProvider = import.meta.env.VITE_WIKI_SOURCE === 'local'
      ? LocalSeedWikiProvider
      : createFirestoreWikiProvider()
  }
  return activeProvider.fetchEntries()
}
