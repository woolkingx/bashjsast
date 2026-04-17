/**
 * Compatibility test: run bashlex test_parser.py inputs through bashjsast
 * Reports pass/fail/error for each input
 */
import { parse } from '../src/parser.mjs'

// Extracted from bashlex tests/test_parser.py
// Some are intentionally invalid (marked)
const cases = [
  // test_command
  { input: 'a b c', valid: true },
  { input: 'a b "c"', valid: true },
  { input: '2>/dev/null a b "c"', valid: true },
  { input: 'a b>&1 2>&1', valid: true },
  // test_multiline
  { input: 'a\nb', valid: true },
  // test_pipeline
  { input: 'a | b', valid: true },
  { input: '! a | b', valid: true },
  // test_list
  { input: 'a;', valid: true },
  { input: 'a && b', valid: true },
  { input: 'a; b; c& d', valid: true },
  { input: 'a | b && c', valid: true },
  // test_nestedsubs
  { input: '$($<$(a) b)', valid: true },
  // test_paramexpand
  { input: 'a $1 $foo_bar "$@ $#" ~foo " ~bar" ${a} "${}"', valid: true },
  // test_processsub
  { input: 'a <(b $(c))', valid: true },
  { input: 'a `b` "`c`" \'`c`\'', valid: true },
  // test_error (intentionally invalid)
  { input: 'a))', valid: false },
  // test_redirection_input
  { input: 'a <f', valid: true },
  { input: 'a <1', valid: true },
  { input: 'a 1<f', valid: true },
  { input: 'a 1 <f', valid: true },
  { input: 'a b<f', valid: true },
  { input: 'a 0<&3', valid: true },
  // test_compound
  { input: '(a) && (b)', valid: true },
  { input: '(a) | (b)', valid: true },
  { input: '(a) | (b) > /dev/null', valid: true },
  { input: '(a && (b; c&)) || d', valid: true },
  // test_compound_redirection
  { input: '(a) > /dev/null', valid: true },
  // test_compound_pipe
  { input: '(a) | b', valid: true },
  // test_group
  { input: 'echo {}', valid: true },
  { input: "'{' foo", valid: true },
  { input: '{ a; }', valid: true },
  { input: '{ a; b; }', valid: true },
  { input: '(a) && { b; }', valid: true },
  { input: 'a; ! { b; }', valid: true },
  // test_invalid_control
  { input: 'a &| b', valid: false },
  // test_invalid_redirect
  { input: 'a 2>', valid: false },
  // test_if
  { input: 'if foo; then bar; fi >/dev/null', valid: true },
  { input: 'if foo; then bar; fi', valid: true },
  { input: 'if foo; bar; then baz; fi', valid: true },
  { input: 'if foo; then bar; else baz; fi', valid: true },
  { input: 'if foo; then bar; elif baz; then barbaz; fi', valid: true },
  { input: 'if foo; then bar; elif baz; then barbaz; else foobar; fi', valid: true },
  // test_malformed_if (intentionally invalid)
  { input: 'if foo; bar; fi', valid: false },
  { input: 'if foo; then bar;', valid: false },
  { input: 'if foo; then bar; elif baz; fi', valid: false },
  // test_word_expansion
  { input: "'a' ' b' \"'c'\"", valid: true },
  { input: '"a\'b"', valid: true },
  { input: 'a"b"\'c\'d', valid: true },
  { input: "'$(a)' \"$(b)\"", valid: true },
  // test_escape_not_part_of_word
  { input: 'a \\;', valid: true },
  // test_heredoc_spec
  { input: 'a <<EOF | b', valid: true },
  { input: 'a <<<EOF | b', valid: true },
  { input: 'a <<-b', valid: true },
  // test_heredoc_with_actual_doc
  { input: 'a <<EOF\nfoo\nbar\nEOF', valid: true },
  // test_herestring
  { input: 'a <<<"b\\nc"', valid: true },
  { input: 'a <<<$(b)', valid: true },
  // test_for
  { input: 'for a in $(b)"c"; do d; done', valid: true },
  { input: 'for a; do b; done', valid: true },
  { input: 'for a in b c d; do b; done', valid: true },
  // test_assignments
  { input: 'a=b c e=d', valid: true },
  { input: "a=b c=\"d\"e'f'g h", valid: true },
  { input: 'a=$(b) c', valid: true },
  { input: 'a="$(b) $c" d', valid: true },
  // test_while
  { input: 'while a; do b; done', valid: true },
  // test_expansion_limit
  { input: 'a $(b $(c $(d $(e))))', valid: true },
  { input: 'a $(b $(c))', valid: true },
  // test_function
  { input: 'a() { b; }', valid: true },
  { input: 'function a() { b; }', valid: true },
  { input: 'function a { b; }', valid: true },
  // test_function_invalid
  { input: 'a { b; }', valid: false },
  // test_command_substitution
  { input: '$(a;b)', valid: true },
  // test_backslash_newline
  { input: 'for hook in \\\n/etc/* \\\n/lib/* \\\n/asdf/*\ndo\necho hook\ndone', valid: true },
  // test_ending_newlines
  { input: 'echo hello world\n\n\n', valid: true },
  // test_case
  { input: 'case ${1} in esac', valid: true },
  { input: 'case ${1} in (pattern) echo pattern; esac', valid: true },
  { input: 'case ${1} in\npattern1) echo pattern1;;\npattern2|pattern3)\necho pattern 2; echo pattern 3\n;;\n*);;\nesac', valid: true },
  { input: 'case ${1} in\npattern1) echo pattern1;;\n*) echo pattern2\nesac', valid: true },
  // test_unimplemented (bashlex doesn't support, we do!)
  { input: 'coproc echo', valid: true },
  // test_command_arithmetic (bashlex throws NotImplementedError, we handle it)
  { input: 'a "$((2 + 2))"', valid: true },
]

let pass = 0, fail = 0, expectedFail = 0, unexpectedPass = 0
const failures = []

for (const { input, valid } of cases) {
  try {
    const ast = parse(input)
    if (valid) {
      pass++
    } else {
      unexpectedPass++
      // Not necessarily bad — we may be more lenient
    }
  } catch (e) {
    if (!valid) {
      expectedFail++
    } else {
      fail++
      failures.push({ input, error: e.message })
    }
  }
}

console.log(`\n=== bashjsast vs bashlex compatibility ===`)
console.log(`Total cases: ${cases.length}`)
console.log(`Pass (valid parsed):     ${pass}`)
console.log(`Expected errors:         ${expectedFail}`)
console.log(`Unexpected pass (lenient): ${unexpectedPass}`)
console.log(`FAIL (should parse):     ${fail}`)
console.log(`\nCompatibility: ${((pass / cases.filter(c => c.valid).length) * 100).toFixed(1)}%`)

if (failures.length) {
  console.log(`\n--- Failures ---`)
  for (const f of failures) {
    console.log(`  Input: ${JSON.stringify(f.input)}`)
    console.log(`  Error: ${f.error}\n`)
  }
}

if (unexpectedPass) {
  console.log(`\n--- Unexpected passes (we handle, bashlex doesn't) ---`)
  for (const { input, valid } of cases) {
    if (!valid) {
      try { parse(input); console.log(`  ${JSON.stringify(input)}`) } catch {}
    }
  }
}
