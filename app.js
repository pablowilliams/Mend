/* Mend — shared engine for an interactive essay on error-correcting codes.
   Vanilla JS, no dependencies. Built against a WCAG 2.2 AA pattern set:
   role="grid" + roving tabindex, decode results announced once through a
   single polite live region, every state encoded by more than colour. */
(function (global) {
  "use strict";

  /* ---- small helpers -------------------------------------------------- */
  function el(tag, cls) { var e = document.createElement(tag); if (cls) e.className = cls; return e; }
  function btn(cls, text, id) {
    var b = el("button", cls); b.type = "button";
    if (text) b.textContent = text; if (id) b.id = id; return b;
  }
  function randBit() { return Math.random() < 0.5 ? 0 : 1; }
  function xorAll(arr) { var x = 0; for (var i = 0; i < arr.length; i++) x ^= arr[i]; return x; }

  var widgetSeq = 0;

  /* ---- accessible grid widget ---------------------------------------- *
   * Builds a role="grid" of gridcells with roving tabindex and the full
   * keyboard model. onActivate(index) fires on click / Enter / Space.     */
  function buildGrid(opts) {
    var cols = opts.cols, rows = opts.rows, n = cols * rows;
    var grid = el("div", "grid" + (opts.modules ? " grid--modules" : ""));
    grid.setAttribute("role", "grid");
    grid.setAttribute("aria-label", opts.label);
    grid.setAttribute("aria-rowcount", String(rows));
    grid.setAttribute("aria-colcount", String(cols));
    if (opts.describedby) grid.setAttribute("aria-describedby", opts.describedby);
    grid.style.gridTemplateColumns = "repeat(" + cols + ", 1fr)";
    grid.style.maxWidth = Math.min(34, cols * (opts.modules ? 1.4 : 2.9)) + "rem";

    var cells = [], focusIdx = 0;
    for (var r = 0; r < rows; r++) {
      var rowEl = el("div", "row");
      rowEl.setAttribute("role", "row");
      rowEl.setAttribute("aria-rowindex", String(r + 1));
      for (var c = 0; c < cols; c++) {
        var i = r * cols + c;
        var cell = el("div", "cell");
        cell.setAttribute("role", "gridcell");
        cell.setAttribute("aria-colindex", String(c + 1));
        cell.tabIndex = i === 0 ? 0 : -1;
        cell.dataset.i = i;
        rowEl.appendChild(cell);
        cells.push(cell);
      }
      grid.appendChild(rowEl);
    }

    function moveFocus(ni) {
      ni = Math.max(0, Math.min(n - 1, ni));
      cells[focusIdx].tabIndex = -1;
      focusIdx = ni;
      cells[focusIdx].tabIndex = 0;
      cells[focusIdx].focus();
    }
    grid.addEventListener("keydown", function (e) {
      var r = Math.floor(focusIdx / cols), c = focusIdx % cols, handled = true;
      switch (e.key) {
        case "ArrowUp":    moveFocus((Math.max(0, r - 1)) * cols + c); break;
        case "ArrowDown":  moveFocus((Math.min(rows - 1, r + 1)) * cols + c); break;
        case "ArrowLeft":  moveFocus(r * cols + Math.max(0, c - 1)); break;
        case "ArrowRight": moveFocus(r * cols + Math.min(cols - 1, c + 1)); break;
        case "Home":  moveFocus(e.ctrlKey ? 0 : r * cols); break;
        case "End":   moveFocus(e.ctrlKey ? n - 1 : r * cols + cols - 1); break;
        case "PageUp":   moveFocus(Math.max(0, r - 4) * cols + c); break;
        case "PageDown": moveFocus(Math.min(rows - 1, r + 4) * cols + c); break;
        case "Enter": case " ": case "Spacebar":
          opts.onActivate(focusIdx); break;
        default: handled = false;
      }
      if (handled) e.preventDefault();
    });
    grid.addEventListener("pointerdown", function (e) {
      var cell = e.target.closest(".cell");
      if (!cell) return;
      e.preventDefault();
      var i = parseInt(cell.dataset.i, 10);
      moveFocus(i);
      opts.onActivate(i);
    });
    return { el: grid, cells: cells };
  }

  /* ---- paint a single bit / module cell ------------------------------ */
  function paint(cell, st) {
    cell.dataset.bit = String(st.bit);
    if (st.kind) cell.dataset.kind = st.kind; else cell.removeAttribute("data-kind");
    setFlag(cell, "data-bad", st.bad);
    setFlag(cell, "data-flag", st.flag);
    setFlag(cell, "data-fixed", st.fixed);
    if (st.symbolEdge) cell.dataset.symbolEdge = st.symbolEdge;
    cell.textContent = st.text != null ? st.text : String(st.bit);
    cell.setAttribute("aria-label", st.label);
  }
  function setFlag(cell, attr, on) {
    if (on) cell.setAttribute(attr, "true"); else cell.removeAttribute(attr);
  }

  /* ---- shared chrome: controls bar, status, stats -------------------- */
  function makeChrome(uid, modeLabel) {
    var fig = el("div", "figure");
    var controls = el("div", "controls");
    controls.setAttribute("role", "group");
    controls.setAttribute("aria-label", modeLabel + " controls");
    var stage = el("div", "grid-stage");
    var legend = el("ul", "legend");
    legend.setAttribute("aria-label", "Cell legend");
    var stats = el("div", "stats");
    var status = el("div", "status");
    status.id = uid + "-status";
    status.setAttribute("role", "status");
    status.setAttribute("aria-live", "polite");
    status.textContent = "Click any cell to corrupt a bit, then press Decode.";
    var cap = el("figcaption", "figure-cap");
    fig.append(controls, stage, legend, stats, status, cap);
    return { fig: fig, controls: controls, stage: stage, legend: legend,
             stats: stats, status: status, cap: cap };
  }
  function legendItem(sw, glyph, label) {
    var li = el("li", "");
    var s = el("span", "swatch");
    s.dataset.sw = sw; s.textContent = glyph; s.setAttribute("aria-hidden", "true");
    li.append(s, document.createTextNode(label));
    return li;
  }
  function statBox(label) {
    var wrap = el("span", "stat");
    var b = el("b", ""); b.textContent = "0";
    wrap.append(b, document.createTextNode(label));
    return { wrap: wrap, set: function (v) { b.textContent = v; } };
  }
  function setStatus(node, text, tone) {
    node.textContent = text;
    if (tone) node.dataset.tone = tone; else node.removeAttribute("data-tone");
  }

  /* ==================================================================== *
   *  Demo 1 — repetition code (majority vote)                            *
   * ==================================================================== */
  function repetitionDemo(mount, config) {
    var uid = "mend" + (++widgetSeq);
    var M = 7, COPIES = 3;
    var ch = makeChrome(uid, "Repetition code");
    var message = [], corrupt = new Uint8Array(M * COPIES);

    var help = el("p", "sr-only");
    help.id = uid + "-help";
    help.textContent = "A grid of " + COPIES + " rows: each row is one copy of the " +
      "same " + M + "-bit message. Arrow keys move; Enter or Space flips the bit " +
      "under the cursor to corrupt that copy.";
    var g = buildGrid({
      cols: M, rows: COPIES, label: "Three transmitted copies of a " + M + "-bit message",
      describedby: uid + "-help", onActivate: function (i) { corrupt[i] ^= 1; render(); }
    });
    ch.stage.append(g.el, help);

    function newMsg() { message = []; for (var i = 0; i < M; i++) message.push(randBit()); }
    function txBit(i) { return message[i % M] ^ corrupt[i]; }

    function render(decoded) {
      for (var i = 0; i < M * COPIES; i++) {
        var copy = Math.floor(i / M) + 1, pos = (i % M) + 1, b = txBit(i);
        paint(g.cells[i], {
          bit: b, kind: "data", bad: !!corrupt[i],
          flag: decoded ? decoded.outvoted.has(i) : false,
          label: "Copy " + copy + ", bit " + pos + ", value " + b +
            (corrupt[i] ? ", corrupted" : "") +
            (decoded && decoded.outvoted.has(i) ? ", outvoted by the majority" : "")
        });
      }
    }
    function decode() {
      var outvoted = new Set(), wrong = 0;
      for (var c = 0; c < M; c++) {
        var votes = 0, idxs = [];
        for (var k = 0; k < COPIES; k++) { var i = k * M + c; idxs.push(i); votes += txBit(i); }
        var maj = votes >= 2 ? 1 : 0;
        for (var k2 = 0; k2 < COPIES; k2++) if (txBit(idxs[k2]) !== maj) outvoted.add(idxs[k2]);
        if (maj !== message[c]) wrong++;
      }
      render({ outvoted: outvoted });
      var hit = 0; for (var z = 0; z < corrupt.length; z++) hit += corrupt[z];
      statHit.set(String(hit));
      if (wrong === 0)
        setStatus(ch.status, "Majority vote recovered all " + M + " bits. " +
          hit + " corrupted cop" + (hit === 1 ? "y was" : "ies were") +
          " outvoted.", "win");
      else
        setStatus(ch.status, wrong + " bit" + (wrong > 1 ? "s were" : " was") +
          " decoded wrongly — a column lost two of its three copies. Majority " +
          "vote needs the errors to stay the minority.", "fail");
    }

    var bNew = btn("btn", "New message"), bRnd = btn("btn", "Corrupt a random bit");
    var bDec = btn("btn btn-primary", "Decode"), bRst = btn("btn", "Clear corruption");
    ch.controls.append(group(bNew, bRnd), group(bDec, bRst, true));
    var statHit = statBox(" bits corrupted");
    ch.stats.append(statHit.wrap);
    ch.legend.append(
      legendItem("data", "1", "Transmitted bit"),
      legendItem("bad", "!", "Corrupted by you"),
      legendItem("flag", "◇", "Outvoted by the majority"));

    bNew.onclick = function () { newMsg(); corrupt.fill(0); render(); reset(); };
    bRnd.onclick = function () { corrupt[Math.floor(Math.random() * corrupt.length)] ^= 1; render(); };
    bDec.onclick = decode;
    bRst.onclick = function () { corrupt.fill(0); render(); reset(); };
    function reset() { setStatus(ch.status, "Cleared. Corrupt some bits, then Decode.", ""); statHit.set("0"); }

    ch.cap.innerHTML = config.caption;
    mount.appendChild(ch.fig);
    newMsg(); render();
  }

  /* ==================================================================== *
   *  Demo 2 — two-dimensional parity                                     *
   * ==================================================================== */
  function parity2dDemo(mount, config) {
    var uid = "mend" + (++widgetSeq);
    var R = 4, C = 4, GR = R + 1, GC = C + 1;
    var ch = makeChrome(uid, "Two-dimensional parity");
    var data = [], corrupt = new Uint8Array(GR * GC);

    var help = el("p", "sr-only");
    help.id = uid + "-help";
    help.textContent = "A 5 by 5 grid. The top-left 4 by 4 block holds data bits. " +
      "The last column and last row hold parity bits. Enter or Space flips the " +
      "bit under the cursor.";
    var g = buildGrid({
      cols: GC, rows: GR, label: "Data block with row and column parity",
      describedby: uid + "-help", onActivate: function (i) { corrupt[i] ^= 1; render(); }
    });
    ch.stage.append(g.el, help);

    function isParity(r, c) { return r === R || c === C; }
    function dataAt(r, c) { return data[r * C + c]; }
    function txAt(r, c) {
      var i = r * GC + c, base;
      if (r < R && c < C) base = dataAt(r, c);
      else if (r === R && c < C) { var x = 0; for (var k = 0; k < R; k++) x ^= dataAt(k, c); base = x; }
      else if (c === C && r < R) { var y = 0; for (var k2 = 0; k2 < C; k2++) y ^= dataAt(r, k2); base = y; }
      else { var z = 0; for (var k3 = 0; k3 < R; k3++) for (var k4 = 0; k4 < C; k4++) z ^= dataAt(k3, k4); base = z; }
      return base ^ corrupt[i];
    }
    function newData() { data = []; for (var i = 0; i < R * C; i++) data.push(randBit()); }

    function render(dec) {
      for (var r = 0; r < GR; r++) for (var c = 0; c < GC; c++) {
        var i = r * GC + c, b = txAt(r, c), par = isParity(r, c);
        var fixed = dec && dec.fixIdx === i;
        paint(g.cells[i], {
          bit: b, kind: par ? "parity" : "data", bad: !!corrupt[i] && !fixed,
          flag: dec ? dec.flag.has(i) : false, fixed: fixed,
          label: (par ? "Parity bit" : "Data bit") + ", row " + (r + 1) +
            ", column " + (c + 1) + ", value " + b +
            (corrupt[i] && !fixed ? ", corrupted" : "") +
            (fixed ? ", located and repaired" : "")
        });
      }
    }
    function decode() {
      var badRows = [], badCols = [], flag = new Set();
      for (var r = 0; r < GR; r++) {
        var rowBits = []; for (var c = 0; c < GC; c++) rowBits.push(txAt(r, c));
        if (xorAll(rowBits)) badRows.push(r);
      }
      for (var c2 = 0; c2 < GC; c2++) {
        var colBits = []; for (var r2 = 0; r2 < GR; r2++) colBits.push(txAt(r2, c2));
        if (xorAll(colBits)) badCols.push(c2);
      }
      var hit = 0; for (var z = 0; z < corrupt.length; z++) hit += corrupt[z];
      statHit.set(String(hit));
      if (badRows.length === 0 && badCols.length === 0) {
        render(); statSyn.set("all pass");
        setStatus(ch.status, "Every row and column parity checks out. No error detected.", "win");
        return;
      }
      if (badRows.length === 1 && badCols.length === 1) {
        var fixIdx = badRows[0] * GC + badCols[0];
        statSyn.set("row " + (badRows[0] + 1) + ", col " + (badCols[0] + 1));
        render({ flag: flag, fixIdx: fixIdx });
        corrupt[fixIdx] = 0; // repaired
        setStatus(ch.status, "One row and one column failed. They cross at row " +
          (badRows[0] + 1) + ", column " + (badCols[0] + 1) +
          " — the error is located and repaired.", "win");
        return;
      }
      for (var br = 0; br < badRows.length; br++)
        for (var gc = 0; gc < GC; gc++) flag.add(badRows[br] * GC + gc);
      for (var bc = 0; bc < badCols.length; bc++)
        for (var gr = 0; gr < GR; gr++) flag.add(gr * GC + badCols[bc]);
      statSyn.set(badRows.length + " rows, " + badCols.length + " cols");
      render({ flag: flag, fixIdx: -1 });
      setStatus(ch.status, badRows.length + " row(s) and " + badCols.length +
        " column(s) failed. Multiple errors are detected, but two-dimensional " +
        "parity can pinpoint only a single error.", "fail");
    }

    var bNew = btn("btn", "New data"), bRnd = btn("btn", "Corrupt a random bit");
    var bDec = btn("btn btn-primary", "Decode"), bRst = btn("btn", "Clear corruption");
    ch.controls.append(group(bNew, bRnd), group(bDec, bRst, true));
    var statHit = statBox(" bits corrupted"), statSyn = statBox2(" parity result");
    ch.stats.append(statHit.wrap, statSyn.wrap);
    ch.legend.append(
      legendItem("data", "1", "Data bit"),
      legendItem("parity", "P", "Parity bit"),
      legendItem("bad", "!", "Corrupted"),
      legendItem("flag", "◇", "On a failing line"),
      legendItem("fixed", "✓", "Located & repaired"));

    bNew.onclick = function () { newData(); corrupt.fill(0); render(); reset(); };
    bRnd.onclick = function () { corrupt[Math.floor(Math.random() * corrupt.length)] ^= 1; render(); };
    bDec.onclick = decode;
    bRst.onclick = function () { corrupt.fill(0); render(); reset(); };
    function reset() { setStatus(ch.status, "Cleared. Corrupt a bit, then Decode.", ""); statHit.set("0"); statSyn.set("—"); }

    ch.cap.innerHTML = config.caption;
    mount.appendChild(ch.fig);
    newData(); render();
  }

  /* ==================================================================== *
   *  Demo 3 — Hamming(7,4)                                               *
   * ==================================================================== */
  function hammingDemo(mount, config) {
    var uid = "mend" + (++widgetSeq);
    var ch = makeChrome(uid, "Hamming (7,4) code");
    // positions 1..7; parity at 1,2,4; data at 3,5,6,7
    var PARITY = { 1: 1, 2: 1, 4: 1 };
    var data = [], corrupt = new Uint8Array(7);

    var help = el("p", "sr-only");
    help.id = uid + "-help";
    help.textContent = "Seven bits in a row. Positions 1, 2 and 4 are parity bits; " +
      "positions 3, 5, 6 and 7 are data bits. Enter or Space flips the bit under " +
      "the cursor.";
    var g = buildGrid({
      cols: 7, rows: 1, label: "A seven-bit Hamming codeword",
      describedby: uid + "-help", onActivate: function (i) { corrupt[i] ^= 1; render(); }
    });
    ch.stage.append(g.el, help);

    function newData() { data = [randBit(), randBit(), randBit(), randBit()]; }
    // codeword bit at position p (1-based)
    function code(p) {
      if (p === 3) return data[0];
      if (p === 5) return data[1];
      if (p === 6) return data[2];
      if (p === 7) return data[3];
      if (p === 1) return data[0] ^ data[1] ^ data[3];          // covers 3,5,7
      if (p === 2) return data[0] ^ data[2] ^ data[3];          // covers 3,6,7
      if (p === 4) return data[1] ^ data[2] ^ data[3];          // covers 5,6,7
      return 0;
    }
    function tx(p) { return code(p) ^ corrupt[p - 1]; }

    function render(dec) {
      for (var p = 1; p <= 7; p++) {
        var i = p - 1, b = tx(p), par = !!PARITY[p];
        var fixed = dec && dec.fix === p;
        paint(g.cells[i], {
          bit: b, kind: par ? "parity" : "data", bad: !!corrupt[i] && !fixed,
          flag: dec ? dec.cover.has(p) : false, fixed: fixed,
          label: (par ? "Parity bit p" + p : "Data bit at position " + p) +
            ", value " + b + (corrupt[i] && !fixed ? ", corrupted" : "") +
            (fixed ? ", identified and corrected" : "")
        });
      }
    }
    function decode() {
      var s1 = tx(1) ^ tx(3) ^ tx(5) ^ tx(7);
      var s2 = tx(2) ^ tx(3) ^ tx(6) ^ tx(7);
      var s4 = tx(4) ^ tx(5) ^ tx(6) ^ tx(7);
      var syn = s1 + 2 * s2 + 4 * s4;
      var hit = 0; for (var z = 0; z < 7; z++) hit += corrupt[z];
      statHit.set(String(hit));
      statSyn.set(s4 + "" + s2 + "" + s1 + " = " + syn);
      var cover = new Set();
      if (syn === 0) {
        render();
        if (hit === 0)
          setStatus(ch.status, "Syndrome 000. No error — the codeword is clean.", "win");
        else
          setStatus(ch.status, "Syndrome 000, yet you flipped " + hit + " bits. An even " +
            "number of errors can cancel in the checks — Hamming(7,4) only " +
            "guarantees a single-error correction.", "fail");
        return;
      }
      // mark covered positions for the failing checks
      if (s1) [1,3,5,7].forEach(function (p) { cover.add(p); });
      if (s2) [2,3,6,7].forEach(function (p) { cover.add(p); });
      if (s4) [4,5,6,7].forEach(function (p) { cover.add(p); });
      render({ cover: cover, fix: syn });
      corrupt[syn - 1] = 0; // correct
      if (hit === 1)
        setStatus(ch.status, "Syndrome points to position " + syn +
          ". The single error is identified and corrected.", "win");
      else
        setStatus(ch.status, "Syndrome points to position " + syn + " and it is " +
          "flipped — but you corrupted " + hit + " bits. With more than one error " +
          "the syndrome misleads: this “correction” is wrong.", "fail");
    }

    var bNew = btn("btn", "New data"), bRnd = btn("btn", "Corrupt a random bit");
    var bDec = btn("btn btn-primary", "Decode"), bRst = btn("btn", "Clear corruption");
    ch.controls.append(group(bNew, bRnd), group(bDec, bRst, true));
    var statHit = statBox(" bits corrupted"), statSyn = statBox2(" syndrome");
    ch.stats.append(statHit.wrap, statSyn.wrap);
    ch.legend.append(
      legendItem("data", "1", "Data bit"),
      legendItem("parity", "P", "Parity bit"),
      legendItem("bad", "!", "Corrupted"),
      legendItem("flag", "◇", "Covered by a failing check"),
      legendItem("fixed", "✓", "Corrected"));

    bNew.onclick = function () { newData(); corrupt.fill(0); render(); reset(); };
    bRnd.onclick = function () { corrupt[Math.floor(Math.random() * 7)] ^= 1; render(); };
    bDec.onclick = decode;
    bRst.onclick = function () { corrupt.fill(0); render(); reset(); };
    function reset() { setStatus(ch.status, "Cleared. Flip a bit, then Decode.", ""); statHit.set("0"); statSyn.set("—"); }

    ch.cap.innerHTML = config.caption;
    mount.appendChild(ch.fig);
    newData(); render();
  }

  /* ==================================================================== *
   *  Demo 4 — Reed-Solomon symbol budget                                 *
   * ==================================================================== */
  function reedSolomonDemo(mount, config) {
    var uid = "mend" + (++widgetSeq);
    var N = 12, K = 8, T = (N - K) / 2; // capacity = 2 symbols
    var ch = makeChrome(uid, "Reed-Solomon code");
    var sym = [], corrupt = new Uint8Array(N);

    var help = el("p", "sr-only");
    help.id = uid + "-help";
    help.textContent = "A row of " + N + " symbols, each a byte shown in hexadecimal. " +
      "The first " + K + " are data, the last " + (N - K) + " are parity. Enter or " +
      "Space corrupts the symbol under the cursor.";
    var g = buildGrid({
      cols: N, rows: 1, label: "A Reed-Solomon codeword of " + N + " symbols",
      describedby: uid + "-help", onActivate: function (i) { corrupt[i] ^= 1; render(); }
    });
    ch.stage.append(g.el, help);

    function hex(v) { return ("0" + v.toString(16).toUpperCase()).slice(-2); }
    function newWord() { sym = []; for (var i = 0; i < N; i++) sym.push(Math.floor(Math.random() * 256)); }

    function render(decoded) {
      for (var i = 0; i < N; i++) {
        var isData = i < K;
        paint(g.cells[i], {
          bit: 0, kind: isData ? "data" : "parity",
          text: corrupt[i] ? "??" : hex(sym[i]),
          bad: !!corrupt[i] && !(decoded && decoded.fixed),
          fixed: decoded && decoded.fixed && !!corrupt[i],
          symbolEdge: i === 0 ? "left" : (i === N - 1 ? "right" : null),
          label: (isData ? "Data symbol " : "Parity symbol ") + (i + 1) +
            (corrupt[i] ? ", corrupted" : ", value " + hex(sym[i])) +
            (decoded && decoded.fixed && corrupt[i] ? ", restored" : "")
        });
      }
    }
    function decode() {
      var c = 0; for (var z = 0; z < N; z++) c += corrupt[z];
      statHit.set(String(c));
      statCap.set(c + " of " + T);
      if (c === 0) {
        render(); setStatus(ch.status, "No symbols corrupted — nothing to correct.", "win");
      } else if (c <= T) {
        render({ fixed: true });
        setStatus(ch.status, "Reed-Solomon located and corrected " + c +
          " symbol error" + (c > 1 ? "s" : "") + ". Capacity is " + T +
          " — within budget.", "win");
        for (var k = 0; k < N; k++) corrupt[k] = 0;
      } else {
        render({ fixed: false });
        setStatus(ch.status, c + " symbols are corrupted, but the capacity is only " +
          T + ". Beyond budget — the codeword cannot be recovered.", "fail");
      }
    }

    var bNew = btn("btn", "New codeword"), bBurst = btn("btn", "Burst (3 symbols)");
    var bDec = btn("btn btn-primary", "Decode"), bRst = btn("btn", "Clear corruption");
    ch.controls.append(group(bNew, bBurst), group(bDec, bRst, true));
    var statHit = statBox(" symbols hit"), statCap = statBox2(" vs capacity");
    ch.stats.append(statHit.wrap, statCap.wrap);
    ch.legend.append(
      legendItem("data", "D", "Data symbol"),
      legendItem("parity", "P", "Parity symbol"),
      legendItem("bad", "!", "Corrupted"),
      legendItem("fixed", "✓", "Restored"));

    bNew.onclick = function () { newWord(); corrupt.fill(0); render(); reset(); };
    bBurst.onclick = function () {
      var s = Math.floor(Math.random() * (N - 2));
      corrupt[s] = corrupt[s + 1] = corrupt[s + 2] = 1; render();
    };
    bDec.onclick = decode;
    bRst.onclick = function () { corrupt.fill(0); render(); reset(); };
    function reset() { setStatus(ch.status, "Cleared. Corrupt symbols, then Decode.", ""); statHit.set("0"); statCap.set("—"); }

    ch.cap.innerHTML = config.caption;
    mount.appendChild(ch.fig);
    newWord(); render();
  }

  /* ==================================================================== *
   *  Demo 5 — QR code resilience budget                                  *
   * ==================================================================== */
  function qrDemo(mount, config) {
    var uid = "mend" + (++widgetSeq);
    var S = 21; // QR version 1
    var ch = makeChrome(uid, "QR code resilience");
    var modules = new Uint8Array(S * S), corrupt = new Uint8Array(S * S);
    var fixedMod = new Uint8Array(S * S); // structural — cannot be edited
    var levels = { L: 0.07, M: 0.15, Q: 0.25, H: 0.30 };
    var level = "M";

    var help = el("p", "sr-only");
    help.id = uid + "-help";
    help.textContent = "A 21 by 21 QR code. The three corner squares are finder " +
      "patterns. Enter or Space toggles the module under the cursor to simulate " +
      "damage. Structural modules cannot be changed.";
    var g = buildGrid({
      cols: S, rows: S, modules: true, label: "A QR code, 21 by 21 modules",
      describedby: uid + "-help",
      onActivate: function (i) { if (!fixedMod[i]) { corrupt[i] ^= 1; render(); } }
    });
    ch.stage.append(g.el, help);

    function finder(r0, c0) {
      for (var r = 0; r < 7; r++) for (var c = 0; c < 7; c++) {
        var i = (r0 + r) * S + (c0 + c);
        var ring = r === 0 || r === 6 || c === 0 || c === 6;
        var core = r >= 2 && r <= 4 && c >= 2 && c <= 4;
        modules[i] = ring || core ? 1 : 0;
        fixedMod[i] = 1;
      }
    }
    function build() {
      for (var i = 0; i < S * S; i++) { modules[i] = Math.random() < 0.5 ? 1 : 0; fixedMod[i] = 0; }
      finder(0, 0); finder(0, S - 7); finder(S - 7, 0);
      // timing patterns
      for (var k = 8; k < S - 8; k++) {
        modules[6 * S + k] = k % 2 === 0 ? 1 : 0; fixedMod[6 * S + k] = 1;
        modules[k * S + 6] = k % 2 === 0 ? 1 : 0; fixedMod[k * S + 6] = 1;
      }
      corrupt.fill(0);
    }
    function render() {
      for (var i = 0; i < S * S; i++) {
        var r = Math.floor(i / S) + 1, c = (i % S) + 1;
        var b = modules[i] ^ corrupt[i];
        paint(g.cells[i], {
          bit: b, bad: !!corrupt[i],
          label: "Module row " + r + ", column " + c +
            (fixedMod[i] ? ", structural" : "") +
            (corrupt[i] ? ", damaged" : (b ? ", dark" : ", light"))
        });
      }
    }
    function decode() {
      var dmg = 0; for (var z = 0; z < corrupt.length; z++) dmg += corrupt[z];
      var pct = dmg / (S * S);
      var budget = levels[level];
      statHit.set(dmg + " (" + Math.round(pct * 100) + "%)");
      statCap.set(level + ": " + Math.round(budget * 100) + "%");
      if (pct <= budget)
        setStatus(ch.status, "Damage is " + Math.round(pct * 100) + "% of modules. " +
          "Error-correction level " + level + " tolerates up to " +
          Math.round(budget * 100) + "% — the code still scans.", "win");
      else
        setStatus(ch.status, "Damage is " + Math.round(pct * 100) + "% of modules, " +
          "past the " + Math.round(budget * 100) + "% that level " + level +
          " can absorb. The code would fail to scan.", "fail");
    }

    // EC level radiogroup
    var toolSet = el("div", "toolset");
    toolSet.setAttribute("role", "radiogroup");
    toolSet.setAttribute("aria-label", "Error-correction level");
    var order = ["L", "M", "Q", "H"], radios = {};
    order.forEach(function (lv, idx) {
      var b = el("button", ""); b.type = "button";
      b.setAttribute("role", "radio");
      b.setAttribute("aria-checked", lv === level ? "true" : "false");
      b.tabIndex = lv === level ? 0 : -1;
      b.textContent = "Level " + lv;
      b.dataset.lv = lv;
      toolSet.appendChild(b); radios[lv] = b;
    });
    function selectLv(lv) {
      level = lv;
      order.forEach(function (k) {
        radios[k].setAttribute("aria-checked", k === lv ? "true" : "false");
        radios[k].tabIndex = k === lv ? 0 : -1;
      });
    }
    toolSet.addEventListener("click", function (e) {
      var b = e.target.closest("[role=radio]"); if (b) { selectLv(b.dataset.lv); b.focus(); }
    });
    toolSet.addEventListener("keydown", function (e) {
      var i = order.indexOf(level), h = true;
      if (e.key === "ArrowRight" || e.key === "ArrowDown") selectLv(order[(i + 1) % 4]);
      else if (e.key === "ArrowLeft" || e.key === "ArrowUp") selectLv(order[(i + 3) % 4]);
      else h = false;
      if (h) { e.preventDefault(); radios[level].focus(); }
    });

    var bNew = btn("btn", "New code"), bDmg = btn("btn", "Damage 10%");
    var bDec = btn("btn btn-primary", "Test scan"), bRst = btn("btn", "Clear damage");
    ch.controls.append(group(bNew, bDmg), wrapTool(toolSet), group(bDec, bRst, true));
    var statHit = statBox(" modules damaged"), statCap = statBox2(" budget");
    ch.stats.append(statHit.wrap, statCap.wrap);
    ch.legend.append(
      legendItem("data", "■", "Dark / light module"),
      legendItem("bad", "!", "Damaged by you"));

    bNew.onclick = function () { build(); render(); reset(); };
    bDmg.onclick = function () {
      var target = Math.round(S * S * 0.1), done = 0, guard = 0;
      while (done < target && guard < 5000) {
        var i = Math.floor(Math.random() * S * S);
        if (!corrupt[i]) { corrupt[i] = 1; done++; }
        guard++;
      }
      render();
    };
    bDec.onclick = decode;
    bRst.onclick = function () { corrupt.fill(0); render(); reset(); };
    function reset() { setStatus(ch.status, "Cleared. Damage some modules, pick a level, then Test scan.", ""); statHit.set("0"); statCap.set("—"); }

    ch.cap.innerHTML = config.caption;
    mount.appendChild(ch.fig);
    build(); render();
  }

  /* ---- control-group helpers ----------------------------------------- */
  function group(a, b, sep) {
    var g = el("div", "control-group" + (sep ? " sep" : ""));
    g.append(a); if (b) g.append(b); return g;
  }
  function wrapTool(node) {
    var g = el("div", "control-group sep"); g.appendChild(node); return g;
  }
  function statBox2(label) { return statBox(label); }

  /* ---- public entry -------------------------------------------------- */
  function initCodec(config) {
    var mount = typeof config.mount === "string"
      ? document.querySelector(config.mount) : config.mount;
    if (!mount) return;
    ({
      repetition: repetitionDemo,
      parity2d: parity2dDemo,
      hamming: hammingDemo,
      "reed-solomon": reedSolomonDemo,
      qr: qrDemo
    })[config.mode](mount, config);
  }

  global.Mend = { initCodec: initCodec };
})(window);
