/**
 * L2: Query fn check — input → query(input).method() → assert expected
 * CLI: node test/test-query.mjs 'sudo rm -rf /' has rm -rf
 * Test: node --test test/test-query.mjs
 */
import { query } from '../src/query.mjs'

// ─── CLI mode ───────────────────────────────────────────────────────────────
if (process.argv[2] && !process.argv[1]?.includes('node:test')) {
  const q = query(process.argv[2])
  const method = process.argv[3] || 'analyze'
  const args = process.argv.slice(4)
  const result = typeof q[method] === 'function' ? q[method](...args) : q[method]
  console.log(JSON.stringify(result, null, 2))
  process.exit()
}

// ─── Fixtures ───────────────────────────────────────────────────────────────

const COMMANDS = [
  { input: 'echo hello', method: 'commands', expected: ['echo'] },
  { input: 'echo a; ls; cat f', method: 'commands', expected: ['echo', 'ls', 'cat'] },
  { input: 'echo a | grep b', method: 'commands', expected: ['echo', 'grep'] },
]

const FLAGS = [
  { input: 'rm -rf /', method: 'flags', expected: ['-rf'] },
  { input: 'ls -la --color', method: 'flags', expected: ['-la', '--color'] },
  { input: 'echo hello', method: 'flags', expected: [] },
]

const ARGS = [
  { input: 'echo hello world', method: 'args', expected: ['hello', 'world'] },
  { input: 'cp -r src dest', method: 'args', expected: ['src', 'dest'] },
]

const HAS_FLAG = [
  { input: 'rm -rf /', method: 'hasFlag', args: ['-rf'], expected: true },
  { input: 'echo hi', method: 'hasFlag', args: ['-rf'], expected: false },
]

const COMMAND_DETAIL = [
  { input: 'git push --force main', method: 'command', args: ['git'], check: r => {
    return r.length === 1 && r[0].flags.includes('--force') && r[0].args.includes('push')
  }},
]

const PIPES = [
  { input: 'cat f | grep e | wc -l', method: 'pipeNames', expected: [['cat', 'grep', 'wc']] },
  { input: 'echo hi', method: 'pipeNames', expected: [] },
]

const WRITES = [
  { input: 'echo hi > out', method: 'writes', expected: ['out'] },
  { input: 'echo hi >> log', method: 'writes', expected: ['log'] },
  { input: 'cat < in', method: 'writes', expected: [] },
]

const READS = [
  { input: 'cat < in', method: 'reads', expected: ['in'] },
  { input: 'echo hi > out', method: 'reads', expected: [] },
]

const ASSIGNMENTS = [
  { input: 'FOO=bar echo', method: 'assignments', check: r => {
    return r.length === 1 && r[0].name === 'FOO' && r[0].value === 'bar'
  }},
  { input: 'X+=1', method: 'assignments', check: r => r[0].append === true },
]

const FUNCTIONS = [
  { input: 'f() { echo hi; }', method: 'functions', expected: ['f'] },
]

const HAS_UNWRAP = [
  { input: 'rm -rf /', method: 'has', args: ['rm'], expected: true },
  { input: 'rm -rf /', method: 'has', args: ['rm', '-rf'], expected: true },
  { input: 'rm -rf /', method: 'has', args: ['rm', '--force'], expected: false },
  { input: 'sudo rm -rf /', method: 'has', args: ['rm'], expected: true },
  { input: 'sudo rm -rf /', method: 'has', args: ['rm', '-rf'], expected: true },
  { input: 'sudo -u root rm -rf /', method: 'has', args: ['rm'], expected: true },
  { input: 'env FOO=bar rm file', method: 'has', args: ['rm'], expected: true },
  { input: 'nohup ./server', method: 'has', args: ['./server'], expected: true },
  { input: 'command ls -la', method: 'has', args: ['ls'], expected: true },
  { input: 'builtin echo hi', method: 'has', args: ['echo'], expected: true },
  { input: 'sudo env VAR=x nice -n 10 rm -rf /', method: 'has', args: ['rm'], expected: true },
  { input: 'sudo env VAR=x nice -n 10 rm -rf /', method: 'has', args: ['rm', '-rf'], expected: true },
  { input: 'echo hi', method: 'has', args: ['rm'], expected: false },
  { input: 'sudo', method: 'has', args: ['sudo'], expected: true },
  { input: 'sudo', method: 'has', args: ['rm'], expected: false },
]

// ─── Test mode ──────────────────────────────────────────────────────────────
import { describe, it } from 'node:test'
import assert from 'node:assert/strict'

function runFixtures(name, fixtures) {
  describe(name, () => {
    for (const f of fixtures) {
      const label = `${f.input} → .${f.method}(${(f.args || []).join(', ')})`
      it(label, () => {
        const q = query(f.input)
        const result = q[f.method](...(f.args || []))
        if (f.check) {
          assert.ok(f.check(result), `check failed for: ${label}`)
        } else {
          assert.deepEqual(result, f.expected)
        }
      })
    }
  })
}

runFixtures('commands()', COMMANDS)
runFixtures('flags()', FLAGS)
runFixtures('args()', ARGS)
runFixtures('hasFlag()', HAS_FLAG)
runFixtures('command(name)', COMMAND_DETAIL)
runFixtures('pipeNames()', PIPES)
runFixtures('writes()', WRITES)
runFixtures('reads()', READS)
runFixtures('assignments()', ASSIGNMENTS)
runFixtures('functions()', FUNCTIONS)
runFixtures('has() with prefix unwrap (F3)', HAS_UNWRAP)
