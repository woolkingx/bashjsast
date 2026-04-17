/**
 * L2: Compat fn check — input → compat.parse(input) → assert Command shape + context
 * CLI: node test/test-compat.mjs 'if true; then rm -rf /; fi'
 * Test: node --test test/test-compat.mjs
 */
import { parse } from '../src/compat.mjs'

// ─── CLI mode ───────────────────────────────────────────────────────────────
if (process.argv[2] && !process.argv[1]?.includes('node:test')) {
  const opts = process.argv[3] ? JSON.parse(process.argv[3]) : {}
  console.log(JSON.stringify(parse(process.argv[2], opts), null, 2))
  process.exit()
}

// ─── Fixtures ───────────────────────────────────────────────────────────────

const SHAPE = [
  { input: 'echo hello world', check: r => {
    const c = r.commands[0]
    return c.type === 'Command' && c.name.text === 'echo'
      && c.suffix[0].text === 'hello' && c.suffix[1].text === 'world'
      && c.prefix.length === 0 && c.redirects.length === 0
  }},
  { input: 'FOO=bar echo hi', check: r => {
    const c = r.commands[0]
    return c.prefix[0].text === 'FOO=bar' && c.name.text === 'echo'
  }},
  { input: 'echo hi > out.txt', check: r => {
    return r.commands[0].redirects[0].operator === '>' && r.commands[0].redirects[0].content === 'out.txt'
  }},
  { input: 'cat file | grep err', check: r => {
    return r.commands.length === 2 && r.commands[0].name.text === 'cat' && r.commands[1].name.text === 'grep'
  }},
  { input: 'if true; then echo yes; fi', check: r => {
    const names = r.commands.map(c => c.name?.text)
    return names.includes('true') && names.includes('echo')
  }},
  { input: 'a && b', check: r => r.commands.length === 2 },
]

const HOOK_MATCHING = [
  { input: 'rm file.txt', check: r => r.commands.some(c => c.name?.text === 'rm') },
  { input: 'sudo apt install vim', check: r => r.commands.some(c => c.name?.text === 'sudo') },
  { input: 'cat file', check: r => r.commands.some(c => ['cat', 'head', 'tail'].includes(c.name?.text)) },
  { input: 'head -5 file', check: r => r.commands.some(c => ['cat', 'head', 'tail'].includes(c.name?.text)) },
  { input: 'tail -f log', check: r => r.commands.some(c => ['cat', 'head', 'tail'].includes(c.name?.text)) },
  { input: 'echo secret > /etc/passwd', check: r => {
    const echo = r.commands.find(c => c.name?.text === 'echo')
    return echo && echo.redirects.some(x => x.operator === '>')
  }},
  { input: 'git push --force main', check: r => {
    const git = r.commands.find(c => c.name?.text === 'git')
    const texts = git.suffix.map(s => s.text)
    return texts.includes('push') && texts.includes('--force')
  }},
  { input: 'git reset --hard HEAD~3', check: r => {
    const git = r.commands.find(c => c.name?.text === 'git')
    const texts = git.suffix.map(s => s.text)
    return texts.includes('reset') && texts.includes('--hard')
  }},
  { input: 'rm -rf /', check: r => {
    const rm = r.commands.find(c => c.name?.text === 'rm')
    return rm.suffix.some(s => /^-[a-zA-Z]*r/.test(s.text)) && rm.suffix.some(s => /^-[a-zA-Z]*f/.test(s.text))
  }},
  { input: 'cat /etc/passwd', check: r => r.commands.some(c => c.suffix.some(s => /etc\/passwd/.test(s.text))) },
  { input: 'sed -i s/a/b/ file', check: r => r.commands.some(c => c.name?.text === 'sed') },
  { input: "awk '{print $1}' file", check: r => r.commands.some(c => c.name?.text === 'awk') },
  { input: 'grep pattern file', check: r => r.commands.some(c => c.name?.text === 'grep') },
  { input: 'rsync -av --delete src/ dest/', check: r => {
    const rsync = r.commands.find(c => c.name?.text === 'rsync')
    return rsync.suffix.some(s => s.text === '--delete')
  }},
]

const EDGE = [
  { input: '', check: r => r.commands.length === 0 },
  { input: null, check: r => r.commands.length === 0 },
  { input: 'if then else', check: r => r.type === 'simple' || r.type === 'error' },
]

const CONTEXT = [
  { input: 'echo hi', check: r => {
    const ctx = r.commands[0].context
    return ctx.parent === 'Script' && ctx.branch === 'top' && ctx.depth === 0 && ctx.pipePosition === null
  }},
  { input: 'if true; then rm -rf /; fi', check: r => {
    const rm = r.commands.find(c => c.name?.text === 'rm')
    return rm.context.parent === 'If' && rm.context.branch === 'body' && rm.context.depth === 1
  }},
  { input: 'if true; then echo yes; fi', check: r => {
    const tru = r.commands.find(c => c.name?.text === 'true')
    return tru.context.parent === 'If' && tru.context.branch === 'test'
  }},
  { input: 'if true; then echo yes; else echo no; fi', check: r => {
    const no = r.commands.find(c => c.name?.text === 'echo' && c.suffix[0]?.text === 'no')
    return no.context.parent === 'If' && no.context.branch === 'alternate'
  }},
  { input: 'cat file | grep err | wc -l', check: r => {
    return r.commands[0].context.pipePosition === 0
      && r.commands[1].context.pipePosition === 1
      && r.commands[2].context.pipePosition === 2
      && r.commands[0].context.parent === 'Pipeline'
  }},
  { input: 'for i in a b; do echo $i; done', check: r => {
    return r.commands[0].context.parent === 'For' && r.commands[0].context.branch === 'body'
  }},
  { input: 'while true; do sleep 1; done', check: r => {
    const sleep = r.commands.find(c => c.name?.text === 'sleep')
    return sleep.context.parent === 'While' && sleep.context.branch === 'body'
  }},
  { input: 'if true; then for i in a; do rm x; done; fi', check: r => {
    const rm = r.commands.find(c => c.name?.text === 'rm')
    return rm.context.depth === 2
  }},
  { input: 'case x in a) echo hi;; esac', check: r => {
    return r.commands[0].context.parent === 'Case' && r.commands[0].context.branch === 'body'
  }},
  { input: 'f() { echo hi; }', check: r => {
    const echo = r.commands.find(c => c.name?.text === 'echo')
    return echo.context.parent === 'Group' && echo.context.branch === 'body'
  }},
]

const PARTIAL = [
  { input: 'valid_cmd; broken |', opts: { partial: true }, check: r => {
    return r.partial === true && r.commands.length >= 1 && r.commands[0].name.text === 'valid_cmd'
  }},
  { input: 'echo ok; ls', opts: { partial: true }, check: r => {
    return !r.partial && r.commands.length === 2
  }},
]

// ─── Test mode ──────────────────────────────────────────────────────────────
import { describe, it } from 'node:test'
import assert from 'node:assert/strict'

function runFixtures(name, fixtures) {
  describe(name, () => {
    for (const f of fixtures) {
      it(String(f.input)?.replace(/\n/g, '\\n') ?? 'null', () => {
        const r = parse(f.input, f.opts)
        assert.ok(f.check(r), `check failed for: ${f.input}`)
      })
    }
  })
}

runFixtures('Command shape', SHAPE)
runFixtures('Hook matching patterns', HOOK_MATCHING)
runFixtures('Edge cases', EDGE)
runFixtures('Structural context (F1)', CONTEXT)
runFixtures('Partial parse (F4)', PARTIAL)
