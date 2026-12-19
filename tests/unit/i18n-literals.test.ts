import { readdirSync, readFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import ts from 'typescript'
import { describe, expect, it } from 'vitest'

const ROOT = join(__dirname, '../../src/renderer/src')
/** Props whose string values people read. */
const TEXT_PROPS = new Set(['aria-label', 'title', 'placeholder', 'label', 'alt', 'aria-description'])
/** Text that is the same in every language. */
const ALLOWED = [
  /^CallMissed( Studio)?$/,
  /^[\s\d%×·•…+\-–—/:(),.#°]*$/,
  /^(PDF|PNG|JPEG|WebP|GPU|px|pt|Ctrl|Shift|Alt)$/
]

function files(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) return files(path)
    return entry.name.endsWith('.tsx') ? [path] : []
  })
}

const readable = (text: string) => /\p{L}/u.test(text) && !ALLOWED.some((re) => re.test(text.trim()))

/** User-visible strings written directly in JSX (text and text props). */
function literals(path: string): string[] {
  const source = ts.createSourceFile(
    path,
    readFileSync(path, 'utf8'),
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TSX
  )
  const found: string[] = []
  const at = (node: ts.Node) =>
    `${relative(ROOT, path)}:${source.getLineAndCharacterOfPosition(node.getStart()).line + 1}`
  const visit = (node: ts.Node) => {
    if (ts.isJsxText(node) && readable(node.text)) found.push(`${at(node)} ${node.text.trim()}`)
    if (ts.isJsxAttribute(node) && TEXT_PROPS.has(node.name.getText(source)) && node.initializer) {
      const init = node.initializer
      const text = ts.isStringLiteral(init)
        ? init.text
        : ts.isJsxExpression(init) && init.expression && ts.isStringLiteralLike(init.expression)
          ? init.expression.text
          : null
      if (text !== null && readable(text)) found.push(`${at(node)} ${node.name.getText(source)}="${text}"`)
    }
    ts.forEachChild(node, visit)
  }
  visit(source)
  return found
}

describe('renderer text', () => {
  it('comes from the locale files, not from JSX literals', () => {
    expect(files(ROOT).flatMap(literals)).toEqual([])
  })
})
