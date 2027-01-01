'use strict';
// 그림 코드를 돌려서, 붓이 지나간 자리를 차례대로 적어 앱이 읽을 묶음(JMD1)으로 만든다.
// 묶음 안에서 같은 선과 면은 한 번만 적고 번호로 부른다. 좌표는 100분의 1칸까지 적는다.
const EXPORT = (() => {
  // ---- SVG 길 글을 M L Q C Z 만 남긴 절대 좌표로 바꾼다
  const wrong = new Set(); // 잘못 적힌 길. 브라우저처럼 거기서 멈추고, 무엇이 잘못됐는지 알린다
  function read(d) { const out = []; try { walkPath(d, out); } catch (e) { wrong.add(e.message); } return out; }
  function walkPath(d, out) {
    const n = /[MmLlHhVvQqTtCcSsAaZz]|[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/g; let i = 0, x = 0, y = 0, sx = 0, sy = 0, px = 0, py = 0, cmd = '', last = '';
    const s = d; n.lastIndex = 0; const word = () => { const m = n.exec(s); return m && m[0]; };
    const num = () => { const w = word(); if (w == null || /[A-Za-z]/.test(w)) throw new Error('숫자가 아님: ' + w + ' ← ' + d); return parseFloat(w); };
    const flag = () => { let p = n.lastIndex; while (/[\s,]/.test(s[p])) p++; if (!/[01]/.test(s[p])) throw new Error('깃발이 아님 ' + d); n.lastIndex = p + 1; return +s[p]; };
    const put = (v, ...c) => { out.push([v, ...c]); };
    while (true) {
      const at = n.lastIndex, w = word(); if (w == null) break; if (/[A-Za-z]/.test(w)) cmd = w; else n.lastIndex = at; const rel = cmd === cmd.toLowerCase(), ox = rel ? x : 0, oy = rel ? y : 0;
      switch (cmd.toUpperCase()) {
        case 'M': x = ox + num(); y = oy + num(); sx = x; sy = y; put('M', x, y); cmd = rel ? 'l' : 'L'; last = 'M'; continue;
        case 'L': x = ox + num(); y = oy + num(); put('L', x, y); break;
        case 'H': x = ox + num(); put('L', x, y); break;
        case 'V': y = oy + num(); put('L', x, y); break;
        case 'Q': { px = ox + num(); py = oy + num(); x = ox + num(); y = oy + num(); put('Q', px, py, x, y); break; }
        case 'T': { if ('QT'.includes(last)) { px = 2 * x - px; py = 2 * y - py; } else { px = x; py = y; } x = ox + num(); y = oy + num(); put('Q', px, py, x, y); break; }
        case 'C': { const a = ox + num(), b = oy + num(); px = ox + num(); py = oy + num(); x = ox + num(); y = oy + num(); put('C', a, b, px, py, x, y); break; }
        case 'S': { const a = 'CS'.includes(last) ? 2 * x - px : x, b = 'CS'.includes(last) ? 2 * y - py : y; px = ox + num(); py = oy + num(); x = ox + num(); y = oy + num(); put('C', a, b, px, py, x, y); break; }
        case 'A': { const rx = num(), ry = num(), turn = num(), big = flag(), way = flag(), X = ox + num(), Y = oy + num(); arc(x, y, rx, ry, turn, big, way, X, Y, put); x = X; y = Y; break; }
        case 'Z': put('Z'); x = sx; y = sy; break;
        default: throw new Error('모르는 글자 ' + cmd + ' ← ' + d);
      }
      last = cmd.toUpperCase();
    }
  }
  function arc(x1, y1, rx, ry, turn, big, way, x2, y2, put) { // 둥근 선을 3차 곡선 몇 개로
    if (x1 === x2 && y1 === y2) return; rx = Math.abs(rx); ry = Math.abs(ry); if (!rx || !ry) return put('L', x2, y2);
    const f = turn * Math.PI / 180, c = Math.cos(f), s = Math.sin(f), dx = (x1 - x2) / 2, dy = (y1 - y2) / 2, a = c * dx + s * dy, b = -s * dx + c * dy, l = a * a / (rx * rx) + b * b / (ry * ry); if (l > 1) { rx *= Math.sqrt(l); ry *= Math.sqrt(l); }
    const q = Math.sqrt(Math.max(0, (rx * rx * ry * ry - rx * rx * b * b - ry * ry * a * a) / (rx * rx * b * b + ry * ry * a * a))) * (big === way ? -1 : 1), cx1 = q * rx * b / ry, cy1 = -q * ry * a / rx, cx = c * cx1 - s * cy1 + (x1 + x2) / 2, cy = s * cx1 + c * cy1 + (y1 + y2) / 2;
    const t0 = Math.atan2((b - cy1) / ry, (a - cx1) / rx); let dt = Math.atan2((-b - cy1) / ry, (-a - cx1) / rx) - t0; if (way && dt < 0) dt += 2 * Math.PI; if (!way && dt > 0) dt -= 2 * Math.PI;
    const n = Math.ceil(Math.abs(dt) / (Math.PI / 2) - 1e-6), h = dt / n, k = 4 / 3 * Math.tan(h / 4), P = t => { const X = rx * Math.cos(t), Y = ry * Math.sin(t); return [cx + c * X - s * Y, cy + s * X + c * Y]; }, V = t => { const X = -rx * Math.sin(t), Y = ry * Math.cos(t); return [c * X - s * Y, s * X + c * Y]; };
    for (let i = 0; i < n; i++) { const a0 = t0 + i * h, a1 = a0 + h, [p, r] = P(a0), [u, v] = V(a0), [e, g] = i === n - 1 ? [x2, y2] : P(a1), [m, o] = V(a1); put('C', p + k * u, r + k * v, e - k * m, g - k * o, e, g); }
  }
  const round = v => { const r = Math.round(v * 100); if (Math.abs(r) > 32767) throw new Error('너무 큰 좌표 ' + v); return r; };

  // ---- 그림 묶음 하나
  function bundle() {
    const paths = [], pathNo = new Map(), colors = [], colorNo = new Map(), drawings = [];
    function path(d) {
      let no = pathNo.get(d); if (no != null) return no; const l = read(d).map(([v, ...c]) => [v, ...c.map(round)]), key = l.map(x => x.join(',')).join(';'); no = pathNo.get('#' + key);
      if (no == null) { no = paths.length; paths.push(l); pathNo.set('#' + key, no); } pathNo.set(d, no); return no;
    }
    const color = c => { let n = colorNo.get(c); if (n == null) { n = colors.length; colors.push(c); colorNo.set(c, n); } return n; };
    color('ink');

    // ---- 스탬프의 붓: art.js 의 pen 과 똑같이 움직이되, 그리는 대신 적는다
    const CAP = { butt: 0, round: 1, square: 2 };
    function rec(detail) {
      let w0 = 1; const ops = [], kept = [], sure = (w, d) => { if (w > 0 && w < 1e3) return w0 = w; wrong.add(`굵기 ${w} 대신 ${w0} ← ${d}`); return w0; }; // 굵기를 잘못 적으면 캔버스는 바로 앞의 굵기를 쓴다
      const g = { save() { kept.push(w0); ops.push(['save']); }, restore() { w0 = kept.pop(); ops.push(['back']); }, translate(x, y) { ops.push(['move', x, y]); }, rotate(a) { ops.push(['turn', a * 180 / Math.PI]); }, scale(x, y = x) { ops.push(['size', x, y]); }, setLineDash(l) { ops.push(['dash', l[0] || 0, l[1] || 0]); } };
      const k = { detail, g, sky: fn => { ops.push(['sky']); fn(); ops.push(['back']); }, f: d => ops.push(['fill', path(d), 0]), x: d => ops.push(['cut', path(d)]), l: (d, w = 1, cap = 'butt') => ops.push(['line', path(d), sure(w * (detail ? 1 : 1.5), d), CAP[cap], 0]), xl: (d, w = 1) => ops.push(['cutline', path(d), sure(w * (detail ? 1 : 1.4), d)]),
        h: (d, w = 1.7) => ops.push(['halo', path(d), sure(w * 2, d)]), clip: (d, fn) => { g.save(); ops.push(['clip', path(d)]); fn(); g.restore(); }, move: (x, y, s, fn) => { g.save(); g.translate(x, y); g.scale(s, s); fn(); g.restore(); } };
      return [k, ops];
    }
    const draw = (name, art, seed, detail) => { const [k, ops] = rec(detail); art(k, SEAL.rnd(seed)); drawings.push([name, ops]); };

    // ---- 배지의 SVG 를 같은 꼴로
    function svg(name, text) {
      const box = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), ops = []; box.innerHTML = text;
      const num = s => s.trim().split(/[\s,]+/).map(Number);
      const walk = el => { for (const e of el.children) {
        if (e.tagName === 'g') { ops.push(['save']); for (const [, t, v] of (e.getAttribute('transform') || '').matchAll(/(\w+)\(([^)]*)\)/g)) { const a = num(v); if (t === 'translate') ops.push(['move', a[0], a[1] || 0]); else if (t === 'rotate') ops.push(['turn', a[0]]); else if (t === 'scale') ops.push(['size', a[0], a[1] ?? a[0]]); else throw new Error(t); } if (e.dataset.clip) ops.push(['clip', path(e.dataset.clip)]); walk(e); ops.push(['back']); continue; }
        if (e.tagName !== 'path') throw new Error('모르는 조각 ' + e.tagName); const d = e.getAttribute('d'), f = e.getAttribute('fill'), s = e.getAttribute('stroke'), no = path(d), a = f && f !== 'none' ? ['fill', no, color(f)] : null, b = s && s !== 'none' ? ['line', no, +(e.getAttribute('stroke-width') || 1), CAP[e.getAttribute('stroke-linecap') || 'butt'], color(s)] : null;
        ops.push(...(e.getAttribute('paint-order') === 'stroke' ? [b, a] : [a, b]).filter(Boolean)); } };
      walk(box); drawings.push([name, ops]);
    }

    const OP = { fill: 1, cut: 2, line: 3, cutline: 4, halo: 5, save: 6, back: 7, move: 8, turn: 9, size: 10, clip: 11, sky: 12, dash: 13 }, VERB = { M: 0, L: 1, Q: 2, C: 3, Z: 4 };
    function bytes(room = 1 << 19) {
      const b = new Uint8Array(room), v = new DataView(b.buffer); let p = 0; const u8 = x => { v.setUint8(p, x); p++; }, i16 = x => { v.setInt16(p, x); p += 2; }, u16 = x => { if (x > 65535) throw new Error('넘침 ' + x); v.setUint16(p, x); p += 2; }, i32 = x => { v.setInt32(p, x); p += 4; }, f32 = x => { v.setFloat32(p, x); p += 4; }, str = s => { const e = new TextEncoder().encode(s); u16(e.length); b.set(e, p); p += e.length; }, wide = x => { const n = Math.round(x * 100); if (n < 0) throw new Error('굵기 ' + x); u16(n); };
      for (const c of 'JMD1') u8(c.charCodeAt(0)); u16(colors.length); colors.forEach(str);
      i32(paths.length); for (const l of paths) { u16(l.length); for (const [c] of l) u8(VERB[c]); for (const [, ...c] of l) c.forEach(i16); }
      i32(drawings.length); for (const [name, ops] of drawings) { str(name); const at = p; i32(0); for (const [o, ...a] of ops) { u8(OP[o]); switch (o) { case 'fill': i32(a[0]); u8(a[1]); break; case 'cut': case 'clip': i32(a[0]); break; case 'line': i32(a[0]); wide(a[1]); u8(a[2]); u8(a[3]); break; case 'cutline': case 'halo': i32(a[0]); wide(a[1]); break; case 'move': case 'size': f32(a[0]); f32(a[1]); break; case 'turn': f32(a[0]); break; case 'dash': wide(a[0]); wide(a[1]); break; } } v.setInt32(at, p - at - 4); }
      return b.slice(0, p);
    }
    return { draw, svg, bytes, about: () => ({ 그림: drawings.length, 선과면: paths.length, 색: colors, 명령: drawings.reduce((a, d) => a + d[1].length, 0) }) };
  }

  // ---- 절 하나의 그림: 스탬프(작은 것과 큰 것)와 보물 스탬프들. t: { n, art, seed, things: [{ x, v, seed }] }. x는 things.js 의 보물 한 점
  const seedOf = text => (SEAL.hash(text) >>> 0) || 1;
  function temple(p, t) {
    const art = ART[t.art] || KIND[t.art]; if (!art) throw new Error('없는 그림: ' + t.art);
    p.draw(`t${t.n}`, art, seedOf(t.seed), false); p.draw(`t${t.n}+`, art, seedOf(t.seed), true);
    things(p, t);
  }
  const things = (p, t) => { for (const { x, v, seed } of t.things) { x.v = v; p.draw(`i${x[4]}`, THING.of(x), seedOf(seed || x[4]), false); } };
  // ---- 절마다의 것이 아닌 그림: 빙고 칸과 배지
  function shared(p) {
    for (const [c, art] of Object.entries(CELL)) p.draw(`c${c}`, art, SEAL.hash(c) >>> 0, false);
    for (const id of ['p0', 'p1', 'p2', 'p3', 'all', 'bingo', 'season']) CREST.pieces(id).forEach((q, k) => { p.svg(`b${id}/${k}/${q.i}/on`, q.on); p.svg(`b${id}/${k}/${q.i}/off`, q.off); });
    for (const name of Object.keys(BEAST)) if (name !== '_') { const b = CREST.beast(name); p.svg(`beast/${name}/on`, b.on); p.svg(`beast/${name}/off`, b.off); }
    SCENE.VIEW.forEach((v, i) => { for (const small of [0, 1]) for (const tall of [0, 1]) { if (v.back) p.svg(`season/${i}/back/${small}${tall}`, v.back(!!small, !!tall)); for (const face of [0, 1]) p.svg(`season/${i}/front/${small}${tall}${face}`, v.front(!!small, !!tall, !!face)); } });
    p.svg('eave', CREST.eave(312));
  }
  const base64 = b => { let s = ''; for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode(...b.subarray(i, i + 32768)); return btoa(s); };
  return { bundle, temple, shared, base64, read, wrong: () => [...wrong] };
})();
