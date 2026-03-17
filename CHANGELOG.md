# Changelog

## 0.1.0 — 2025-03-17

Initial release.

### Parser
- Complete bash syntax: SimpleCommand, Pipeline, List, If/elif/else, While, Until, For (word + arithmetic), Case (;;/;&/;;&), Select, Group, Subshell, Function, Arithmetic (( )), Condition [[ ]], Coproc
- Heredoc, here-string, process substitution, array assignment
- All redirect operators: >, >>, <, <<, <<<, >&, <&, >|, &>, &>>, <>
- Context-dependent reserved word recognition
- Plain dict output — no class instances, JSON-serializable

### Printer
- AST → canonical bash text, ported from bash `print_cmd.c`
- Round-trip idempotent: parse → print → parse → print produces identical output

### Query
- Structured extraction: commands, flags, args, pipes, writes, reads, assignments, functions, subcommands
- Single-call `analyze()` returns everything

### Compat
- Drop-in unbash replacement for hook systems
- Outputs `{type: 'Command', name, prefix, suffix, redirects}` shape

### Schema
- 34 JSON Schema Draft-07 files documenting complete AST contract

### Testing
- 129+ tests via node:test
- 100% compatibility with bashlex test suite (72/72 valid cases)
- Oracle tests against `bash -c 'type f'` output
