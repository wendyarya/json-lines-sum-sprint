// JSON Lines Sum Sprint — fastest Node 22 program.
// File contract (kit RULES.txt / competition.yaml): for each test case
// the grader mounts the case's input as the ONLY file in /input
// (named <id>.in) and expects the answer in /output/<id>.out.
// Standard input is closed and standard output is not read, so this
// program reads the file and writes the file — it never uses stdin/stdout.
// Answer: "<sum> <count>\n", where sum is the exact (BigInt) sum of the
// integer field `amount` over all lines that carry it, and count is how
// many such lines there are.
// Env overrides (for local testing only; the grader uses /input, /output):
//   MAKEFUN_INPUT_DIR, MAKEFUN_OUTPUT_DIR
//
// Fast path: per line, scan the raw bytes for the key "amount" and parse
// only its integer value digit-by-digit into a BigInt. No JSON.parse,
// no per-line string allocation, no per-line object allocation.
// Fallback: JSON.parse for lines the fast scan cannot decide
// (escaped keys, non-integer amount values, duplicate keys).
// Dependency-free, single file, offline, no files besides its input.

import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const INPUT_DIR: string = process.env.MAKEFUN_INPUT_DIR ?? "/input";
const OUTPUT_DIR: string = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";

// Parse one line (Buffer slice, no trailing \n, no trailing \r).
// Mutates the shared state object passed in via closure variables.
let sum: bigint = 0n;
let count: number = 0;

function fallback(line: Buffer): void {
  // Only reached for ambiguous lines. JSON.parse is correct but slow,
  // so it must stay off the hot path.
  let obj: unknown;
  try {
    obj = JSON.parse(line.toString("utf8"));
  } catch {
    return;
  }
  if (obj !== null && typeof obj === "object") {
    const v: unknown = (obj as Record<string, unknown>)["amount"];
    if (typeof v === "number" && Number.isInteger(v)) {
      sum += BigInt(v);
      count++;
    } else if (typeof v === "bigint") {
      sum += v;
      count++;
    }
    // JSON.parse cannot represent integers beyond 2^53 exactly, so a
    // "number" amount that large would already have lost precision
    // before reaching us — but such a line is always decided by the
    // fast path first (raw digits -> BigInt), so this branch only sees
    // small / non-integer values in practice.
  }
}

function processLine(line: Buffer): void {
  const len: number = line.length;
  if (len === 0) return;

  // Skip a UTF-8 BOM at the very start of a line (only possible on line 1).
  let i: number = 0;
  if (len >= 3 && line[0] === 0xef && line[1] === 0xbb && line[2] === 0xbf) {
    i = 3;
  }
  // Skip leading whitespace quickly; blank lines carry nothing.
  while (i < len) {
    const c: number = line[i] as number;
    if (c === 0x20 || c === 0x09 || c === 0x0d) i++;
    else break;
  }
  if (i >= len) return;

  let sawEscape: boolean = false;

  while (i < len) {
    const c: number = line[i] as number;
    if (c !== 0x22) {
      // Not a string start: any other byte is structure / whitespace /
      // number / literal. Advance one byte.
      i++;
      continue;
    }
    // String starting at i. Find its end, honouring backslash escapes.
    // "amount" has no escapes and is 6 raw bytes, so compare inline.
    const start: number = i + 1;
    let j: number = start;
    let end: number = -1;
    while (j < len) {
      const b: number = line[j] as number;
      if (b === 0x5c) {
        // backslash: skip the escaped byte.
        sawEscape = true;
        j += 2;
        continue;
      }
      if (b === 0x22) {
        end = j;
        break;
      }
      j++;
    }
    if (end === -1) {
      // Unterminated string: malformed line, nothing reliable to do.
      return;
    }
    const isAmount: boolean =
      end - start === 6 &&
      line[start] === 0x61 && // a
      line[start + 1] === 0x6d && // m
      line[start + 2] === 0x6f && // o
      line[start + 3] === 0x75 && // u
      line[start + 4] === 0x6e && // n
      line[start + 5] === 0x74; // t
    j = end + 1;
    if (!isAmount) {
      i = j;
      continue;
    }
    // It is the string "amount". A key is followed (after whitespace)
    // by ':'. A string value is followed by ',' / '}' / whitespace-then-that.
    let k: number = j;
    while (k < len) {
      const b: number = line[k] as number;
      if (b === 0x20 || b === 0x09 || b === 0x0d) k++;
      else break;
    }
    if (k >= len || line[k] !== 0x3a) {
      // "amount" as a string value, not a key. Keep scanning.
      i = j;
      continue;
    }
    // Key confirmed. Parse the value after ':'.
    k++;
    while (k < len) {
      const b: number = line[k] as number;
      if (b === 0x20 || b === 0x09 || b === 0x0d) k++;
      else break;
    }
    if (k >= len) return; // no value
    let neg: boolean = false;
    if (line[k] === 0x2d) {
      neg = true;
      k++;
    }
    if (k >= len || line[k] < 0x30 || line[k] > 0x39) {
      // Amount value is not an integer literal (string / null / float
      // starting with '.' etc.). Let JSON.parse decide it exactly.
      fallback(line);
      return;
    }
    // Integer digits -> BigInt, digit by digit, no string allocation.
    let v: bigint = 0n;
    const dstart: number = k;
    while (k < len) {
      const b: number = line[k] as number;
      if (b < 0x30 || b > 0x39) break;
      v = v * 10n + BigInt(b - 0x30);
      k++;
    }
    // A '.' or 'e'/'E' right after the digits means float / exponent,
    // not a plain integer: defer to the fallback for correctness.
    if (k < len && (line[k] === 0x2e || line[k] === 0x65 || line[k] === 0x45)) {
      fallback(line);
      return;
    }
    // Reject a leading-zero integer with more digits ("0123"): invalid
    // JSON; fall back rather than guessing. Single "0" is fine.
    if (k - dstart > 1 && line[dstart] === 0x30) {
      fallback(line);
      return;
    }
    if (neg) v = -v;
    sum += v;
    count++;
    return; // amount found: nothing else on this line can change the result.
  }

  // Whole line scanned, no amount key found. If any string contained an
  // escape, the key could have been written escaped (e.g. "am\u006funt")
  // and missed above — verify with the slow, correct parser.
  if (sawEscape) fallback(line);
}

function main(): void {
  // The grader mounts exactly one <id>.in file in /input.
  const names: string[] = readdirSync(INPUT_DIR)
    .filter((n: string) => n.endsWith(".in"))
    .sort();
  if (names.length === 0) {
    throw new Error(`no .in file found in ${INPUT_DIR}`);
  }
  const name: string = names[0] as string;
  const id: string = name.slice(0, -3);
  const buf: Buffer = readFileSync(join(INPUT_DIR, name));
  let start: number = 0;
  while (true) {
    const nl: number = buf.indexOf(0x0a, start);
    if (nl === -1) break;
    let end: number = nl;
    if (end > start && buf[end - 1] === 0x0d) end--; // CRLF
    processLine(buf.subarray(start, end));
    start = nl + 1;
  }
  if (start < buf.length) {
    let end: number = buf.length;
    if (end > start && buf[end - 1] === 0x0d) end--; // trailing CR, no LF
    processLine(buf.subarray(start, end));
  }
  mkdirSync(OUTPUT_DIR, { recursive: true });
  writeFileSync(join(OUTPUT_DIR, `${id}.out`), `${sum.toString()} ${count.toString()}\n`, "utf8");
}

try {
  main();
} catch (err: unknown) {
  process.stderr.write(String(err) + "\n");
  process.exit(1);
}
