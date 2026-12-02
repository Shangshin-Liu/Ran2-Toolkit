// 小小百科：資料定義、提案驗證、套用與差異說明（純函式，前端與本機審核 API 共用）
//
// 知識條目（Firestore wiki/{id}）欄位：
//   id            百科編號（W0001…），採納「提供新知識」時由審核 API 配發，唯一
//   category      分類，見 WIKI_CATEGORIES
//   title         標題（列表上顯示）
//   content       內文（Markdown，點開後顯示）
//   sourceType    來源類型，見 WIKI_SOURCE_TYPES
//   sourceUrl     來源網址（選填，有填時來源文字變成超連結）
//   server        適用伺服器，見 WIKI_SERVERS
//   author        作者：提供這則新知識的玩家（只有一人）
//   contributors  協作者：之後透過「提案修正」改過內容的玩家，依第一次修正的順序記錄、不重複
//   createdAt     建立時間（毫秒）
//   updatedAt     最後修改時間（毫秒）；第一次新增也視為一次修改。前端增量更新也依此欄位
//   deleted       已下架（不直接刪除文件，讓前端快取能得知要移除）

export const WIKI_CATEGORIES = [
  { id: 'newbie',  label: '新手入門', icon: '🌱' },
  { id: 'system',  label: '系統',     icon: '🖥️' },
  { id: 'item',    label: '道具',     icon: '🛒' },
  { id: 'equip',   label: '武器裝備', icon: '⚔️' },
  { id: 'skill',   label: '技能配點', icon: '📘' },
  { id: 'dungeon', label: '副本活動', icon: '🔥' },
  { id: 'data',    label: '實測數據', icon: '📊' },
  { id: 'trivia',  label: '冷知識',   icon: '💡' }
]

export const WIKI_SOURCE_TYPES = [
  { id: 'article',  label: '網路文章' },
  { id: 'video',    label: '遊戲影片' },
  { id: 'official', label: '官方資訊' },
  { id: 'player',   label: '玩家實測' }
]

export const WIKI_SERVERS = [
  { id: 'all',   label: '全伺服器' },
  { id: 'tokyo', label: '新東京' },
  { id: 'osaka', label: '新大阪' }
]

export const WIKI_PROPOSAL_TYPES = { create: '新增', update: '修改' }
export const WIKI_PROPOSAL_STATUS = { pending: '待審核', accepted: '已採納', withdrawn: '已撤回' }

// 可由提案修改的欄位（編號、作者、協作者、日期由審核 API 維護）
export const WIKI_EDITABLE_FIELDS = ['category', 'title', 'content', 'sourceType', 'sourceUrl', 'server']
export const WIKI_FIELD_LABELS = {
  category: '分類',
  title: '標題',
  content: '內文',
  sourceType: '來源',
  sourceUrl: '來源網址',
  server: '適用伺服器'
}

export const WIKI_LIMITS = {
  title: 60,
  content: 5000,
  sourceUrl: 500,
  reason: 1000,
  authorCharId: 30
}

export const WIKI_ID_PATTERN = /^W\d{4,}$/

const labelMaps = {
  category: Object.fromEntries(WIKI_CATEGORIES.map(c => [c.id, c.label])),
  sourceType: Object.fromEntries(WIKI_SOURCE_TYPES.map(s => [s.id, s.label])),
  server: Object.fromEntries(WIKI_SERVERS.map(s => [s.id, s.label]))
}

export const categoryOf = (id) => WIKI_CATEGORIES.find(c => c.id === id) || { id, label: id || '未分類', icon: '📄' }
export const sourceLabelOf = (id) => labelMaps.sourceType[id] || id || '—'
export const serverLabelOf = (id) => labelMaps.server[id] || id || '—'

/** 依編號產生下一個編號：W0001、W0002…（超過 9999 會自動變成 5 位數） */
export const formatWikiId = (seq) => `W${String(seq).padStart(4, '0')}`

/** 毫秒 → YYYY-MM-DD（使用者所在時區） */
export const formatWikiDate = (ms) => {
  if (typeof ms !== 'number' || !Number.isFinite(ms) || ms <= 0) return '—'
  const d = new Date(ms)
  const p = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

export const isValidUrl = (url) => /^https?:\/\/[^\s]+$/i.test(url)

const norm = (v) => (typeof v === 'string' ? v.trim() : v)

/** 從表單整理出條目欄位（去除前後空白、統一換行） */
export const normalizeFields = (fields = {}) => {
  const out = {}
  for (const key of WIKI_EDITABLE_FIELDS) {
    if (!(key in fields)) continue
    let v = fields[key] ?? ''
    v = String(v)
    if (key === 'content') v = v.replace(/\r\n?/g, '\n').replace(/\s+$/, '').replace(/^\n+/, '')
    else v = v.trim()
    out[key] = v
  }
  return out
}

/** 驗證單一欄位，回傳錯誤訊息陣列 */
const validateField = (key, value) => {
  const errors = []
  const label = WIKI_FIELD_LABELS[key]
  if (typeof value !== 'string') return [`${label}格式不正確`]
  switch (key) {
    case 'category':
      if (!labelMaps.category[value]) errors.push('請選擇分類')
      break
    case 'sourceType':
      if (!labelMaps.sourceType[value]) errors.push('請選擇來源')
      break
    case 'server':
      if (!labelMaps.server[value]) errors.push('請選擇適用伺服器')
      break
    case 'title':
      if (!value.trim()) errors.push('請填寫標題')
      else if (value.length > WIKI_LIMITS.title) errors.push(`標題不可超過 ${WIKI_LIMITS.title} 字`)
      break
    case 'content':
      if (!value.trim()) errors.push('請填寫內文')
      else if (value.length > WIKI_LIMITS.content) errors.push(`內文不可超過 ${WIKI_LIMITS.content} 字`)
      break
    case 'sourceUrl':
      if (value && !isValidUrl(value)) errors.push('來源網址需以 http:// 或 https:// 開頭')
      else if (value.length > WIKI_LIMITS.sourceUrl) errors.push(`來源網址不可超過 ${WIKI_LIMITS.sourceUrl} 字`)
      break
  }
  return errors
}

/**
 * 驗證提案
 * - create：changes 需包含全部可編輯欄位；理由選填
 * - update：changes 至少一個欄位且需指定條目編號；理由必填
 */
export const validateWikiProposal = (p) => {
  const errors = []
  if (!p || typeof p !== 'object') return ['提案內容不正確']
  if (!WIKI_PROPOSAL_TYPES[p.type]) errors.push('提案類型不正確')

  const changes = p.changes && typeof p.changes === 'object' ? p.changes : {}
  const keys = Object.keys(changes)
  const unknown = keys.filter(k => !WIKI_EDITABLE_FIELDS.includes(k))
  if (unknown.length) errors.push(`不允許修改的欄位：${unknown.join('、')}`)

  if (p.type === 'create') {
    if (p.entryId) errors.push('新增提案不可指定百科編號')
    const missing = WIKI_EDITABLE_FIELDS.filter(k => !(k in changes))
    if (missing.length) errors.push(`缺少欄位：${missing.map(k => WIKI_FIELD_LABELS[k]).join('、')}`)
  } else if (p.type === 'update') {
    if (!WIKI_ID_PATTERN.test(p.entryId || '')) errors.push('修改提案需指定正確的百科編號')
    if (keys.length === 0) errors.push('內容沒有任何修改')
  }

  for (const key of keys) {
    if (WIKI_EDITABLE_FIELDS.includes(key)) errors.push(...validateField(key, changes[key]))
  }

  const reason = typeof p.reason === 'string' ? p.reason.trim() : ''
  if (p.type === 'update' && !reason) errors.push('請填寫修正理由')
  if (reason.length > WIKI_LIMITS.reason) errors.push(`說明不可超過 ${WIKI_LIMITS.reason} 字`)

  const author = typeof p.authorCharId === 'string' ? p.authorCharId.trim() : ''
  if (!author) errors.push('請先登入角色後再提案')
  else if (author.length > WIKI_LIMITS.authorCharId) errors.push('角色名稱過長')

  return errors
}

/** 取出條目目前的可編輯欄位值 */
export const pickEditable = (entry = {}) =>
  Object.fromEntries(WIKI_EDITABLE_FIELDS.map(k => [k, typeof entry[k] === 'string' ? entry[k] : '']))

/**
 * 建立提案
 * @param {'create'|'update'} type
 * @param {object} form      表單欄位
 * @param {object} [entry]   修改時的原條目
 */
export const buildWikiProposal = ({ type, form, entry = null, reason = '', authorCharId = '' }) => {
  const fields = normalizeFields(form)
  if (type === 'create') {
    return { type, entryId: '', entryTitle: fields.title || '', changes: fields, before: {}, reason: norm(reason) || '', authorCharId: norm(authorCharId) || '' }
  }
  const current = pickEditable(entry || {})
  const changes = {}
  const before = {}
  for (const key of WIKI_EDITABLE_FIELDS) {
    if (key in fields && fields[key] !== current[key]) {
      changes[key] = fields[key]
      before[key] = current[key]
    }
  }
  return {
    type,
    entryId: entry?.id || '',
    entryTitle: entry?.title || '',
    changes,
    before,
    reason: norm(reason) || '',
    authorCharId: norm(authorCharId) || ''
  }
}

/** 修改提案送出後，原條目是否又被改過（回傳變動欄位的名稱） */
export const checkWikiStale = (entry, proposal) => {
  if (!proposal || proposal.type !== 'update') return []
  if (!entry || entry.deleted) return ['條目已不存在']
  const current = pickEditable(entry)
  return Object.keys(proposal.before || {})
    .filter(k => current[k] !== proposal.before[k])
    .map(k => WIKI_FIELD_LABELS[k] || k)
}

/** 協作者：依序記錄、不重複，作者本人不列入 */
export const addContributor = (entry, charId) => {
  const list = Array.isArray(entry?.contributors) ? [...entry.contributors] : []
  const name = norm(charId)
  if (!name || name === entry?.author || list.includes(name)) return list
  list.push(name)
  return list
}

/**
 * 把提案套用成條目資料
 * @returns {object} 新的條目（create 需傳入配發的 id）
 */
export const applyWikiProposal = ({ proposal, entry = null, id = '', now = Date.now() }) => {
  if (proposal.type === 'create') {
    return {
      id,
      ...pickEditable(proposal.changes),
      author: proposal.authorCharId,
      contributors: [],
      createdAt: now,
      updatedAt: now,
      deleted: false
    }
  }
  if (!entry || entry.deleted) throw new Error('找不到要修改的條目')
  const changes = {}
  for (const key of WIKI_EDITABLE_FIELDS) {
    if (key in (proposal.changes || {})) changes[key] = proposal.changes[key]
  }
  return {
    ...entry,
    ...changes,
    contributors: addContributor(entry, proposal.authorCharId),
    updatedAt: now
  }
}

/** 審核列表的差異說明 */
export const describeWikiChanges = (p) => {
  const fmt = (key, v) => {
    if (key === 'category') return labelMaps.category[v] || v
    if (key === 'sourceType') return labelMaps.sourceType[v] || v
    if (key === 'server') return labelMaps.server[v] || v
    return v === '' ? '（空白）' : v
  }
  return WIKI_EDITABLE_FIELDS
    .filter(k => k in (p.changes || {}))
    .map(k => ({
      key: k,
      label: WIKI_FIELD_LABELS[k],
      before: p.type === 'create' ? '' : fmt(k, (p.before || {})[k] ?? ''),
      after: fmt(k, p.changes[k]),
      long: k === 'content'
    }))
}

/** 搜尋比對：標題、內文、分類、編號、作者與協作者 */
export const matchesWikiSearch = (entry, query) => {
  const q = String(query || '').trim().toLowerCase()
  if (!q) return true
  const haystack = [
    entry.id,
    entry.title,
    entry.content,
    categoryOf(entry.category).label,
    entry.author,
    ...(entry.contributors || [])
  ].join(' ').toLowerCase()
  return q.split(/\s+/).every(w => haystack.includes(w))
}
