# Mend

An interactive essay on error-correcting codes — how data survives a noisy channel. Five pages, each with a live codeword you can corrupt by hand to watch the code detect and repair the damage.

**Live:** https://pablowilliams.github.io/Mend/

## What is here

Five parts. Every demo is a real, editable codeword; corruption is applied only by you, and decoding runs only when you press the button.

1. **Noise and redundancy.** Why every channel flips bits, and the bluntest fix: a repetition code that sends three copies and takes a majority vote.
2. **Parity.** A single parity bit detects any one error. Arranged in two dimensions — a parity bit per row and per column — the failing lines cross at the error and *locate* it.
3. **Hamming codes.** Richard Hamming's (7,4) code overlaps three parity checks so their combined verdict, the syndrome, is the binary address of the flipped bit.
4. **Reed-Solomon.** Working on whole symbols instead of bits, Reed-Solomon corrects up to *(n − k) / 2* corrupted symbols — and a burst of damage costs only the few symbols it touches.
5. **QR codes.** Reed-Solomon printed into a square: finder patterns, modules, and four error-correction levels trading capacity for resilience.

The parity, Hamming and repetition demos implement the real decoders. The Reed-Solomon and QR demos model the *error budget* those codes must respect — the genuine capacity rule — while leaving the decoding algebra (Berlekamp-Massey) outside the scope of an explorable. Each page says so.

## Accessibility

Built to WCAG 2.2 AA, with an accessibility pattern set produced ahead of writing the code.

- Each codeword is a `role="grid"` widget with roving `tabindex`: one tab stop, then arrow-key navigation, `Home`/`End`, `Ctrl+Home`/`Ctrl+End`, `PageUp`/`PageDown`. `Enter` or `Space` corrupts the cell under the cursor.
- Bit value is shown as a digit and carried in every cell's `aria-label`; never colour alone. Corrupted, flagged and repaired states each add a distinct border and corner glyph.
- A single `role="status"` region announces each decode result once.
- The QR error-correction level is a keyboard-operated `radiogroup`.
- All text meets 4.5:1 contrast; controls, focus indicators and cell-state borders meet 3:1. Light and dark themes both verified.

## Stack

Vanilla HTML, CSS and JavaScript. No build step, no frameworks, no dependencies. One shared stylesheet and one shared engine (`app.js`) holding the accessible grid widget and all five codec demos.

## Run locally

```bash
git clone https://github.com/pablowilliams/Mend.git
cd Mend
open index.html
```

## Sources

Shannon, 1948. *A Mathematical Theory of Communication.* Bell System Technical Journal.

Hamming, 1950. *Error Detecting and Error Correcting Codes.* Bell System Technical Journal.

Reed and Solomon, 1960. *Polynomial Codes over Certain Finite Fields.* Journal of the Society for Industrial and Applied Mathematics.

ISO/IEC 18004:2015. *QR Code bar code symbology specification.*
