/**
 * L2+L3: Printer fn check — parse(input) → print() → round-trip verify
 * CLI: node test/test-printer.mjs 'echo hello'
 * Test: node --test test/test-printer.mjs
 */
import { parse } from '../src/parser.mjs'
import { print, printAsFunction } from '../src/printer.mjs'

// ─── CLI mode ───────────────────────────────────────────────────────────────
if (process.argv[2] && !process.argv[1]?.includes('node:test')) {
  const ast = parse(process.argv[2])
  const mode = process.argv[3] || 'print'
  if (mode === 'func') console.log(printAsFunction('f', ast))
  else console.log(print(ast))
  process.exit()
}

// ─── Fixtures ───────────────────────────────────────────────────────────────

// Round-trip: parse → printAsFunction → match bash `type f` output
// expected is the body inside { \n    BODY\n}
const ROUND_TRIP = [
  { input: 'echo hello', bodyContains: 'echo hello' },
  { input: 'echo a; echo b', bodyContains: 'echo a' },
  { input: 'if true; then echo yes; fi', bodyContains: 'if true; then' },
  { input: 'while true; do echo loop; done', bodyContains: 'while true; do' },
  { input: 'for i in a b c; do echo $i; done', bodyContains: 'for i in a b c' },
  { input: '{ echo hi; }', bodyContains: 'echo hi' },
  { input: '(echo hi)', bodyContains: '( echo hi )' },
  { input: 'cat file | grep err', bodyContains: 'cat file | grep err' },
  { input: 'a && b', bodyContains: 'a && b' },
  { input: 'a || b', bodyContains: 'a || b' },
  { input: 'FOO=bar echo hi', bodyContains: 'FOO=bar echo hi' },
  { input: 'echo hi > out', bodyContains: '> out' },
]

// parse → print → parse → print idempotency
const IDEMPOTENT = [
  'echo hello world',
  'ls -la',
  'cat f | grep e | wc -l',
  'a && b || c',
  'if true; then echo yes; else echo no; fi',
  'while true; do echo loop; done',
  'for i in a b c; do echo $i; done',
  'FOO=bar echo hi',
  'echo hi > out',
  'echo hi >> log',
  'cmd 2>&1',
]

const STRICT_MODE = [
  { input: { type: 'Script', commands: [{ type: 'BogusNode' }] }, strict: false,
    check: r => r.includes('/* unknown: BogusNode */') },
  { input: { type: 'Script', commands: [{ type: 'BogusNode' }] }, strict: true,
    throws: /Unknown AST node type: BogusNode/ },
  { input: 'echo hello', strict: true, check: r => r.includes('echo') },
]

// ─── Test mode ──────────────────────────────────────────────────────────────
import { describe, it } from 'node:test'
import assert from 'node:assert/strict'

describe('Round-trip: printAsFunction', () => {
  for (const f of ROUND_TRIP) {
    it(f.input.replace(/\n/g, '\\n'), () => {
      const ast = parse(f.input)
      const out = printAsFunction('f', ast)
      assert.ok(out.includes(f.bodyContains), `expected "${f.bodyContains}" in output:\n${out}`)
    })
  }
})

describe('Idempotent: print → parse → print', () => {
  for (const input of IDEMPOTENT) {
    it(input, () => {
      const ast1 = parse(input)
      const text1 = print(ast1)
      const ast2 = parse(text1)
      const text2 = print(ast2)
      assert.equal(text1, text2)
    })
  }
})

describe('Strict mode (F5)', () => {
  for (const f of STRICT_MODE) {
    const label = typeof f.input === 'string' ? f.input : `${f.input.commands[0].type} strict=${f.strict}`
    it(label, () => {
      if (f.throws) {
        assert.throws(() => {
          const ast = typeof f.input === 'string' ? parse(f.input) : f.input
          print(ast, { strict: true })
        }, f.throws)
      } else {
        const ast = typeof f.input === 'string' ? parse(f.input) : f.input
        const result = print(ast, { strict: f.strict })
        assert.ok(f.check(result))
      }
    })
  }
})
