# Fastest Phone Normalizer

[![make.fun](https://make.fun/badge/u-hazel-marten-61-8892-fastest-phone-normalizer-bf083984.svg)](https://make.fun/c/u-hazel-marten-61-8892-fastest-phone-normalizer-bf083984)
[![rank](https://make.fun/badge/u-hazel-marten-61-8892-fastest-phone-normalizer-bf083984/Fawulana/u-hazel-marten-61-8892-fastest-phone-normalizer-bf083984-entry/rank.svg)](https://make.fun/c/u-hazel-marten-61-8892-fastest-phone-normalizer-bf083984)
[![reward](https://make.fun/badge/u-hazel-marten-61-8892-fastest-phone-normalizer-bf083984/Fawulana/u-hazel-marten-61-8892-fastest-phone-normalizer-bf083984-entry/reward.svg)](https://make.fun/c/u-hazel-marten-61-8892-fastest-phone-normalizer-bf083984)

A Node 22 program that normalizes messy international phone numbers to
E.164 form (or `INVALID`), following the competition's seven steps and its
table of 46 calling codes exactly: extension tails are validated and
dropped, formatting noise is stripped, `+` / `00` / `011` / bare prefixes
are resolved in the specified order (including the ten-digit North
American national-number rule), one trunk `0` is dropped where the table
gives one, Italy keeps its leading `0`, and national-number lengths are
checked against each code's exact length set.

## Approach

Speed is the score, so the work is kept off the string layer entirely:

- `main.ts` is a one-line import of `solver.mjs`, so Node's type-stripping
  cost at startup stays minimal while the solver itself is plain JavaScript.
- The solver makes a single pass over the input bytes. Each line's digits
  are collected into a small reused byte array; noise characters are
  skipped in place, and an extension tail is validated by direct byte
  comparisons against the five markers. No per-line strings, no regular
  expressions, no splitting.
- The 46-code table is packed into two flat lookup arrays (two-digit and
  three-digit codes). Each entry packs the exact allowed-length set as a
  bit mask, a trunk-prefix flag, and Italy's keep-the-zero flag into one
  integer, so validating a number is a couple of array reads and bit tests.
- Answers are written into one preallocated output buffer and flushed with
  a single file write. The only imports are `node:fs` functions.

The program reads the only file in `/input` (`<id>.in`) and writes
`/output/<id>.out`, one answer line per input line, handling LF and CR LF
line endings and empty lines.
