import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { query } from '../src/query.mjs'

describe('BashQuery', () => {
  describe('commands()', () => {
    it('single command', () => {
      assert.deepEqual(query('echo hello').commands(), ['echo'])
    })
    it('multiple commands', () => {
      assert.deepEqual(query('echo a; ls -la').commands(), ['echo', 'ls'])
    })
    it('pipeline', () => {
      assert.deepEqual(query('cat file | grep err | wc -l').commands(), ['cat', 'grep', 'wc'])
    })
    it('compound', () => {
      assert.deepEqual(query('if true; then echo yes; fi').commands(), ['true', 'echo'])
    })
  })

  describe('flags()', () => {
    it('short flags', () => {
      const q = query('ls -la')
      assert.ok(q.hasFlag('-la'))
    })
    it('long flags', () => {
      const q = query('git push --force')
      assert.ok(q.hasFlag('--force'))
    })
    it('mixed', () => {
      const q = query('rm -rf /tmp')
      assert.ok(q.hasFlag('-rf'))
      assert.deepEqual(q.args(), ['/tmp'])
    })
  })

  describe('command(name)', () => {
    it('returns command detail', () => {
      const infos = query('rm -rf /tmp/build').command('rm')
      assert.equal(infos.length, 1)
      assert.deepEqual(infos[0].flags, ['-rf'])
      assert.deepEqual(infos[0].args, ['/tmp/build'])
    })
    it('with assignments', () => {
      const infos = query('FOO=bar echo hi').command('echo')
      assert.equal(infos[0].assignments[0].name, 'FOO')
      assert.equal(infos[0].assignments[0].value, 'bar')
    })
  })

  describe('pipes()', () => {
    it('single pipe', () => {
      assert.deepEqual(query('cat f | grep x').pipeNames(), [['cat', 'grep']])
    })
    it('multi-stage', () => {
      assert.deepEqual(query('a | b | c').pipeNames(), [['a', 'b', 'c']])
    })
    it('no pipe', () => {
      assert.deepEqual(query('echo hi').pipeNames(), [])
    })
  })

  describe('writes() / reads()', () => {
    it('redirect >', () => {
      assert.deepEqual(query('echo hi > out.txt').writes(), ['out.txt'])
    })
    it('redirect >>', () => {
      assert.deepEqual(query('echo hi >> log').writes(), ['log'])
    })
    it('redirect <', () => {
      assert.deepEqual(query('cat < input.txt').reads(), ['input.txt'])
    })
  })

  describe('assignments()', () => {
    it('simple', () => {
      const a = query('X=1').assignments()
      assert.equal(a[0].name, 'X')
      assert.equal(a[0].value, '1')
    })
    it('append', () => {
      const a = query('PATH+=/usr/local/bin').assignments()
      assert.equal(a[0].append, true)
    })
  })

  describe('functions()', () => {
    it('function def', () => {
      assert.deepEqual(query('f() { echo hi; }').functions(), ['f'])
    })
  })

})
