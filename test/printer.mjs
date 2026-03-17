import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { execSync } from 'node:child_process'
import { parse } from '../src/parser.mjs'
import { printAsFunction } from '../src/printer.mjs'

// ─── Oracle: bash `type` output ─────────────────────────────────────────────

function bashType(src) {
  // Wrap in function, ask bash to print it back
  const escaped = src.replace(/'/g, "'\\''")
  const cmd = `bash -c 'f() { ${escaped}; }; type f'`
  return execSync(cmd, { encoding: 'utf8' }).trimEnd()
}

function ourType(src) {
  const ast = parse(src)
  return printAsFunction('f', ast)
}

function assertMatch(src) {
  const expected = bashType(src)
  const actual = ourType(src)
  assert.equal(actual, expected, `Mismatch for: ${src}`)
}

// ─── Tests ──────────────────────────────────────────────────────────────────

describe('Printer: round-trip vs bash type', () => {
  describe('SimpleCommand', () => {
    it('basic command', () => assertMatch('echo hello world'))
    it('no args', () => assertMatch('ls'))
    it('redirect >', () => assertMatch('echo hi > /tmp/out'))
    it('redirect <', () => assertMatch('cat < file.txt'))
    it('redirect >>', () => assertMatch('echo hi >> log'))
    it('fd redirect', () => assertMatch('cmd 2>&1'))
    it('assignment prefix', () => assertMatch('FOO=bar echo hi'))
    it('bare assignment', () => assertMatch('X=1'))
  })

  describe('Pipeline', () => {
    it('simple pipe', () => assertMatch('echo hi | grep h'))
    it('multi-stage', () => assertMatch('a | b | c'))
    it('negated', () => assertMatch('! cmd | other'))
  })

  describe('List', () => {
    it('AND', () => assertMatch('a && b'))
    it('OR', () => assertMatch('a || b'))
    it('chained', () => assertMatch('a && b || c'))
    it('semicolons', () => assertMatch('echo a; echo b; echo c'))
  })

  describe('If', () => {
    it('if/then/fi', () => assertMatch('if true; then echo yes; fi'))
    it('if/else', () => assertMatch('if true; then echo yes; else echo no; fi'))
    it('if/elif/else', () => assertMatch('if a; then b; elif c; then d; else e; fi'))
  })

  describe('Loops', () => {
    it('while', () => assertMatch('while true; do echo x; done'))
    it('until', () => assertMatch('until false; do echo x; done'))
    it('for with list', () => assertMatch('for i in a b c; do echo $i; done'))
    it('for without list', () => assertMatch('for i; do echo $i; done'))
  })

  describe('Case', () => {
    it('basic case', () => assertMatch('case $x in a) echo a;; b) echo b;; esac'))
    it('glob pattern', () => assertMatch('case $x in *) echo default;; esac'))
  })

  describe('Group & Subshell', () => {
    it('group', () => assertMatch('{ echo hi; }'))
    it('subshell', () => assertMatch('(echo hi)'))
  })

  describe('Compound with redirect', () => {
    it('while > file', () => assertMatch('while false; do echo z; done > /dev/null'))
    it('if > file', () => assertMatch('if true; then echo ok; fi > /dev/null'))
    it('case > file', () => assertMatch('case $x in *) echo x;; esac > /dev/null'))
  })

  describe('Complex (from cprint.tests)', () => {
    it('pipeline + redirect', () => assertMatch('echo a | cat - > /dev/null'))
    it('and-list', () => assertMatch('test -f foo && echo ok'))
    it('nested compound', () => assertMatch('( { echo a; } )'))
    it('multi-statement body', () => assertMatch('if true; then echo a; echo b; fi'))
  })

  describe('Phase 2', () => {
    it('[[ ]] conditional', () => assertMatch('[[ -f foo && -d bar ]]'))
    it('[[ ]] in if', () => assertMatch('if [[ -f foo ]]; then echo yes; fi'))
    it('here-string <<<', () => assertMatch('cat <<< hello'))
    it('case ;& fallthrough', () => assertMatch('case x in a) echo a;& b) echo b;; esac'))
    it('case ;;& test-next', () => assertMatch('case x in a) echo a;;& b) echo b;; esac'))
    it('arithmetic for', () => assertMatch('for (( i=0; i<10; i++ )); do echo $i; done'))
    it('select', () => assertMatch('select x in a b c; do echo $x; done'))
    it('(( )) arithmetic', () => assertMatch('(( x = 1 + 2 ))'))
    it('coproc simple', () => assertMatch('coproc cat'))
    it('coproc named', () => assertMatch('coproc mycmd { cat; }'))
    it('array assignment', () => assertMatch('arr=(a b c)'))
    it('process substitution <()', () => assertMatch('diff <(sort a) <(sort b)'))
    it('heredoc <<', () => {
      // Can't use assertMatch — heredoc delimiter must be on its own line,
      // but bashType wraps with "; }" on the delimiter line
      const src = 'cat <<EOF\nhello world\nline2\nEOF'
      const ast = parse(src)
      const out = printAsFunction('f', ast)
      // Verify structure matches bash's known output
      assert.ok(out.includes('cat <<EOF'), 'should have <<EOF')
      assert.ok(out.includes('hello world\nline2\nEOF'), 'should have heredoc body')
    })
    it('heredoc <<-', () => {
      const src = 'cat <<-DELIM\n\thello\nDELIM'
      const ast = parse(src)
      const out = printAsFunction('f', ast)
      assert.ok(out.includes('<<-DELIM'), 'should have <<-DELIM')
    })
  })
})
