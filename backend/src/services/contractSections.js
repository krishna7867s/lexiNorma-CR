const heading = /^cl[áa]usula\s+(\d+)(?=\s|[.():–—-]|$)/iu
const missing = { reason: 'clausula_4_no_identificada' }

export function splitContractSections(lines) {
  const starts = []
  const counts = new Map()
  for (const [index, line] of lines.entries()) {
    const match = heading.exec(line.text)
    if (!match) continue
    const number = match[1]
    starts.push({ index, number, headingLength: match[0].length })
    counts.set(number, (counts.get(number) ?? 0) + 1)
  }
  const sections = starts.flatMap(({ index, number, headingLength }, position) => {
    if (counts.get(number) !== 1 || number.length > 20) return []
    const text = lines.slice(index, starts[position + 1]?.index).map(line => line.text).join('\n').trim()
    if (text.length <= 12 || text.length > 20000 || !/\p{L}/u.test(text.slice(headingLength))) return []
    return [{ number, text, page: lines[index].page }]
  })
  return sections.some(section => section.number === '4') ? { sections } : missing
}
