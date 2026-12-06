// Deterministic large-input generator for tests / benchmarks.
// Usage: node tests/gen-big.mjs <targetBytes> <out.jsonl> <expected.txt>
// Lines: {"id":<i>,"amount":<v>} with v cycling deterministically,
// plus every 10th line carrying no amount. Writes the exact expected
// "<sum> <count>" for the generated file.
import { createWriteStream, writeFileSync } from "node:fs";

const target = Number(process.argv[2]);
const outPath = process.argv[3];
const expectedPath = process.argv[4];
if (!Number.isFinite(target) || target <= 0 || !outPath || !expectedPath) {
  console.error("usage: node tests/gen-big.mjs <targetBytes> <out.jsonl> <expected.txt>");
  process.exit(2);
}

const out = createWriteStream(outPath);
let sum = 0n;
let count = 0;
let bytes = 0;
let i = 0;
let ok = true;
function writeMore() {
  while (bytes < target) {
    let line;
    if (i % 10 === 9) {
      line = `{"id":${i},"x":${i}}\n`;
    } else {
      // v in [-500, 499], plus one very large amount every 1000 lines.
      const v = i % 1000 === 0 ? 9007199254740993 : (i % 1000) - 500;
      line = `{"id":${i},"amount":${v}}\n`;
      sum += BigInt(v);
      count++;
    }
    bytes += Buffer.byteLength(line);
    i++;
    if (!out.write(line)) return; // backpressure: wait for drain
  }
  out.end();
}
out.on("drain", writeMore);
out.on("finish", () => {
  writeFileSync(expectedPath, `${sum.toString()} ${count}\n`);
  console.log(`wrote ${outPath}: ${bytes} bytes, ${i} lines, expected ${sum} ${count}`);
});
out.on("error", (e) => { console.error(e); process.exit(1); });
writeMore();
