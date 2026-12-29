import type { Note } from '../../lib/supabase'

export const searchWords = (query: string) => query.toLowerCase().split(/\s+/).filter(Boolean)

/** Every word must appear in the title or the text. */
export function noteMatches(note: Note, words: string[]) {
  const text = `${note.title ?? ''}\n${note.content}`.toLowerCase()
  return words.every(w => text.includes(w))
}

/** The preview is only 4 lines: start it near the first match when that is further down. */
export function previewText(content: string, words: string[]) {
  const lower = content.toLowerCase()
  const found = words.map(w => lower.indexOf(w)).filter(i => i >= 0)
  const first = found.length ? Math.min(...found) : 0
  if (first < 60) return content
  const from = first - 20
  const space = content.slice(0, from).search(/\s\S*$/)   // back up to the start of the word, unless it is very long
  return `…${content.slice(from - space < 30 ? space + 1 : from)}`
}

export function Highlight({ text, words }: { text: string; words: string[] }) {
  if (!words.length) return <>{text}</>
  const pattern = words.map(w => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')
  // With one capture group, split() puts the matches at the odd positions.
  return <>{text.split(new RegExp(`(${pattern})`, 'gi')).map((part, i) => i % 2 ? <mark key={i}>{part}</mark> : part)}</>
}
