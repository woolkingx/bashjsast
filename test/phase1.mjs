import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { parse } from '../src/parser.mjs'
import { Lexer, T } from '../src/lexer.mjs'

// ─── Helper ──────────────────────────────────────────────────────────────────

function ast(source) {
  return parse(source)
}

function cmd0(source) {
  return ast(source).commands[0]
}

// ─── Lexer Tests ─────────────────────────────────────────────────────────────

describe('Lexer', () => {
  it('tokenizes simple command', () => {
    const tokens = new Lexer('echo hello').tokenize()
    assert.equal(tokens[0].type, T.WORD)
    assert.equal(tokens[0].value, 'echo')
    assert.equal(tokens[1].type, T.WORD)
    assert.equal(tokens[1].value, 'hello')
    assert.equal(tokens[2].type, T.EOF)
  })

  it('tokenizes operators', () => {
    const tokens = new Lexer('a && b || c').tokenize()
    assert.equal(tokens[1].type, T.AND_AND)
    assert.equal(tokens[3].type, T.OR_OR)
  })

  it('tokenizes pipe', () => {
    const tokens = new Lexer('a | b').tokenize()
    assert.equal(tokens[1].type, T.PIPE)
  })

  it('tokenizes redirects', () => {
    const tokens = new Lexer('echo hi > file').tokenize()
    assert.equal(tokens[2].type, T.GREAT)
  })

  it('tokenizes fd redirect', () => {
    const tokens = new Lexer('cmd 2>&1').tokenize()
    assert.equal(tokens[1].type, T.NUMBER)
    assert.equal(tokens[1].value, '2')
    assert.equal(tokens[2].type, T.GREATER_AND)
  })

  it('tokenizes assignment', () => {
    const tokens = new Lexer('FOO=bar echo').tokenize()
    assert.equal(tokens[0].type, T.ASSIGNMENT_WORD)
    assert.equal(tokens[0].value, 'FOO=bar')
  })

  it('handles single quotes', () => {
    const tokens = new Lexer("echo 'hello world'").tokenize()
    assert.equal(tokens[1].value, "'hello world'")
  })

  it('handles double quotes', () => {
    const tokens = new Lexer('echo "hello $USER"').tokenize()
    assert.equal(tokens[1].value, '"hello $USER"')
  })

  it('reserved words in command position', () => {
    const tokens = new Lexer('if true; then echo; fi').tokenize()
    assert.equal(tokens[0].type, T.IF)
    assert.equal(tokens[1].type, T.WORD) // true is WORD
    assert.equal(tokens[2].type, T.SEMI)
    assert.equal(tokens[3].type, T.THEN)
    assert.equal(tokens[5].type, T.SEMI)
    assert.equal(tokens[6].type, T.FI)
  })

  it('reserved words NOT in non-command position', () => {
    const tokens = new Lexer('echo if then').tokenize()
    assert.equal(tokens[0].type, T.WORD) // echo
    assert.equal(tokens[1].type, T.WORD) // if (not reserved — argument position)
    assert.equal(tokens[2].type, T.WORD) // then
  })

  it('handles comments', () => {
    const tokens = new Lexer('echo hi # comment').tokenize({ includeComments: true })
    const comment = tokens.find(t => t.type === T.COMMENT)
    assert.ok(comment)
    assert.equal(comment.value, '# comment')
  })

  it('skips line continuation', () => {
    const tokens = new Lexer('echo \\\nhello').tokenize()
    assert.equal(tokens[0].value, 'echo')
    assert.equal(tokens[1].value, 'hello')
  })

  it('handles semicolons and newlines', () => {
    const tokens = new Lexer('a; b\nc').tokenize()
    assert.equal(tokens[1].type, T.SEMI)
    assert.equal(tokens[3].type, T.NEWLINE)
  })
})

// ─── Parser: SimpleCommand ───────────────────────────────────────────────────

describe('SimpleCommand', () => {
  it('parses basic command', () => {
    const c = cmd0('echo hello world')
    assert.equal(c.type, 'SimpleCommand')
    assert.equal(c.name.text, 'echo')
    assert.equal(c.args.length, 2)
    assert.equal(c.args[0].text, 'hello')
    assert.equal(c.args[1].text, 'world')
  })

  it('parses command with no args', () => {
    const c = cmd0('ls')
    assert.equal(c.type, 'SimpleCommand')
    assert.equal(c.name.text, 'ls')
    assert.equal(c.args, undefined)
  })

  it('parses assignment prefix', () => {
    const c = cmd0('FOO=bar echo')
    assert.equal(c.assignments.length, 1)
    assert.equal(c.assignments[0].name, 'FOO')
    assert.equal(c.assignments[0].rhs.text, 'bar')
    assert.equal(c.name.text, 'echo')
  })

  it('parses bare assignment', () => {
    const c = cmd0('X=1')
    assert.equal(c.type, 'SimpleCommand')
    assert.equal(c.assignments.length, 1)
    assert.equal(c.assignments[0].name, 'X')
    assert.equal(c.assignments[0].rhs.text, '1')
  })

  it('parses append assignment', () => {
    const c = cmd0('PATH+=:/usr/local')
    assert.equal(c.assignments[0].name, 'PATH')
    assert.equal(c.assignments[0].append, true)
  })

  it('parses output redirect', () => {
    const c = cmd0('echo hi > /tmp/out')
    assert.equal(c.redirects.length, 1)
    assert.equal(c.redirects[0].op, '>')
    assert.equal(c.redirects[0].fd, 1)
    assert.equal(c.redirects[0].target.text, '/tmp/out')
  })

  it('parses input redirect', () => {
    const c = cmd0('cat < file.txt')
    assert.equal(c.redirects[0].op, '<')
    assert.equal(c.redirects[0].fd, 0)
  })

  it('parses fd redirect', () => {
    const c = cmd0('cmd 2>&1')
    assert.equal(c.redirects[0].op, '>&')
    assert.equal(c.redirects[0].fd, 2)
    assert.equal(c.redirects[0].target.text, '1')
  })

  it('parses append redirect', () => {
    const c = cmd0('echo hi >> log')
    assert.equal(c.redirects[0].op, '>>')
  })
})

// ─── Parser: Pipeline ────────────────────────────────────────────────────────

describe('Pipeline', () => {
  it('parses simple pipe', () => {
    const c = cmd0('echo hi | grep h')
    assert.equal(c.type, 'Pipeline')
    assert.equal(c.commands.length, 2)
    assert.equal(c.commands[0].name.text, 'echo')
    assert.equal(c.commands[1].name.text, 'grep')
  })

  it('parses multi-stage pipe', () => {
    const c = cmd0('a | b | c')
    assert.equal(c.commands.length, 3)
  })

  it('parses negated pipeline', () => {
    const c = cmd0('! cmd | other')
    assert.equal(c.type, 'Pipeline')
    assert.equal(c.negated, true)
  })
})

// ─── Parser: List (&&, ||) ───────────────────────────────────────────────────

describe('List', () => {
  it('parses AND list', () => {
    const c = cmd0('a && b')
    assert.equal(c.type, 'List')
    assert.equal(c.op, '&&')
    assert.equal(c.left.name.text, 'a')
    assert.equal(c.right.name.text, 'b')
  })

  it('parses OR list', () => {
    const c = cmd0('a || b')
    assert.equal(c.type, 'List')
    assert.equal(c.op, '||')
  })

  it('parses chained list (left associative)', () => {
    const c = cmd0('a && b || c')
    assert.equal(c.type, 'List')
    assert.equal(c.op, '||')
    assert.equal(c.left.type, 'List')
    assert.equal(c.left.op, '&&')
  })
})

// ─── Parser: Multiple commands ───────────────────────────────────────────────

describe('Multiple commands', () => {
  it('parses semicolon-separated commands', () => {
    const a = ast('echo a; echo b; echo c')
    assert.equal(a.commands.length, 3)
    assert.equal(a.commands[0].name.text, 'echo')
    assert.equal(a.commands[2].name.text, 'echo')
  })

  it('parses newline-separated commands', () => {
    const a = ast('echo a\necho b')
    assert.equal(a.commands.length, 2)
  })
})

// ─── Parser: Compound commands ───────────────────────────────────────────────

describe('Compound commands', () => {
  it('parses if/then/fi', () => {
    const c = cmd0('if true; then echo yes; fi')
    assert.equal(c.type, 'If')
    assert.equal(c.test.name.text, 'true')
    assert.equal(c.body.name.text, 'echo')
  })

  it('parses if/then/else/fi', () => {
    const c = cmd0('if true; then echo yes; else echo no; fi')
    assert.equal(c.type, 'If')
    assert.ok(c.alternate)
    assert.equal(c.alternate.name.text, 'echo')
  })

  it('parses if/elif/else/fi', () => {
    const c = cmd0('if a; then b; elif c; then d; else e; fi')
    assert.equal(c.type, 'If')
    assert.equal(c.alternate.type, 'If') // elif = nested If
    assert.ok(c.alternate.alternate)
  })

  it('parses while loop', () => {
    const c = cmd0('while true; do echo loop; done')
    assert.equal(c.type, 'While')
    assert.equal(c.test.name.text, 'true')
    assert.equal(c.body.name.text, 'echo')
  })

  it('parses until loop', () => {
    const c = cmd0('until false; do echo loop; done')
    assert.equal(c.type, 'Until')
  })

  it('parses for loop with word list', () => {
    const c = cmd0('for i in a b c; do echo $i; done')
    assert.equal(c.type, 'For')
    assert.equal(c.name.text, 'i')
    assert.equal(c.items.length, 3)
    assert.equal(c.items[0].text, 'a')
  })

  it('parses for loop without word list', () => {
    const c = cmd0('for i; do echo $i; done')
    assert.equal(c.type, 'For')
    assert.equal(c.items, undefined) // implicit $@
  })

  it('parses group { ... }', () => {
    const c = cmd0('{ echo hi; }')
    assert.equal(c.type, 'Group')
    assert.equal(c.body.name.text, 'echo')
  })

  it('parses subshell ( ... )', () => {
    const c = cmd0('(echo hi)')
    assert.equal(c.type, 'Subshell')
    assert.equal(c.body.name.text, 'echo')
  })

  it('parses case statement', () => {
    const c = cmd0('case $x in\n  a) echo a;;\n  b) echo b;;\nesac')
    assert.equal(c.type, 'Case')
    assert.equal(c.word.text, '$x')
    assert.equal(c.clauses.length, 2)
    assert.equal(c.clauses[0].patterns[0].text, 'a')
    assert.equal(c.clauses[1].patterns[0].text, 'b')
  })

  it('parses function with keyword', () => {
    const c = cmd0('function greet { echo hello; }')
    assert.equal(c.type, 'Function')
    assert.equal(c.name.text, 'greet')
    assert.equal(c.hasKeyword, true)
  })

  it('parses function without keyword', () => {
    const c = cmd0('greet() { echo hello; }')
    assert.equal(c.type, 'Function')
    assert.equal(c.name.text, 'greet')
  })
})

// ─── Plain dict output ───────────────────────────────────────────────────────

describe('Plain dict output', () => {
  it('Script is a plain object', () => {
    const s = parse('echo hi')
    assert.equal(s.type, 'Script')
    assert.equal(typeof s, 'object')
  })

  it('JSON.stringify produces valid JSON', () => {
    const json = JSON.stringify(parse('echo hello | grep h'))
    const obj = JSON.parse(json)
    assert.equal(obj.type, 'Script')
    assert.equal(obj.commands[0].type, 'Pipeline')
  })

  it('structure matches expected shape', () => {
    const d = parse('X=1 echo hello > /tmp/out')
    const cmd = d.commands[0]
    assert.equal(cmd.type, 'SimpleCommand')
    assert.equal(cmd.assignments[0].name, 'X')
    assert.equal(cmd.name.text, 'echo')
    assert.equal(cmd.args[0].text, 'hello')
    assert.equal(cmd.redirects[0].op, '>')
  })
})
