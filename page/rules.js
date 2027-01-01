'use strict';
// 자료를 읽고, 규칙에 맞는지 보고, 앱이 받을 조각으로 바꾸는 곳. 관리자 페이지와 tools/make.py 가 이 파일 하나를 함께 쓴다.
//   read(파일들) → 자료      write(자료) → 파일들
//   check(자료, 파일 목록) → 잘못된 것들      compare(나가 있는 자료, 새 자료) → 바꾸면 안 되는데 바뀐 것들
//   parts(자료) → 앱이 받을 조각들
const RULES = (() => {
  const PILGRIMAGES = ['삼보사찰', '5대 적멸보궁', '4대 관음성지', '33관음성지'];
  const HERITAGE = ['석굴암·불국사', '해인사 장경판전', '한국의 산사'];
  const KINDS = ['건물', '탑', '비석', '석등·석조물', '불상', '불화', '종', '공예품', '책·목판'];
  const ERAS = ['삼국', '통일신라', '고려', '조선', '근대'];
  /** 다른 곳으로 옮길 수 있는 보물. 바위에 새긴 불상(마애)만 붙박이다 */
  const MOVABLE = ['불상', '불화', '종', '공예품', '책·목판'];
  /** 보물을 뺀 까닭의 갈래를 풀어 쓴 말 */
  const WHY = { '다른 곳': '다른 곳에 있어요', '없어짐': '불타거나 도둑맞았어요', '돌아왔는지 모름': '나갔는데 돌아왔는지 몰라요', '엇갈림': '자료마다 말이 달라요', '기록뿐': '기록 말고는 확인할 자료가 없어요' };
  /** 뺀 보물의 스탬프를 가진 사람에게 앱이 보여 줄 말 */
  const OUT = {
    '다른 곳': '지금은 이 절에 없는 보물이에요', '없어짐': '지금은 이 절에 없는 보물이에요',
    '돌아왔는지 모름': '지금 이 절에 있는지 확인되지 않은 보물이에요', '엇갈림': '지금 이 절에 있는지 확인되지 않은 보물이에요', '기록뿐': '지금 이 절에 있는지 확인되지 않은 보물이에요',
  };
  /** 절에서 이만큼 안에 있으면 앱에서 스탬프가 열린다(미터). 절마다 다르게 하려면 스탬프 거리 칸에 적는다. 앱의 STAMP_RADIUS_METERS 와 같아야 한다 */
  const REACH = 240;
  /** 사진을 받은 곳과 앱에 적을 출처 */
  const CREDITS = { '한국관광콘텐츠랩': 'ⓒ한국관광콘텐츠랩', '국가유산청': 'ⓒ국가유산청', '직접 찍은 사진': 'ⓒ절마다' };
  const byOf = p => p['찍은 사람'].replace(/^한국관광공사[\s,-]*/, '').trim();
  /** 앱의 사진 아래에 나오는 그대로 */
  const credit = p => (CREDITS[p['출처']] || '') + (byOf(p) && '-' + byOf(p));
  /** 이제 쓰지 않는 절 번호. 새 절에 다시 주지 않는다 */
  const RETIRED = [56, 74, 95, 102, 104, 130, 172, 302, 320];
  const OWN_KINDS = [...KINDS, '산문'];
  const CODE = /^1[12]_\d{13}_\d\d$/;

  // ---- 파일. 표는 엑셀에서도 열리는 csv 이고, 긴 글은 json 이다
  const TEMPLE = '번호|이름|지역|위도|경도|스탬프 거리|순례지|세계유산|위성사진|그림|그림 씨앗', THING = '코드|절 번호|절|짧은 이름|이름|국보|종류|시대|시대 갈래|위도|경도|건물';
  const TABLES = {
    temples: ['temples.csv', TEMPLE],
    treasures: ['treasures.csv', THING + '|그림 번호|그림 씨앗'],
    sources: ['sources.csv', '무엇|번호|절|이름|자료|주소|확인한 날|새 자료의 해|새 자료의 주소'],
    outTreasures: ['left-out.csv', '갈래|' + THING + '|지금 있는 곳|까닭|근거|확인한 날|그림 번호|그림 씨앗'],
    outTemples: ['left-out-temples.csv', TEMPLE],
    moved: ['moved.csv', '옛 코드|새 코드|보물|바뀐 날|까닭'],
    photos: ['photos.csv', '사진|절 번호|절|차례|보물|찍은 사람|가로|세로|출처'],
  };
  const TEXTS = { words: 'words.json', stories: 'descriptions.json', bingo: 'bingo.json' };
  const FILES = [...Object.values(TABLES).map(([name]) => name), ...Object.values(TEXTS)];
  const columns = key => TABLES[key][1].split('|');

  function readTable(text, key, isOld) {
    const s = text.replace(/^\uFEFF/, ''), rows = []; let row = [], cell = '', quoted = false;
    for (let i = 0; i < s.length; i++) {
      const c = s[i];
      if (quoted) { if (c !== '"') cell += c; else if (s[i + 1] === '"') { cell += '"'; i++; } else quoted = false; }
      else if (c === '"') quoted = true;
      else if (c === ',') { row.push(cell); cell = ''; }
      else if (c === '\n') { row.push(cell.replace(/\r$/, '')); rows.push(row); row = []; cell = ''; }
      else cell += c;
    }
    if (cell || row.length) { row.push(cell.replace(/\r$/, '')); rows.push(row); }
    const [head, ...body] = rows, name = TABLES[key][0];
    if (!head || !isOld && head.join('|') !== TABLES[key][1]) throw new Error(`${name} 의 첫 줄이 정해진 것과 달라요`);
    return body.map((cells, i) => { if (cells.length !== head.length) throw new Error(`${name} ${i + 2}번째 줄의 칸 수가 달라요`); return Object.fromEntries(head.map((c, k) => [c, cells[k]])); });
  }
  const quote = v => /[",\r\n]/.test(v) ? `"${v.replaceAll('"', '""')}"` : v;
  const writeTable = (rows, key) => '\uFEFF' + [columns(key), ...rows.map(r => columns(key).map(c => String(r[c] ?? '')))].map(l => l.map(quote).join(',') + '\r\n').join('');

  /** isOld: 지난 기록의 표. 그 뒤에 칸이 늘거나 줄었어도 읽는다 */
  function read(files, isOld) {
    const d = {};
    for (const [key, [name]] of Object.entries(TABLES)) d[key] = readTable(files[name], key, isOld);
    for (const [key, name] of Object.entries(TEXTS)) { try { d[key] = JSON.parse(files[name]); } catch (e) { throw new Error(`${name} 을 읽을 수 없어요: ${e.message}`); } }
    return d;
  }
  function write(d) {
    const out = {};
    for (const [key, [name]] of Object.entries(TABLES)) out[name] = writeTable(d[key], key);
    for (const [key, name] of Object.entries(TEXTS)) out[name] = JSON.stringify(d[key], null, 1) + '\n';
    return out;
  }

  /** 줄의 차례를 정해진 대로 맞춘다: 절 번호, 뺀 보물은 절 번호와 코드, 사진은 이름, 확인한 자료는 절과 보물의 차례 */
  function tidy(d) {
    const by = (...keys) => (a, b) => { for (const k of keys) { const x = k(a), y = k(b); if (x !== y) return x < y ? -1 : 1; } return 0; }, n = c => r => +r[c], s = c => r => r[c];
    d.temples.sort(by(n('번호'))); d.outTemples.sort(by(n('번호'))); d.treasures.sort(by(n('절 번호'))); d.outTreasures.sort(by(n('절 번호'), s('코드'))); d.photos.sort(by(s('사진')));
    const at = new Map([...d.temples.map(t => t['번호']), ...d.treasures.map(t => t['코드'])].map((k, i) => [k, i])), group = ['절', '세계유산', '보물'];
    d.sources.sort(by(r => group.indexOf(r['무엇']), r => at.get(r['번호']) ?? 1e9));
    for (const part of [d.words['보물 설명'], d.stories]) { const keys = Object.keys(part); if (keys.some((k, i) => i && keys[i - 1] > k)) { const old = { ...part }; for (const k of keys) delete part[k]; for (const k of keys.sort()) part[k] = old[k]; } }
    return d;
  }

  // ---- 자주 쓰는 것
  const split = s => s.split('·').filter(Boolean);
  const isMovable = t => MOVABLE.includes(t['종류']) && !t['이름'].includes('마애');
  const isAddress = s => /^https?:\/\/[^\s"<>]+$/.test(s);
  const isDay = s => /^\d{4}-\d\d-\d\d$/.test(s) && !isNaN(Date.parse(s));
  const spot = r => r['위도'] ? [+r['위도'], +r['경도']] : undefined;
  const inKorea = p => p[0] > 33 && p[0] < 39 && p[1] > 124 && p[1] < 132;
  /** 두 자리 사이의 거리(m) */
  function distance(a, b) { const r = Math.PI / 180, x = (b[1] - a[1]) * r * Math.cos((a[0] + b[0]) / 2 * r), y = (b[0] - a[0]) * r; return Math.hypot(x, y) * 6371000; }
  /** 앱과 그림 코드가 함께 쓰는 씨앗 셈 */
  const seedOf = text => [...text].reduce((a, c) => Math.imul(a, 31) + c.charCodeAt(0) | 0, 7) || 1;
  /** 옮겼는지 살피는 데 쓰는 절의 모든 줄: 목록에 있는 절과 빠진 절 */
  const allTemples = d => [...d.temples, ...d.outTemples];
  const allTreasures = d => [...d.treasures, ...d.outTreasures];
  /** 절을 목록에 넣은 까닭이 있는지: 보물, 순례지, 세계유산 */
  const hasReason = (d, t) => !!(t['순례지'] || t['세계유산'] || d.treasures.some(x => x['절 번호'] === t['번호']));

  // ---- 자료가 규칙에 맞는지. files 는 폴더에 있는 사진 파일의 이름들
  function check(d, files) {
    const bad = [], say = (text, at = {}) => bad.push({ text, ...at });
    const twice = (rows, col, what) => { const seen = new Set(); for (const r of rows) { if (seen.has(r[col])) say(`${what} ${r[col]}이 두 번 나와요`, { n: r['절 번호'] || r['번호'] }); seen.add(r[col]); } return seen; };
    const drawings = typeof ART === 'undefined' ? null : new Set([...Object.keys(ART), ...Object.keys(KIND)]);

    // 절
    const known = twice(allTemples(d), '번호', '절 번호'), temples = new Map(d.temples.map(t => [t['번호'], t])), out = new Set(d.outTemples.map(t => t['번호']));
    const names = new Map(allTemples(d).map(t => [t['번호'], t['이름']]));
    for (const t of allTemples(d)) {
      const n = t['번호'], at = { n }, isIn = temples.get(n) === t;
      if (!/^[1-9]\d*$/.test(n)) say(`절 번호 "${n}"는 숫자가 아니에요`, at);
      if (RETIRED.includes(+n)) say(`${n}번은 이제 쓰지 않는 번호예요`, at);
      if (!t['이름'].trim() || !t['지역'].trim()) say('이름이나 지역이 비어 있어요', at);
      if (split(t['순례지']).some(p => !PILGRIMAGES.includes(p))) say(`모르는 순례지예요: ${t['순례지']}`, at);
      if (t['세계유산'] && !HERITAGE.includes(t['세계유산'])) say(`모르는 세계유산이에요: ${t['세계유산']}`, at);
      if (!['', '흐림'].includes(t['위성사진'])) say('위성사진 칸에는 흐림만 적을 수 있어요', at);
      if (t['스탬프 거리'] && !(/^\d+$/.test(t['스탬프 거리']) && +t['스탬프 거리'] >= 100 && +t['스탬프 거리'] <= 2000)) say('스탬프를 찍을 수 있는 거리는 100에서 2000 사이의 숫자로 적어 주세요', at);
      if (t['위도'] || t['경도'] ? !(/^\d+\.\d+$/.test(t['위도']) && /^\d+\.\d+$/.test(t['경도']) && inKorea(spot(t))) : isIn) say(t['위도'] || t['경도'] ? '위치가 우리나라 안이 아니거나 숫자가 아니에요' : '위치가 비어 있어요. 위치가 없으면 스탬프를 찍을 수 없어요', at);
      if (!t['그림 씨앗'] || drawings && !drawings.has(t['그림'])) say(`스탬프 그림이 정해지지 않았어요: ${t['그림'] || '빈칸'}`, at);
      if (isIn && !hasReason(d, t)) say('보물도 순례지도 세계유산도 없어서 넣을 까닭이 없는 절이에요', at);
      if (!isIn && hasReason(d, t)) say('빠진 절인데 순례지나 세계유산, 보물이 남아 있어요', at);
    }

    // 보물
    twice(allTreasures(d), '코드', '보물 번호');
    const codes = new Map(d.treasures.map(t => [t['코드'], t])), outCodes = new Map(d.outTreasures.map(t => [t['코드'], t]));
    for (const t of allTreasures(d)) {
      const n = t['절 번호'], code = t['코드'], at = { n, code }, isIn = codes.get(code) === t, name = t['짧은 이름'] || code;
      if (!CODE.test(code)) say(`${name}: 보물 번호의 꼴이 달라요 (${code})`, at);
      if (t['국보'] !== (code.startsWith('11') ? '국보' : '')) say(`${name}: 국보인지가 보물 번호와 맞지 않아요`, at);
      if (isIn ? !temples.has(n) : !known.has(n)) say(`${name}: 목록에 없는 절(${n}번)의 보물이에요`, at);
      else if (names.get(n) !== t['절']) say(`${name}: 절 이름이 달라요 (${t['절']}, ${names.get(n)})`, at);
      if (!t['짧은 이름'].trim() || !t['이름'].trim()) say(`${name}: 이름이 비어 있어요`, at);
      if (!KINDS.includes(t['종류'])) say(`${name}: 모르는 종류예요 (${t['종류']})`, at);
      if (split(t['시대 갈래']).some(e => !ERAS.includes(e))) say(`${name}: 모르는 시대 갈래예요 (${t['시대 갈래']})`, at);
      if ((t['위도'] || t['경도']) && !(/^\d+\.\d+$/.test(t['위도']) && /^\d+\.\d+$/.test(t['경도']) && inKorea(spot(t)))) say(`${name}: 위치가 우리나라 안이 아니거나 숫자가 아니에요`, at);
      if (!/^\d+$/.test(t['그림 번호'])) say(`${name}: 그림 번호가 없어요`, at);
      if (!isIn) {
        if (!OUT[t['갈래']]) say(`${name}: 뺀 까닭의 갈래를 몰라요 (${t['갈래'] || '빈칸'})`, at);
        if (!t['까닭'].trim()) say(`${name}: 왜 뺐는지 적혀 있지 않아요`, at);
        if (!isDay(t['확인한 날'])) say(`${name}: 확인한 날이 없어요`, at);
        if (!t['근거'].trim()) say(`${name}: 무엇을 보고 뺐는지 근거가 없어요`, at);
      } else if (!d.stories[code]) say(`${name}: 국가유산청 설명글이 없어요`, at);
    }
    for (const [code, s] of Object.entries(d.stories)) {
      const t = codes.get(code) || outCodes.get(code);
      if (!t) say(`모르는 보물의 설명글이 있어요 (${s['보물']})`, { code });
      else if (s['보물'] !== t['이름'] || !Array.isArray(s['글']) || !s['글'].length || s['글'].some(p => !p.trim())) say(`${t['짧은 이름']}: 설명글이 비었거나 이름이 달라요`, { n: t['절 번호'], code });
    }

    // 확인한 자료. 절, 세계유산, 보물마다 하나씩 있어야 하고 남는 것이 있어도 안 된다
    const wanted = new Map([...d.temples.map(t => [`절 ${t['번호']}`, t]), ...d.temples.filter(t => t['세계유산']).map(t => [`세계유산 ${t['번호']}`, t]), ...d.treasures.map(t => [`보물 ${t['코드']}`, t])]), found = new Set();
    for (const s of d.sources) {
      const key = `${s['무엇']} ${s['번호']}`, t = wanted.get(key), at = { n: t && (t['절 번호'] || t['번호']), code: t && t['코드'] }, name = s['이름'] || s['절'];
      if (!t) { say(`${name}: 목록에 없는 것의 확인한 자료가 남아 있어요`); continue; }
      if (found.has(key)) say(`${name}: 확인한 자료가 두 번 적혀 있어요`, at);
      found.add(key);
      if (!s['자료'].trim() || !isAddress(s['주소']) && !s['주소'].split(' ').every(isAddress)) say(`${name}: 확인한 자료의 이름이나 주소가 없어요`, at);
      if (!isDay(s['확인한 날'])) say(`${name}: 확인한 날이 없어요`, at);
      if (t['코드'] && isMovable(t) && !s['새 자료의 주소'].split(' ').every(isAddress)) say(`${name}: 옮길 수 있는 보물인데, 지금 절에 있다는 새 자료가 없어요`, at);
    }
    for (const [key, t] of wanted) if (!found.has(key)) say(`${t['짧은 이름'] || t['이름']}: 확인한 자료가 적혀 있지 않아요`, { n: t['절 번호'] || t['번호'], code: t['코드'] });

    // 우리가 쓴 글
    for (const part of ['절 소개', '걸어서 가는 절']) for (const [n, w] of Object.entries(d.words[part])) {
      if (names.get(n) !== w['절']) say(`${part}의 절 이름이 달라요 (${w['절']})`, { n });
      if (!(w['글'] || '').trim()) say(`${part}가 비어 있어요`, { n });
      if (part === '절 소개' && (w['가기 좋은 달'] || []).some(m => !(m >= 1 && m <= 12))) say('가기 좋은 달이 이상해요', { n });
      if (part === '걸어서 가는 절' && !(w['안내할 곳'] || '').trim()) say('어디까지 안내할지 적혀 있지 않아요', { n });
    }
    for (const [code, w] of Object.entries(d.words['보물 설명'])) {
      const t = codes.get(code) || outCodes.get(code);
      if (!t || w['보물'] !== t['이름'] || !(w['글'] || '').trim()) say(`보물 소개의 이름이 다르거나 비어 있어요 (${w['보물']})`, { n: t && t['절 번호'], code });
    }

    // 사진
    twice(d.photos, '사진', '사진');
    const have = files && new Set(files);
    for (const p of d.photos) {
      const code = p['보물'], t = codes.get(code), at = { n: p['절 번호'] || t && t['절 번호'], photo: p['사진'] };
      if (!/^[A-Z][A-Za-z0-9-]*$/.test(p['사진'])) say(`사진 이름의 꼴이 달라요 (${p['사진']})`, at);
      if (p['절 번호'] ? names.get(p['절 번호']) !== p['절'] : !code) say(`${p['사진']}: 어느 절의 사진인지 맞지 않아요`, at);
      if (p['절 번호'] && !/^\d+$/.test(p['차례'])) say(`${p['사진']}: 사진의 차례가 없어요`, at);
      if (code && !t && !outCodes.has(code)) say(`${p['사진']}: 모르는 보물의 사진이에요`, at);
      if (!(+p['가로'] > 0 && +p['세로'] > 0)) say(`${p['사진']}: 사진의 크기가 없어요`, at);
      if (!CREDITS[p['출처']]) say(`${p['사진']}: 사진의 출처를 몰라요 (${p['출처'] || '빈칸'})`, at);
      if (have && !have.has(p['사진'] + '.webp')) say(`${p['사진']}: 사진 파일이 없어요`, at);
    }

    // 번호가 바뀐 보물
    for (const m of d.moved) {
      if (codes.has(m['옛 코드']) || outCodes.has(m['옛 코드'])) say(`${m['보물']}: 옛 번호를 아직 쓰고 있어요`);
      if (!codes.has(m['새 코드']) && !outCodes.has(m['새 코드'])) say(`${m['보물']}: 새 번호의 보물이 없어요`);
    }

    // 보물 빙고
    const cells = d.bingo['칸'], ids = cells.map(c => c['칸']);
    if (new Set(ids).size !== ids.length) say('이름이 같은 빙고 칸이 있어요');
    for (const c of cells) { try { if (!codesOf(d, c).length) say(`빙고 칸 '${c['이름']}'에 맞는 보물이 하나도 없어요`); } catch { say(`빙고 칸 '${c['이름']}'의 찾는 말이 잘못됐어요`); } }
    for (const [year, line] of Object.entries(d.bingo['판'])) { const b = line.split(' '); if (b.length !== 16 || new Set(b).size !== 16 || b.some(c => !ids.includes(c))) say(`${year}년 빙고 판이 열여섯 칸이 아니에요`); }
    return bad;
  }
  const codesOf = (d, cell) => { const word = new RegExp(cell['찾는 말']); return d.treasures.filter(t => word.test(t['짧은 이름'])).map(t => t['코드']); };

  // ---- 이미 앱에 나간 자료에 견주어, 바꾸면 안 되는 것이 바뀌었는지
  function compare(before, after, year) {
    const bad = [], say = (text, at = {}) => bad.push({ text, ...at });
    const now = new Map(allTemples(after).map(t => [t['번호'], t])), codes = new Set(allTreasures(after).map(t => t['코드'])), moved = new Set(after.moved.map(m => m['옛 코드']));
    for (const t of allTemples(before)) {
      const n = t['번호'], s = now.get(n);
      if (!s) { say(`${t['이름']}(${n}번)이 자료에서 사라졌어요. 뺄 때도 빠진 절에 남겨 두어야 스탬프가 이어져요`, { n }); continue; }
      if (t['이름'] !== s['이름'] && t['위도'] && s['위도'] && distance(spot(t), spot(s)) > 2000) say(`${n}번이 ${t['이름']}에서 ${s['이름']}로 바뀌고 자리도 달라졌어요. 다른 절이면 새 번호를 주세요`, { n });
    }
    for (const t of allTreasures(before)) if (!codes.has(t['코드']) && !moved.has(t['코드'])) say(`${t['절']} ${t['짧은 이름']}이 자료에서 사라졌어요. 뺄 때도 뺀 보물에 남겨 두어야 스탬프가 이어져요`, { n: t['절 번호'] });
    for (const m of before.moved) if (!moved.has(m['옛 코드'])) say(`${m['보물']}의 옛 번호가 사라졌어요`);
    for (const [y, line] of Object.entries(before.bingo['판'])) if (+y < year && after.bingo['판'][y] !== line) say(`이미 지난 ${y}년의 빙고 판이 바뀌었어요`);
    return bad;
  }

  // ---- 앱이 받을 조각. 절마다 하나씩이고(빠진 절도), 순례지와 빙고처럼 함께 쓰는 것이 하나다
  const slim = o => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== '' && v !== false && !(Array.isArray(v) && !v.length)));
  function parts(d) {
    const byTemple = (rows, col = '절 번호') => { const m = new Map(); for (const r of rows) (m.get(r[col]) || m.set(r[col], []).get(r[col])).push(r); return m; };
    const items = byTemple(d.treasures), gone = byTemple(d.outTreasures), owner = new Map(d.treasures.map(t => [t['코드'], t['절 번호']])), present = new Set(d.temples.map(t => t['번호']));
    const photos = byTemple(d.photos.map(p => ({ ...p, '어느 절': p['절 번호'] || owner.get(p['보물']) })).filter(p => present.has(p['어느 절'])), '어느 절'), first = (a, b) => a['차례'] - b['차례'];
    const own = typeof ART === 'undefined' ? null : ART;
    const item = (t, pics) => slim({
      code: t['코드'], name: t['짧은 이름'], full: t['이름'] !== t['짧은 이름'] ? t['이름'] : undefined, gold: t['국보'] === '국보', kind: KINDS.indexOf(t['종류']), eras: split(t['시대 갈래']).map(e => ERAS.indexOf(e)), era: t['시대'],
      at: spot(t), house: t['건물'], text: (d.words['보물 설명'][t['코드']] || {})['글'], pic: (pics.filter(p => p['보물'] === t['코드']).sort(first)[0] || {})['사진'], seed: t['그림 씨앗'] ? seedOf(t['그림 씨앗']) : undefined, note: t['갈래'] ? OUT[t['갈래']] : undefined,
    });
    const temples = [...d.temples.map(t => [t, false]), ...d.outTemples.map(t => [t, true])].map(([t, isPast]) => {
      const n = t['번호'], pics = photos.get(n) || [], about = isPast ? undefined : d.words['절 소개'][n], walk = d.words['걸어서 가는 절'][n], here = items.get(n) || [], left = gone.get(n) || [], seed = seedOf(t['그림 씨앗']);
      const temple = slim({
        n: +n, name: t['이름'], region: t['지역'], at: spot(t), reach: t['스탬프 거리'] ? +t['스탬프 거리'] : undefined, pilgrimages: split(t['순례지']).map(p => PILGRIMAGES.indexOf(p)), dim: t['위성사진'] === '흐림', about: about && about['글'], own: !OWN_KINDS.includes(t['그림']),
        months: about && about['가기 좋은 달'], when: about && about['까닭'], pics: pics.filter(p => p['절 번호']).sort(first).map(p => p['사진']), heritage: t['세계유산'] ? HERITAGE.indexOf(t['세계유산']) : undefined,
        walk: walk && !isPast ? { to: walk['안내할 곳'], text: walk['글'] } : undefined, seed: seed !== seedOf(t['이름'] + t['지역']) ? seed : undefined, items: here.map(x => item(x, pics)), gone: left.map(x => item(x, [])),
      });
      const all = [...here, ...left];
      return {
        n: +n, isPast, temple, texts: Object.fromEntries(all.filter(x => d.stories[x['코드']]).map(x => [x['코드'], d.stories[x['코드']]['글']])),
        photos: Object.fromEntries(pics.map(p => [p['사진'], slim({ by: byOf(p), w: +p['가로'], h: +p['세로'], from: p['출처'] !== '한국관광콘텐츠랩' ? CREDITS[p['출처']] : undefined })])),
        art: { n: +n, art: t['그림'], seed: t['그림 씨앗'], things: all.map(x => ({ x: thing(x), v: +x['그림 번호'], seed: x['그림 씨앗'] })) },
      };
    });
    const ids = d.bingo['칸'].map(c => c['칸']);
    const shared = {
      pilgrimages: PILGRIMAGES, heritage: HERITAGE, kinds: KINDS, eras: ERAS,
      cells: d.bingo['칸'].map(c => ({ id: c['칸'], name: c['이름'], text: c['풀이'], codes: codesOf(d, c) })),
      boards: Object.fromEntries(Object.entries(d.bingo['판']).map(([y, b]) => [y, b.split(' ').map(c => ids.indexOf(c))])),
      moved: Object.fromEntries(d.moved.map(m => [m['옛 코드'], m['새 코드']])),
    };
    return { temples, shared };
  }
  /** 보물 그림을 고르는 코드(things.js)가 읽는 꼴 */
  const thing = t => [t['짧은 이름'], t['국보'] ? 1 : 2, KINDS.indexOf(t['종류']), t['시대'], t['코드'], t['이름'] !== t['짧은 이름'] ? t['이름'] : 0];

  return { PILGRIMAGES, HERITAGE, KINDS, ERAS, WHY, OUT, REACH, CREDITS, credit, RETIRED, FILES, columns, read, write, tidy, check, compare, parts, thing, split, isMovable, isAddress, isDay, spot, inKorea, distance, allTemples, allTreasures, hasReason, seedOf };
})();
