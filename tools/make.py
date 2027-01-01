"""자료를 검사하고, 앱이 받을 파일과 관리자 페이지를 만든다.

    python -X utf8 tools/make.py --check              검사만 한다
    python -X utf8 tools/make.py --tidy               엑셀이나 스크립트로 고친 표의 차례와 꼴을 정해진 대로 맞춘다
    python -X utf8 tools/make.py --site site          인터넷에 올릴 폴더를 만든다 (깃허브가 저절로 돌린다)
    python -X utf8 tools/make.py --app <assets 폴더>   앱에 처음부터 넣어 둘 자료를 만든다

--before <커밋> 을 붙이면 그때의 자료와 견주어, 없어지면 안 되는 번호가 사라졌는지도 본다.

자료의 규칙은 page/rules.js 에 있고 관리자 페이지도 같은 것을 쓴다. 이 도구는 화면 없는 크롬으로 그 코드를 돌린다. 인터넷은 쓰지 않는다.
"""
import argparse, base64, hashlib, html, json, os, re, shutil, subprocess, sys, tempfile, time

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
DRAWINGS = ['art', 'kinds', 'cells', 'things', 'dan', 'season', 'crest', 'export']
FORMAT = 1  # 앱이 읽는 꼴의 판. 옛 앱이 읽지 못하게 바뀌면 하나 올리고, 옛 판도 함께 만든다
CHROMES = [os.environ.get('CHROME', ''), 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'google-chrome', 'google-chrome-stable', 'chromium']
WORK = """
const P = EXPORT.bundle(), out = { bad: RULES.check(D, IN.photos) }, whole = RULES.parts(D);
if (BEFORE) out.bad.push(...RULES.compare(BEFORE, D, IN.year));
const odd = Object.entries(RULES.write(RULES.tidy(RULES.read(IN.files)))).filter(([name, text]) => text !== IN.files[name]).map(([name]) => name);
if (odd.length) { out.odd = odd; const all = RULES.write(RULES.tidy(RULES.read(IN.files))); out.tidied = Object.fromEntries(odd.map(n => [n, all[n]])); }
if (!out.bad.length) {
  const pack = fill => { const p = EXPORT.bundle(); fill(p); return EXPORT.base64(p.bytes(1 << 24)); };
  out.temples = whole.temples.map(t => { const p = EXPORT.bundle(); EXPORT.temple(p, t.art); EXPORT.temple(P, t.art); return { n: t.n, isPast: t.isPast, part: { temple: t.temple, texts: t.texts, photos: t.photos, art: EXPORT.base64(p.bytes()) } }; });
  EXPORT.shared(P);
  out.shared = whole.shared; out.sharedArt = { art: pack(EXPORT.shared) };
  out.art = EXPORT.base64(P.bytes(1 << 24)); out.about = P.about();
  for (const w of EXPORT.wrong()) out.bad.push({ text: '그림에 잘못 적힌 곳: ' + w });
}
"""


def read(*path):
    with open(os.path.join(ROOT, *path), encoding='utf-8', newline='') as f:
        return f.read()


def git(*args):
    r = subprocess.run(['git', '-C', ROOT, *args], capture_output=True)
    return r.stdout.decode('utf-8', 'replace').strip() if r.returncode == 0 else None


def committed_on():
    """마지막 커밋의 날, 한국 시각으로. 관리자 페이지에서 담은 것은 세계 표준시로 적혀 있어서 그대로 읽으면 아침에는 하루가 이르다"""
    at = git('log', '-1', '--format=%ct')
    return time.strftime('%Y-%m-%d', time.gmtime(int(at) + 9 * 3600)) if at else None


def own_repository():
    """이 폴더가 제 저장소인지. 앱의 저장소 안에 그냥 놓여 있을 때는 아니다"""
    top = git('rev-parse', '--show-toplevel')
    return top is not None and os.path.realpath(top) == os.path.realpath(ROOT)


def chrome():
    for name in CHROMES:
        if name and (os.path.exists(name) or shutil.which(name)):
            return name
    sys.exit('크롬을 찾지 못했어요. 환경 변수 CHROME 에 자리를 적어 주세요.')


def files_at(commit):
    """그 커밋의 표들. 없으면 None"""
    names = FILES
    texts = {n: subprocess.run(['git', '-C', ROOT, 'show', f'{commit}:tables/{n}'], capture_output=True) for n in names}
    return {n: r.stdout.decode('utf-8') for n, r in texts.items()} if all(r.returncode == 0 for r in texts.values()) else None


FILES = sorted(os.listdir(os.path.join(ROOT, 'tables')))


def run(before):
    """크롬에서 규칙과 그림 코드를 돌려 결과를 받는다"""
    data = {'files': {n: read('tables', n) for n in FILES}, 'photos': sorted(os.listdir(os.path.join(ROOT, 'photos'))), 'year': int((committed_on() or '2026')[:4])}
    code = ''.join(read('drawings', f'{n}.js') + '\n;\n' for n in DRAWINGS) + read('page', 'rules.js') + '\n;\n'
    code = code.replace("'use strict';", '')
    safe = lambda o: json.dumps(o, ensure_ascii=False).replace('</', '<\\/')
    page = ('<!DOCTYPE html><meta charset="utf-8"><pre id="err"></pre><pre id="out"></pre>'
            "<script>window.onerror=(m,s,l,c)=>{document.getElementById('err').textContent+=m+' '+l+':'+c+'\\n'};</script>"
            f'<script>const IN={safe(data)},OLD={safe(before)};</script><script>{code}</script>'
            f"<script>try{{const D=RULES.read(IN.files),BEFORE=OLD&&RULES.read(OLD);{WORK}document.getElementById('out').textContent=JSON.stringify(out);}}catch(e){{document.getElementById('err').textContent+=e.message+' '+e.stack}}</script>")
    tmp = tempfile.mkdtemp(prefix='make_')
    try:
        path = os.path.join(tmp, 'page.html').replace('\\', '/')
        with open(path, 'w', encoding='utf-8') as f:
            f.write(page)
        dom = ''
        for extra in ([], ['--no-sandbox']):  # 깃허브의 컴퓨터에서 울타리를 못 치는 때가 있다. 우리 코드만 돌리므로 없이 다시 해 본다
            r = subprocess.run([chrome(), '--headless=new', '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--disable-gpu', *extra, f'--user-data-dir={tmp}/profile', '--dump-dom', 'file:///' + path.lstrip('/')], capture_output=True, timeout=300)
            dom = r.stdout.decode('utf-8', 'replace')
            if '<pre id="out">' in dom:
                break
    finally:
        shutil.rmtree(tmp, ignore_errors=True)
    part = lambda k: html.unescape(re.search(rf'<pre id="{k}">(.*?)</pre>', dom, re.S).group(1)) if f'<pre id="{k}">' in dom else ''
    if part('err').strip() or not part('out'):
        sys.exit('자료를 읽지 못했어요:\n' + (part('err') or r.stderr.decode('utf-8', 'replace')[-2000:]))
    return json.loads(part('out'))


def dump(o):
    return json.dumps(o, ensure_ascii=False, separators=(',', ':')).encode('utf-8')


def named(name, part):
    """내용이 바뀌면 이름도 바뀐다. 앱은 이름을 보고 받을 것을 고르고, 받은 것이 온전한지도 이름으로 가린다"""
    data = dump(part)
    return f'{name}-{hashlib.sha256(data).hexdigest()[:16]}.json', data


def changed_on():
    """따로 된 저장소가 아직 아닐 때 적을 날: 자료를 마지막으로 고친 날"""
    files = [os.path.join(ROOT, folder, n) for folder in ('tables', 'photos', 'drawings') for n in os.listdir(os.path.join(ROOT, folder))]
    return time.strftime('%Y-%m-%d', time.localtime(max(map(os.path.getmtime, files))))


def listing(made, address):
    """앱이 하루 한 번 보는 목록: 몇 번째 자료인지, 조각마다의 지금 이름, 받는 곳"""
    ours = own_repository()
    files, names = {}, {}
    shared, data = named('shared', made['shared'])
    files[shared] = data
    art, data = named('art', made['sharedArt'])
    files[art] = data
    for t in made['temples']:
        name, data = named(str(t['n']), t['part'])
        files[name] = data
        names[str(t['n'])] = name
    base = address.rstrip('/')
    return {
        'format': FORMAT, 'number': int(git('rev-list', '--count', 'HEAD') or 0) if ours else 0, 'commit': (git('rev-parse', 'HEAD') if ours else None) or '', 'day': (committed_on() if ours else None) or changed_on(),
        'list': f'{base}/app/{FORMAT}/list.json', 'parts': f'{base}/app/{FORMAT}/', 'photos': f'{base}/photos/', 'shared': shared, 'art': art, 'temples': names, 'past': [t['n'] for t in made['temples'] if t['isPast']],
    }, files


def write(path, data):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, 'wb') as f:
        f.write(data)


def make_site(made, out, address):
    """인터넷에 올릴 폴더: 관리자 페이지와 거기서 읽을 표, 앱이 받을 조각과 목록, 사진"""
    if os.path.isdir(out):
        shutil.rmtree(out)
    shutil.copytree(os.path.join(ROOT, 'page'), out)
    for folder in ('tables', 'photos', 'drawings'):
        shutil.copytree(os.path.join(ROOT, folder), os.path.join(out, folder))
    about, files = listing(made, address)
    for name, data in files.items():
        write(os.path.join(out, 'app', str(FORMAT), name), data)
    write(os.path.join(out, 'app', str(FORMAT), 'list.json'), dump(about))
    write(os.path.join(out, '.nojekyll'), b'')
    return about


def make_app(made, out, address):
    """앱에 처음부터 넣어 둘 자료. 조각들을 한 파일로 모아 두면 앱이 빨리 켜진다"""
    about, _ = listing(made, address)
    now, past = [t['part'] for t in made['temples'] if not t['isPast']], [t['part'] for t in made['temples'] if t['isPast']]
    book = dict(made['shared'])
    photos = {}
    for t in now:
        photos.update(t['photos'])
    book.update(temples=[t['temple'] for t in now], photos=dict(sorted(photos.items())), past=[t['temple'] for t in past])
    write(os.path.join(out, 'temples.json'), dump(book))
    write(os.path.join(out, 'list.json'), dump(about))
    write(os.path.join(out, 'drawings.bin'), base64.b64decode(made['art']))
    for folder in ('texts', 'photos'):
        shutil.rmtree(os.path.join(out, folder), ignore_errors=True)
    for t in now + past:
        if t['texts']:
            write(os.path.join(out, 'texts', f"{t['temple']['n']}.json"), dump(t['texts']))
    os.makedirs(os.path.join(out, 'photos'))
    for name in photos:
        shutil.copy2(os.path.join(ROOT, 'photos', name + '.webp'), os.path.join(out, 'photos'))
    return about


def main():
    a = argparse.ArgumentParser()
    a.add_argument('--check', action='store_true'); a.add_argument('--tidy', action='store_true'); a.add_argument('--site'); a.add_argument('--app'); a.add_argument('--before')
    a.add_argument('--address', default=read('address.txt').strip())
    a = a.parse_args()
    before = files_at(a.before) if a.before and own_repository() else None
    made = run(before)
    if made['bad']:
        print(f"잘못된 것 {len(made['bad'])}가지")
        for b in made['bad'][:200]:
            print('-', f"[{b['n']}번 절] " if b.get('n') else '', b['text'], sep=' ')
        sys.exit(1)
    if made.get('odd'):
        if a.tidy:
            for name, text in made['tidied'].items():
                write(os.path.join(ROOT, 'tables', name), text.encode('utf-8'))
            print('차례와 꼴을 맞췄어요:', ', '.join(made['odd']))
        else:
            sys.exit('표의 차례나 꼴이 정해진 것과 달라요: ' + ', '.join(made['odd']) + '\n--tidy 로 맞춰 주세요.')
    now = [t for t in made['temples'] if not t['isPast']]
    items = [x for t in now for x in t['part']['temple'].get('items', [])]
    print(f"절 {len(now)}곳, 보물 {len(items)}점 (국보 {sum(1 for x in items if x.get('gold'))}점, 위치 {sum(1 for x in items if 'at' in x)}점), 빠진 절 {len(made['temples']) - len(now)}곳, 사진 {sum(len(t['part']['photos']) for t in now)}장, 그림 {made['about']['그림']}개")
    if a.site:
        about = make_site(made, a.site, a.address)
        print(f"{about['number']}번째 자료 → {os.path.abspath(a.site)}")
    if a.app:
        about = make_app(made, a.app, a.address)
        print(f"{about['number']}번째 자료 → {os.path.abspath(a.app)}")


if __name__ == '__main__':
    main()
