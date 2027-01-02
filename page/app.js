'use strict';
// 관리자 페이지의 화면. 자료를 읽는 것은 누구나, 고치는 것은 열쇠가 있을 때만 된다.
(() => {
  const { allTemples, allTreasures, split } = RULES, $ = id => document.getElementById(id), side = $('side'), main = $('main'), box = $('box');
  const S = { main: null, draft: null, notes: [], behind: 0, bad: [], changes: [], groups: [], only: '', out: null, sentAt: 0, view: { name: 'changes' }, find: '', filter: '모두', isBusy: false };

  // ---- 화면 조각을 만드는 도구. 글은 늘 글로만 넣는다
  function h(tag, attrs, ...kids) {
    const [name, ...names] = tag.split('.'), e = document.createElement(name || 'div'); if (names.length) e.className = names.join(' ');
    for (const [k, v] of Object.entries(attrs || {})) { if (v === undefined || v === null || v === false) continue; if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k === 'value' || k === 'checked' || k === 'disabled' || k === 'files') e[k] = v; else e.setAttribute(k, v === true ? '' : v); }
    e.append(...real(kids)); return e;
  }
  /** 화면에 놓을 것만. 조건에 맞지 않아 false 나 빈 것이 된 조각은 뺀다 */
  const real = kids => kids.flat(9).filter(x => x !== undefined && x !== null && x !== false && x !== '').map(x => typeof x === 'number' ? String(x) : x);
  const put = (e, ...kids) => e.replaceChildren(...real(kids));
  const link = (address, text = address) => RULES.isAddress(address) ? h('a', { href: address, target: '_blank', rel: 'noopener noreferrer' }, text) : text;
  /** 글 속의 주소를 누를 수 있게 */
  /** 사람이 읽을 주소: %EA… 로 적힌 한글을 풀고, 길면 줄인다 */
  const readable = a => { let s = a; try { s = decodeURI(a); } catch { /* 풀 수 없으면 그대로 */ } return s.length > 90 ? s.slice(0, 88) + '…' : s; };
  const linked = text => text.split(/(https?:\/\/[^\s"<>()]+(?:\([^\s"<>()]*\)[^\s"<>()]*)*)/).map((s, i) => i % 2 ? link(s, readable(s)) : s);
  const button = (text, onclick, look = '') => h('button' + (look && '.' + look), { type: 'button', onclick }, text);
  const map = (name, lat, lng) => `https://map.kakao.com/link/map/${encodeURIComponent(name.replace(/[,/]/g, ' '))},${lat},${lng}`;
  const today = () => { const d = new Date(); return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(n => String(n).padStart(2, '0')).join('-'); };
  const when = at => new Date(at).toLocaleString('ko-KR', { year: 'numeric', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  let toastTimer; const say = text => { const t = $('toast'); t.textContent = text; t.className = 'on'; clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.className = ''; }, 3600); };

  // ---- 앱과 같은 그림으로 스탬프를 그린다
  function stamp(art, seed, size, isSquare, color = '#1d1a17') {
    const c = h('canvas.stamp', { width: size * 2, height: size * 2, 'aria-hidden': 'true' }), g = c.getContext('2d'); c.style.width = c.style.height = size + 'px';
    if (!art) return c;
    g.fillStyle = g.strokeStyle = color; g.translate(size, size); g.scale(size / 50, size / 50); g.save(); g.beginPath(); if (isSquare) g.roundRect(-43.6, -43.6, 87.2, 87.2, 13); else g.arc(0, 0, 44.4, 0, 7); g.clip();
    const ground = isSquare ? 33.5 : 27, zoom = isSquare ? 1.13 : 1.12;
    const layer = h('canvas', { width: size * 2, height: size * 2 }), l = layer.getContext('2d'); l.fillStyle = l.strokeStyle = color; l.setTransform(g.getTransform()); l.translate(0, ground); l.scale(zoom, zoom);
    try { art(pen(l, size > 60), SEAL.rnd((seed >>> 0) || 1)); } catch (e) { console.warn(e); }
    g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(layer, 0, 0); g.restore(); g.fillRect(-50, ground - .2, 100, 60); g.restore();
    g.lineWidth = 3; g.beginPath(); if (isSquare) g.roundRect(-48.2, -48.2, 96.4, 96.4, 17); else g.arc(0, 0, 48.1, 0, 7); g.stroke(); return c;
  }
  const templeStamp = (t, size) => stamp(ART[t['그림']] || KIND[t['그림']], SEAL.hash(t['그림 씨앗']), size);
  const treasureStamp = (t, size) => { const x = RULES.thing(t); x.v = +t['그림 번호']; return stamp(THING.of(x), SEAL.hash(t['그림 씨앗'] || t['코드']), size, true); };

  // ---- 자료 읽기
  async function tables(files) { const texts = {}; await Promise.all(RULES.FILES.map(async f => { const path = 'tables/' + f; if (!files[path]) throw new Error(`${path} 파일이 없어요`); texts[f] = await HUB.text(files[path], path); })); return texts; }
  async function side1(name) { const b = await HUB.branch(name), files = await HUB.files(b.tree); return { ...b, files, texts: await tables(files) }; }
  const photoNames = files => Object.keys(files).filter(p => p.startsWith('photos/')).map(p => p.slice(7));
  const problems = (d, files) => [...RULES.check(d, photoNames(files)), ...(S.main ? RULES.compare(S.main.data, d, new Date().getFullYear()) : [])];
  /** 이 페이지와 함께 올라가 있는 자료. 깃허브에 물을 수 없을 때 앱에 나가 있는 것만이라도 보여 준다 */
  async function shipped() {
    const get = async path => { const r = await fetch(path, { cache: 'no-cache' }); if (!r.ok) throw new Error(path); return r; }, { commit } = await (await get('app/1/list.json')).json();
    const texts = Object.fromEntries(await Promise.all(RULES.FILES.map(async f => [f, new TextDecoder('utf-8', { ignoreBOM: true }).decode(await (await get('tables/' + f)).arrayBuffer())])));
    return { sha: commit, tree: '', texts, files: Object.fromEntries(RULES.read(texts).photos.map(p => [`photos/${p['사진']}.webp`, 'shipped'])) };
  }
  async function load() {
    let a, b; S.only = '';
    try { [a, b] = await Promise.all([side1('main'), side1('draft').catch(e => e.kind === 'none' ? null : Promise.reject(e))]); } catch (e) { if (HUB.isOpen) throw e; a = await shipped().catch(() => { throw e; }); S.only = e.message; }
    a.data = RULES.read(a.texts); S.main = a; S.broken = '';
    if (!b) S.draft = { ...a, data: RULES.read(a.texts), isNew: true };
    else { try { b.data = RULES.read(b.texts); } catch (e) { S.broken = e.message; } S.draft = b; }
    const apart = S.draft.sha === a.sha ? { behind: 0, notes: [] } : await HUB.between(a.sha, S.draft.sha); S.behind = apart.behind; S.notes = apart.notes;
    recount();
  }
  function recount() {
    if (S.broken) { S.changes = S.groups = []; S.bad = [{ text: S.broken }]; return; }
    S.changes = CHANGES.list(S.main, S.draft); S.groups = CHANGES.groups(S.changes, S.draft.data);
    S.bad = problems(S.draft.data, S.draft.files); const known = new Set(Object.keys(S.main.files).filter(p => p.startsWith('photos/')));
    for (const p of known) if (S.draft.files[p] && S.draft.files[p] !== S.main.files[p]) S.bad.push({ text: `${p.slice(7)}: 사진을 바꿀 때는 새 이름으로 올려 주세요. 앱은 같은 이름의 사진을 다시 받지 않아요` });
  }
  /** 인터넷에 나가 있는 자료가 몇 번째인지. 이 페이지와 같은 곳에 있다 */
  async function look() { try { const r = await fetch(`app/1/list.json?${Date.now()}`, { cache: 'no-store', signal: AbortSignal.timeout(1e4) }); S.out = r.ok ? await r.json() : null; } catch { S.out = null; } }
  let watching = false;
  async function watch() {
    if (watching) return; watching = true;
    try { while (S.main && (!S.out || S.out.commit !== S.main.sha) && S.sentAt) { await new Promise(r => setTimeout(r, CONFIG.wait || 8000)); await look(); if (S.view.name === 'changes' && !box.open) render(); } } finally { watching = false; }
    if (S.sentAt && S.out && S.out.commit === S.main.sha) { S.sentAt = 0; say('내보냈어요. 앱들이 하루 안에 받아 가요.'); render(); }
  }

  // ---- 자료 쓰기. change 는 자료를 고치는 일이고, 그 사이에 초안이 바뀌었으면 새 초안에 다시 한다. older 는 되돌릴 때 사진을 가져올 지난 파일들
  async function keep(title, text, change, files = {}, older = {}) {
    for (let i = 0; i < 4; i++) {
      const d = structuredClone(S.draft.data); change(d); RULES.tidy(d);
      const texts = RULES.write(d), all = { ...files }; for (const [n, t] of Object.entries(texts)) if (t !== S.draft.texts[n]) all['tables/' + n] = t;
      const used = new Set(d.photos.map(p => `photos/${p['사진']}.webp`)); // 쓰지 않게 된 사진은 파일도 지우고, 되돌린 사진은 전에 있던 파일을 다시 잇는다
      for (const p of Object.keys(S.draft.files)) if (p.startsWith('photos/') && !used.has(p)) all[p] = null;
      for (const p of used) { const old = S.main.files[p] || older[p]; if (!S.draft.files[p] && !all[p] && old) all[p] = { sha: old }; }
      if (!Object.keys(all).length) { if (i) return render(); throw new Error('바뀐 것이 없어요.'); } // 새로 읽은 초안에 이미 들어 있으면 담긴 것이다
      const next = { ...S.draft.files }; for (const [p, v] of Object.entries(all)) if (v === null) delete next[p]; else next[p] = next[p] || 'new';
      const known = new Set(S.bad.map(b => b.text)), bad = problems(d, next).filter(b => !known.has(b.text)); if (bad.length) throw new Error(bad.slice(0, 6).map(b => b.text).join('\n'));
      const made = await HUB.save(S.draft, all, text ? `${title}\n\n${text}` : title);
      try { await (S.draft.isNew ? HUB.start('draft', made.sha) : HUB.move('draft', made.sha)); } catch (e) { if (e.kind !== 'moved') throw e; await load(); if (S.broken) throw new Error(S.broken); continue; }
      const shas = { ...S.draft.files }; for (const [p, sha] of Object.entries(made.made)) if (sha === null) delete shas[p]; else shas[p] = sha;
      S.draft = { sha: made.sha, tree: made.tree, files: shas, texts: { ...S.draft.texts, ...texts }, data: d }; S.notes.push({ sha: made.sha, at: new Date().toISOString(), title, text: text || '' });
      recount(); render(); return;
    }
    throw new Error('초안이 자꾸 바뀌고 있어요. 조금 뒤에 다시 해 주세요.');
  }
  /** 단추를 누르는 동안 하나만 하고, 안 되면 까닭을 말한다 */
  async function busy(work, done) { if (S.isBusy) return; S.isBusy = true; document.body.classList.add('busy'); try { await work(); if (done) say(done); } catch (e) { notice(e); } finally { S.isBusy = false; document.body.classList.remove('busy'); } }
  const notice = e => { console.warn(e); ask({ title: '하지 못했어요', body: [h('p.lines', null, e.message)], yes: '확인' }); };

  // 다시 묻는 동안 멈춘 것이 아니라고 알린다
  HUB.onslow = () => { const b = box.open && box.querySelector('footer button:disabled'); if (b) b.textContent = '답을 기다리는 중…'; else say('깃허브의 답이 늦어서 다시 묻고 있어요.'); };

  // ---- 물어보는 상자와 쓰는 상자
  let dirty = false;
  const close = () => { dirty = false; box.close(); };
  box.addEventListener('cancel', e => { if (dirty) { e.preventDefault(); leave(); } });
  box.addEventListener('close', () => { if (!box.open) box.replaceChildren(); }); // 닫자마자 다른 상자가 열렸으면 그대로 둔다
  window.addEventListener('beforeunload', e => { if (box.open && dirty) e.preventDefault(); });
  const leave = () => { const foot = box.querySelector('footer'); if (!dirty) return close(); foot.replaceChildren(h('span.grow', null, '쓰던 것을 버릴까요?'), button('이어 쓰기', () => foot.replaceChildren(...foot.kept)), button('버리기', close, 'red')); };
  function open(...kids) { dirty = false; put(box, kids); if (!box.open) box.showModal(); }
  function ask({ title, body = [], yes, no, onyes, look = 'main' }) {
    const go = button(yes, async () => { if (!onyes) return close(); go.disabled = true; try { await onyes(); if (box.contains(go)) close(); } catch (e) { go.disabled = false; go.textContent = yes; bad.textContent = e.message; } }, look), bad = h('p.bad');
    open(h('h2', null, title), ...body, bad, h('footer', null, no && button(no, close), go)); go.focus();
  }

  const spotText = p => p ? `${p[0]}, ${p[1]}` : '';
  function readSpot(s) { if (!s.trim()) return null; const m = s.match(/(3\d\.\d+)[^\d]+(12\d\.\d+|13\d\.\d+)/); if (!m) throw new Error('위치는 36.123456, 128.123456 처럼 적어 주세요.'); return [+m[1], +m[2]]; }
  /** 칸 하나. type: line 한 줄, long 여러 줄, one 하나 고르기, many 여럿 고르기, yes 켜고 끄기, day 날, spot 위치, address 주소 */
  function field(f, value) {
    const id = 'f' + Math.random().toString(36).slice(2), name = h('label', { for: id }, f.label, f.optional && h('small', null, ' 없어도 돼요')); let input, read, row;
    const watchIt = e => { e.addEventListener('input', () => { dirty = true; }); return e; };
    if (f.type === 'long') { input = watchIt(h('textarea', { id, rows: f.rows || 5 })); input.value = value || ''; read = () => input.value.replace(/\r/g, '').trim(); }
    else if (f.type === 'one') { input = watchIt(h('select', { id }, f.options.map(o => Array.isArray(o) ? o : [o, o]).map(([v, t]) => h('option', { value: v }, t)))); input.value = value ?? ''; read = () => input.value; }
    else if (f.type === 'many') { const all = f.options.map(o => { const [v, t] = Array.isArray(o) ? o : [o, o], c = watchIt(h('input', { type: 'checkbox', checked: (value || []).includes(v) })); return { v, c, e: h('label.pick', null, c, h('span', null, t)) }; }); input = h('div.picks', { id, role: 'group', 'aria-label': f.label }, all.map(a => a.e)); read = () => all.filter(a => a.c.checked).map(a => a.v); }
    else if (f.type === 'yes') { input = watchIt(h('input', { type: 'checkbox', id, checked: !!value })); read = () => input.checked; row = h('div.field.yes', null, input, h('label', { for: id }, f.label, f.hint && h('small', null, ' ' + f.hint))); }
    else {
      input = watchIt(h('input', { id, type: f.type === 'day' ? 'date' : 'text', autocomplete: 'off', spellcheck: 'false', placeholder: f.example })); input.value = f.type === 'spot' ? spotText(value) : value || '';
      read = () => f.type === 'spot' ? readSpot(input.value) : input.value.trim();
      if (f.type === 'spot') { const see = h('a.quiet', { target: '_blank', rel: 'noopener noreferrer' }, '지도에서 보기'), fresh = () => { let p; try { p = readSpot(input.value); } catch { p = null; } see.hidden = !p; if (p) see.href = map(f.name || '여기', ...p); }; input.addEventListener('input', fresh); fresh(); name.append(see); }
    }
    return { key: f.key, f, input, read, row: row || h('div.field', null, name, input, f.hint && h('small.hint', null, f.hint)) };
  }
  /** 쓰는 상자. save 는 읽은 값들을 받아 자료를 고치고, 안 되면 까닭을 던진다 */
  function form({ title, intro, fields, values = {}, save, yes = '초안에 담기', look = 'main', done = '초안에 담았어요.' }) {
    const all = fields.map(f => f.head ? { row: h('h3', null, f.head) } : field(f, values[f.key])), bad = h('p.bad.lines', { role: 'alert' });
    const go = h('button.' + look, { type: 'submit' }, yes), foot = h('footer', null, button('그만두기', leave), go); foot.kept = [...foot.childNodes];
    const e = h('form', { onsubmit: async ev => {
      ev.preventDefault(); if (go.disabled) return; go.disabled = true; go.textContent = '담는 중…'; bad.textContent = '';
      try { const v = {}; for (const a of all) if (a.key) { v[a.key] = a.read(); if (!a.f.optional && a.f.type !== 'yes' && a.f.type !== 'many' && (v[a.key] === '' || v[a.key] === null)) { a.input.focus(); throw new Error(`${a.f.label}: 비어 있어요.`); } if (a.f.type === 'address' && v[a.key] && !v[a.key].split(' ').every(RULES.isAddress)) { a.input.focus(); throw new Error(`${a.f.label}: http로 시작하는 주소를 적어 주세요.`); } } await save(v); close(); if (done) say(done); } catch (er) { console.warn(er); bad.textContent = er.message; go.disabled = false; go.textContent = yes; }
    } }, h('h2', null, title), intro && h('p.intro', null, intro), h('div.fields', null, all.map(a => a.row)), bad, foot);
    open(e); const first = all.find(a => a.input && a.input.focus); if (first) first.input.focus();
  }

  // ---- 여러 상자가 함께 쓰는 칸들
  const D = () => S.draft.data;
  const SOURCE = (what = '확인한 자료') => [
    { key: '자료', label: `${what}의 이름`, type: 'line', example: '한국민족문화대백과사전' }, { key: '주소', label: `${what}의 주소`, type: 'address', example: 'https://' }, { key: '확인한 날', label: '확인한 날', type: 'day' }];
  const NEWER = [{ key: '새 자료의 해', label: '새 자료가 나온 해', type: 'line', optional: true, example: '2026' }, { key: '새 자료의 주소', label: '지금 절에 있다고 적은 새 자료의 주소', type: 'address', optional: true, example: 'https://', hint: '불상, 그림, 책처럼 옮길 수 있는 보물에는 꼭 있어야 해요.' }];
  const sourceIn = v => ({ '자료': v['자료'], '주소': v['주소'], '확인한 날': v['확인한 날'], ...(v['새 자료의 주소'] !== undefined ? { '새 자료의 해': v['새 자료의 해'], '새 자료의 주소': v['새 자료의 주소'] } : {}) });
  const proof = v => [v['주소'], v['새 자료의 주소']].filter(Boolean).join('\n');
  const PLACE = [{ key: '이름', label: '이름', type: 'line' }, { key: '지역', label: '지역', type: 'line', example: '경남 합천군' }, { key: '위치', label: '위치 (위도, 경도)', type: 'spot', example: '35.801100, 128.098700', hint: '네이버 지도에서 찾은 위치는 약관 때문에 적지 않아요.' }, { key: '거리', label: '스탬프를 찍을 수 있는 거리 (m)', type: 'line', optional: true, example: String(RULES.REACH), hint: `비워 두면 ${RULES.REACH}m예요. 절에 갔는데도 스탬프가 안 열린다는 말이 나올 때만 적어요.` }, { key: '순례지', label: '순례지', type: 'many', options: RULES.PILGRIMAGES }];
  const THING1 = [
    { key: '짧은 이름', label: '짧은 이름', type: 'line', hint: '앱에 크게 나오는 이름이에요. 절 이름은 빼고 적어요.' }, { key: '이름', label: '온 이름', type: 'line', hint: '국가유산청 기록에 적힌 그대로예요.' }, { key: '종류', label: '종류', type: 'one', options: RULES.KINDS },
    { key: '시대', label: '시대', type: 'line', optional: true, example: '고려 우왕 3년(1377)' }, { key: '시대 갈래', label: '시대 갈래', type: 'many', options: RULES.ERAS }, { key: '건물', label: '있는 건물', type: 'line', optional: true }, { key: '위치', label: '위치 (위도, 경도)', type: 'spot', optional: true, hint: '모르면 비워 두세요. 앱에는 절에 있다는 것만 나와요.' }];
  const STORY = { key: '설명', label: '국가유산청 설명', type: 'long', rows: 9, hint: '국가유산청 글을 그대로 옮기고, 문단은 빈 줄로 나눠요.' };
  const story = s => s.split(/\n\s*\n/).map(p => p.replace(/\s*\n\s*/g, ' ').trim()).filter(Boolean);
  const nameOf = t => `${t['절']} ${t['짧은 이름']}`;

  const editTemple = n => { const t = EDIT.templeOf(D(), n); form({
    title: `${t['이름']} 고치기`, fields: [...PLACE, { key: '흐림', label: '위성사진이 흐린 곳', type: 'yes', hint: '앱이 위성사진 대신 지도를 보여 줘요.' }], values: { '이름': t['이름'], '지역': t['지역'], '위치': RULES.spot(t), '거리': t['스탬프 거리'], '순례지': split(t['순례지']), '흐림': t['위성사진'] === '흐림' },
    save: v => keep(`${v['이름']}: 절 고침`, '', d => EDIT.setTemple(d, n, v)),
  }); };
  const editHeritage = n => { const t = EDIT.templeOf(D(), n), s = EDIT.sourceOf(D(), '세계유산', n) || {}; form({
    title: `${t['이름']} 세계유산`, intro: '유네스코 목록에 이름이 적힌 절만 넣어요.', fields: [{ key: '세계유산', label: '세계유산', type: 'one', optional: true, options: [['', '아니에요'], ...RULES.HERITAGE] }, ...SOURCE().map(f => ({ ...f, optional: true }))], values: { '세계유산': t['세계유산'], '확인한 날': today(), ...s },
    save: v => keep(`${t['이름']}: 세계유산 ${v['세계유산'] || '아님'}`, proof(v), d => { EDIT.setTemple(d, n, { '세계유산': v['세계유산'] }); if (v['세계유산']) EDIT.setSource(d, '세계유산', n, sourceIn(v)); }),
  }); };
  const editIntro = n => { const t = EDIT.templeOf(D(), n), w = D().words['절 소개'][n] || {}; form({
    title: `${t['이름']} 소개`, fields: [{ key: '글', label: '절 소개', type: 'long', rows: 6, optional: true, hint: '두세 문장이 알맞아요.' }, { key: '달', label: '가기 좋은 달', type: 'many', options: [...Array(12)].map((_, i) => [i + 1, `${i + 1}월`]) }, { key: '까닭', label: '가기 좋은 까닭', type: 'line', optional: true, example: '4월 하순 겹벚꽃, 11월 초 단풍' }], values: { '글': w['글'], '달': w['가기 좋은 달'], '까닭': w['까닭'] },
    save: v => keep(`${t['이름']}: 절 소개 고침`, '', d => EDIT.setIntro(d, n, v)),
  }); };
  const editWalk = n => { const t = EDIT.templeOf(D(), n), w = D().words['걸어서 가는 절'][n] || {}; form({
    title: `${t['이름']} 길 안내`, intro: '찻길이 없어서 다른 곳까지만 길을 안내해야 하는 절에만 적어요.', fields: [{ key: '안내할 곳', label: '어디까지 안내할지', type: 'line', optional: true, example: '백담사 주차장' }, { key: '글', label: '거기서부터 어떻게 가는지', type: 'long', rows: 3, optional: true }], values: w,
    save: v => keep(`${t['이름']}: 길 안내 고침`, '', d => EDIT.setWalk(d, n, v)),
  }); };
  const editSource = (what, id, name) => form({ title: `${name}: 확인한 자료`, fields: [...SOURCE(), ...(what === '보물' ? NEWER : [])], values: EDIT.sourceOf(D(), what, id) || { '확인한 날': today() }, save: v => keep(`${name}: 확인한 자료 고침`, proof(v), d => EDIT.setSource(d, what, id, sourceIn(v))) });
  const editTreasure = code => { const t = EDIT.treasureOf(D(), code); form({
    title: `${nameOf(t)} 고치기`, fields: [...THING1, { key: '소개', label: '우리가 쓴 짧은 소개', type: 'long', rows: 3, optional: true }, STORY], values: { ...t, '위치': RULES.spot(t), '시대 갈래': split(t['시대 갈래']), '소개': (D().words['보물 설명'][code] || {})['글'], '설명': (D().stories[code] || { '글': [] })['글'].join('\n\n') },
    save: v => keep(`${nameOf(t)}: 보물 고침`, '', d => EDIT.setTreasure(d, code, { ...v, '설명': story(v['설명']) })),
  }); };
  const WHY = [{ key: '갈래', label: '어떻게 됐나요', type: 'one', options: Object.entries(RULES.WHY) }, { key: '지금 있는 곳', label: '지금 있는 곳', type: 'line', optional: true }, { key: '까닭', label: '까닭', type: 'long', rows: 3 }, { key: '근거', label: '근거 (기사나 자료의 주소)', type: 'line' }, { key: '확인한 날', label: '확인한 날', type: 'day' }];
  const takeOut = code => { const t = EDIT.treasureOf(D(), code), n = t['절 번호'], T = EDIT.templeOf(D(), n), last = !T['순례지'] && !T['세계유산'] && D().treasures.filter(x => x['절 번호'] === n).length === 1; form({
    title: `${nameOf(t)} 빼기`, intro: `지도와 목록, 보물 수에서 빠져요. 이미 찍은 스탬프는 앱에 그대로 있어요.${last ? ` 하나 남은 보물이라 ${t['절']}도 함께 빠져요.` : ''}`, fields: WHY, values: { '갈래': '다른 곳', '확인한 날': today() }, yes: '초안에서 빼기', look: 'red', done: '초안에서 뺐어요.',
    save: v => keep(`${nameOf(t)}: 목록에서 뺌`, `${v['까닭']}\n${v['근거']}`, d => EDIT.takeOut(d, code, v)),
  }); };
  const editWhy = code => { const t = EDIT.treasureOf(D(), code); form({ title: `${nameOf(t)}: 뺀 까닭`, fields: WHY, values: t, save: v => keep(`${nameOf(t)}: 뺀 까닭 고침`, `${v['까닭']}\n${v['근거']}`, d => Object.assign(EDIT.treasureOf(d, code), v)) }); };
  const putBack = code => { const t = EDIT.treasureOf(D(), code), isOut = D().outTemples.some(x => x['번호'] === t['절 번호']), T = SOURCE('절을 확인한 자료').slice(0, 2).map(f => ({ ...f, key: '절 ' + f.key })); form({
    title: `${nameOf(t)} 다시 넣기`, intro: `절에 있다는 것이 확실할 때만 넣어요.${isOut ? ` ${t['절']}도 함께 돌아와요.` : ''}`, fields: [...SOURCE(), ...NEWER, ...(isOut ? T : [])], values: { '확인한 날': today() },
    save: v => keep(`${nameOf(t)}: 다시 넣음`, proof(v), d => EDIT.putBack(d, code, sourceIn(v), isOut && { '자료': v['절 자료'], '주소': v['절 주소'], '확인한 날': v['확인한 날'] })),
  }); };
  const move = code => { const t = EDIT.treasureOf(D(), code), all = D().temples.filter(x => x['번호'] !== t['절 번호']).sort((a, b) => a['이름'].localeCompare(b['이름'], 'ko')); form({
    title: `${nameOf(t)} 다른 절로 옮기기`, intro: '이미 찍은 스탬프도 새 절의 것이 돼요. 위치와 건물은 비워지니 옮긴 뒤에 다시 적어 주세요.', fields: [{ key: '절', label: '어느 절로', type: 'one', options: all.map(x => [x['번호'], `${x['이름']} (${x['지역']})`]) }, ...SOURCE(), ...NEWER], values: { '절': all[0]['번호'], '확인한 날': today() },
    save: v => keep(`${nameOf(t)}: ${EDIT.templeOf(D(), v['절'])['이름']}로 옮김`, proof(v), d => { EDIT.moveTreasure(d, code, v['절']); EDIT.setSource(d, '보물', code, sourceIn(v)); }),
  }); };
  const CODEFIELD = { key: '코드', label: '보물 번호', type: 'line', example: '12_0023520000000_31', hint: '국가유산청 기록의 번호예요. 국보는 11, 그 밖의 보물은 12로 시작해요.' };
  const renumber = code => { const t = EDIT.treasureOf(D(), code); form({
    title: `${nameOf(t)}: 새 번호`, intro: '국보로 바뀐 때처럼 국가유산청이 번호를 새로 줬을 때 써요. 앱이 옛 번호로 찍은 스탬프를 새 번호로 이어 줘요.', fields: [CODEFIELD, { key: '바뀐 날', label: '바뀐 날', type: 'day' }, { key: '까닭', label: '까닭', type: 'line', example: '국보 제356호로 새로 지정되었다' }], values: { '코드': code, '바뀐 날': today() },
    save: v => keep(`${nameOf(t)}: 번호 바뀜`, v['까닭'], d => EDIT.renumber(d, code, v['코드'], { '바뀐 날': v['바뀐 날'], '까닭': v['까닭'] })),
  }); };
  const addTreasure = n => { const t = EDIT.templeOf(D(), n); form({ title: `${t['이름']}에 보물 넣기`, fields: [CODEFIELD, ...THING1, STORY, ...SOURCE(), ...NEWER], values: { '종류': '건물', '확인한 날': today() }, save: v => keep(`${t['이름']} ${v['짧은 이름']}: 새 보물`, proof(v), d => EDIT.addTreasure(d, n, { ...v, '설명': story(v['설명']), source: sourceIn(v) })) }); };
  const addTemple = () => { const own = (f, k) => ({ ...f, key: '절 ' + f.key, label: k || f.label }); let made; form({
    title: '새 절 넣기', intro: `번호는 저절로 ${EDIT.nextNumber(D())}번이 돼요. 순례지에 드는 절이 아니면 보물을 하나 함께 넣어야 해요.`,
    fields: [...PLACE.map(f => own(f)), ...SOURCE('절을 확인한 자료').slice(0, 2).map(f => own(f)), { key: '확인한 날', label: '확인한 날', type: 'day' }, { head: '첫 보물 (순례지에 드는 절이면 비워 두어도 돼요)' }, ...[CODEFIELD, ...THING1, STORY, ...SOURCE('보물을 확인한 자료').slice(0, 2), ...NEWER].map(f => ({ ...f, optional: true }))], values: { '종류': '건물', '확인한 날': today() },
    save: async v => {
      const day = v['확인한 날'], first = v['코드'] ? { ...v, '설명': story(v['설명']), source: { ...sourceIn(v), '확인한 날': day } } : null;
      await keep(`${v['절 이름']}: 새 절`, proof(v), d => { made = EDIT.addTemple(d, { '이름': v['절 이름'], '지역': v['절 지역'], '위치': v['절 위치'], '거리': v['절 거리'], '순례지': v['절 순례지'] }, { '자료': v['절 자료'], '주소': v['절 주소'], '확인한 날': day }, first); }); go({ name: 'temple', n: made });
    },
  }); };

  // ---- 사진
  const urls = new Map(); let older = {}; // 되돌리려는 때의 파일들
  /** 사진 한 장. 인터넷에 나가 있으면 거기서, 아직 초안이거나 지난 것이면 깃허브에서 받는다 */
  function picture(id, alt = '') {
    const path = `photos/${id}.webp`, sha = S.draft.files[path] || S.main.files[path] || older[path], img = h('img', { alt, loading: 'lazy' });
    const fetchIt = async () => { if (!sha) return; if (!urls.has(sha)) urls.set(sha, HUB.blob(sha).then(b => URL.createObjectURL(new Blob([b], { type: 'image/webp' })))); try { img.src = await urls.get(sha); } catch { urls.delete(sha); } };
    if (sha && sha === S.main.files[path]) { img.addEventListener('error', fetchIt, { once: true }); img.src = path; } else fetchIt();
    return img;
  }
  async function shrink(file) {
    const p = await createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => { throw new Error(`${file.name}: 사진으로 열 수 없어요.`); }), k = Math.min(1, 1080 / Math.max(p.width, p.height)), w = Math.round(p.width * k), t = Math.round(p.height * k);
    const c = h('canvas', { width: w, height: t }); c.getContext('2d').drawImage(p, 0, 0, w, t); // 다시 그리면 찍은 곳 같은 숨은 정보도 사라진다
    const b = await new Promise(r => c.toBlob(r, 'image/webp', .82)); if (!b || b.type !== 'image/webp') throw new Error('이 브라우저에서는 사진을 줄일 수 없어요. 크롬에서 해 주세요.');
    return { bytes: new Uint8Array(await b.arrayBuffer()), w, h: t };
  }
  const PHOTO = n => [{ key: '출처', label: '받은 곳', type: 'one', options: Object.keys(RULES.CREDITS) }, { key: '찍은 사람', label: '찍은 사람', type: 'line', optional: true }, { key: '보물', label: '어떤 보물의 사진인가요', type: 'one', optional: true, options: [['', '절 사진이에요'], ...D().treasures.filter(t => t['절 번호'] === n).map(t => [t['코드'], t['짧은 이름']])] }];
  const addPhotos = n => { const t = EDIT.templeOf(D(), n), input = h('input', { type: 'file', accept: 'image/*', multiple: true }); input.addEventListener('change', () => { const files = [...input.files]; if (files.length) form({
    title: `${t['이름']} 사진 ${files.length}장 넣기`, intro: '마음대로 써도 되는 사진(공공누리 제1유형이나 직접 찍은 것)만 넣어요. 알맞은 크기로 줄여서 올려요.', fields: [...PHOTO(n), { key: '괜찮다', label: '마음대로 써도 되는 사진이에요', type: 'yes', hint: '공공누리 제1유형이나 직접 찍은 사진' }], values: { '출처': Object.keys(RULES.CREDITS)[0], '보물': '' }, done: '초안에 사진을 담았어요.',
    save: async v => {
      if (!v['괜찮다']) throw new Error('마음대로 써도 되는 사진인지 확인하고 표시해 주세요.');
      const made = [], up = {}, stem = 'P' + today().replaceAll('-', '') + Date.now().toString(36).slice(-5).toUpperCase();
      for (const [i, f] of files.entries()) { const p = await shrink(f), id = `${stem}-${i + 1}`; made.push({ '사진': id, '찍은 사람': v['찍은 사람'], '가로': String(p.w), '세로': String(p.h), '출처': v['출처'], '보물': v['보물'] }); up[`photos/${id}.webp`] = p.bytes; }
      await keep(`${t['이름']}: 사진 ${files.length}장 넣음`, '', d => { for (const p of made) EDIT.addPhoto(d, n, p); }, up);
    },
  }); }); input.click(); };
  const editPhoto = (n, p) => form({ title: '사진 고치기', fields: PHOTO(n), values: p, save: v => keep(`${EDIT.templeOf(D(), n)['이름']}: 사진 ${p['사진']} 고침`, '', d => EDIT.setPhoto(d, p['사진'], v)) });
  const dropPhoto = (n, p) => ask({ title: '이 사진을 뺄까요?', body: [h('div.photo.large', null, picture(p['사진']))], yes: '초안에서 빼기', no: '그만두기', look: 'red', onyes: () => keep(`${EDIT.templeOf(D(), n)['이름']}: 사진 ${p['사진']} 뺌`, '', d => EDIT.dropPhoto(d, p['사진'])) });
  const shift = (n, p, by) => busy(() => keep(`${EDIT.templeOf(D(), n)['이름']}: 사진 차례 바꿈`, '', d => EDIT.shiftPhoto(d, p['사진'], by)));

  // ---- 왼쪽: 찾기와 절 목록
  const FILTERS = { '모두': () => true, '바뀐 절': t => S.changes.some(c => c.n === t['번호']), '순례지': t => t['순례지'], '보물': t => D().treasures.some(x => x['절 번호'] === t['번호']), '국보': t => D().treasures.some(x => x['절 번호'] === t['번호'] && x['국보']), '세계유산': t => t['세계유산'], '사진 없음': t => !EDIT.photosOf(D(), t['번호']).length, '소개 없음': t => !D().words['절 소개'][t['번호']], '빠진 절': () => true };
  const flat = s => s.normalize('NFC').toLowerCase().replace(/\s/g, '');
  let listBox;
  function drawList() {
    const isOut = S.filter === '빠진 절', word = flat(S.find), rows = isOut ? D().outTemples : D().temples, by = new Map(); for (const t of isOut ? D().outTreasures : D().treasures) by.set(t['절 번호'], [...(by.get(t['절 번호']) || []), t]);
    const bad = new Set(S.bad.map(b => b.n)), changed = new Set(S.changes.map(c => c.n)), list = rows.filter(t => FILTERS[S.filter](t) && (!word || flat(t['이름'] + t['지역']).includes(word) || t['번호'] === word || (by.get(t['번호']) || []).some(x => flat(x['이름']).includes(word))));
    put(listBox, h('p.count', null, `${isOut ? '빠진 절 ' : '절 '}${list.length}곳`), ...list.map(t => { const n = t['번호'], items = by.get(n) || [], gold = items.filter(x => x['국보']).length, isOn = S.view.name === 'temple' && S.view.n === n;
      return h('button.temple' + (isOn ? '.on' : ''), { type: 'button', 'aria-current': isOn && 'true', onclick: () => go({ name: 'temple', n }) }, h('b', null, t['이름']), h('em', null, items.length ? `보물 ${items.length}${gold ? ` · 국보 ${gold}` : ''}` : ''), h('span', null, t['지역']), bad.has(n) ? h('i.dot.red', { title: '잘못된 곳이 있어요' }) : changed.has(n) && h('i.dot', { title: '초안에서 바뀌었어요' })); }));
  }
  /** 좁은 화면에서 목록으로. 보던 절이 있는 자리를 보여 준다 */
  const toList = () => { document.body.classList.remove('reading'); const on = listBox.querySelector('.on'); if (on) on.scrollIntoView({ block: 'center' }); };
  function drawSide() {
    const c = S.broken ? null : CHANGES.count(D()), tab = (name, text, more) => h('button.tab' + (S.view.name === name ? '.on' : ''), { type: 'button', onclick: () => go({ name }) }, text, more);
    const find = h('input', { type: 'search', placeholder: '절, 보물, 지역 찾기', 'aria-label': '절, 보물, 지역 찾기', value: S.find, oninput: e => { S.find = e.target.value; drawList(); } }), scroll = listBox ? listBox.scrollTop : 0;
    listBox = h('div.list');
    put(side, h('header', null, CONFIG.note && h('p.test', null, CONFIG.note), h('h1', null, '절마다 자료'), c && h('p', null, `절 ${c['절']}곳 · 보물 ${c['보물']}점 · 국보 ${c['국보']}점`)),
      h('nav', null, h('button.tab.narrow', { type: 'button', onclick: toList }, '절 목록'), tab('changes', '바뀐 내용', S.changes.length > 0 && h('span.num', null, S.changes.length)), tab('history', '지난 기록')),
      !S.broken && h('div.find', null, find, h('div.chips', null, Object.keys(FILTERS).map(f => h('button.chip' + (S.filter === f ? '.on' : ''), { type: 'button', 'aria-pressed': String(S.filter === f), onclick: () => { S.filter = f; drawSide(); listBox.scrollTop = 0; } }, f)))), listBox,
      h('footer', null, HUB.isOpen ? [h('span', null, '고칠 수 있어요'), !S.broken && button('새 절', addTemple, 'quiet'), button('열쇠 빼기', () => { HUB.close(); render(); }, 'quiet')] : [h('span', null, '보기만 하고 있어요'), button('열쇠 넣기', askKey, 'main')]));
    if (!S.broken) drawList(); listBox.scrollTop = scroll;
  }

  // ---- 바뀐 내용과 내보내기
  const LONG = ['절 소개', '국가유산청 설명', '우리가 쓴 소개', '길 안내'];
  function line(l) {
    if (LONG.includes(l.label) && l.before && l.after) { const [a, x, y, b] = CHANGES.differ(l.before, l.after), short = (s, isHead) => s.length > 60 ? isHead ? '… ' + s.slice(-50) : s.slice(0, 50) + ' …' : s; return h('div.line', null, h('dt', null, l.label), h('dd', null, h('p.was', null, short(a, true), h('mark', null, x), short(b)), h('p.now', null, short(a, true), h('mark', null, y), short(b)))); }
    return h('div.line', null, h('dt', null, l.label), h('dd', null, l.before && h('p.was', null, linked(l.before)), l.after ? h('p.now', null, linked(l.after)) : h('p.now.none', null, '지워요')));
  }
  /** 바뀐 것 하나. isPlain 이면 단추 없이 보여 주기만 한다 */
  function change(c, isPlain) {
    const undo = !isPlain && HUB.isOpen && c.kind !== '파일' && button('되돌리기', () => ask({ title: `${c.name}: 되돌릴까요?`, body: [h('p', null, '앱에 나가 있는 자료의 모습으로 돌아가요.')], yes: '되돌리기', no: '그만두기', onyes: () => keep(`되돌리기: ${c.name}`, '', d => EDIT.restore(d, S.main.data, c.kind, c.id)) }), 'quiet');
    return h('article.change', null, h('div.head', null, h('span.kind', null, c.kind), h('b', null, c.name), h('span.state.' + c.state, null, c.word), h('span.grow'), undo), c.kind === '사진' && h('div.photo', null, picture(c.id)), c.lines.length > 0 && h('dl', null, c.lines.map(line)));
  }
  function sent() {
    const { out, main: m } = S; if (out && out.commit === m.sha) return h('p.sent.ok', null, `앱에 나가 있는 자료: ${out.number}번째 (${out.day})`);
    const late = S.sentAt && Date.now() - S.sentAt > (CONFIG.late || 6e5), more = link(`${CONFIG.site}/${CONFIG.owner}/${CONFIG.repo}/actions`, '깃허브에서 보기');
    if (S.sentAt && !late) return h('p.sent.busy', null, '내보내는 중이에요. 1~2분 걸려요. 이 페이지를 닫아도 돼요.');
    return h('p.sent.bad', null, out ? `마지막에 내보낸 자료가 아직 나가지 않았어요. 지금 앱에 나가 있는 것은 ${out.number}번째 (${out.day})예요. ` : '나가 있는 자료를 읽지 못했어요. ', HUB.isOpen && button('다시 내보내기', () => busy(async () => { await HUB.again(); sending(); }), 'quiet'), ' ', more);
  }
  function sending() { S.sentAt = Date.now(); sessionStorage.sent = `${S.main.sha} ${S.sentAt}`; render(); watch(); }
  const publish = () => { const a = CHANGES.count(S.main.data), b = CHANGES.count(D()); ask({
    title: `바뀐 것 ${S.changes.length}가지를 앱에 내보낼까요?`, body: [h('p', null, numbers(a, b)), h('p', null, '1~2분 뒤부터 앱들이 하루 안에 받아 가요. 내보낸 뒤에도 다시 고쳐서 또 내보낼 수 있어요.')], yes: '내보내기', no: '그만두기',
    onyes: async () => {
      const now = await HUB.branch('draft'); if (now.sha !== S.draft.sha) { await load(); render(); throw new Error('보시는 사이에 초안이 바뀌었어요. 바뀐 내용을 다시 보고 내보내 주세요.'); }
      try { await HUB.move('main', S.draft.sha); } catch (e) { if (e.kind === 'moved') { await load(); render(); throw new Error('나가 있는 자료가 그 사이에 바뀌었어요. 바뀐 내용을 다시 보고 내보내 주세요.'); } throw e; }
      S.main = { ...S.draft, data: structuredClone(S.draft.data) }; S.notes = []; recount(); sending();
    },
  }); };
  const numbers = (a, b) => ['절', '보물', '국보', '사진'].map(k => `${k} ${a[k] === b[k] ? a[k] : `${a[k]} → ${b[k]}`}`.replaceAll(' ', '\u00a0')).join(' · ');
  function drawChanges() {
    const some = S.changes.length > 0, canSend = HUB.isOpen && some && !S.bad.length && !S.behind;
    put(main, h('header.top', null, h('div.grow', null, h('h2', null, '바뀐 내용'), h('p', null, S.only ? `앱에 나가 있는 자료만 보여 드려요. ${S.only}` : S.broken ? '초안에 읽을 수 없는 표가 있어요. 앱에는 전에 내보낸 자료가 그대로 있어요.' : some ? `초안에 담아 둔 것이 ${S.changes.length}가지 있어요. 내보내기 전까지 앱에는 나가지 않아요.` : '초안에 담아 둔 것이 없어요. 앱에 나가 있는 자료와 같아요.')), some && h('button.main.big', { type: 'button', disabled: !canSend, onclick: publish }, '내보내기')),
      sent(),
      some && h('p.numbers', null, numbers(CHANGES.count(S.main.data), CHANGES.count(D()))),
      some && !HUB.isOpen && h('p.note', null, '내보내려면 열쇠가 있어야 해요. ', button('열쇠 넣기', askKey, 'quiet')),
      S.behind > 0 && h('div.note', null, h('p', null, `깃허브에서 바로 고친 것 ${S.behind}가지가 초안에 없어요. 먼저 초안에 합쳐 주세요.`), HUB.isOpen && button('초안에 합치기', () => busy(async () => { try { await HUB.merge('draft', 'main', '깃허브에서 고친 것을 합침'); } catch (e) { throw e.kind === 'moved' ? new Error('같은 곳을 서로 다르게 고쳐서 저절로 합칠 수 없어요. 클로드에게 말해 주세요.') : e; } await load(); render(); }, '합쳤어요.'), 'main')),
      S.bad.length > 0 && h('section.wrong', null, h('h3', null, `고쳐야 내보낼 수 있어요 (${S.bad.length}가지)`), h('ul', null, S.bad.slice(0, 40).map(b => h('li', null, b.n && !S.broken ? button(EDIT.templeOf(D(), b.n) ? EDIT.templeOf(D(), b.n)['이름'] : b.n, () => go({ name: 'temple', n: b.n }), 'quiet') : '', ' ', b.text))), S.broken && h('p.sub', null, '깃허브에서 바로 고치다가 표가 어긋났어요. 깃허브에서 마저 고치거나 클로드에게 말해 주세요.')),
      ...S.groups.map(g => h('section.group', null, h('h3', null, g.n ? button(g.title, () => go({ name: 'temple', n: g.n }), 'plain') : g.title, h('small', null, g.region)), g.items.map(c => change(c)))),
      S.notes.length > 0 && h('section.notes', null, h('h3', null, '초안에 담은 차례'), [...S.notes].reverse().map(c => entry(c))));
  }
  const entry = (c, act) => h('div.entry', null, h('div.grow', null, h('time', null, when(c.at)), h('b', null, c.title), c.text && h('p.lines', null, linked(c.text))), act);
  async function drawHistory() {
    const canUndo = HUB.isOpen && !S.broken, view = S.view, from = S.main.sha, list = h('section.notes');
    put(main, h('header.top', null, h('div', null, h('h2', null, '지난 기록'), h('p', null, `지금까지 앱에 내보낸 것들이에요. 새것부터 보여요.${canUndo ? ' 되돌리기를 누르면 그때 고친 것만 고치기 전으로 돌아가요.' : ''}`))), h('p.wait', null, '읽고 있어요…'));
    async function more(page) {
      const got = await HUB.history(from, page); list.append(...got.notes.map(c => entry(c, canUndo && c.parent && button('되돌리기', () => undoPast(c), 'quiet'))));
      if (got.isMore) { const next = button('더 보기', async () => { next.disabled = true; try { await more(page + 1); next.remove(); } catch (e) { next.disabled = false; notice(e); } }, 'more'); list.append(next); }
    }
    try { await more(1); if (S.view === view) main.lastChild.replaceWith(list); } catch (e) { if (S.view === view) main.lastChild.replaceWith(h('p.bad', null, e.message)); }
  }
  /** 이미 내보낸 것 하나를 되돌려 초안에 담는다. 무엇이 어떻게 바뀌는지 먼저 보여 준다 */
  const undoPast = c => busy(async () => {
    const [x, y] = await Promise.all([c.parent, c.sha].map(async sha => { const files = await HUB.filesAt(sha); return { files, data: RULES.read(await tables(files), true) }; }));
    const d = structuredClone(D()), left = EDIT.revert(d, x.data, y.data); RULES.tidy(d); older = x.files;
    const list = CHANGES.list({ data: D(), files: {} }, { data: d, files: {} }), what = h('p.intro', null, `${when(c.at)} · ${c.title}`);
    const others = left.length > 0 && h('div.note', null, h('b', null, '그대로 두는 것'), h('ul', null, left.map(l => h('li', null, `${l.name}: ${l.why}`))));
    if (!list.length) return ask({ title: '되돌릴 것이 없어요', body: [what, others || h('p', null, '절과 보물, 글, 사진은 이미 그 전의 모습이에요.')], yes: '확인' });
    ask({
      title: '이때 고친 것을 되돌릴까요?', body: [what, h('p', null, '아래처럼 돌아가요. 초안에 담아 두니, 바뀐 내용에서 보고 내보내면 앱에 나가요.'), ...list.slice(0, 20).map(l => change(l, true)), list.length > 20 && h('p.sub', null, `그 밖에 ${list.length - 20}가지`), others], yes: '초안에 담기', no: '그만두기',
      onyes: async () => { await keep(`되돌림: ${c.title}`, `${when(c.at)}에 한 것을 되돌렸어요.`, d => { EDIT.revert(d, x.data, y.data); }, {}, x.files); go({ name: 'changes' }); say('초안에 되돌려 담았어요.'); },
    });
  });

  // ---- 절 하나
  const sourceLine = (what, id, name) => { const s = EDIT.sourceOf(D(), what, id); return h('p.source', null, what === '세계유산' ? '세계유산 자료: ' : '확인한 자료: ', s ? [s['주소'].split(' ').map((a, i) => [i ? ' ' : '', link(a, s['자료'])]), s['새 자료의 주소'] && [', ', s['새 자료의 주소'].split(' ').map((a, i) => [i ? ' ' : '', link(a, `새 자료${s['새 자료의 해'] ? ` (${s['새 자료의 해']}년)` : ''}`)])], ' · ', h('span.whole', null, `${s['확인한 날']}에 확인`)] : '없음', HUB.isOpen && button('고치기', () => editSource(what, id, name), 'quiet')); };
  const mark = (kind, id) => { const c = S.changes.find(c => c.kind === kind && c.id === id); return c && h('span.state.' + c.state, null, c.word); };
  function treasureCard(t) {
    const code = t['코드'], w = D().words['보물 설명'][code], k = D().stories[code], isMine = HUB.isOpen;
    return h('article.thing', null, treasureStamp(t, 64), h('div.grow', null,
      h('div.head', null, h('b', null, t['짧은 이름']), t['국보'] && h('span.gold', null, '국보'), mark('보물', code)),
      h('p.sub', null, [t['종류'], t['시대'], t['건물']].filter(Boolean).join(' · '), ' · ', t['위도'] ? link(map(nameOf(t), t['위도'], t['경도']), '지도에서 보기') : '절 안의 자리는 몰라요'),
      w && h('p', null, w['글']), k && h('details', null, h('summary', null, '국가유산청 설명'), k['글'].map(p => h('p', null, p))),
      sourceLine('보물', code, nameOf(t)),
      isMine && h('div.acts', null, button('고치기', () => editTreasure(code)), button('빼기', () => takeOut(code)), button('다른 절로', () => move(code)), button('번호 바꾸기', () => renumber(code)))));
  }
  const outCard = t => h('article.thing.out', null, treasureStamp(t, 64), h('div.grow', null, h('div.head', null, h('b', null, t['짧은 이름']), t['국보'] && h('span.gold', null, '국보'), mark('보물', t['코드'])),
    h('p.sub', null, [RULES.WHY[t['갈래']] || t['갈래'], t['지금 있는 곳']].filter(Boolean).join(' · ')), h('p', null, t['까닭']), h('p.source', null, '근거: ', linked(t['근거']), ' · ', h('span.whole', null, `${t['확인한 날']}에 확인`)), HUB.isOpen && h('div.acts', null, button('다시 넣기', () => putBack(t['코드'])), button('까닭 고치기', () => editWhy(t['코드'])))));
  function drawTemple() {
    const n = S.view.n, t = EDIT.templeOf(D(), n); if (!t) return go({ name: 'changes' });
    const isOut = D().outTemples.includes(t), items = D().treasures.filter(x => x['절 번호'] === n), left = D().outTreasures.filter(x => x['절 번호'] === n), pics = EDIT.photosOf(D(), n), only = D().photos.filter(p => !p['절 번호'] && items.some(x => x['코드'] === p['보물'])), w = D().words['절 소개'][n], k = D().words['걸어서 가는 절'][n], isMine = HUB.isOpen && !isOut, bad = S.bad.filter(b => b.n === n);
    const photo = (p, i, list) => h('figure', null, h('div.photo', null, picture(p['사진'], `${t['이름']} 사진 ${i + 1}`)), h('figcaption', null, RULES.credit(p), p['보물'] && h('small', null, (EDIT.treasureOf(D(), p['보물']) || {})['짧은 이름']), mark('사진', p['사진'])),
      isMine && h('div.acts', null, p['절 번호'] && i > 0 && button('앞으로', () => shift(n, p, -1)), p['절 번호'] && i < list.length - 1 && button('뒤로', () => shift(n, p, 1)), button('고치기', () => editPhoto(n, p)), button('빼기', () => dropPhoto(n, p))));
    put(main, 
      h('header.top.about', null, templeStamp(t, 92), h('div.grow', null, h('h2', null, t['이름'], mark('절', n)), h('p', null, `${t['지역']} · ${n}번`), h('p.tags', null, split(t['순례지']).map(p => h('span', null, p)), t['세계유산'] && h('span', null, `세계유산 ${t['세계유산']}`), t['위성사진'] && h('span', null, '위성사진 흐림'))), isMine && h('div.acts', null, button('절 고치기', () => editTemple(n)), button('세계유산', () => editHeritage(n)))),
      isOut && h('p.note', null, '목록에서 빠진 절이에요. 앱의 지도와 목록에는 나오지 않고, 이미 찍은 스탬프와 방문기만 남아 있어요. 아래 보물을 다시 넣으면 절도 돌아와요.'),
      bad.length > 0 && h('section.wrong', null, h('h3', null, '고쳐야 할 곳'), h('ul', null, bad.map(b => h('li', null, b.text)))),
      h('section', null, h('h3', null, '절 소개', isMine && button('고치기', () => editIntro(n), 'quiet')), w ? [h('p.read', null, w['글']), w['가기 좋은 달'] && h('p.sub', null, `가기 좋은 때: ${w['가기 좋은 달'].map(m => m + '월').join(', ')} (${w['까닭']})`)] : h('p.sub', null, '아직 없어요.'),
        (k || isMine) && h('p.sub', null, k ? `길 안내: ${k['안내할 곳']}까지. ${k['글']}` : '', isMine && button(k ? '길 안내 고치기' : '길 안내 적기', () => editWalk(n), 'quiet')),
        h('p.sub', null, t['위도'] ? link(map(t['이름'], t['위도'], t['경도']), '지도에서 보기') : '위치 없음', t['위도'] && ` (${t['위도']}, ${t['경도']}) · 여기서 ${t['스탬프 거리'] || RULES.REACH}m 안이면 스탬프가 열려요`), !isOut && sourceLine('절', n, t['이름']), t['세계유산'] && !isOut && h('div', null, sourceLine('세계유산', n, `${t['이름']} 세계유산`))),
      h('section', null, h('h3', null, `사진 ${pics.length + only.length}장`, isMine && button('사진 넣기', () => addPhotos(n), 'quiet')), pics.length + only.length ? h('div.photos', null, pics.map(photo), only.map(photo)) : h('p.sub', null, '아직 없어요.')),
      (items.length > 0 || isMine) && h('section', null, h('h3', null, `보물 ${items.length}점`, isMine && button('보물 넣기', () => addTreasure(n), 'quiet')), items.map(treasureCard)),
      left.length > 0 && h('section', null, h('h3', null, `뺀 보물 ${left.length}점`), left.map(outCard)));
  }

  // ---- 열쇠
  function askKey() {
    const make = `${CONFIG.site}/settings/personal-access-tokens/new?name=${encodeURIComponent('절마다 자료')}&description=${encodeURIComponent('절마다 자료를 고치는 열쇠')}&target_name=${CONFIG.owner}&expires_in=365&contents=write`; // 조직은 기한이 366일을 넘는 열쇠를 막는다
    const input = h('input', { type: 'password', name: 'password', autocomplete: 'current-password', 'aria-label': '열쇠', placeholder: 'github_pat_…' }), bad = h('p.bad', { role: 'alert' }), ok = h('button.main', { type: 'submit' }, '확인');
    open(h('form', { onsubmit: async e => { e.preventDefault(); if (!input.value.trim()) return input.focus(); ok.disabled = true; bad.textContent = ''; try { await HUB.open(input.value); if (S.main) await load(); input.value = ''; close(); say('이제 고칠 수 있어요.'); if (S.main) render(); else start(); } catch (er) { bad.textContent = er.message; ok.disabled = false; ok.textContent = '확인'; input.select(); } } },
      h('h2', null, '열쇠 넣기'), h('p', null, '열쇠는 이 탭이 열려 있는 동안만 기억하고 저장하지 않아요. 크롬이 비밀번호를 저장할지 물으면 저장해 두세요. 다음부터는 크롬이 채워 줘요.'),
      h('input', { type: 'text', name: 'username', autocomplete: 'username', value: '절마다 자료', readonly: true, class: 'hidden', tabindex: '-1', 'aria-hidden': 'true' }), input, bad,
      h('details', null, h('summary', null, '열쇠가 없어요'), h('ol', null, h('li', null, link(make, '깃허브의 열쇠 만들기'), '를 열어요. 이름과 기한(1년)은 채워져 있어요.'), h('li', null, 'Repository access 에서 Only select repositories 를 누르고 ', h('b', null, CONFIG.repo), ' 하나만 골라요.'), h('li', null, 'Permissions 에 Contents: Read and write 가 있는지 봐요. Metadata 는 깃허브가 저절로 붙인 것이고, 다른 것은 더하지 않아요.'), h('li', null, '맨 아래 Generate token 을 누르고, 나온 글을 복사해서 여기에 붙여 넣어요.')), h('p.sub', null, '열쇠는 1년까지만 쓸 수 있어요. 1년이 지나거나 잃어버리면 같은 방법으로 새로 만들면 돼요. 열쇠가 없는 동안에도 앱과 자료는 그대로예요.')),
      h('footer', null, button('그만두기', close), ok))); input.focus();
  }

  // ---- 화면 바꾸기
  function render() { if (!S.main) return; const top = main.scrollTop; if (S.broken && S.view.name === 'temple') S.view = { name: 'changes' }; drawSide(); if (S.view.name === 'changes') drawChanges(); else if (S.view.name === 'history') drawHistory(); else drawTemple(); main.scrollTop = top; }
  function go(view) { S.view = view; const name = view.name === 'temple' ? `#${view.n}` : `#${view.name}`; if (location.hash !== name) history.replaceState(null, '', name); document.body.classList.add('reading'); render(); main.scrollTop = 0; window.scrollTo(0, 0); const on = listBox.querySelector('.on'); if (on) on.scrollIntoView({ block: 'nearest' }); }
  const fromHash = () => { const s = decodeURIComponent(location.hash.slice(1)); return /^\d+$/.test(s) ? { name: 'temple', n: s } : s === 'history' ? { name: s } : { name: 'changes' }; };
  window.addEventListener('hashchange', () => { if (S.main && !box.open) go(fromHash()); });
  async function start() {
    document.body.classList.add('reading'); // 좁은 화면에서도 읽는 중이라는 말과 까닭이 보이게
    put(side, h('header', null, h('h1', null, '절마다 자료'))); put(main, h('p.wait', null, '자료를 읽고 있어요…'));
    try {
      await Promise.all([load(), look()]);
      const [sha, at] = (sessionStorage.sent || '').split(' '); if (sha === S.main.sha && (!S.out || S.out.commit !== sha)) { S.sentAt = +at; watch(); } // 내보내고 바로 새로 고쳤을 때
      go(fromHash()); if (S.view.name === 'changes') document.body.classList.remove('reading');
    } catch (e) { console.warn(e); put(main, h('div.wait', null, h('p', null, e.message), button('다시 해 보기', start, 'main'), ' ', !HUB.isOpen && button('열쇠 넣기', askKey))); }
  }
  if (window.top !== window) document.body.replaceChildren('이 페이지는 다른 페이지 안에서 열 수 없어요.'); else start();
})();
