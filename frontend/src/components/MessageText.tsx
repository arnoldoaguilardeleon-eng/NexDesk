import type { ReactNode } from 'react'

// Negrita, código y referencias a tickets (#12). Se construyen elementos de React: nunca se inserta HTML.
const INLINE = /(\*\*[^*\n]+\*\*|`[^`\n]+`|#\d{1,6}\b)/g
const BULLET = /^\s*[-*•]\s+(.*)$/
const NUMBERED = /^\s*\d+[.)]\s+(.*)$/
const HEADING = /^#{1,6}\s+(.*)$/

function inline(text: string, onTicket: ((n: number) => void) | undefined, key: string): ReactNode[] {
  return text
    .split(INLINE)
    .filter(Boolean)
    .map((part, i) => {
      const k = `${key}-${i}`
      if (part.length > 4 && part.startsWith('**') && part.endsWith('**')) return <strong key={k}>{part.slice(2, -2)}</strong>
      if (part.length > 2 && part.startsWith('`') && part.endsWith('`')) {
        return (
          <code key={k} className="rounded bg-page px-1 py-0.5 text-[13px]">
            {part.slice(1, -1)}
          </code>
        )
      }
      if (onTicket && /^#\d{1,6}$/.test(part)) {
        return (
          <button
            key={k}
            type="button"
            onClick={() => onTicket(Number(part.slice(1)))}
            className="font-semibold text-brand underline-offset-2 hover:underline"
          >
            {part}
          </button>
        )
      }
      return part
    })
}

export default function MessageText({ text, onOpenTicket }: { text: string; onOpenTicket?: (n: number) => void }) {
  const lines = text.replace(/\r\n/g, '\n').split('\n')
  const blocks: ReactNode[] = []
  let i = 0
  let n = 0

  while (i < lines.length) {
    const line = lines[i]!
    if (!line.trim()) {
      i++
      continue
    }
    const key = `b${n++}`

    const isBullet = BULLET.test(line)
    if (isBullet || NUMBERED.test(line)) {
      const re = isBullet ? BULLET : NUMBERED
      const items: string[] = []
      while (i < lines.length) {
        const m = re.exec(lines[i]!)
        if (!m) break
        items.push(m[1]!)
        i++
      }
      const Tag = isBullet ? 'ul' : 'ol'
      blocks.push(
        <Tag key={key} className={`space-y-1 pl-5 ${isBullet ? 'list-disc' : 'list-decimal'}`}>
          {items.map((it, j) => (
            <li key={j}>{inline(it, onOpenTicket, `${key}-${j}`)}</li>
          ))}
        </Tag>,
      )
      continue
    }

    const h = HEADING.exec(line)
    if (h) {
      blocks.push(
        <p key={key} className="font-semibold">
          {inline(h[1]!, onOpenTicket, key)}
        </p>,
      )
      i++
      continue
    }

    const para: string[] = []
    while (i < lines.length && lines[i]!.trim() && !BULLET.test(lines[i]!) && !NUMBERED.test(lines[i]!) && !HEADING.test(lines[i]!)) {
      para.push(lines[i]!)
      i++
    }
    blocks.push(
      <p key={key} className="whitespace-pre-wrap">
        {inline(para.join('\n'), onOpenTicket, key)}
      </p>,
    )
  }

  return <div className="space-y-2">{blocks}</div>
}
