'use strict';
// 자료를 고치는 일들. 모두 넘겨받은 자료를 바로 고친다. 표 여러 곳에 흩어진 것(이름, 확인한 자료, 사진)이 늘 함께 바뀌도록 여기서만 고친다.
const EDIT = (() => {
  const { allTemples, allTreasures, hasReason, columns } = RULES;
  const need = (value, what) => { if (!value) throw new Error(what); return value; };
  const templeOf = (d, n) => allTemples(d).find(t => t['번호'] === n), treasureOf = (d, code) => allTreasures(d).find(t => t['코드'] === code);
  const sourceOf = (d, what, id) => d.sources.find(s => s['무엇'] === what && s['번호'] === id);
  const drop = (rows, test) => { for (let i = rows.length - 1; i >= 0; i--) if (test(rows[i])) rows.splice(i, 1); };
  const row = (key, values) => Object.fromEntries(columns(key).map(c => [c, values[c] ?? '']));
  const number = v => String(Math.round(v * 1e6) / 1e6).replace(/^(\d+)$/, '$1.0');

  /** 확인한 자료 한 줄을 적거나 고친다. v: 자료, 주소, 확인한 날, 새 자료의 해, 새 자료의 주소 */
  function setSource(d, what, id, v) {
    const t = what === '보물' ? treasureOf(d, id) : templeOf(d, id), old = sourceOf(d, what, id), name = what === '보물' ? t['이름'] : what === '세계유산' ? t['세계유산'] : ''; // 절은 절 칸에 이름이 있다
    const next = row('sources', { ...old, ...v, '무엇': what, '번호': id, '절': t['절'] || t['이름'], '이름': name });
    if (old) Object.assign(old, next); else d.sources.push(next);
  }

  /** 넣을 까닭이 없어진 절은 빠진 절로, 까닭이 생긴 빠진 절은 목록으로 옮긴다. 옮긴 절의 번호를 돌려준다 */
  function settle(d) {
    const moved = [];
    for (const t of d.temples.filter(t => !hasReason(d, t))) { d.temples.splice(d.temples.indexOf(t), 1); d.outTemples.push(t); drop(d.sources, s => s['무엇'] !== '보물' && s['번호'] === t['번호']); moved.push(t['번호']); }
    for (const t of d.outTemples.filter(t => hasReason(d, t))) { d.outTemples.splice(d.outTemples.indexOf(t), 1); d.temples.push(t); moved.push(t['번호']); }
    return moved;
  }

  // ---- 절
  /** v: 이름, 지역, 위치 [위도, 경도], 거리, 순례지 [..], 세계유산, 흐림 */
  function setTemple(d, n, v) {
    const t = need(templeOf(d, n), '없는 절이에요');
    if (v['이름'] && v['이름'] !== t['이름']) {
      for (const r of [...d.treasures, ...d.outTreasures, ...d.photos]) if (r['절 번호'] === n) r['절'] = v['이름'];
      for (const s of d.sources) if (s['무엇'] === '보물' ? (treasureOf(d, s['번호']) || {})['절 번호'] === n : s['번호'] === n) s['절'] = v['이름'];
      for (const part of ['절 소개', '걸어서 가는 절']) if (d.words[part][n]) d.words[part][n]['절'] = v['이름'];
      t['이름'] = v['이름'];
    }
    if (v['지역']) t['지역'] = v['지역'];
    if (v['위치']) [t['위도'], t['경도']] = v['위치'].map(number);
    if (v['거리'] !== undefined) t['스탬프 거리'] = v['거리'];
    if (v['순례지']) t['순례지'] = RULES.PILGRIMAGES.filter(p => v['순례지'].includes(p)).join('·');
    if (v['흐림'] !== undefined) t['위성사진'] = v['흐림'] ? '흐림' : '';
    if (v['세계유산'] !== undefined && v['세계유산'] !== t['세계유산']) { t['세계유산'] = v['세계유산']; const s = sourceOf(d, '세계유산', n); if (!t['세계유산']) drop(d.sources, x => x === s); else if (s) s['이름'] = t['세계유산']; }
    settle(d);
  }
  /** v: 글, 달 [..], 까닭 */
  function setIntro(d, n, v) {
    const t = templeOf(d, n), part = d.words['절 소개'];
    if (!v['글'] && !v['달'].length) delete part[n];
    else { part[n] = { '절': t['이름'], '글': v['글'] }; if (v['달'].length) { part[n]['가기 좋은 달'] = v['달']; part[n]['까닭'] = v['까닭']; } }
  }
  function setWalk(d, n, v) { const part = d.words['걸어서 가는 절']; if (!v['글'] && !v['안내할 곳']) delete part[n]; else part[n] = { '절': templeOf(d, n)['이름'], '안내할 곳': v['안내할 곳'], '글': v['글'] }; }
  /** 새 절에 줄 번호. 한 번이라도 쓴 번호는 다시 쓰지 않는다 */
  const nextNumber = d => { let n = Math.max(...allTemples(d).map(t => +t['번호']), ...RULES.RETIRED) + 1; return String(n); };
  /** 새 절을 넣는다. first 는 그 절의 첫 보물(없으면 순례지나 세계유산이어야 한다) */
  function addTemple(d, v, source, first) {
    const n = nextNumber(d), same = allTemples(d).find(t => t['이름'] === v['이름'] && t['지역'] === v['지역']);
    if (same) throw new Error(`${v['지역']} ${v['이름']}은 이미 ${same['번호']}번으로 있어요. 빠진 절이면 보물을 다시 넣으면 함께 돌아와요`);
    d.temples.push(row('temples', { '번호': n, '이름': v['이름'], '지역': v['지역'], '스탬프 거리': v['거리'], '그림': first ? first['종류'] : '산문', '그림 씨앗': v['이름'] + v['지역'] }));
    const t = templeOf(d, n); [t['위도'], t['경도']] = v['위치'].map(number); t['순례지'] = RULES.PILGRIMAGES.filter(p => v['순례지'].includes(p)).join('·'); t['위성사진'] = v['흐림'] ? '흐림' : '';
    setSource(d, '절', n, source);
    if (first) addTreasure(d, n, first);
    if (!hasReason(d, t)) throw new Error('보물이나 순례지가 있어야 절을 넣을 수 있어요');
    return n;
  }

  // ---- 보물
  const place = (d, t) => { // 같은 절의 끝에. 국보는 국보들 뒤에
    const list = d.treasures, mine = list.filter(x => x['절 번호'] === t['절 번호']), before = t['국보'] ? mine.filter(x => x['국보']).at(-1) : mine.at(-1);
    if (before) list.splice(list.indexOf(before) + 1, 0, t); else if (mine.length) list.splice(list.indexOf(mine[0]), 0, t); else list.push(t);
  };
  const shape = v => { const o = { ...v }; if (o['위치']) [o['위도'], o['경도']] = o['위치'].map(number); else if (o['위치'] === null) o['위도'] = o['경도'] = ''; delete o['위치']; if (Array.isArray(o['시대 갈래'])) o['시대 갈래'] = RULES.ERAS.filter(e => v['시대 갈래'].includes(e)).join('·'); return o; };
  /** v: 짧은 이름, 이름, 종류, 시대, 시대 갈래 [..], 위치 [위도, 경도] 또는 null, 건물, 소개, 설명 [문단..] */
  function setTreasure(d, code, v) {
    const t = need(treasureOf(d, code), '없는 보물이에요'), o = shape(v);
    for (const c of columns('treasures')) if (o[c] !== undefined) t[c] = o[c];
    const s = sourceOf(d, '보물', code); if (s) s['이름'] = t['이름'];
    if (v['소개'] !== undefined) { if (v['소개']) d.words['보물 설명'][code] = { '보물': t['이름'], '글': v['소개'] }; else delete d.words['보물 설명'][code]; }
    if (d.words['보물 설명'][code]) d.words['보물 설명'][code]['보물'] = t['이름'];
    if (v['설명']) d.stories[code] = { '보물': t['이름'], '글': v['설명'] };
    if (d.stories[code]) d.stories[code]['보물'] = t['이름'];
  }
  /** 새 보물을 넣는다. v 는 setTreasure 와 같고 코드와 source 가 더 있다 */
  function addTreasure(d, n, v) {
    const temple = need(templeOf(d, n), '없는 절이에요'), code = v['코드'];
    if (treasureOf(d, code)) throw new Error('이미 있는 보물 번호예요. 뺀 보물이면 다시 넣기를 눌러 주세요');
    const t = row('treasures', { ...shape(v), '절 번호': n, '절': temple['이름'], '국보': code.startsWith('11') ? '국보' : '' });
    const others = allTreasures(d).filter(x => x['절 번호'] === n).map(x => ({ x: RULES.thing(x), v: +x['그림 번호'] })); t['그림 번호'] = String(THING.number(RULES.thing(t), others, +n));
    place(d, t); setTreasure(d, code, v); setSource(d, '보물', code, v.source); settle(d);
  }
  /** 목록에서 뺀다. 지우지 않고 뺀 보물에 남겨 두어서, 이미 찍은 스탬프는 앱에 그대로 있다. why: 갈래, 지금 있는 곳, 까닭, 근거, 확인한 날 */
  function takeOut(d, code, why) {
    const t = need(d.treasures.find(t => t['코드'] === code), '목록에 없는 보물이에요');
    d.treasures.splice(d.treasures.indexOf(t), 1); d.outTreasures.push(row('outTreasures', { ...t, ...why })); drop(d.sources, s => s['무엇'] === '보물' && s['번호'] === code);
    return settle(d);
  }
  /** 뺀 보물을 다시 넣는다. 절도 빠져 있었으면 절을 확인한 자료도 있어야 한다 */
  function putBack(d, code, source, templeSource) {
    const t = need(d.outTreasures.find(t => t['코드'] === code), '뺀 보물이 아니에요');
    d.outTreasures.splice(d.outTreasures.indexOf(t), 1); place(d, row('treasures', t)); setSource(d, '보물', code, source);
    for (const n of settle(d)) setSource(d, '절', n, need(templeSource, '절을 확인한 자료도 적어 주세요'));
  }
  /** 다른 절로 옮긴다. 이미 찍은 스탬프는 새 절의 것이 된다 */
  function moveTreasure(d, code, n) {
    const t = need(d.treasures.find(t => t['코드'] === code), '목록에 없는 보물이에요'), to = need(d.temples.find(x => x['번호'] === n), '목록에 없는 절이에요');
    d.treasures.splice(d.treasures.indexOf(t), 1); Object.assign(t, { '절 번호': n, '절': to['이름'], '위도': '', '경도': '', '건물': '' }); place(d, t); sourceOf(d, '보물', code)['절'] = to['이름'];
    return settle(d);
  }
  /** 국보로 바뀌는 때처럼 국가유산청이 번호를 새로 준 보물. 앱이 옛 번호의 스탬프를 새 번호로 잇는다 */
  function renumber(d, old, code, v) {
    const t = need(treasureOf(d, old), '없는 보물이에요'); if (treasureOf(d, code)) throw new Error('이미 있는 보물 번호예요');
    if (!t['그림 씨앗']) t['그림 씨앗'] = old;
    t['코드'] = code; t['국보'] = code.startsWith('11') ? '국보' : '';
    for (const s of d.sources) if (s['무엇'] === '보물' && s['번호'] === old) s['번호'] = code;
    for (const p of d.photos) if (p['보물'] === old) p['보물'] = code;
    for (const part of [d.words['보물 설명'], d.stories]) if (part[old]) { part[code] = part[old]; delete part[old]; }
    for (const m of d.moved) if (m['새 코드'] === old) m['새 코드'] = code;
    d.moved.push(row('moved', { '옛 코드': old, '새 코드': code, '보물': t['이름'], ...v }));
    const i = d.treasures.indexOf(t); if (i >= 0) { d.treasures.splice(i, 1); place(d, t); }
  }

  // ---- 사진
  const photosOf = (d, n) => d.photos.filter(p => p['절 번호'] === n).sort((a, b) => a['차례'] - b['차례']);
  /** v: 사진(이름), 찍은 사람, 가로, 세로, 출처, 보물(코드), 절에도 보일지 */
  function addPhoto(d, n, v) { d.photos.push(row('photos', { ...v, ...(v['절에도'] === false ? {} : { '절 번호': n, '절': templeOf(d, n)['이름'], '차례': String(photosOf(d, n).length + 1) }) })); }
  function setPhoto(d, id, v) { Object.assign(need(d.photos.find(p => p['사진'] === id), '없는 사진이에요'), v); }
  const inOrder = (d, n) => photosOf(d, n).forEach((p, i) => { p['차례'] = String(i + 1); });
  function dropPhoto(d, id) { const p = d.photos.find(p => p['사진'] === id); drop(d.photos, x => x === p); if (p['절 번호']) inOrder(d, p['절 번호']); }
  /** 사진을 한 칸 앞(-1)이나 뒤(1)로 */
  function shiftPhoto(d, id, by) { const p = d.photos.find(p => p['사진'] === id), list = photosOf(d, p['절 번호']), i = list.indexOf(p), other = list[i + by]; if (other) [p['차례'], other['차례']] = [other['차례'], p['차례']]; inOrder(d, p['절 번호']); }

  /** 하나를 나가 있는 자료(from)의 모습으로 되돌린다. kind: 절, 보물, 사진, 빙고. 함께 바뀐 것(하나 남은 보물이 빠져서 빠진 절처럼)은 함께 돌아간다 */
  function restore(d, from, kind, id) {
    const same = (a, b) => ['번호', '코드', '사진', '옛 코드', '무엇'].every(c => a[c] === b[c]), has = (o, key, test) => o[key].some(test);
    const back = (key, test) => { drop(d[key], test); from[key].forEach((r, i) => { if (!test(r)) return; let at = -1; for (let k = i - 1; k >= 0 && at < 0; k--) at = d[key].findIndex(x => same(x, from[key][k])); d[key].splice(at + 1, 0, { ...r }); }); };
    const word = (part, k) => { if (from.words[part][k]) d.words[part][k] = structuredClone(from.words[part][k]); else delete d.words[part][k]; };
    function temple(n) {
      for (const key of ['temples', 'outTemples']) back(key, t => t['번호'] === n);
      back('sources', s => s['무엇'] !== '보물' && s['번호'] === n); word('절 소개', n); word('걸어서 가는 절', n);
      const t = templeOf(d, n); if (!t) return; // 이름이 되돌아왔으면 딸린 줄의 이름도
      for (const r of [...d.treasures, ...d.outTreasures, ...d.photos]) if (r['절 번호'] === n) r['절'] = t['이름'];
      for (const s of d.sources) if (s['무엇'] === '보물' && (treasureOf(d, s['번호']) || {})['절 번호'] === n) s['절'] = t['이름'];
    }
    function treasure(code) {
      const ids = new Set([code]); for (let i = 0; i < 3; i++) for (const m of [...from.moved, ...d.moved]) if (ids.has(m['새 코드']) || ids.has(m['옛 코드'])) { ids.add(m['새 코드']); ids.add(m['옛 코드']); }
      const mine = c => ids.has(c);
      for (const key of ['treasures', 'outTreasures']) back(key, t => mine(t['코드']));
      back('sources', s => s['무엇'] === '보물' && mine(s['번호'])); back('moved', m => mine(m['새 코드']));
      for (const c of ids) { word('보물 설명', c); if (from.stories[c]) d.stories[c] = structuredClone(from.stories[c]); else delete d.stories[c]; }
      for (const t of allTreasures(d)) if (mine(t['코드'])) { const T = templeOf(d, t['절 번호']); if (T) t['절'] = T['이름']; const s = sourceOf(d, '보물', t['코드']); if (T && s) s['절'] = T['이름']; }
      for (const n of settle(d)) if (!templeOf(from, n)) temple(n); else if (has(d, 'temples', t => t['번호'] === n)) back('sources', s => s['무엇'] !== '보물' && s['번호'] === n);
    }
    function photo(p) { back('photos', x => x['사진'] === p); for (const n of new Set(d.photos.map(x => x['절 번호']))) if (n) d.photos.filter(x => x['절 번호'] === n).sort((a, b) => a['차례'] - b['차례'] || (b['사진'] === p) - (a['사진'] === p)).forEach((x, i) => { x['차례'] = String(i + 1); }); }
    if (kind === '보물') treasure(id);
    if (kind === '사진') photo(id);
    if (kind === '빙고') d.bingo = structuredClone(from.bingo);
    if (kind === '절') {
      const isIn = o => has(o, 'temples', t => t['번호'] === id), all = new Set([...allTreasures(from), ...allTreasures(d)].filter(t => t['절 번호'] === id).map(t => t['코드']));
      if (isIn(d) !== isIn(from)) for (const c of all) treasure(c);
      if (!templeOf(from, id)) for (const p of d.photos.filter(p => p['절 번호'] === id)) photo(p['사진']);
      temple(id);
    }
  }

  /** 다른 칸에 함께 적어 둔 절과 보물의 이름을 모두 맞춘다 */
  function align(d) {
    const temples = new Map(allTemples(d).map(t => [t['번호'], t])), things = new Map(allTreasures(d).map(t => [t['코드'], t]));
    for (const r of [...things.values(), ...d.photos.filter(p => p['절 번호'])]) r['절'] = temples.get(r['절 번호'])['이름'];
    for (const s of d.sources) { const t = (s['무엇'] === '보물' ? things : temples).get(s['번호']); if (t) { s['절'] = t['절'] || t['이름']; s['이름'] = s['무엇'] === '보물' ? t['이름'] : s['무엇'] === '세계유산' ? t['세계유산'] : ''; } }
    for (const part of ['절 소개', '걸어서 가는 절']) for (const [n, w] of Object.entries(d.words[part])) if (temples.has(n)) w['절'] = temples.get(n)['이름'];
    for (const part of [d.words['보물 설명'], d.stories]) for (const [code, w] of Object.entries(part)) if (things.has(code)) w['보물'] = things.get(code)['이름'];
  }

  const AGAIN = '그 뒤에 또 고친 것이라 그대로 둬요.', ADDED = '새로 넣은 절과 보물은 지우지 않아요. 벌써 스탬프를 찍은 사람이 있을 수 있어서예요. 빼려면 그 절에서 ‘빼기’를 눌러 주세요.', CODED = '국가유산청이 새로 준 번호는 되돌리지 않아요.';
  /**
   * 지난 기록 하나(before → after)를 거꾸로 한다. 그때 바뀐 것만 되돌리고, 그 뒤에 또 바뀐 것은 건드리지 않는다.
   * 위도와 경도처럼 함께 뜻이 있는 칸은 한 묶음으로 다룬다. 그대로 둔 것과 그 까닭을 돌려준다.
   */
  function revert(d, before, after) {
    const left = new Map(), stay = (name, why) => left.set(name + why, { name, why });
    const same = (a, b) => JSON.stringify(a ?? '') === JSON.stringify(b ?? ''), pick = (o, cols) => cols.map(c => o[c] ?? '');
    /** 묶음마다: 그때 바뀌었고 지금도 그때 그대로면 앞의 것으로 */
    const undo = (now, x, y, name, groups) => { for (const g of groups) { if (same(pick(x, g), pick(y, g)) || same(pick(now, g), pick(x, g))) continue; if (!same(pick(now, g), pick(y, g))) stay(name, AGAIN); else for (const c of g) if (x[c] === undefined) delete now[c]; else now[c] = structuredClone(x[c]); } };
    const latest = code => { for (let i = 0, m; i < 9 && (m = d.moved.find(m => m['옛 코드'] === code)); i++) code = m['새 코드']; return code; };
    const isNewCode = m => !before.moved.some(b => b['옛 코드'] === m['옛 코드']), first = code => (after.moved.find(m => m['새 코드'] === code && isNewCode(m)) || {})['옛 코드'], gone = new Set(after.moved.filter(isNewCode).map(m => m['옛 코드']));
    const isFresh = id => !templeOf(before, id) && !treasureOf(before, id) && !treasureOf(before, first(id)); // 그때 새로 넣은 절이나 보물. 딸린 글과 사진도 함께 둔다
    const WHYS = ['갈래', '지금 있는 곳', '까닭', '근거', '확인한 날'], isIn = (o, t) => o.treasures.includes(t);
    /** 그때 있던 자리에 끼운다 */
    const insert = (key, r, x) => { let at = -1; for (let i = before[key].indexOf(x) - 1; i >= 0 && at < 0; i--) { const code = latest(before[key][i]['코드']); at = d[key].findIndex(t => t['코드'] === code); } d[key].splice(at + 1, 0, r); };

    for (const y of allTreasures(after)) {
      const code = y['코드'], x = treasureOf(before, code) || treasureOf(before, first(code)), name = `${y['절']} ${y['짧은 이름']}`; let r = treasureOf(d, latest(code));
      if (!x) { stay(name, ADDED); continue; }
      if (x['코드'] !== code) stay(name, CODED);
      const a = isIn(before, x), b = isIn(after, y), isMoved = x['절 번호'] !== y['절 번호'], home = r['절 번호'];
      if (a !== b && isIn(d, r) === b) { // 뺀 것은 다시 넣고, 다시 넣은 것은 다시 뺀다
        drop(d[b ? 'treasures' : 'outTreasures'], t => t === r);
        r = row(a ? 'treasures' : 'outTreasures', a ? r : { ...r, ...Object.fromEntries(WHYS.map(c => [c, x[c]])) }); insert(a ? 'treasures' : 'outTreasures', r, x);
      }
      undo(r, x, y, name, [['짧은 이름'], ['이름'], ['종류'], ['시대', '시대 갈래'], ...(isMoved ? [['절 번호', '위도', '경도', '건물']] : [['위도', '경도'], ['건물']]), ...(!a && !b ? [WHYS] : [])]);
      if (r['절 번호'] !== home) { const key = isIn(d, r) ? 'treasures' : 'outTreasures'; drop(d[key], t => t === r); insert(key, r, x); }
    }
    for (const y of allTemples(after)) {
      const x = templeOf(before, y['번호']); if (!x) { stay(y['이름'], ADDED); continue; }
      undo(templeOf(d, y['번호']), x, y, y['이름'], [['이름'], ['지역'], ['위도', '경도'], ['스탬프 거리'], ['순례지'], ['세계유산'], ['위성사진'], ['그림', '그림 씨앗']]);
    }
    settle(d);

    // 확인한 자료. 돌아온 절과 보물은 그때 적어 둔 것으로
    const now = s => sourceOf(d, s['무엇'], latest(s['번호'])), isWanted = s => s['무엇'] === '보물' ? d.treasures.some(t => t['코드'] === latest(s['번호'])) : d.temples.some(t => t['번호'] === s['번호'] && (s['무엇'] === '절' || t['세계유산']));
    for (const y of after.sources) { const x = sourceOf(before, y['무엇'], y['번호']), s = now(y); if (x && s) undo(s, x, y, y['이름'], [['자료', '주소', '확인한 날', '새 자료의 해', '새 자료의 주소']]); }
    for (const x of before.sources) if (!now(x) && isWanted(x)) d.sources.push({ ...x, '번호': latest(x['번호']) });
    drop(d.sources, s => !isWanted(s));

    // 글
    function texts(part, x, y, who, groups) {
      const bare = o => { if (!o) return ''; const { [who]: _, ...rest } = o; return rest; };
      for (const k of new Set([...Object.keys(x), ...Object.keys(y)])) {
        if (gone.has(k) || isFresh(k)) continue; const a = x[k] || x[first(k)], b = y[k], key = latest(k), t = templeOf(after, k) || treasureOf(after, k), name = t['절'] ? `${t['절']} ${t['짧은 이름']}` : t['이름'];
        if (same(bare(a), bare(b)) || same(bare(part[key]), bare(a))) continue;
        if (a && b && part[key]) undo(part[key], a, b, name, groups); else if (!same(bare(part[key]), bare(b))) stay(name, AGAIN); else if (a) part[key] = structuredClone(a); else delete part[key];
      }
    }
    texts(d.words['절 소개'], before.words['절 소개'], after.words['절 소개'], '절', [['글'], ['가기 좋은 달', '까닭']]);
    texts(d.words['걸어서 가는 절'], before.words['걸어서 가는 절'], after.words['걸어서 가는 절'], '절', [['안내할 곳', '글']]);
    texts(d.words['보물 설명'], before.words['보물 설명'], after.words['보물 설명'], '보물', [['글']]);
    texts(d.stories, before.stories, after.stories, '보물', [['글']]);

    // 사진. 뺀 사진은 있던 차례에 다시 넣는다
    const photo = (o, id) => o.photos.find(p => p['사진'] === id), back = new Set();
    for (const y of after.photos) { const x = photo(before, y['사진']), p = photo(d, y['사진']); if (!p || isFresh(y['절 번호'] || y['보물'])) continue; if (!x) drop(d.photos, q => q === p); else undo(p, x, y, `${y['절'] || '보물'} 사진`, [['찍은 사람', '출처'], ['보물']]); }
    for (const x of before.photos) if (!photo(after, x['사진']) && !photo(d, x['사진'])) { const p = { ...x, '보물': latest(x['보물']) }; d.photos.push(p); back.add(p); }
    for (const n of new Set([...before.photos, ...after.photos].map(p => p['절 번호']))) {
      if (!n) continue; const [x, y] = [before, after].map(o => photosOf(o, n).map(p => p['사진'])); if (same(x, y)) continue;
      const list = photosOf(d, n).sort((a, b) => a['차례'] - b['차례'] || back.has(b) - back.has(a)), ids = list.map(p => p['사진']), common = l => l.filter(id => x.includes(id) && y.includes(id) && ids.includes(id)), at = p => { const i = x.indexOf(p['사진']); return i < 0 ? 1e9 : i; };
      if (same(common(ids), common(y))) list.sort((a, b) => at(a) - at(b)); else if (!same(common(x), common(y)) && !same(common(ids), common(x))) stay(`${templeOf(d, n)['이름']} 사진 차례`, AGAIN);
      list.forEach((p, i) => { p['차례'] = String(i + 1); });
    }

    // 보물 빙고
    const [lines, wasLines, setLines] = [d, before, after].map(o => o.bingo['판']);
    for (const y of new Set([...Object.keys(wasLines), ...Object.keys(setLines)])) if (!same(wasLines[y], setLines[y]) && !same(lines[y], wasLines[y])) { if (!same(lines[y], setLines[y])) stay(`${y}년 빙고 판`, AGAIN); else if (wasLines[y]) lines[y] = wasLines[y]; else delete lines[y]; }
    const cell = (o, id) => o.bingo['칸'].find(c => c['칸'] === id);
    for (const y of [...after.bingo['칸']]) { const x = cell(before, y['칸']), c = cell(d, y['칸']); if (!c) continue; if (!x) { if (same(c, y)) drop(d.bingo['칸'], q => q === c); else stay(`빙고 칸 ${y['이름']}`, AGAIN); } else undo(c, x, y, `빙고 칸 ${y['이름']}`, [['이름', '풀이', '찾는 말']]); }
    before.bingo['칸'].forEach((x, i) => { if (!cell(after, x['칸']) && !cell(d, x['칸'])) d.bingo['칸'].splice(i, 0, structuredClone(x)); });
    align(d); return [...left.values()];
  }

  return { templeOf, treasureOf, sourceOf, photosOf, nextNumber, setSource, settle, setTemple, setIntro, setWalk, addTemple, setTreasure, addTreasure, takeOut, putBack, moveTreasure, renumber, addPhoto, setPhoto, dropPhoto, shiftPhoto, restore, align, revert };
})();
