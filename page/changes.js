'use strict';
// 앱에 나가 있는 자료(main)와 초안(draft)을 견주어, 무엇이 어떻게 바뀌는지 사람이 읽을 말로 적는다.
const CHANGES = (() => {
  const { allTemples, allTreasures } = RULES, { sourceOf } = EDIT;
  const place = t => t && t['위도'] ? `${t['위도']}, ${t['경도']}` : '';
  const source = s => s ? `${s['자료']} ${s['주소']} (${s['확인한 날']}에 확인)` : '', newer = s => s && s['새 자료의 주소'] ? `${s['새 자료의 해'] ? s['새 자료의 해'] + '년 ' : ''}${s['새 자료의 주소']}` : '';

  function temple(d, n) {
    const t = allTemples(d).find(t => t['번호'] === n) || {}, w = d.words['절 소개'][n] || {}, k = d.words['걸어서 가는 절'][n];
    return {
      '이름': t['이름'], '지역': t['지역'], '위치': place(t), '스탬프 거리': (t['스탬프 거리'] || RULES.REACH) + 'm', '순례지': (t['순례지'] || '').replaceAll('·', ', '), '세계유산': t['세계유산'], '위성사진': t['위성사진'],
      '절 소개': w['글'], '가기 좋은 달': (w['가기 좋은 달'] || []).map(m => m + '월').join(', '), '가기 좋은 까닭': w['까닭'], '길 안내': k && `${k['안내할 곳']}까지 안내. ${k['글']}`, '스탬프 그림': t['그림'],
      '확인한 자료': source(sourceOf(d, '절', n)), '세계유산 자료': source(sourceOf(d, '세계유산', n)),
    };
  }
  function treasure(d, code) {
    const t = allTreasures(d).find(t => t['코드'] === code) || {}, s = sourceOf(d, '보물', code), w = d.words['보물 설명'][code], k = d.stories[code];
    return {
      '절': t['절'], '짧은 이름': t['짧은 이름'], '온 이름': t['이름'], '종류': t['종류'], '시대': t['시대'], '시대 갈래': (t['시대 갈래'] || '').replaceAll('·', ', '), '있는 건물': t['건물'], '위치': place(t),
      '우리가 쓴 소개': w && w['글'], '국가유산청 설명': k && k['글'].join('\n\n'), '확인한 자료': source(s), '새 자료': newer(s),
      '어떻게 됐나': RULES.WHY[t['갈래']] || t['갈래'], '앱에 나오는 말': RULES.OUT[t['갈래']], '지금 있는 곳': t['지금 있는 곳'], '까닭': t['까닭'], '근거': t['근거'], '확인한 날': t['갈래'] ? t['확인한 날'] : '',
    };
  }
  const GONE = ['어떻게 됐나', '지금 있는 곳', '까닭', '근거', '확인한 날', '앱에 나오는 말'];
  const photo = p => p ? { '절': p['절'], '차례': p['절 번호'] ? p['차례'] : '', '찍은 사람': p['찍은 사람'], '출처': p['출처'], '보물': p['보물'] } : {};
  /** 위치가 바뀌었으면 얼마나 옮겨지는지도 */
  const far = l => { const i = l.findIndex(x => x.label === '위치'), p = i >= 0 && l[i].before && l[i].after && [l[i].before, l[i].after].map(s => s.split(', ').map(Number)); if (p) { const m = RULES.distance(...p); l[i].after += ` (${m < 1000 ? Math.round(m) + 'm' : (m / 1000).toFixed(1) + 'km'} 옮겨져요)`; } return l; };
  const lines = (a, b, only) => (only || Object.keys(b)).filter(k => (a[k] || '') !== (b[k] || '')).map(k => ({ label: k, before: a[k] || '', after: b[k] || '' }));
  const STATE = { new: '새로 넣어요', out: '목록에서 빼요', back: '다시 넣어요', move: '다른 절로 옮겨요', number: '번호가 바뀌어요', edit: '고쳐요', note: '뺀 까닭을 고쳐요' };

  /** 바뀐 것들. n 은 어느 절의 것인지(없으면 모두의 것), kind 와 id 로 되돌린다 */
  function list(main, draft) {
    const a = main.data, b = draft.data, out = [], add = (kind, id, n, name, state, l) => out.push({ kind, id, n, name, state, word: STATE[state], lines: l });
    const was = new Set(a.temples.map(t => t['번호'])), is = new Set(b.temples.map(t => t['번호'])), old = new Map(allTemples(a).map(t => [t['번호'], t]));
    for (const t of allTemples(b)) {
      const n = t['번호'], x = temple(a, n), y = temple(b, n), l = far(lines(x, y));
      const state = !old.has(n) ? 'new' : was.has(n) && !is.has(n) ? 'out' : !was.has(n) && is.has(n) ? 'back' : 'edit';
      if (state === 'out') add('절', n, n, t['이름'], state, [{ label: '까닭', before: '', after: '넣을 까닭이 되던 보물이나 순례지가 모두 빠졌어요. 이미 찍은 스탬프와 방문기는 앱에 그대로 있어요.' }]);
      else if (state !== 'edit' || l.length) add('절', n, n, t['이름'], state, l);
    }
    const inA = new Map(a.treasures.map(t => [t['코드'], t])), outA = new Map(a.outTreasures.map(t => [t['코드'], t])), codes = new Map(b.moved.map(m => [m['새 코드'], m['옛 코드']])), inB = new Set(b.treasures.map(t => t['코드']));
    for (const t of allTreasures(b)) {
      const code = t['코드'], before = inA.has(code) || outA.has(code) ? code : codes.get(code) || code, x = treasure(a, before), y = treasure(b, code), n = t['절 번호'], isIn = inB.has(code);
      const state = !inA.has(before) && !outA.has(before) ? 'new' : before !== code ? 'number' : inA.has(before) && !isIn ? 'out' : outA.has(before) && isIn ? 'back' : (inA.get(before) || outA.get(before))['절 번호'] !== n ? 'move' : isIn ? 'edit' : 'note';
      const l = state === 'out' ? lines({}, y, GONE) : state === 'back' ? lines(x, y).filter(l => !GONE.includes(l.label)) : lines(x, y);
      if (state !== 'move') { const i = l.findIndex(x => x.label === '절'); if (i >= 0 && !['new', 'back'].includes(state)) l.splice(i, 1); } // 절의 이름만 바뀐 것은 절에서 한 번만 말한다
      if (state === 'number') l.unshift({ label: '보물 번호', before, after: code });
      far(l); if (l.length || !['edit', 'note'].includes(state)) add('보물', code, n, t['짧은 이름'], state, l);
    }
    const pa = new Map(a.photos.map(p => [p['사진'], p])), pb = new Map(b.photos.map(p => [p['사진'], p])), order = (d, n) => d.photos.filter(p => p['절 번호'] === n && pa.has(p['사진']) && pb.has(p['사진'])).sort((x, y) => x['차례'] - y['차례']).map(p => p['사진']).join(), home = (d, p) => p['절 번호'] || (allTreasures(d).find(t => t['코드'] === p['보물']) || {})['절 번호'];
    for (const [id, p] of pb) { const l = lines(photo(pa.get(id)), photo(p)).filter(x => !pa.has(id) || pa.get(id)['절 번호'] !== p['절 번호'] || x.label !== '절' && (x.label !== '차례' || order(a, p['절 번호']) !== order(b, p['절 번호']))); if (!pa.has(id)) add('사진', id, home(b, p), '사진', 'new', l); else if (l.length) add('사진', id, home(b, p), '사진', 'edit', l); }
    for (const [id, p] of pa) if (!pb.has(id)) add('사진', id, home(a, p), '사진', 'out', []);
    if (JSON.stringify(a.bingo) !== JSON.stringify(b.bingo)) {
      const l = []; for (const y of new Set([...Object.keys(a.bingo['판']), ...Object.keys(b.bingo['판'])])) if (a.bingo['판'][y] !== b.bingo['판'][y]) l.push({ label: `${y}년 판`, before: a.bingo['판'][y] || '', after: b.bingo['판'][y] || '' });
      const cell = c => c ? `${c['이름']}: ${c['풀이']} (${c['찾는 말']})` : ''; for (const id of new Set([...a.bingo['칸'], ...b.bingo['칸']].map(c => c['칸']))) { const x = cell(a.bingo['칸'].find(c => c['칸'] === id)), y = cell(b.bingo['칸'].find(c => c['칸'] === id)); if (x !== y) l.push({ label: `칸 ${id}`, before: x, after: y }); }
      add('빙고', '빙고', undefined, '보물 빙고', 'edit', l);
    }
    const files = [...new Set([...Object.keys(main.files), ...Object.keys(draft.files)])].filter(p => !p.startsWith('tables/') && main.files[p] !== draft.files[p]);
    const code = files.filter(p => !p.startsWith('photos/'));
    if (code.length) add('파일', '파일', undefined, '관리자 페이지와 도구', 'edit', [{ label: '바뀐 파일', before: '', after: code.join('\n') }]);
    return out;
  }
  /** 절마다 모은다. 절의 것이 아닌 것은 맨 뒤에 */
  function groups(all, d) {
    const names = new Map(allTemples(d).map(t => [t['번호'], t])), m = new Map();
    for (const c of all) { const k = c.n || ''; (m.get(k) || m.set(k, []).get(k)).push(c); }
    return [...m].sort(([a], [b]) => (a || 1e9) - (b || 1e9)).map(([n, items]) => ({ n, title: n ? names.get(n)['이름'] : '모두가 함께 쓰는 것', region: n ? names.get(n)['지역'] : '', items }));
  }
  const count = d => ({ '절': d.temples.length, '보물': d.treasures.length, '국보': d.treasures.filter(t => t['국보']).length, '사진': d.photos.length });
  /** 두 글에서 달라진 가운데만 가린다: [같은 앞, 옛것, 새것, 같은 뒤]. 낱말 가운데를 끊지 않는다 */
  function differ(a, b) {
    let i = 0, j = 0; while (i < a.length && i < b.length && a[i] === b[i]) i++; while (i && !/\s/.test(a[i - 1])) i--;
    while (j < a.length - i && j < b.length - i && a[a.length - 1 - j] === b[b.length - 1 - j]) j++; while (j && !/\s/.test(a[a.length - j])) j--;
    return [a.slice(0, i), a.slice(i, a.length - j), b.slice(i, b.length - j), a.slice(a.length - j)];
  }
  return { list, groups, count, differ };
})();
