'use strict';
// 단청 배지 일곱 가지. part(on, i) 가 한 칸(절 하나)을 그린다. 다녀온 만큼 색이 들어가고, 다 이루면 가운데 띠 동물까지 칠해진다
const CREST = (() => {
  const { W, pet, el, g, rot, circ, at2, n2 } = DAN, OFF = '#B9B0A2', PAPER = '#FFFDF9';
  const RAMP = { a: ['@a0', '@a1', '@a2', '@a3'], b: ['@b0', '@b1', '@b2', '@b3'], c: ['@c0', '@c1', '@c2'], y: ['@y0', '@y1', '@y2'] }; // 해마다 바뀌는 색은 이름으로 남기고, 앱이 그 해의 색으로 칠한다
  // 배지 하나를 그리는 차례대로 조각낸다. i 는 몇 번째 칸인지(-1 이면 배지를 다 이루었는지에 따른다), on 은 칠한 것, off 는 밑그림
  function pieces(id) {
    const C = { k: DAN.K, w: W, g: '@gold' }; for (const f of 'abcy') RAMP[f].forEach((v, i) => C[f + i] = v);
    const clip = (d, s) => `<g data-clip="${d}">${s}</g>`;
    const line = (d, w = .7) => el(d, { fill: 'none', stroke: OFF, 'stroke-width': w, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }), body = (d, w = .8) => el(d, { fill: PAPER, stroke: OFF, 'stroke-width': w, 'stroke-linejoin': 'round' }), fill = (d, c) => el(d, { fill: C[c] || c }), ln = (d, c, w) => el(d, { fill: 'none', stroke: C[c] || c, 'stroke-width': w, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' });
    const petal = (a, b, w, c, on, k = 1) => on ? fill(pet(a, b, w), 'g') + fill(pet(a, b - .95 * k, w - .75 * k), 'w') + fill(pet(a, b - 1.95 * k, w - 1.5 * k), c + 2) + (w > 3.4 ? fill(pet(a, b - (b - a) * .2 - .4, w * .6), c + 1) + fill(pet(a, b - (b - a) * .44, w * .3), c + 0) : '') : body(pet(a, b, w)) + (w > 3.4 ? line(pet(a, b - (b - a) * .24, w * .55), .55) : '');
    const disc = (x, y, r, c, on) => on ? fill(circ(x, y, r), 'g') + fill(circ(x, y, r - 1.1), 'w') + fill(circ(x, y, r - 2), c) : body(circ(x, y, r));
    const many = (n, f, o0 = 0) => [...Array(n)].map((_, i) => rot(o0 + i * 360 / n, f(i))).join('');
    const T = {
      p0: { n: 3, part: on => rot(60, petal(18, 41, 8, 'c', on)) + (on ? fill(circ(0, -29.5, 23.5), 'g') + fill(circ(0, -29.5, 22.4), 'b0') + ln(circ(0, -29.5, 20.7), 'b1', .8) : body(circ(0, -29.5, 23.5)) + line(circ(0, -29.5, 20.8), .5)) + [[74, 19, 6.6], [-74, 19, 6.6], [40, 24, 7.9], [-40, 24, 7.9], [0, 28, 8.8]].map(([a, h, w]) => g(`translate(0 -21) rotate(${a})`, petal(0, h, w, 'a', on))).join('') },
      p1: { n: 5, wedge: 1, part: on => (on ? fill(circ(0, -32, 20), 'g') + fill(circ(0, -32, 18.9), 'b0') : body(circ(0, -32, 20))) + petal(17, 50, 14, 'a', on) + (on ? [-56, -28, 0, 28, 56].map(a => g(`translate(0 -34) rotate(${a})`, ln('M0-7.6V-9.8', 'w', 1))).join('') + fill(circ(0, -34, 6), 'g') + fill(circ(0, -34, 5.1), 'y2') + fill(circ(0, -34, 3.3), 'w') : body(circ(0, -34, 5.6))) },
      p2: { n: 4, part: on => rot(45, petal(16, 43.5, 9, 'a', on)) + (() => { const A = pet(14, 54, 19.5), B = pet(14, 51.8, 17.7), sc = []; for (let r = 0; r < 5; r++) for (let i = -3; i <= 3; i++) sc.push([i * 9 + (r % 2 ? 4.5 : 0), -38.5 + r * 4.8]); return on ? fill(A, 'g') + fill(pet(14, 53, 18.7), 'w') + clip(B, fill('M-30-60H30V0H-30Z', 'c0') + fill(circ(0, -44.3, 3.5), 'y2') + sc.map(([x, y]) => fill(circ(x, y, 5.2), 'w') + fill(circ(x, y, 4.5), 'c1') + fill(circ(x, y, 3), 'w') + fill(circ(x, y, 2.3), 'c2')).join('')) : body(A) + clip(B, line(circ(0, -44.3, 3.5), .6) + sc.map(([x, y]) => body(circ(x, y, 4.9), .55) + line(circ(x, y, 2.5), .5)).join('')); })() },
      p3: { n: 33, part: (on, i) => petal(23, 54, 4.9, 'abc'[i % 3], on, .9) },
      all: { n: 4, layers: () => { const L = [[[11.25, 33.75, 56.25, 78.75], 24, 55.5, 5.6, 'y'], [[45, 90], 20, 53, 10, 'b'], [[22.5, 67.5], 18, 50, 13, 'a'], [[0, 45], 18, 36.5, 5.4, 'c'], [[22.5, 67.5], 18, 34.5, 5.4, 'c']]; const one = ([A, a, b, w, c], i, on) => A.map(x => rot(i * 90 + x, petal(a, b, w, c, on))).join(''); return L.flatMap(l => [0, 1, 2, 3].map(i => ({ i, on: one(l, i, true), off: one(l, i, false) }))); } },
      season: { n: 4, off: -45, part: (on, i) => on ? fill(circ(0, -37.3, 21.3), 'g') + fill(circ(0, -37.3, 20.2), 'w') // 칠한 칸 안에는 그때 간 세계유산 절이 들어간다. 앱이 season.js 의 그림과 절 그림을 겹쳐 그린다
        : body(circ(0, -35.5, 20)) + line(circ(0, -35.5, 17.9), .5) + g(`translate(0 -40.3) rotate(${45 - i * 90}) scale(.86)`, SCENE.mark(i, body, line)), under: on => many(4, () => petal(18, 42, 8, 'a', on)) },
      bingo: { n: 16, flat: 1, under: on => { const b = r => { const q = 9; return `M${-r + q} ${-r}H${r - q}A${q} ${q} 0 0 1 ${r} ${-r + q}V${r - q}A${q} ${q} 0 0 1 ${r - q} ${r}H${-r + q}A${q} ${q} 0 0 1 ${-r} ${r - q}V${-r + q}A${q} ${q} 0 0 1 ${-r + q} ${-r}Z`; }; return on ? fill(b(48.5), 'g') + fill(b(47.3), 'a0') + fill('M-28-28H28V28H-28Z', 'b0') + [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => g(`translate(${x * 21.3} ${y * 21.3})`, many(4, () => fill(pet(.6, 4.9, 1.7), 'b2'), 45) + fill(circ(0, 0, 1.1), 'y1'))).join('') : body(b(48.5)) + line('M-27.5-27.5H27.5V27.5H-27.5Z', .6); }, part: (on, i) => { const pos = [[0, 0], [1, 0], [2, 0], [3, 0], [4, 0], [4, 1], [4, 2], [4, 3], [4, 4], [3, 4], [2, 4], [1, 4], [0, 4], [0, 3], [0, 2], [0, 1]][i], x = (pos[0] - 2) * 18.3, y = (pos[1] - 2) * 18.3, c = 'bac'[(pos[0] + pos[1] * 2) % 3], h = 8.5, box = `M${-h + 2.5} ${-h}H${h - 2.5}Q${h} ${-h} ${h} ${-h + 2.5}V${h - 2.5}Q${h} ${h} ${h - 2.5} ${h}H${-h + 2.5}Q${-h} ${h} ${-h} ${h - 2.5}V${-h + 2.5}Q${-h} ${-h} ${-h + 2.5} ${-h}Z`, n = [6, 4, 8][(pos[0] + pos[1]) % 3], w = [2.9, 3.5, 2.3][(pos[0] + pos[1]) % 3]; return g(`translate(${n2(x)} ${n2(y)})`, on ? fill(box, 'g') + g('scale(.9)', fill(box, c + 1)) + many(n, () => fill(pet(1, 7.2, w), 'w') + fill(pet(1, 6, w * .68), c + 2)) + fill(circ(0, 0, 1.9), 'y1') : body(box, .7) + many(n, () => line(pet(1.2, 6.8, w * .9), .5)) + line(circ(0, 0, 1.5), .5)); } },
    }[id], half = 180 / T.n, wd = `M0 0L${at2(95, -half).join(' ')}L${at2(130, 0).join(' ')}L${at2(95, half).join(' ')}Z`, out = [];
    if (T.under) out.push({ i: -1, on: T.under(true), off: T.under(false) });
    if (T.layers) out.push(...T.layers()); else for (let i = 0; i < T.n; i++) { const one = on => T.flat ? T.part(on, i) : rot((T.off || 0) + i * 360 / T.n, T.wedge ? clip(wd, T.part(on, i)) : T.part(on, i)); out.push({ i, on: one(true), off: one(false) }); }
    return out;
  }
  // 가운데 띠 동물. 다 이루면 칠해진다
  function beast(name) {
    const C = { k: DAN.K, w: W, g: '@gold' }; for (const f of 'abcy') RAMP[f].forEach((v, i) => C[f + i] = v); const q = 20.8, clip = (d, s) => `<g data-clip="${d}">${s}</g>`;
    const line = (d, w = .7) => el(d, { fill: 'none', stroke: OFF, 'stroke-width': w, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }), body = (d, w = .8) => el(d, { fill: PAPER, stroke: OFF, 'stroke-width': w, 'stroke-linejoin': 'round' }), fill = (d, c) => el(d, { fill: C[c] || c }), ln = (d, c, w) => el(d, { fill: 'none', stroke: C[c] || c, 'stroke-width': w, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' });
    const face = won => clip(circ(0, 0, won ? q : 21.3), g('scale(.845)', BEAST[name].map(([d, c, l]) => won ? l ? ln(d, c, l) : fill(d, c) : l ? line(d, .75) : c === 'w' ? '' : body(d, .75)).join('')));
    return { on: fill(circ(0, 0, 25.6), 'g') + fill(circ(0, 0, 24.7), 'a0') + [...Array(30)].map((_, i) => { const [x, y] = at2(23.1, i * 12); return fill(circ(x, y, .88), 'y2'); }).join('') + fill(circ(0, 0, 21.6), 'g') + fill(circ(0, 0, q), 'w') + face(true), off: body(circ(0, 0, 25.6)) + line(circ(0, 0, 21.6), .6) + face(false) };
  }
  // 자랑하는 그림의 맨 위: 처마 끝 단청
  function eave(w) {
    const Y = RAMP, n = 13, u = w / n, down = (x, h, z) => pet(0, h, z).replace(/(-?[\d.]+) (-?[\d.]+)/g, (_, a, b) => `${n2(+a + x)} ${n2(-b - 4)}`), one = (x, h, k, z) => el(down(x, h, z), { fill: '#C79638' }) + el(down(x, h - 1, z - .8), { fill: W }) + el(down(x, h - 2.4, z - 1.9), { fill: Y[k][2] }) + el(down(x, h * .76, z * .62), { fill: Y[k][1] }) + el(down(x, h * .5, z * .32), { fill: Y[k][0] }); let s = '';
    for (let i = 0; i <= n; i++) s += one(i * u, 25, 'c', u * .52); for (let i = 0; i < n; i++) s += one((i + .5) * u, 34, i % 2 ? 'b' : 'a', u * .56); return s + el(`M0 0H${w}V3H0Z`, { fill: Y.a[0] });
  }
  return { pieces, beast, eave };
})();
