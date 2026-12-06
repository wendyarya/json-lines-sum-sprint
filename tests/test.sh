#!/usr/bin/env bash
# Test runner for the JSON Lines Sum program.
# Usage: bash tests/test.sh   (run from the project root)
# Exit code 0 only if every case passes. Generated 10 MiB files are
# left in tests/ for inspection (10mib.jsonl + 10mib.expected).
#
# File contract (kit RULES.txt): the program reads /input/<id>.in and
# writes /output/<id>.out. Tests exercise exactly that, via the
# MAKEFUN_INPUT_DIR / MAKEFUN_OUTPUT_DIR overrides.
set -u
cd "$(dirname "$0")/.." || exit 1

PASS=0
FAIL=0
TMPD="$(mktemp -d /tmp/jsonl-sum-test.XXXXXX)"
trap 'rm -rf "$TMPD"' EXIT

check() {
  # check <name> <input-file> <expected-output>
  # Exact byte comparison (including the trailing newline) via files.
  local name="$1" input="$2" expected="$3"
  local id="case"
  local in_dir="$TMPD/$name-in" out_dir="$TMPD/$name-out"
  mkdir -p "$in_dir" "$out_dir"
  cp "$input" "$in_dir/$id.in"
  printf '%s\n' "$expected" > "$TMPD/expected.txt"
  if ! MAKEFUN_INPUT_DIR="$in_dir" MAKEFUN_OUTPUT_DIR="$out_dir" node main.ts; then
    echo "FAIL  $name  (program exited non-zero)"
    FAIL=$((FAIL + 1))
    return
  fi
  local actual
  actual="$(cat "$out_dir/$id.out" 2>/dev/null || echo '<no output>')"
  if cmp -s "$out_dir/$id.out" "$TMPD/expected.txt"; then
    echo "PASS  $name  (expected '$expected', got '$actual')"
    PASS=$((PASS + 1))
  else
    echo "FAIL  $name  (expected '$expected', got '$actual')"
    FAIL=$((FAIL + 1))
  fi
}

check "empty input"                    tests/empty.jsonl                "0 0"
check "mixed lines (spec example)"     tests/mixed.jsonl                "3 2"
check "negative amounts"               tests/negative.jsonl             "-25 3"
check "very large amounts (>2^53)"     tests/large.jsonl                "18014398509481985 3"
check "no trailing newline"            tests/no-trailing-newline.jsonl  "3 2"
check "trailing newline"               tests/trailing-newline.jsonl     "3 2"
check "CRLF line endings"              tests/crlf.jsonl                 "3 2"
check "different key order"            tests/keyorder.jsonl             "16 4"
check "whitespace / blank lines"       tests/whitespace.jsonl           "9 3"
check "escaped strings / escaped key"  tests/escaped.jsonl              "107 3"

# 10 MiB generated case, with timing.
echo "--- 10 MiB generated case ---"
node tests/gen-big.mjs 10485760 tests/10mib.jsonl tests/10mib.expected
EXPECTED="$(cat tests/10mib.expected)"
mkdir -p "$TMPD/big-in" "$TMPD/big-out"
cp tests/10mib.jsonl "$TMPD/big-in/case.in"
START=$(date +%s%N)
MAKEFUN_INPUT_DIR="$TMPD/big-in" MAKEFUN_OUTPUT_DIR="$TMPD/big-out" node main.ts
END=$(date +%s%N)
MS=$(( (END - START) / 1000000 ))
ACTUAL="$(cat "$TMPD/big-out/case.out")"
SIZE=$(wc -c < tests/10mib.jsonl)
echo "10 MiB input: ${SIZE} bytes, program wall time: ${MS} ms"
if cmp -s "$TMPD/big-out/case.out" tests/10mib.expected; then
  echo "PASS  10 MiB generated  (expected '$EXPECTED', got '$ACTUAL', ${MS} ms)"
  PASS=$((PASS + 1))
else
  echo "FAIL  10 MiB generated  (expected '$EXPECTED', got '$ACTUAL')"
  FAIL=$((FAIL + 1))
fi

echo "---"
echo "passed: $PASS, failed: $FAIL"
[ "$FAIL" -eq 0 ]
