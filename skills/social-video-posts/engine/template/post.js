// One social post, drawn as a pure function of time: window.setup(data) builds the page once,
// then window.renderAt(t) sets every style for second t. No CSS transitions or timers, so a
// frame captured at t is always identical and the video can be rendered frame by frame.
(() => {
  const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
  const EASE = {
    cubic: (x) => 1 - Math.pow(1 - x, 3),
    quint: (x) => 1 - Math.pow(1 - x, 5),
    sine: (x) => Math.sin((x * Math.PI) / 2),
    back: (x) => { const c1 = 1.2; const c3 = c1 + 1; return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); },
  };
  let easeFn = EASE.cubic;
  const ease = (x) => easeFn(clamp(x));
  const easeInOut = (x) => { x = clamp(x); return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; };
  const h = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

  let D, P, M, els = {}, beats = [], results = [], LH = 34;

  // Fade and lift an element in at `at`, and out at `until` (if given).
  function appear(el, t, at, { dur = 0.7, dy = 22, dx = 0, until = null, out = 0.45 } = {}) {
    dur *= M.introScale;
    let p = ease((t - at) / dur);
    if (until != null) p *= 1 - ease((t - until) / out);
    el.style.opacity = p.toFixed(4);
    el.style.transform = `translate(${(dx * (1 - p)).toFixed(2)}px, ${(dy * (1 - p)).toFixed(2)}px)`;
    el.style.visibility = p <= 0.001 ? 'hidden' : 'visible';
    return p;
  }

  // ---------- syntax coloring ----------
  const LANGS = {
    python: [/(#[^\n]*)|([rbfu]{0,2}"""[\s\S]*?(?:"""|$))|([rbfu]{0,2}"(?:\\.|[^"\\\n])*"?)|([rbfu]{0,2}'(?:\\.|[^'\\\n])*'?)|(\b(?:def|class|return|for|in|if|else|elif|with|as|import|from|None|True|False|and|or|not|lambda|async|await|try|except|finally|raise|yield|while|is|pass|break|continue|global)\b)|(\b\d+(?:\.\d+)?\b)|(\b[A-Za-z_]\w*(?=\())|(\.\.\.|…)/g, 'code'],
    js: [/(\/\/[^\n]*|\/\*[\s\S]*?(?:\*\/|$))|(`(?:\\.|[^`\\])*`?)|("(?:\\.|[^"\\\n])*"?)|('(?:\\.|[^'\\\n])*'?)|(\b(?:const|let|var|function|return|for|of|in|if|else|import|from|export|default|await|async|new|class|null|undefined|true|false|try|catch|throw|while)\b)|(\b\d+(?:\.\d+)?\b)|(\b[A-Za-z_$][\w$]*(?=\())|(\.\.\.|…)/g, 'code'],
    bash: [/(#[^\n]*)|()("(?:\\.|[^"\\\n])*"?)|('[^'\n]*'?)|(\b(?:if|then|else|fi|for|do|done|export|cd|echo|in)\b|(?<=^|\s)--?[\w-]+)|(\b\d+(?:\.\d+)?\b)|(^\s*[\w.-]+(?=\s|$))|(\.\.\.|…)/gm, 'code'],
    json: [/()()("(?:\\.|[^"\\\n])*"(?=\s*:))|("(?:\\.|[^"\\\n])*"?)|(\b(?:true|false|null)\b)|(-?\b\d+(?:\.\d+)?\b)|()(\.\.\.|…)/g, 'json'],
    prompt: [/(^\s*\d+\.(?= ))|(^\s*[-*] )|(<[^>\n]+>|`[^`\n]+`)|(\*\*[^*\n]+\*\*)|(^#{1,6} [^\n]*)|(\.\.\.|…)/gm, 'prompt'],
  };
  LANGS.javascript = LANGS.typescript = LANGS.ts = LANGS.js; LANGS.shell = LANGS.sh = LANGS.bash; LANGS.markdown = LANGS.md = LANGS.prompt;
  function tokens(code, lang) {
    const spec = LANGS[lang];
    if (!spec) return [[code, '']];
    const [re, mode] = spec; const out = [];
    let last = 0; re.lastIndex = 0; let m;
    while ((m = re.exec(code))) {
      if (m[0].length === 0) { re.lastIndex++; continue; }
      if (m.index > last) out.push([code.slice(last, m.index), '']);
      let cls;
      if (mode === 'code') cls = m[1] ? 'c' : (m[2] || m[3] || m[4]) ? 's' : m[5] ? 'k' : m[6] ? 'm' : m[7] ? 'f' : 'e';
      else if (mode === 'json') cls = m[3] ? 'f' : m[4] ? 's' : m[5] ? 'k' : m[6] ? 'm' : 'e';
      else cls = (m[1] || m[2] || m[5]) ? 'h' : m[3] ? 's' : m[4] ? 'k' : 'e';
      out.push([m[0], cls]);
      last = m.index + m[0].length;
    }
    if (last < code.length) out.push([code.slice(last), '']);
    return out;
  }

  // Typing cost: a newline pauses like five keystrokes, indentation is quick. (Mirrored in engine/lib/posts.mjs.)
  function costs(code) {
    const acc = [0]; let total = 0; let lineStart = true;
    for (const ch of code) {
      total += ch === '\n' ? 5 : (lineStart && ch === ' ') ? 0.15 : 1;
      lineStart = ch === '\n' || (lineStart && ch === ' ');
      acc.push(total);
    }
    return acc;
  }

  const V = () => D.layout === 'v';
  const pick = (r, key, fallback) => (V() && r['v' + key] != null ? r['v' + key] : r[key] ?? fallback);
  const meta = (label, m) => h('div', 'meta', `${label != null ? `<b>${esc(label)}</b>` : ''}<span>${esc(m || '')}</span>`);

  function setup(data) {
    D = data; P = data.post; M = data.motion; easeFn = EASE[M.easing] || EASE.cubic;
    document.body.className = V() ? 'v' : '';
    const stage = document.getElementById('stage');
    stage.innerHTML = '';
    stage.append(h('div', 'frame'));
    els = {};

    els.eyebrow = h('div', 'eyebrow', `<span class="dot"></span><span>${esc(P.eyebrow)}</span>`);
    els.headline = h('div', 'headline', P.headline.map((l, i) => `<span${i === P.headlineAccent ? ' class="hl"' : ''}>${esc(l)}</span>`).join(''));
    els.body = h('div', 'body', P.body || '');
    const stepLabels = (V() && P.vsteps) || P.steps || [];
    els.steps = h('div', 'steps');
    els.stepRows = stepLabels.map((label, i) => {
      const row = h('div', 'step', `<span class="n">${String(i + 1).padStart(2, '0')}</span><span>${esc(label)}</span>`);
      els.steps.append(row); return row;
    });
    els.footer = h('div', 'footer', `<span class="rule"></span>${esc(P.footer || '')}`);
    stage.append(els.eyebrow, els.headline, els.body, els.steps, els.footer);
    if (P.notice) { els.notice = h('div', 'notice', esc(P.notice)); stage.append(els.notice); }

    els.editor = h('div', 'editor');
    const bar = h('div', 'bar', '<div class="lights"><i></i><i></i><i></i></div>');
    els.tabs = (P.tabs || []).map((name) => { const tab = h('div', 'tab', esc(name)); bar.append(tab); return tab; });
    els.codewrap = h('div', 'codewrap');
    els.term = h('div', 'term');
    els.editor.append(bar, els.codewrap, els.term);
    stage.append(els.editor);

    beats = P.beats.map((b) => {
      const code = h('div', 'code');
      els.codewrap.append(code);
      return { ...b, el: code, toks: tokens(b.code, b.lang), cost: costs(b.code), rendered: -1 };
    });
    els.termRows = (P.terminal || []).map((row) => {
      const el = h('div', 'row ' + (row.cmd != null ? 'cmd' : 'out'), row.cmd != null ? `› ${row.cmd}` : esc(row.out));
      els.term.append(el); return { ...row, el };
    });

    results = (P.results || []).map((r) => buildResult(r, stage));
    return Promise.all([...document.images].map((img) => img.decode().catch(() => { throw new Error(`Image failed to load: ${decodeURI(img.src)}`); })))
      .then(() => document.fonts.ready)
      .then(() => {
        LH = parseFloat(getComputedStyle(beats[0]?.el || els.codewrap).lineHeight) || 34;
        // Flow the body under the headline, whatever the headline's size and line count.
        const hb = els.headline.getBoundingClientRect().bottom;
        els.body.style.top = Math.round(hb + (V() ? 24 : 30)) + 'px';
        results.forEach((r) => r.layout && r.layout());
        return check();
      });
  }

  // ---------- results ----------
  function place(card, r) {
    const pos = (V() ? r.vpos : r.pos) || {};
    const def = V() ? { bottom: 512 } : { right: 50, bottom: 290 };
    const p = { ...def, ...pos };
    for (const k of ['left', 'right', 'top', 'bottom']) if (p[k] != null) card.style[k] = p[k] + 'px';
    if (V() && p.left == null && p.right == null) card.dataset.center = '1';
  }

  function img(url, { h: height, w: width, fit, focus } = {}) {
    const el = h('img'); el.src = url;
    if (height != null) el.style.height = height + 'px';
    if (width != null) el.style.width = width + 'px';
    if (height != null && width != null) { el.style.objectFit = fit || 'cover'; if (focus) el.style.objectPosition = focus; }
    return el;
  }

  function waveBars(clip, n, width, height, cls = '') {
    const w = h('div', 'wave'); const per = clip.peaks.length / n; const bars = [];
    w.style.height = height + 'px';
    const gap = n > 40 ? 4 : 3; w.style.gap = gap + 'px';
    for (let i = 0; i < n; i++) {
      const seg = clip.peaks.slice(Math.floor(i * per), Math.max(Math.floor((i + 1) * per), Math.floor(i * per) + 1));
      const v = Math.max(0, ...seg);
      const b = h('i', cls); b.style.height = Math.max(5, Math.round(Math.pow(v, 0.8) * height * 0.92)) + 'px';
      b.style.width = ((width - (n - 1) * gap) / n).toFixed(2) + 'px';
      w.append(b); bars.push(b);
    }
    return { w, bars };
  }

  function buildResult(r, stage) {
    const card = h('div', 'card');
    const obj = { r, card, update: () => {}, layout: null };
    const kind = r.kind;
    if (kind === 'image' && r.crop) {
      // Show only part of the image: crop = [x0, y0, x1, y1] as fractions. Sized by w (or h) once the image has decoded.
      const [x0, y0, x1, y1] = pick(r, 'crop');
      const box = h('div', 'pic'); box.style.cssText += 'position:relative;overflow:hidden;';
      const el = img(r.url); el.style.cssText += 'position:absolute;max-width:none;border-radius:0;';
      box.append(el); card.append(box, meta(r.label, r.meta));
      if (r.chip) card.append(h('div', 'chip' + (r.chipAccent ? ' accent' : ''), esc(r.chip)));
      obj.layout = () => {
        const ratio = ((y1 - y0) * el.naturalHeight) / ((x1 - x0) * el.naturalWidth);
        const W = pick(r, 'w', null) ?? pick(r, 'h', 560) / ratio; const H = W * ratio;
        const iw = W / (x1 - x0); const ih = iw * (el.naturalHeight / el.naturalWidth);
        box.style.width = W + 'px'; box.style.height = H + 'px';
        el.style.width = iw + 'px'; el.style.height = ih + 'px'; el.style.left = -x0 * iw + 'px'; el.style.top = -y0 * ih + 'px';
        card.querySelector('.meta').style.width = W + 'px';
      };
    } else if (kind === 'image') {
      card.append(img(r.url, { h: pick(r, 'h', r.w ? null : 560), w: pick(r, 'w', null), fit: r.fit, focus: r.focus }), meta(r.label, r.meta));
      if (r.chip) card.append(h('div', 'chip' + (r.chipAccent ? ' accent' : ''), esc(r.chip)));
    } else if (kind === 'sequence') {
      const height = pick(r, 'h', 480);
      const stack = h('div', 'stack');
      const frames = r.frames.map((f) => { const el = img(f.url, { h: height }); stack.append(el); return { ...f, img: el }; });
      const chip = h('div', 'chip'); const m = h('div', 'meta');
      card.append(stack, m, chip);
      obj.layout = () => { const w = Math.max(...frames.map((f) => f.img.getBoundingClientRect().width)); stack.style.width = w + 'px'; stack.style.height = height + 'px'; };
      obj.update = (t) => {
        let current = 0;
        frames.forEach((f, i) => { if (t >= f.at) current = i; });
        frames.forEach((f, i) => { const fade = i === 0 ? 1 : easeInOut((t - f.at) / 0.6); f.img.style.opacity = (i <= current + 1 ? fade : 0).toFixed(4); });
        const f = frames[current];
        chip.innerHTML = esc(f.chip || ''); chip.className = 'chip' + (current > 0 ? ' accent' : '');
        chip.style.display = f.chip ? '' : 'none';
        m.innerHTML = `<b>${esc(f.label || '')}</b><span>${esc(f.meta || '')}</span>`;
      };
    } else if (kind === 'grid' || kind === 'tiles') {
      const cell = pick(r, 'cell', kind === 'grid' ? 180 : 200);
      const grid = h('div', 'grid'); grid.style.gridTemplateColumns = `repeat(${pick(r, 'cols', r.items.length)}, ${cell}px)`;
      const cells = r.items.map((it) => {
        const c = h('div', 'cell');
        let inner;
        if (it.url) inner = img(it.url, { h: cell, w: cell, fit: it.fit, focus: it.focus });
        else {
          inner = h('div', 'pic'); inner.style.cssText += `width:${cell}px;height:${cell}px;display:flex;flex-direction:column;justify-content:center;padding:18px;gap:10px;`;
          if (it.wave) inner.append(waveBars(D.audio[it.wave], 22, cell - 36, Math.round(cell * 0.4), 'on').w);
          if (it.text) { const q = h('div', 'quote', esc(it.text)); q.style.fontSize = (it.size || 19) + 'px'; inner.append(q); }
        }
        c.append(inner); if (it.tag) c.append(h('div', 'tag', esc(it.tag))); grid.append(c); return c;
      });
      card.append(grid, meta(r.label, r.meta));
      obj.update = (t, at) => cells.forEach((c, i) => {
        appear(c, t, at + 0.15 + i * (r.stagger ?? 0.2), { dur: 0.55, dy: 10 });
        c.classList.toggle('pick', r.pickAt != null && t >= r.pickAt && i === r.pick);
      });
    } else if (kind === 'compare') {
      const height = pick(r, 'h', 420);
      const row = h('div', ''); row.style.cssText = 'display:flex;gap:16px;';
      const parts = r.items.map((it) => {
        const box = h('div', ''); box.style.position = 'relative';
        box.append(img(it.url, { h: height, w: pick(it, 'w', null), fit: it.fit, focus: it.focus }));
        if (it.chip) box.append(h('div', 'chip' + (it.accent ? ' accent' : ''), esc(it.chip)));
        box.append(meta(it.label, it.meta)); row.append(box); return { box, it };
      });
      card.append(row);
      obj.update = (t) => parts.forEach((p, i) => { if (i > 0 && p.it.at != null) appear(p.box, t, p.it.at, { dur: 0.7, dx: 26, dy: 0 }); });
    } else if (kind === 'wave') {
      const clip = D.audio[r.clip];
      const width = pick(r, 'w', 760);
      card.style.width = width + 'px'; card.style.padding = '26px 28px 20px';
      const head = meta(r.label, r.meta); head.style.margin = '0 0 14px';
      const { w, bars } = waveBars(clip, pick(r, 'bars', 96), width - 56 - 12, 130);
      w.style.padding = '0 6px';
      const cue = h('div', 'cue'); if (pick(r, 'cueSize')) cue.style.fontSize = pick(r, 'cueSize') + 'px';
      card.append(head, w, cue);
      obj.update = (t) => {
        const local = r.audioAt != null ? t - r.audioAt : -1;
        const prog = r.audioAt != null ? clamp(local / clip.duration) : (r.staticProgress ?? 0);
        bars.forEach((b, i) => b.classList.toggle('on', i / bars.length < prog));
        let text = '';
        if (r.cues) { const c = r.cues.filter((c) => local >= c.start - 0.1).pop(); text = c ? esc(c.text) : ''; }
        else if (r.quote) text = esc(r.quote);
        if (cue.innerHTML !== text) cue.innerHTML = text;
      };
    } else if (kind === 'transcript') {
      const width = pick(r, 'w', 800);
      card.style.width = width + 'px'; card.style.padding = '22px 26px';
      const head = meta(r.label, r.meta); head.style.margin = '0 0 10px';
      card.append(head);
      const rows = r.lines.map((ln) => {
        const sp = (r.speakerLabel || 'speaker {n}').replace('{n}', ln.speaker);
        const row = h('div', 'tline', `<span class="t">${ln.t != null ? `[${ln.t.toFixed(1)} s]` : ''}</span><span class="sp sp${Number(ln.speaker) % 3 || 0}">${esc(sp)}</span><span class="tt">${esc(ln.text)}</span>`);
        card.append(row); return { row, ln };
      });
      obj.update = (t) => {
        if (r.stagger || r.audioAt == null) { rows.forEach((x, i) => appear(x.row, t, r.at + 0.25 + i * (r.stagger || 0.35), { dur: 0.5, dy: 10 })); return; }
        const local = t - r.audioAt;
        let active = -1; rows.forEach((x, i) => { if (local >= x.ln.t) active = i; });
        rows.forEach((x, i) => {
          appear(x.row, t, r.audioAt + x.ln.t, { dur: 0.5, dy: 10 });
          if (i < active) x.row.style.opacity = (0.5 * Number(x.row.style.opacity)).toFixed(3);
        });
      };
    } else if (kind === 'stats') {
      card.style.width = pick(r, 'w', 640) + 'px'; card.style.padding = '24px 28px';
      const box = h('div', 'stats', r.title ? `<div class="title">${esc(r.title)}</div>` : '');
      const max = Math.max(...r.rows.map((x) => x.value)) || 1;
      const dec = r.decimals ?? 1; const unit = r.unit ?? ' s';
      const rows = r.rows.map((x, i) => {
        const row = h('div', 'row' + (x.alt ?? i > 0 ? ' alt' : ''), `<span>${esc(x.label)}</span><div class="barbg"><div class="barfg"></div></div><span class="num">${x.value.toFixed(dec)}${esc(unit)}</span>`);
        box.append(row); return { fg: row.querySelector('.barfg'), v: x.value / max };
      });
      card.append(box); if (r.meta || r.label) card.append(meta(r.label, r.meta));
      obj.update = (t, at) => rows.forEach((x, i) => { x.fg.style.width = (100 * x.v * ease((t - at - 0.3 - i * 0.25) / 1.1)).toFixed(2) + '%'; });
    } else if (kind === 'lines') {
      card.style.width = pick(r, 'w', 760) + 'px'; card.style.padding = '22px 26px';
      if (r.title) { const tt = h('div', 'stats'); tt.innerHTML = `<div class="title">${esc(r.title)}</div>`; tt.style.marginBottom = '12px'; card.append(tt); }
      const box = h('div', 'lines'); if (pick(r, 'size')) box.style.fontSize = pick(r, 'size') + 'px';
      const rows = r.lines.map((l) => { const e = h('div', 'ln2', esc(l) || '&nbsp;'); box.append(e); return e; });
      card.append(box); if (r.meta || r.label) card.append(meta(r.label, r.meta));
      obj.update = (t, at) => rows.forEach((e, i) => appear(e, t, at + 0.2 + i * (r.stagger ?? 0.12), { dur: 0.4, dy: 6 }));
    } else if (kind === 'quote') {
      card.style.width = pick(r, 'w', 620) + 'px'; card.style.padding = '26px 30px';
      const q = h('div', 'quote', esc(r.text)); if (pick(r, 'size')) q.style.fontSize = pick(r, 'size') + 'px';
      card.append(q, meta(r.label, r.meta));
    }
    place(card, r);
    stage.append(card);
    return obj;
  }

  // Layout check: report anything that overflows, so the renderer can warn.
  function check() {
    const problems = [];
    const stage = document.getElementById('stage').getBoundingClientRect();
    const room = els.codewrap.clientWidth - 70 - 16;
    beats.forEach((b) => {
      const probe = h('span', ''); probe.style.cssText = `font:${getComputedStyle(b.el).font};visibility:hidden;position:absolute;white-space:pre;`;
      document.body.append(probe);
      b.code.split('\n').forEach((line, i) => { probe.textContent = line; if (probe.getBoundingClientRect().width > room) problems.push(`code line ${i + 1} too wide in beat at ${b.at}s (${line.length} chars): ${line.slice(0, 50)}`); });
      probe.remove();
    });
    els.termRows.forEach((r) => { r.el.style.display = 'block'; if (r.el.scrollWidth > r.el.clientWidth + 1) problems.push(`terminal line clipped: ${r.el.textContent.slice(0, 70)}`); });
    els.tabs.forEach((tab) => { if (tab.getBoundingClientRect().right > els.editor.getBoundingClientRect().right - 10) problems.push(`editor tab cut off: ${tab.textContent}`); });
    results.forEach((x) => {
      x.card.style.visibility = 'visible';
      const b = x.card.getBoundingClientRect();
      if (x.card.dataset.center) x.card.style.left = Math.round((stage.width - b.width) / 2) + 'px';
      const bb = x.card.getBoundingClientRect();
      const name = x.r.label || x.r.kind;
      if (bb.left < 30 || bb.top < 30 || bb.right > stage.width - 30 || bb.bottom > stage.height - 30) problems.push(`card "${name}" outside the frame (${Math.round(bb.left)},${Math.round(bb.top)},${Math.round(bb.right)},${Math.round(bb.bottom)})`);
      x.card.querySelectorAll('.meta b, .meta span, .ln2, .stats .row > span:first-child').forEach((e) => { if (e.scrollWidth > e.clientWidth + 1) problems.push(`text clipped in card "${name}": ${e.textContent.slice(0, 50)}`); });
    });
    const fs = parseFloat(getComputedStyle(els.headline).fontSize);
    [...els.headline.children].forEach((e) => { if (e.scrollWidth > e.clientWidth + 1 || e.getBoundingClientRect().height > fs * 1.6) problems.push(`headline line too long: ${e.textContent}`); });
    const term = els.term.getBoundingClientRect();
    results.forEach((x) => { const b = x.card.getBoundingClientRect(); if (b.bottom > term.top + 4 && b.top < term.bottom && b.right > term.left && b.left < term.right) problems.push(`card "${x.r.label || x.r.kind}" covers the terminal`); });
    const bodyBottom = els.body.getBoundingClientRect().bottom;
    const stepsTop = els.stepRows.length ? els.steps.getBoundingClientRect().top : els.footer.getBoundingClientRect().top;
    if (!V() && bodyBottom > stepsTop - 20) problems.push(`body text (${Math.round(bodyBottom)}) runs into the steps (${Math.round(stepsTop)})`);
    if (els.body.scrollWidth > els.body.clientWidth + 1) problems.push('body text overflows its column');
    if (V() && bodyBottom > els.editor.getBoundingClientRect().top - 16) problems.push(`body text (${Math.round(bodyBottom)}) runs into the editor`);
    if (V() && els.stepRows.length && els.steps.getBoundingClientRect().top < els.editor.getBoundingClientRect().bottom + 12) problems.push('steps run into the editor');
    if (els.eyebrow.getBoundingClientRect().height > 40) problems.push(`eyebrow wraps: ${P.eyebrow}`);
    if (els.notice && els.notice.getBoundingClientRect().right > (V() ? stage.width - 60 : els.editor.getBoundingClientRect().left - 10)) problems.push(`notice too long: ${P.notice}`);
    if (els.footer.getBoundingClientRect().right > (V() ? stage.width - 60 : els.editor.getBoundingClientRect().left - 10)) problems.push(`footer too long: ${P.footer}`);
    return problems;
  }

  function renderBeat(b, t) {
    const [t0, t1] = b.type;
    const total = b.cost[b.cost.length - 1];
    const target = t <= t0 ? 0 : t >= t1 ? total : (total * (t - t0)) / (t1 - t0);
    let n = 0; while (n < b.code.length && b.cost[n + 1] <= target) n++;
    const typing = t < t1;
    const caretOn = typing || Math.floor((t - t1) * M.caretHz) % 2 === 0;
    const key = n * 2 + (caretOn ? 1 : 0);
    if (key !== b.rendered) {
      b.rendered = key;
      let left = n; let html = '';
      for (const [text, cls] of b.toks) {
        if (left <= 0) break;
        const part = text.slice(0, left); left -= part.length;
        html += cls ? `<span class="${cls}">${esc(part)}</span>` : esc(part);
      }
      if (caretOn) html += '<span class="caret"></span>';
      // Re-balance spans across line breaks so every line is valid HTML.
      let open = '';
      b.el.innerHTML = html.split('\n').map((line, i) => {
        const fixed = open + line;
        const opens = fixed.match(/<span class="[a-z]+">/g) || [];
        const unclosed = opens.length - (fixed.match(/<\/span>/g) || []).length;
        open = unclosed > 0 ? opens[opens.length - 1] : '';
        return `<div class="ln"><span class="no">${i + 1}</span><span class="tx">${fixed}${unclosed > 0 ? '</span>' : ''}</span></div>`;
      }).join('');
    }
    // Keep the caret in view: scroll once typing passes the visible lines.
    const typedLines = b.code.slice(0, n).split('\n').length;
    const visible = Math.floor((els.codewrap.clientHeight - 30) / LH);
    const lineProgress = typedLines - 1 + (n > 0 ? 0.5 : 0);
    const offset = Math.max(0, lineProgress - (visible - 2)) * LH;
    b.el.style.transform = `translateY(${-offset.toFixed(1)}px)`;
  }

  function renderAt(t) {
    const e = M.enter;
    appear(els.eyebrow, t, 0.1, { dur: 0.7, dy: e * 0.45 });
    appear(els.headline, t, 0.25, { dur: 0.9, dy: e });
    appear(els.body, t, 0.6, { dur: 0.9, dy: e * 0.8 });
    appear(els.steps, t, 0.9, { dur: 0.8, dy: e * 0.65 });
    appear(els.footer, t, 1.0, { dur: 0.8, dy: 0 });
    if (els.notice) appear(els.notice, t, 1.0, { dur: 0.8, dy: 0 });
    appear(els.editor, t, 0.35, V() ? { dur: 0.9, dy: e * 1.4 } : { dur: 0.9, dy: 0, dx: e * 1.6 });

    let step = -1; (P.stepAt || []).forEach((s, i) => { if (t >= s) step = i; });
    els.stepRows.forEach((row, i) => { row.classList.toggle('on', i === step); row.style.opacity = i === step ? '1' : i < step ? '0.62' : '0.45'; });

    // Code beats: the latest beat is shown; the previous one is hidden as it starts.
    let current = 0; beats.forEach((b, i) => { if (t >= b.at) current = i; });
    beats.forEach((b, i) => {
      if (i === current) { b.el.style.opacity = ease((t - b.at) / 0.35).toFixed(3); renderBeat(b, t); } else b.el.style.opacity = '0';
    });
    els.tabs.forEach((tab, i) => tab.classList.toggle('on', i === (beats[current]?.tab ?? 0)));

    // Terminal: the newest two lines since the current beat started.
    const since = beats[current]?.at ?? 0;
    const shown = els.termRows.filter((r) => t >= r.at && r.at >= since && (r.until == null || t < r.until));
    const last = shown.slice(-2);
    els.termRows.forEach((r) => {
      const idx = last.indexOf(r);
      r.el.style.display = idx >= 0 ? 'block' : 'none';
      if (idx >= 0) appear(r.el, t, r.at, { dur: 0.35, dy: 6 });
    });

    let dim = 0;
    results.forEach((x) => {
      const p = appear(x.card, t, x.r.at, { dur: 0.8, dy: e * 1.5, until: x.r.until ?? null });
      if (p > 0) x.update(t, x.r.at);
      if (x.r.dim !== false) dim = Math.max(dim, p);
    });
    els.codewrap.style.opacity = (1 - 0.45 * dim).toFixed(3);
  }

  window.setup = setup;
  window.renderAt = renderAt;
})();
