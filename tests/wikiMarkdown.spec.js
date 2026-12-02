import { describe, it, expect } from 'vitest'
import { renderWikiMarkdown, markdownToPlain } from '@/utils/wikiMarkdown.js'

describe('renderWikiMarkdown', () => {
  it('跳脫所有原生 HTML', () => {
    const html = renderWikiMarkdown('<img src=x onerror=alert(1)> **粗**')
    expect(html).not.toContain('<img')
    expect(html).toContain('&lt;img')
    expect(html).toContain('<strong>粗</strong>')
  })

  it('不允許 javascript: 連結，站內與外部連結分開處理', () => {
    expect(renderWikiMarkdown('[x](javascript:alert(1))')).not.toContain('href')
    const ext = renderWikiMarkdown('[巴哈](https://forum.gamer.com.tw/a?b=1&c=2)')
    expect(ext).toContain('target="_blank"')
    expect(ext).toContain('href="https://forum.gamer.com.tw/a?b=1&amp;c=2"')
    expect(renderWikiMarkdown('[配點](/simulator)')).toContain('data-internal="1"')
    expect(renderWikiMarkdown('[x](//evil.com)')).not.toContain('href')
  })

  it('表格、清單、按鍵與提示框', () => {
    const html = renderWikiMarkdown([
      '| 等級 | 血量 |', '|---|---|', '| 350 | 143,827 |', '',
      '- 甲', '- 乙', '', '1. 一', '2. 二', '',
      '按 [[J]] 開啟', '',
      '> [!WARNING]', '> 小心'
    ].join('\n'))
    expect(html).toContain('<table class="wk-table">')
    expect(html).toContain('text-align:right')
    expect(html).toContain('<ul class="wk-list"><li>甲</li><li>乙</li></ul>')
    expect(html).toContain('<ol class="wk-list">')
    expect(html).toContain('<kbd class="wk-kbd">J</kbd>')
    expect(html).toContain('wk-callout-warning')
    expect(html).toContain('小心')
  })

  it('行內程式碼內的語法不會被轉換', () => {
    expect(renderWikiMarkdown('`**不粗**`')).toContain('<code class="wk-code">**不粗**</code>')
  })

  it('純文字摘要', () => {
    expect(markdownToPlain('按 [[J]] 開啟 **巨集**')).toBe('按 J 開啟 巨集')
  })
})
