'use strict';
// 깃허브에 있는 자료를 읽고 쓰는 곳.
// 열쇠는 이 탭이 열려 있는 동안 기억만 하고 어디에도 저장하지 않는다. 깃허브 말고 다른 곳으로는 보내지도 않는다(index.html 의 보안 규칙이 막는다).
const HUB = (() => {
  const { api, owner, repo } = CONFIG, base = `${api}/repos/${owner}/${repo}`;
  let key = '';

  /** 무엇이 안 됐는지. kind: net 인터넷, key 열쇠, limit 횟수, moved 그 사이에 바뀜, none 없음, other */
  class Trouble extends Error { constructor(kind, text) { super(text); this.kind = kind; } }

  // 깃허브는 10초 안에 못 끝내는 일은 그만둔다. 그래도 답이 없으면 오다가 사라진 것인데, 그대로 두면 크롬은 45초를 더 기다린다
  const patience = () => CONFIG.patience || 10000, pause = ms => new Promise(r => setTimeout(r, ms)); let slow = () => { };
  /** 묻고 답을 끝까지 받는다. 답이 없거나 깃허브가 비틀거리면 두 번 더 묻는다. 여기서 시키는 일은 모두 두 번 해도 한 번 한 것과 같다 */
  async function ask(path, options) {
    for (let i = 1; ; i++) {
      const stop = new AbortController(), cut = () => stop.abort(); let timer = setTimeout(cut, patience() + (options.body || '').length / 30); // 사진은 올리는 데 걸리는 만큼 더
      try {
        const r = await fetch(base + path, { ...options, signal: stop.signal }); clearTimeout(timer); timer = setTimeout(cut, patience() * 6);
        const got = r.status === 204 ? null : await r.json().catch(e => { if (r.ok || stop.signal.aborted) throw e; return null; });
        if (r.status < 500 || i === 3) return { r, got };
      } catch { if (i === 3) throw new Trouble('net', '깃허브에 닿지 못했어요. 인터넷을 확인하고 다시 해 주세요.'); } finally { clearTimeout(timer); }
      slow(); await pause(i * 500);
    }
  }
  async function call(path, method = 'GET', body) {
    const headers = { Accept: 'application/vnd.github+json' };
    if (key) headers.Authorization = `Bearer ${key}`;
    if (body) headers['Content-Type'] = 'application/json';
    const { r, got } = await ask(path, { method, headers, body: body && JSON.stringify(body), cache: 'no-store', credentials: 'omit' });
    if (r.ok) return got;
    const { message = '' } = got || {};
    if (r.status === 401) throw new Trouble('key', '열쇠가 맞지 않거나 기한이 지났어요. 기한이 지났으면 새로 만들면 돼요.');
    if (r.status === 429 || r.status === 403 && (r.headers.get('x-ratelimit-remaining') === '0' || /rate limit/i.test(message))) throw new Trouble('limit', key ? '깃허브가 잠시 쉬라고 해요. 조금 뒤에 다시 해 주세요.' : '열쇠 없이 볼 수 있는 횟수를 다 썼어요. 한 시간 뒤에 다시 보거나 열쇠를 넣어 주세요.');
    if (r.status === 403 && /lifetime/i.test(message)) throw new Trouble('key', '열쇠의 기한이 너무 길어서 깃허브가 막았어요. 기한을 1년으로 해서 새로 만들어 주세요.');
    if (r.status === 403 || r.status === 404 && method !== 'GET') throw new Trouble('key', `이 열쇠로는 고칠 수 없어요. 열쇠를 만들 때 ${repo} 를 골랐는지, Contents 를 Read and write 로 했는지 봐 주세요.`);
    if (r.status === 404) throw new Trouble('none', '깃허브에서 찾지 못했어요.');
    if (r.status === 409 || r.status === 422) throw new Trouble('moved', message);
    throw new Trouble('other', `깃허브가 답하지 못했어요 (${r.status}). 조금 뒤에 다시 해 주세요.`);
  }

  // ---- 읽기
  async function branch(name) { const b = await call(`/branches/${name}`); return { sha: b.commit.sha, tree: b.commit.commit.tree.sha }; }
  // 번호가 같으면 내용도 같으므로 한 번만 받는다
  const once = (got, id, get) => { if (!got.has(id)) { const p = get(); p.catch(() => got.delete(id)); got.set(id, p); } return got.get(id); };
  const lists = new Map(), kept = new Map();
  /** 폴더에 있는 파일들: 자리 → 내용의 번호 */
  const files = async tree => ({ ...await once(lists, tree, async () => {
    const t = await call(`/git/trees/${tree}?recursive=1`);
    if (t.truncated) throw new Trouble('other', '파일이 너무 많아서 목록을 다 받지 못했어요.');
    return Object.fromEntries(t.tree.filter(x => x.type === 'blob').map(x => [x.path, x.sha]));
  }) });
  /** 이 페이지와 함께 올라가 있는 파일. 내용의 번호를 깃허브처럼 매겨 보아 다르면 쓰지 않는다 */
  async function beside(path, sha) {
    try {
      const r = await fetch(path, { cache: 'no-cache', signal: AbortSignal.timeout(patience() * 2) }); if (!r.ok) return null;
      const data = new Uint8Array(await r.arrayBuffer()), head = new TextEncoder().encode(`blob ${data.length}\0`), whole = new Uint8Array(head.length + data.length); whole.set(head); whole.set(data, head.length);
      return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-1', whole)), b => b.toString(16).padStart(2, '0')).join('') === sha ? data : null;
    } catch { return null; }
  }
  /** 파일 하나의 내용. 깃허브는 열쇠가 없으면 한 시간에 60번까지만 답해서, 자리(path)를 알려 주면 이 페이지와 함께 있는 것부터 본다 */
  const blob = (sha, path) => once(kept, sha, async () => path && await beside(path, sha) || Uint8Array.from(atob((await call(`/git/blobs/${sha}`)).content.replace(/\s/g, '')), c => c.charCodeAt(0)));
  // BOM 까지 그대로 읽는다
  const text = async (sha, path) => new TextDecoder('utf-8', { ignoreBOM: true }).decode(await blob(sha, path));
  /** 나가 있는 자료(main)에 견준 초안: 앞선 기록들과, 초안에 없는 main 의 기록 수 */
  async function between(from, to) { const c = await call(`/compare/${from}...${to}`); return { behind: c.behind_by, notes: c.commits.map(note) }; }
  // 누가 도왔는지 적는 깃허브의 줄은 고친 내용이 아니라서 보여 주지 않는다
  const note = c => { const [title, ...more] = c.commit.message.split('\n').filter(l => !/^co-authored-by:/i.test(l)); return { sha: c.sha, parent: c.parents.length ? c.parents[0].sha : '', at: c.commit.committer.date, title, text: more.join('\n').trim() }; };
  const PAGE = CONFIG.page || 60;
  /** 새것부터 한 쪽씩 */
  async function history(sha, page = 1) { const all = await call(`/commits?sha=${sha}&per_page=${PAGE}&page=${page}`); return { notes: all.map(note), isMore: all.length === PAGE }; }
  /** 어느 기록 때의 파일들 */
  const filesAt = async sha => files((await call(`/git/commits/${sha}`)).tree.sha);

  // ---- 쓰기
  const base64 = bytes => { let s = ''; for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode(...bytes.subarray(i, i + 32768)); return btoa(s); };
  /** 파일들을 한 번에 담는다. files: 자리 → 글이나 바이트, 지울 것은 null, 이미 있는 내용이면 { sha }. 아직 아무 데도 이어지지 않은 기록이라 move 로 이어야 한다 */
  async function save(parent, files, message) {
    const list = [], made = {};
    for (const [path, data] of Object.entries(files)) {
      const sha = data === null ? null : data.sha ? data.sha : (await call('/git/blobs', 'POST', { content: base64(typeof data === 'string' ? new TextEncoder().encode(data) : data), encoding: 'base64' })).sha;
      list.push({ path, mode: '100644', type: 'blob', sha }); made[path] = sha;
    }
    const tree = await call('/git/trees', 'POST', { base_tree: parent.tree, tree: list });
    // 누구나 볼 수 있는 저장소라서 이름과 메일 주소를 적지 않는다
    const who = { name: '절마다 자료', email: 'noreply@jeolmada.invalid', date: new Date().toISOString().replace(/\.\d+Z$/, 'Z') };
    const commit = await call('/git/commits', 'POST', { message, tree: tree.sha, parents: [parent.sha], author: who, committer: who });
    return { sha: commit.sha, tree: tree.sha, made };
  }
  /** 깃허브는 해 놓고도 안 됐다고 답할 때가 있다. 그러면 갈래의 끝이 정말 그대로인지 보고, 옮겨져 있으면 된 것으로 안다 */
  async function sure(name, sha, work) {
    try { await work; } catch (e) {
      if (e.kind === 'key' || e.kind === 'limit') throw e;
      for (const ms of e.kind === 'net' ? [0] : [0, 1500]) { await pause(ms); const now = await branch(name).catch(() => null); if (now && now.sha === sha) return; }
      throw e;
    }
  }
  /** 갈래의 끝을 옮긴다. 그 사이에 다른 기록이 이어졌으면 깃허브가 거절한다 */
  const move = (name, sha) => sure(name, sha, call(`/git/refs/heads/${name}`, 'PATCH', { sha, force: false }));
  const start = (name, sha) => sure(name, sha, call('/git/refs', 'POST', { ref: `refs/heads/${name}`, sha }));
  /** 나가 있어야 할 자료를 한 번 더 만들어 올리게 한다. 저장소는 바뀌지 않는다 */
  const again = () => call('/dispatches', 'POST', { event_type: 'again' });
  const merge = (into, from, message) => call('/merges', 'POST', { base: into, head: from, commit_message: message });

  /** 열쇠를 넣는다. 맞지 않으면 버리고 알린다. 누구나 볼 수 있는 저장소라 읽기는 어느 열쇠로나 되므로, 짧은 글을 하나 보내 보아 고칠 수 있는 열쇠인지 안다. 어디에도 이어지지 않는 글이라 자료는 그대로다 */
  async function open(value) {
    const given = value.trim(); if (/[^\x21-\x7e]/.test(given)) throw new Trouble('key', '열쇠에 들어가지 않는 글자가 있어요. 깃허브에서 나온 글을 그대로 붙여 넣어 주세요.');
    key = given; try { await call('/git/blobs', 'POST', { content: base64(new TextEncoder().encode('절마다')), encoding: 'base64' }); } catch (e) { key = ''; throw e; }
  }
  return { Trouble, branch, files, filesAt, blob, text, between, history, save, move, start, merge, again, open, close: () => { key = ''; }, get isOpen() { return !!key; }, /** 답이 늦어 다시 물을 때마다 부른다 */ set onslow(f) { slow = f; } };
})();
