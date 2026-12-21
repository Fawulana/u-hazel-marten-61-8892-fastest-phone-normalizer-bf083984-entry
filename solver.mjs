// Fastest Phone Normalizer: one pass over the input bytes, no per-line
// strings or regular expressions. Digits of the current line are collected
// in a small reused array; answers are written into one preallocated
// output buffer that is flushed with a single write at the end.
import { readFileSync, writeFileSync, readdirSync } from "node:fs";

// Calling-code table from the rules (46 codes; code 1 is handled inline).
// Each entry is [calling code, info], where info packs:
//   bits 0..5: allowed national-number lengths 6..11 (bit length-6)
//   bit 6 (64): the country has trunk prefix 0
//   bit 7 (128): a national number may begin with 0 (Italy, +39)
// Length sets are exact sets, e.g. Nigeria 8 and 10 but not 9.
const ENTRIES = [
  [20, 64 | 4 | 8 | 16], [27, 64 | 8], [30, 16], [31, 64 | 8],
  [32, 64 | 4 | 8], [33, 64 | 8], [34, 8], [39, 128 | 1 | 2 | 4 | 8 | 16 | 32],
  [40, 64 | 8], [41, 64 | 8], [44, 64 | 8 | 16], [45, 4],
  [46, 64 | 2 | 4 | 8], [47, 4], [48, 8], [49, 64 | 1 | 2 | 4 | 8 | 16 | 32],
  [51, 64 | 4 | 8], [52, 16], [55, 64 | 16 | 32], [56, 8],
  [60, 64 | 4 | 8 | 16], [61, 64 | 8], [64, 64 | 4 | 8 | 16], [65, 4],
  [66, 64 | 4 | 8], [81, 64 | 8 | 16], [82, 64 | 4 | 8 | 16], [84, 64 | 8 | 16],
  [86, 64 | 16 | 32], [90, 64 | 16], [91, 64 | 16], [92, 64 | 8 | 16],
  [94, 64 | 8],
  [212, 64 | 8], [234, 64 | 4 | 16], [254, 64 | 8], [351, 8],
  [353, 64 | 2 | 4 | 8], [380, 64 | 8], [420, 8], [852, 4],
  [886, 64 | 4 | 8], [966, 64 | 8], [971, 64 | 4 | 8], [972, 64 | 4 | 8],
];
// Two-digit lookup; 255 marks a prefix of three-digit codes, whose info
// lives in the three-digit table. No table code begins with another.
const TWO = new Int16Array(100);
const THREE = new Int16Array(1000);
for (let i = 0; i < ENTRIES.length; i++) {
  const code = ENTRIES[i][0];
  if (code < 100) TWO[code] = ENTRIES[i][1];
  else {
    TWO[(code / 10) | 0] = 255;
    THREE[code] = ENTRIES[i][1];
  }
}

const name = readdirSync("/input")[0];
const buf = readFileSync("/input/" + name);
const len = buf.length;
// Worst case output is 8 bytes ("INVALID\n") per 1-byte empty line.
const out = Buffer.allocUnsafe(len * 8 + 16);
const digits = new Uint8Array(128);
let o = 0;
let j = 0;

while (j < len) {
  let nd = 0; // digits collected for this line
  let hasPlus = 0;
  let bad = 0;

  // Step 1+2 scan of the number part: collect digits, skip noise, stop at
  // the first letter/# (extension tail), CR, LF, or any other character.
  for (; j < len; j++) {
    const c = buf[j];
    if (c >= 48 && c <= 57) {
      digits[nd++] = c;
    } else if (
      c === 32 || c === 45 || c === 46 || c === 40 ||
      c === 41 || c === 47 || c === 9
    ) {
      // space, hyphen, dot, brackets, slash, tab: noise
    } else if (c === 43) {
      // A second +, or a + after a digit, is INVALID.
      if (hasPlus || nd) { bad = 1; break; }
      hasPlus = 1;
    } else break;
  }

  if (!bad && j < len) {
    const c = buf[j];
    if (c === 35 || (c >= 65 && c <= 90) || (c >= 97 && c <= 122)) {
      // Extension tail: marker (x, ext, ext., extension, #; any case),
      // blanks, 1-6 digits, blanks, end of line. Anything else: INVALID.
      const a = c | 32;
      let m = 0; // marker length
      if (c === 35 || a === 120) m = 1; // # or x
      else if (
        a === 101 && (buf[j + 1] | 32) === 120 && (buf[j + 2] | 32) === 116
      ) {
        // ext, ext. or extension
        if (
          (buf[j + 3] | 32) === 101 && (buf[j + 4] | 32) === 110 &&
          (buf[j + 5] | 32) === 115 && (buf[j + 6] | 32) === 105 &&
          (buf[j + 7] | 32) === 111 && (buf[j + 8] | 32) === 110
        ) m = 9;
        else if (buf[j + 3] === 46) m = 4;
        else m = 3;
      }
      if (!m) bad = 1;
      else {
        j += m;
        while (buf[j] === 32 || buf[j] === 9) j++;
        let ext = 0;
        while (buf[j] >= 48 && buf[j] <= 57) { j++; ext++; }
        while (buf[j] === 32 || buf[j] === 9) j++;
        if (ext < 1 || ext > 6) bad = 1;
        else if (j < len && buf[j] !== 10 && buf[j] !== 13) bad = 1;
      }
    } else if (c !== 10 && c !== 13) {
      bad = 1; // a character that is neither digit, +, nor noise
    }
  }
  if (bad) {
    // Skip the rest of the line; the verdict is already INVALID.
    const e = buf.indexOf(10, j);
    j = e < 0 ? len : e;
  }
  // Consume the line ending (LF or CR LF).
  if (buf[j] === 13) j++;
  if (buf[j] === 10) j++;

  // Steps 3-7 on the collected digits.
  let p = 0; // index of the calling code within digits
  if (!bad && nd > 0 && !hasPlus) {
    if (digits[0] === 48) {
      if (nd >= 2 && digits[1] === 48) p = 2; // 00 prefix
      else if (nd >= 3 && digits[1] === 49 && digits[2] === 49) p = 3; // 011
      else bad = 1; // trunk 0 with no country named
    } else if (nd === 10 && digits[0] >= 50) {
      // Ten digits, first 2-9, no prefix: North American national number.
      out[o++] = 43; out[o++] = 49;
      for (let t = 0; t < 10; t++) out[o++] = digits[t];
      out[o++] = 10;
      continue;
    }
  }

  let info = 0;
  let codeLen = 0;
  if (!bad && nd - p > 0) {
    if (digits[p] === 49) {
      codeLen = 1;
      info = 16; // +1: national length exactly 10, no trunk
    } else if (nd - p >= 2) {
      const k = (digits[p] - 48) * 10 + (digits[p + 1] - 48);
      info = TWO[k];
      codeLen = 2;
      if (info === 255) {
        codeLen = 3;
        info = nd - p >= 3 ? THREE[k * 10 + (digits[p + 2] - 48)] : 0;
      }
    }
  }

  let q = p + codeLen; // index of the national number
  let drop = -1; // index of a dropped trunk 0, if any
  if (info && (info & 64) && q < nd && digits[q] === 48) {
    drop = q;
    q++;
  }
  const natLen = nd - q;
  if (
    !info || natLen < 6 || natLen > 11 ||
    !(info & (1 << (natLen - 6))) ||
    (digits[q] === 48 && !(info & 128)) ||
    (codeLen === 1 && digits[q] < 50)
  ) {
    out[o] = 73; out[o + 1] = 78; out[o + 2] = 86; out[o + 3] = 65;
    out[o + 4] = 76; out[o + 5] = 73; out[o + 6] = 68; out[o + 7] = 10;
    o += 8;
  } else {
    out[o++] = 43; // +
    for (let t = p; t < nd; t++) {
      if (t !== drop) out[o++] = digits[t];
    }
    out[o++] = 10;
  }
}

const outName = name.endsWith(".in") ? name.slice(0, -3) + ".out" : name + ".out";
writeFileSync("/output/" + outName, out.subarray(0, o));
