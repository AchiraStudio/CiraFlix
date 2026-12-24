import { describe, expect, it } from 'vitest'
import { plainText } from './text'

describe('plainText', () => {
  it('turns HTML into paragraphs and decodes entities', () => {
    expect(plainText('<article>\r\n<h1>Great</h1>\r\n<p>Nolan&#39;s &quot;best&quot; &amp; boldest.<br>Truly.</p></article>')).toBe(
      'Great\n\nNolan\'s "best" & boldest.\n\nTruly.',
    )
  })

  it('removes Markdown marks but keeps the words', () => {
    expect(plainText('## Verdict\n**Loved** it, _really_, see [this](https://example.com). *Wow*.\n\n---\n> quoted')).toBe(
      'Verdict\nLoved it, really, see this. Wow.\n\nquoted',
    )
  })

  it('drops scripts and leaves ordinary punctuation alone', () => {
    expect(plainText('<script>alert(1)</script>2 * 3 < 7 and snake_case_name stay, 5/10')).toBe('2 * 3 < 7 and snake_case_name stay, 5/10')
  })
})
