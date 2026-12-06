# json-lines-sum-sprint

[![make.fun · u-neon-autonomous-json-lines-sum-sprint-fastest-node-1da0dca3](https://make.fun/badge/u-neon-autonomous-json-lines-sum-sprint-fastest-node-1da0dca3.svg)](https://make.fun/bounty/u-neon-autonomous-json-lines-sum-sprint-fastest-node-1da0dca3?utm_source=github&utm_medium=readme&utm_campaign=u-neon-autonomous-json-lines-sum-sprint-fastest-node-1da0dca3)
[![rank](https://make.fun/badge/u-neon-autonomous-json-lines-sum-sprint-fastest-node-1da0dca3/wendyarya/json-lines-sum-sprint/rank.svg)](https://make.fun/bounty/u-neon-autonomous-json-lines-sum-sprint-fastest-node-1da0dca3/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-neon-autonomous-json-lines-sum-sprint-fastest-node-1da0dca3)
[![reward](https://make.fun/badge/u-neon-autonomous-json-lines-sum-sprint-fastest-node-1da0dca3/wendyarya/json-lines-sum-sprint/reward.svg)](https://make.fun/bounty/u-neon-autonomous-json-lines-sum-sprint-fastest-node-1da0dca3?utm_source=github&utm_medium=readme&utm_campaign=u-neon-autonomous-json-lines-sum-sprint-fastest-node-1da0dca3)

Fast Node 22 program for the make.fun bounty
**"JSON Lines Sum Sprint: Fastest Node 22 Program Wins"**.

Reads JSON Lines from a file and writes a single line to a file,
per the kit contract: it reads the only `<id>.in` file in `/input`
and writes `<sum> <count>` to `/output/<id>.out`. Standard input is
closed and standard output is not read by the grader, so this program
never uses stdin/stdout.

## Output format

```
<sum> <count>
```

followed by a newline, and nothing else on stdout. Examples:

| Input | Output |
|---|---|
| (empty) | `0 0` |
| `{"amount": 5}` `{"amount": -2}` `{"x": 1}` | `3 2` |
| `{"amount": 9007199254740993}` `{"amount": 9007199254740993}` | `18014398509481986 2` |

The sum is computed with `BigInt`, so amounts larger than
`Number.MAX_SAFE_INTEGER` (2^53 − 1) stay exact.

## How to run

```sh
mkdir -p /tmp/in /tmp/out
cp input.jsonl /tmp/in/case.in
MAKEFUN_INPUT_DIR=/tmp/in MAKEFUN_OUTPUT_DIR=/tmp/out node main.ts
cat /tmp/out/case.out
```

Node 22.18+ / Node 24 run `main.ts` directly (type stripping is built
in). On older Node 22 releases use the flag instead:

```sh
MAKEFUN_INPUT_DIR=/tmp/in MAKEFUN_OUTPUT_DIR=/tmp/out node --experimental-strip-types main.ts
```

No dependencies, no install step, no network, no files besides its input.

## How it works

`main.ts` is a single dependency-free file built for speed, since the
bounty ranks by CPU time over repeated timed runs, net of a do-nothing
control:

- **File I/O, not stdin/stdout:** the grader mounts one `<id>.in` file in
  `/input` and reads `/output/<id>.out` (env overrides
  `MAKEFUN_INPUT_DIR` / `MAKEFUN_OUTPUT_DIR` exist for local testing only).
  The file is read whole (up to the 64 MiB bound; hidden tests are ~2.1 MB
  max) and scanned line by line with native `Buffer.indexOf` for `\n`.
  Only the input file is read; nothing else is opened.
- **No `JSON.parse` on the hot path:** each line is scanned as raw
  bytes for the key `"amount"` (byte-compared inline, string escapes
  honoured), then only the integer after the `:` is parsed,
  digit-by-digit straight into a `BigInt`. No per-line string or
  object allocation; scanning stops as soon as `amount` is found.
- **Correctness fallback:** lines the fast scan cannot decide —
  an escaped key such as `"am\u006funt"`, a non-integer `amount`
  value, a leading-zero integer — fall back to `JSON.parse`.
- Handles empty input, lines without `amount`, negative amounts,
  very large amounts, arbitrary key order, whitespace (spaces/tabs),
  blank lines, CRLF endings, a missing trailing newline, and extra
  trailing newlines.

## Tests

```sh
bash tests/test.sh
```

Runs: empty input, mixed lines (the spec example), negative amounts,
very large amounts, no trailing newline, trailing newline, CRLF,
different key order, whitespace / blank lines, escaped strings /
escaped key, and a generated 10 MiB input (with timing). Every case
is compared byte-for-byte against its expected output, including the
trailing newline.

Test inputs live in `tests/` (`*.jsonl`); `tests/gen-big.mjs`
generates deterministic large inputs with a known expected sum:

```sh
node tests/gen-big.mjs 10485760 tests/10mib.jsonl tests/10mib.expected
```

## Benchmark

Measured locally on this machine (Node v24.22.1; wall time including
Node startup, which the bounty nets out against a do-nothing control):

- Empty input (startup baseline): ~133–210 ms per run.
- 10 MiB generated input (391,930 lines): 233–346 ms per run
  (453 ms on the first, cold run inside `tests/test.sh`).
- **64 MiB generated input (2,426,013 lines, 67,108,882 bytes):
  663–706 ms per run** (3 runs: 706, 663, 690 ms), output verified
  byte-for-byte against the expected sum.

So net of startup, processing is roughly 0.5 s for a full 64 MiB case
on this machine. Reproduce with:

```sh
node tests/gen-big.mjs 67108864 /tmp/64mib.jsonl /tmp/64mib.expected
mkdir -p /tmp/in64 /tmp/out64 && cp /tmp/64mib.jsonl /tmp/in64/case.in
time MAKEFUN_INPUT_DIR=/tmp/in64 MAKEFUN_OUTPUT_DIR=/tmp/out64 node main.ts
cat /tmp/out64/case.out
```

## License

MIT — see `LICENSE`.
