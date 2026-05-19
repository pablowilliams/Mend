# Mend

An interactive monograph on error-correcting codes. A single long-form page that develops the subject from noise and redundancy through parity, Hamming codes and Reed-Solomon to QR codes. Five live figures and a literature review.

**Live:** https://pablowilliams.github.io/Mend/

## What is here

Eight sections on one continuous-scroll page:

1. Noise and the channel
2. Redundancy: the repetition code
3. **A history of coding theory: a literature review** — Shannon, Hamming, Golay, Reed and Solomon, Berlekamp and Massey, Gallager's low-density parity-check codes, turbo codes, and the QR code; each traced to the limitation it answered
4. Parity and two-dimensional parity
5. Hamming codes and the syndrome
6. Reed-Solomon and symbol errors
7. QR codes
8. Conclusion

Five interactive figures. The repetition, parity and Hamming figures implement the real decoders; the Reed-Solomon and QR figures model the genuine capacity rule those codes must respect. Nine references.

## Accessibility

Built to WCAG 2.2 AA. Each codeword is a `role="grid"` widget with roving `tabindex`; bit value is shown as a digit and carried in `aria-label`, never colour alone; one `role="status"` region per figure announces results. The table of contents uses in-page anchor links; the reading-progress bar is decorative and `aria-hidden`. All text meets 4.5:1 contrast; controls and focus indicators meet 3:1.

## Stack

Vanilla HTML, CSS and JavaScript. No build step, no frameworks, no dependencies. One stylesheet and one engine (`app.js`).

## Run locally

```bash
git clone https://github.com/pablowilliams/Mend.git
cd Mend
open index.html
```

## Sources

The literature review cites nine works; full details are in the References section of the page. The principal sources are Shannon (1948), Hamming (1950), Reed and Solomon (1960), and Berrou, Glavieux and Thitimajshima (1993).
