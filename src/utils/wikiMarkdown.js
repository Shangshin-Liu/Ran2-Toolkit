// 小小百科內文的 Markdown 轉換器
//
// 內文來自玩家提案，因此採「先跳脫全部 HTML、再轉換白名單語法」的做法，不允許任何原生 HTML。
// 連結只接受 http(s):// 與站內路徑（/ 開頭），其他協定（例如 javascript:）一律當成純文字。
//
// 支援語法：
//   # / ## / ###          標題
//   **粗體**  *斜體*  `程式碼`
//   [文字](網址)           連結；站內路徑（例如 /simulator）會在站內切換頁面
//   [[V]]                 鍵盤按鍵
//   - 項目 / 1. 項目       清單
//   | 欄 | 欄 |            表格（第二列為 |---|---|，數字欄可點表頭排序）
//   > 文字                 引用
//   > [!NOTE] / [!TIP] / [!WARNING]   提示框（第一行標記類型，下一行起為內容）
//   ---                   分隔線

const CALLOUTS = {
  NOTE: { cls: 'note', icon: 'ℹ️', label: '補充' },
  TIP: { cls: 'tip', icon: '💡', label: '小撇步' },
  WARNING: { cls: 'warning', icon: '⚠️', label: '注意' }
}

const escapeHtml = (s) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;')

const unescapeHtml = (s) =>
  s.replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&gt;/g, '>').replace(/&lt;/g, '<').replace(/&amp;/g, '&')

/** 行內語法（輸入為原始文字） */
export const renderInline = (raw) => {
  const tokens = []
  const hold = (html) => `\u0000${tokens.push(html) - 1}\u0000`

  let s = escapeHtml(raw)

  // 行內程式碼優先，內部不再轉換
  s = s.replace(/`([^`]+)`/g, (_, code) => hold(`<code class="wk-code">${code}</code>`))
  // 鍵盤按鍵
  s = s.replace(/\[\[([^\]\n]{1,20})\]\]/g, (_, key) => hold(`<kbd class="wk-kbd">${key}</kbd>`))
  // 連結
  s = s.replace(/\[([^\]\n]+)\]\(([^)\s]+)\)/g, (match, text, href) => {
    const url = unescapeHtml(href)
    if (/^https?:\/\//i.test(url)) {
      return hold(`<a class="wk-link" href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">${text}<span class="wk-ext" aria-hidden="true">↗</span></a>`)
    }
    if (/^\/(?!\/)[^\s]*$/.test(url)) {
      return hold(`<a class="wk-link" href="${escapeHtml(url)}" data-internal="1">${text}</a>`)
    }
    return match
  })
  s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
  s = s.replace(/(^|[^*])\*([^*\s][^*]*)\*/g, '$1<em>$2</em>')

  return s.replace(/\u0000(\d+)\u0000/g, (_, i) => tokens[Number(i)])
}

const splitRow = (line) => {
  let t = line.trim()
  if (t.startsWith('|')) t = t.slice(1)
  if (t.endsWith('|')) t = t.slice(0, -1)
  return t.split('|').map(c => c.trim())
}

const isTableSeparator = (line) => /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(line)

const alignOf = (cell) => {
  const left = cell.startsWith(':')
  const right = cell.endsWith(':')
  if (left && right) return 'center'
  if (right) return 'right'
  return ''
}

const isNumericCell = (text) => /^[-+]?[\d,]+(\.\d+)?%?$/.test(text.trim())

const renderTable = (header, sepLine, body) => {
  const heads = splitRow(header)
  const aligns = splitRow(sepLine).map(alignOf)
  const rows = body.map(splitRow)
  // 整欄都是數字時靠右對齊
  const numeric = heads.map((_, i) => rows.length > 0 && rows.every(r => isNumericCell(r[i] || '')))
  const attr = (i) => {
    const align = aligns[i] || (numeric[i] ? 'right' : '')
    return align ? ` style="text-align:${align}"` : ''
  }
  const th = heads.map((h, i) => `<th${attr(i)} data-col="${i}" title="點擊排序">${renderInline(h)}<span class="wk-sort" aria-hidden="true"></span></th>`).join('')
  const tr = rows.map(r => `<tr>${heads.map((_, i) => `<td${attr(i)}>${renderInline(r[i] || '')}</td>`).join('')}</tr>`).join('')
  return `<div class="wk-table-wrap"><table class="wk-table"><thead><tr>${th}</tr></thead><tbody>${tr}</tbody></table></div>`
}

/** Markdown → HTML */
export const renderWikiMarkdown = (md) => {
  if (!md) return ''
  const lines = String(md).replace(/\r\n?/g, '\n').split('\n')
  const out = []
  let para = []

  const flushPara = () => {
    if (para.length) {
      out.push(`<p>${para.map(renderInline).join('<br>')}</p>`)
      para = []
    }
  }

  let i = 0
  while (i < lines.length) {
    const line = lines[i]
    const trimmed = line.trim()

    if (!trimmed) { flushPara(); i++; continue }

    // 標題（內文中的層級會再降低，避免比條目標題還大）
    const heading = /^(#{1,3})\s+(.*)$/.exec(trimmed)
    if (heading) {
      flushPara()
      const level = heading[1].length + 2
      out.push(`<h${level} class="wk-h">${renderInline(heading[2])}</h${level}>`)
      i++
      continue
    }

    if (/^(-{3,}|\*{3,})$/.test(trimmed)) {
      flushPara()
      out.push('<hr class="wk-hr">')
      i++
      continue
    }

    // 表格
    if (trimmed.startsWith('|') && i + 1 < lines.length && isTableSeparator(lines[i + 1])) {
      flushPara()
      const header = line
      const sep = lines[i + 1]
      const body = []
      i += 2
      while (i < lines.length && lines[i].trim().startsWith('|')) body.push(lines[i++])
      out.push(renderTable(header, sep, body))
      continue
    }

    // 引用／提示框
    if (trimmed.startsWith('>')) {
      flushPara()
      const quote = []
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        quote.push(lines[i].trim().replace(/^>\s?/, ''))
        i++
      }
      const marker = /^\[!(NOTE|TIP|WARNING)\]\s*(.*)$/i.exec(quote[0] || '')
      if (marker) {
        const type = CALLOUTS[marker[1].toUpperCase()]
        const rest = [marker[2], ...quote.slice(1)].filter(t => t.trim())
        out.push(
          `<div class="wk-callout wk-callout-${type.cls}" role="note">` +
          `<div class="wk-callout-title"><span aria-hidden="true">${type.icon}</span> ${type.label}</div>` +
          `<div class="wk-callout-body">${rest.map(renderInline).join('<br>')}</div></div>`
        )
      } else {
        out.push(`<blockquote class="wk-quote">${quote.map(renderInline).join('<br>')}</blockquote>`)
      }
      continue
    }

    // 清單
    const ul = /^[-*]\s+(.*)$/.exec(trimmed)
    const ol = /^\d+[.)]\s+(.*)$/.exec(trimmed)
    if (ul || ol) {
      flushPara()
      const tag = ul ? 'ul' : 'ol'
      const re = ul ? /^[-*]\s+(.*)$/ : /^\d+[.)]\s+(.*)$/
      const items = []
      while (i < lines.length) {
        const m = re.exec(lines[i].trim())
        if (!m) break
        items.push(`<li>${renderInline(m[1])}</li>`)
        i++
      }
      out.push(`<${tag} class="wk-list">${items.join('')}</${tag}>`)
      continue
    }

    para.push(trimmed)
    i++
  }
  flushPara()
  return out.join('')
}

/** 取內文純文字摘要（列表搜尋、頁面標題等用途） */
export const markdownToPlain = (md, max = 80) => {
  const text = String(md || '')
    .replace(/\[\[([^\]]+)\]\]/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/^>\s?\[![A-Z]+\]\s*/gim, '')
    .replace(/[#>*`|]/g, ' ')
    .replace(/-{3,}/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  return text.length > max ? `${text.slice(0, max)}…` : text
}
