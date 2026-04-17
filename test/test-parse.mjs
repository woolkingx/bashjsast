/**
 * L2: Parser fn check — input → parse(input) → assert structure
 * CLI: node test/test-parse.mjs 'echo hello'
 * Test: node --test test/test-parse.mjs
 */
import { parse } from '../src/parser.mjs'

// ─── CLI mode ───────────────────────────────────────────────────────────────
if (process.argv[2] && !process.argv[1]?.includes('node:test')) {
  const opts = process.argv[3] ? JSON.parse(process.argv[3]) : {}
  console.log(JSON.stringify(parse(process.argv[2], opts), null, 2))
  process.exit()
}

// ─── Fixtures ───────────────────────────────────────────────────────────────
// Each: { input, check(ast) } — check receives parse(input) result

const SIMPLE_CMD = [
  { input: 'echo hello world', check: a => {
    const c = a.commands[0]
    return c.type === 'SimpleCommand' && c.name.text === 'echo' && c.args.length === 2
  }},
  { input: 'ls', check: a => {
    const c = a.commands[0]
    return c.type === 'SimpleCommand' && c.name.text === 'ls' && !c.args
  }},
  { input: 'FOO=bar echo', check: a => {
    const c = a.commands[0]
    return c.assignments[0].name === 'FOO' && c.assignments[0].rhs.text === 'bar' && c.name.text === 'echo'
  }},
  { input: 'X=1', check: a => {
    const c = a.commands[0]
    return c.assignments[0].name === 'X' && c.assignments[0].rhs.text === '1'
  }},
  { input: 'PATH+=:/usr/local', check: a => a.commands[0].assignments[0].append === true },
]

const REDIRECTS = [
  { input: 'echo hi > /tmp/out', check: a => {
    const r = a.commands[0].redirects[0]
    return r.op === '>' && r.fd === 1 && r.target.text === '/tmp/out'
  }},
  { input: 'cat < file.txt', check: a => {
    const r = a.commands[0].redirects[0]
    return r.op === '<' && r.fd === 0
  }},
  { input: 'cmd 2>&1', check: a => {
    const r = a.commands[0].redirects[0]
    return r.op === '>&' && r.fd === 2 && r.target.text === '1'
  }},
  { input: 'echo hi >> log', check: a => a.commands[0].redirects[0].op === '>>' },
]

const PIPELINE = [
  { input: 'echo hi | grep h', check: a => {
    const c = a.commands[0]
    return c.type === 'Pipeline' && c.commands.length === 2
  }},
  { input: 'a | b | c', check: a => a.commands[0].commands.length === 3 },
  { input: '! cmd | other', check: a => {
    const c = a.commands[0]
    return c.type === 'Pipeline' && c.negated === true
  }},
]

const LIST = [
  { input: 'a && b', check: a => {
    const c = a.commands[0]
    return c.type === 'List' && c.op === '&&' && c.left.name.text === 'a'
  }},
  { input: 'a || b', check: a => a.commands[0].type === 'List' && a.commands[0].op === '||' },
  { input: 'a && b || c', check: a => {
    const c = a.commands[0]
    return c.op === '||' && c.left.type === 'List' && c.left.op === '&&'
  }},
]

const MULTI_CMD = [
  { input: 'echo a; echo b; echo c', check: a => a.commands.length === 3 },
  { input: 'echo a\necho b', check: a => a.commands.length === 2 },
]

const COMPOUND = [
  { input: 'if true; then echo yes; fi', check: a => {
    const c = a.commands[0]
    return c.type === 'If' && c.test.name.text === 'true' && c.body.name.text === 'echo'
  }},
  { input: 'if true; then echo yes; else echo no; fi', check: a => {
    const c = a.commands[0]
    return c.type === 'If' && c.alternate?.name.text === 'echo'
  }},
  { input: 'if a; then b; elif c; then d; else e; fi', check: a => {
    const c = a.commands[0]
    return c.alternate?.type === 'If' && c.alternate.alternate != null
  }},
  { input: 'while true; do echo loop; done', check: a => {
    const c = a.commands[0]
    return c.type === 'While' && c.test.name.text === 'true'
  }},
  { input: 'until false; do echo loop; done', check: a => a.commands[0].type === 'Until' },
  { input: 'for i in a b c; do echo $i; done', check: a => {
    const c = a.commands[0]
    return c.type === 'For' && c.name.text === 'i' && c.items.length === 3
  }},
  { input: 'for i; do echo $i; done', check: a => {
    return a.commands[0].type === 'For' && !a.commands[0].items
  }},
  { input: '{ echo hi; }', check: a => {
    return a.commands[0].type === 'Group' && a.commands[0].body.name.text === 'echo'
  }},
  { input: '(echo hi)', check: a => {
    return a.commands[0].type === 'Subshell' && a.commands[0].body.name.text === 'echo'
  }},
  { input: 'case $x in\n  a) echo a;;\n  b) echo b;;\nesac', check: a => {
    const c = a.commands[0]
    return c.type === 'Case' && c.clauses.length === 2 && c.clauses[0].patterns[0].text === 'a'
  }},
  { input: 'function greet { echo hello; }', check: a => {
    const c = a.commands[0]
    return c.type === 'Function' && c.name.text === 'greet' && c.hasKeyword === true
  }},
  { input: 'greet() { echo hello; }', check: a => {
    return a.commands[0].type === 'Function' && a.commands[0].name.text === 'greet'
  }},
]

const PARTIAL_PARSE = [
  { input: 'echo hi; broken |', opts: { partial: true }, check: a => {
    return a.partial === true && a.commands.length === 2 && a.commands[0].name.text === 'echo'
      && a.commands[1].type === 'ParseError'
  }},
  { input: 'valid_cmd; echo ok', opts: { partial: true }, check: a => {
    return !a.partial && a.commands.length === 2
  }},
]

const DICT_OUTPUT = [
  { input: 'echo hi', check: a => a.type === 'Script' && typeof a === 'object' },
  { input: 'echo hello | grep h', check: a => {
    const json = JSON.stringify(a)
    const obj = JSON.parse(json)
    return obj.type === 'Script' && obj.commands[0].type === 'Pipeline'
  }},
  { input: 'X=1 echo hello > /tmp/out', check: a => {
    const c = a.commands[0]
    return c.assignments[0].name === 'X' && c.name.text === 'echo' && c.redirects[0].op === '>'
  }},
]

const ERRORS = [
  { input: 'echo |', throws: true },
  { input: 'echo a &&', throws: true },
]

// ─── Test mode ──────────────────────────────────────────────────────────────
import { describe, it } from 'node:test'
import assert from 'node:assert/strict'

function runFixtures(name, fixtures) {
  describe(name, () => {
    for (const f of fixtures) {
      it(f.input.replace(/\n/g, '\\n'), () => {
        if (f.throws) {
          assert.throws(() => parse(f.input, f.opts))
        } else {
          const ast = parse(f.input, f.opts)
          assert.ok(f.check(ast), `check failed for: ${f.input}`)
        }
      })
    }
  })
}

runFixtures('SimpleCommand', SIMPLE_CMD)
runFixtures('Redirects', REDIRECTS)
runFixtures('Pipeline', PIPELINE)
runFixtures('List', LIST)
runFixtures('Multiple commands', MULTI_CMD)
runFixtures('Compound', COMPOUND)
runFixtures('Partial parse (F4)', PARTIAL_PARSE)
runFixtures('Dict output', DICT_OUTPUT)
runFixtures('Errors', ERRORS)
