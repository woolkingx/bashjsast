import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { parse } from '../src/compat.mjs'

describe('compat: unbash-compatible output', () => {
  describe('Command shape', () => {
    it('simple command', () => {
      const r = parse('echo hello world')
      assert.equal(r.commands.length, 1)
      const c = r.commands[0]
      assert.equal(c.type, 'Command')
      assert.equal(c.name.text, 'echo')
      assert.deepEqual(c.suffix, [{ text: 'hello' }, { text: 'world' }])
      assert.deepEqual(c.prefix, [])
      assert.deepEqual(c.redirects, [])
    })

    it('with assignment prefix', () => {
      const c = parse('FOO=bar echo hi').commands[0]
      assert.deepEqual(c.prefix, [{ text: 'FOO=bar' }])
      assert.equal(c.name.text, 'echo')
    })

    it('with redirects', () => {
      const c = parse('echo hi > out.txt').commands[0]
      assert.equal(c.redirects.length, 1)
      assert.equal(c.redirects[0].operator, '>')
      assert.equal(c.redirects[0].content, 'out.txt')
    })

    it('pipeline', () => {
      const r = parse('cat file | grep err')
      assert.equal(r.commands.length, 2)
      assert.equal(r.commands[0].name.text, 'cat')
      assert.equal(r.commands[1].name.text, 'grep')
    })

    it('compound: if', () => {
      const r = parse('if true; then echo yes; fi')
      const names = r.commands.map(c => c.name.text)
      assert.ok(names.includes('true'))
      assert.ok(names.includes('echo'))
    })

    it('list: a && b', () => {
      const r = parse('a && b')
      assert.equal(r.commands.length, 2)
    })
  })

  describe('match_bash schema compatibility', () => {
    // Simulate what hooks engine does: check if command matches schema shape

    it('deny-rm: name.text === "rm"', () => {
      const cmds = parse('rm file.txt').commands
      assert.ok(cmds.some(c => c.name?.text === 'rm'))
    })

    it('deny-sudo: name.text === "sudo"', () => {
      const cmds = parse('sudo apt install vim').commands
      assert.ok(cmds.some(c => c.name?.text === 'sudo'))
    })

    it('deny-cat-head-tail: name.text in [cat, head, tail]', () => {
      for (const cmd of ['cat file', 'head -5 file', 'tail -f log']) {
        const cmds = parse(cmd).commands
        assert.ok(cmds.some(c => ['cat', 'head', 'tail'].includes(c.name?.text)))
      }
    })

    it('deny-echo-write: echo with > redirect', () => {
      const cmds = parse('echo secret > /etc/passwd').commands
      const echo = cmds.find(c => c.name?.text === 'echo')
      assert.ok(echo)
      assert.ok(echo.redirects.some(r => r.operator === '>'))
    })

    it('deny-force-push: git push --force main', () => {
      const cmds = parse('git push --force main').commands
      const git = cmds.find(c => c.name?.text === 'git')
      assert.ok(git)
      const texts = git.suffix.map(s => s.text)
      assert.ok(texts.includes('push'))
      assert.ok(texts.includes('--force'))
      assert.ok(texts.includes('main'))
    })

    it('deny-git-reset-hard: git reset --hard', () => {
      const cmds = parse('git reset --hard HEAD~3').commands
      const git = cmds.find(c => c.name?.text === 'git')
      const texts = git.suffix.map(s => s.text)
      assert.ok(texts.includes('reset'))
      assert.ok(texts.includes('--hard'))
    })

    it('block-dangerous-commands: rm -rf', () => {
      const cmds = parse('rm -rf /').commands
      const rm = cmds.find(c => c.name?.text === 'rm')
      assert.ok(rm.suffix.some(s => /^-[a-zA-Z]*r/.test(s.text)))
      assert.ok(rm.suffix.some(s => /^-[a-zA-Z]*f/.test(s.text)))
    })

    it('block-dangerous-paths: etc/passwd in suffix', () => {
      const cmds = parse('cat /etc/passwd').commands
      assert.ok(cmds.some(c => c.suffix.some(s => /etc\/passwd/.test(s.text))))
    })

    it('deny-sed-awk: name.text in [sed, awk]', () => {
      assert.ok(parse('sed -i s/a/b/ file').commands.some(c => c.name?.text === 'sed'))
      assert.ok(parse("awk '{print $1}' file").commands.some(c => c.name?.text === 'awk'))
    })

    it('grep-use-rg: name.text in [grep, rg, egrep, fgrep]', () => {
      assert.ok(parse('grep pattern file').commands.some(c => c.name?.text === 'grep'))
    })

    it('rsync-delete: rsync --delete', () => {
      const cmds = parse('rsync -av --delete src/ dest/').commands
      const rsync = cmds.find(c => c.name?.text === 'rsync')
      assert.ok(rsync.suffix.some(s => s.text === '--delete'))
    })

    it('empty input', () => {
      assert.deepEqual(parse('').commands, [])
      assert.deepEqual(parse(null).commands, [])
    })

    it('error input', () => {
      // Malformed bash should not throw
      const r = parse('if then else')
      assert.ok(r.type === 'simple' || r.type === 'error')
    })
  })
})
