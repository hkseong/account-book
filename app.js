/** 상태, 저장, 화면 전환, 손가락 */
(async function () {
  'use strict';
  const $ = id => document.getElementById(id), C = Core, LG = LiquidGlass, { svg } = Icons;
  const store = { get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set(k, v) { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch (e) {} } };
  const now = () => Date.now(), today = () => C.kst(now()), calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const S = { api: store.get('abApi') || '', data: { raws: [], rules: [], decisions: {} }, book: null, worth: null, sec: null, secErr: '', waiting: false, late: false, failed: '', // late: 증권 시트만 아직, failed: 처음 받기에 실패한 까닭
    sk: Object.fromEntries(['hero', 'strip', 'view'].map(k => [k, $(k).innerHTML])), // index.html에 그려 둔 첫 화면 실루엣
   
    state: { tab: 'home', ym: today().ym, q: '', cat: '', line: 'all', span: '365', from: '', grow: 'm', weeks: store.get('abWeeks') || '8', nofix: store.get('abNofix') || '', cal: store.get('abCal') || '', open: {} } };
  let pin = store.get('abPin') || ''; S.demo = !S.api; const st = S.state;

  // ───────── 서버 ─────────
  const lost = m => Object.assign(new Error(m), { lost: true }); // 서버에 닿지 못했거나 답을 못 받음
  async function post(body, to = S.api, key = pin) {
    const stop = new AbortController(), t = setTimeout(() => stop.abort(), body.action === 'import' ? 120e3 : 45e3); let j;
    try { const r = await fetch(to, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ pin: key, ...body }), signal: stop.signal }); j = await r.json(); }
    catch (e) { throw lost(stop.signal.aborted ? '서버 답이 너무 늦어요. 잠시 뒤 다시 해주세요.' : e instanceof SyntaxError ? '서버가 답하지 못했어요. 잠시 뒤 다시 해주세요.' : '인터넷 연결을 확인해 주세요.'); }
    finally { clearTimeout(t); }
    if (!j.ok) throw new Error(j.error || '서버 오류'); return j;
  }
  const rebuild = () => { const d = S.data; S.book = C.build(d.raws, d.rules, d.decisions, d.old, S.sec ? Assets.flows(S.sec) : [], d.assets || []); S.worth = Assets.build(S.sec, d.raws, d.assets, today().date, d.old); };

  // 누른 것은 먼저 화면에 반영하고 저장은 뒤에서 차례로 함. 서버 답이 오면 그 위에 아직 못 보낸 것을 다시 얹음
  let queue = [], sending = null, safe = '', busy = false, turn = 0; // turn: 저장이 끼어들었는지
  const same = (a, b) => ['match', 'dir', 'category', 'min', 'max', 'from', 'to', 'hide'].every(k => String(a[k] || '') === String(b[k] || ''));
  function local(items) {
    const d = S.data;
    items.forEach(it => {
      if (it.type === 'decide') { if (it.value) d.decisions[it.id] = it.value; else delete d.decisions[it.id]; }
      if (it.type === 'rule' && it.drop) { const i = d.rules.map(r => same(r, it.drop)).lastIndexOf(true); if (i >= 0) d.rules.splice(i, 1); }
      else if (it.type === 'rule') { d.rules = d.rules.filter(r => r.id !== it.id); if (it.value) d.rules.push({ ...it.value, id: it.id || 'tmp' + Math.random().toString(36).slice(2) }); }
      if (it.type === 'asset') { d.assets = (d.assets || []).filter(r => r.id !== it.id); if (it.value) d.assets.push({ ...it.value, id: it.id || 'tmp' + now() }); }
      if (it.type === 'manual') d.raws.push({ id: it.id || S.newId(), app: 'manual', at: it.value.at, title: it.value.party, entry: it.value });
    });
  }
  function take(d) { safe = JSON.stringify(d); if (!S.demo) store.set('abCache', safe); S.data = d; S.waiting = false; S.failed = ''; local(queue); rebuild(); }
  function commit(items, msg) {
    const back = items.map(it => it.type === 'decide' ? { type: 'decide', id: it.id, value: S.data.decisions[it.id] || null } : it.type === 'rule' && !it.id && it.value ? { type: 'rule', drop: it.value } : null);
    local(items); rebuild(); render(); if (msg) toast(msg, back.every(Boolean) && msg !== '되돌렸어요' ? () => commit(back, '되돌렸어요') : null);
    if (S.demo) return; turn++; queue.push(...items); sending = sending || flush().finally(() => { sending = null; });
  }
  async function flush() {
    while (queue.length) {
      let n = queue.findIndex((it, i) => i && it.drop); if (n < 0) n = queue.length; // 규칙 되돌리기는 앞의 저장이 끝나 서버 id를 안 뒤에
      const items = queue.slice(0, n).map(it => { if (!it.drop) return it; const r = JSON.parse(safe).rules.filter(x => same(x, it.drop)).pop(); return r && { type: 'rule', id: r.id, value: null }; }).filter(Boolean);
      try { const d = items.length ? (await post({ action: 'save', items })).data : JSON.parse(safe); queue = queue.slice(n); take(d); render(); }
      catch (e) { queue = []; take(JSON.parse(safe)); render(); toast('저장하지 못해서 되돌렸어요. 잠시 뒤 다시 해주세요'); }
    }
  }
  /** 폼은 저장이 끝난 뒤에 닫음 (적은 것을 잃지 않게) */
  async function save(items, msg, then) {
    if (busy) return; busy = true; turn++; sheets.fail(S.demo ? '' : '저장하고 있어요…');
    try { if (S.demo) { local(items); rebuild(); } else { await sending; take((await post({ action: 'save', items })).data); } render(); then ? then() : sheets.close(); toast(msg || '저장했어요'); }
    catch (e) { sheets.fail(e.lost ? e.message.replace(/[^.]*다시 해주세요\.$/, '').trim() + ' 적은 내용은 그대로 있으니 다시 저장을 눌러주세요.' : e.message); } finally { busy = false; }
  }
  async function exclusive(body, demo) { if (busy) throw new Error('다른 저장이 끝나면 다시 눌러주세요.'); busy = true; try { if (S.demo) { demo(); rebuild(); } else { await sending; const d = (await post(body)).data; if (!d.old) throw new Error('서버 코드가 예전 버전이에요. Apps Script를 새 버전으로 배포해 주세요.'); take(d); } render(); } finally { busy = false; } }
  /** 증권 시트는 가계부와 동시에 따로 불러오고, 늦으면 그 자리만 실루엣. 비상금에서 바로 쓴 돈은 가계부 시트에 옮겨 적어 연결이 끊겨도 남게 함 */
  const askSheet = () => { S.late = !S.sec && !store.get('abNoSec'); return post({ action: 'assets' }).then(j => ({ raw: j.data }), e => ({ err: e })); };
  async function loadAssets(asked) {
    const { raw, err } = await asked, on = !!(raw && raw.trades); S.late = false;
    try {
      if (err) throw err; S.secErr = ''; S.sec = on ? Assets.fromSheet(raw) : null; store.set('abSec', on ? JSON.stringify(raw) : null); store.set('abNoSec', on ? null : '1');
      if (S.sec && !busy) {
        const old = S.data.old || [], have = new Set(old.map(x => x.id)), rows = Assets.spent(Assets.flows(S.sec), S.data.raws, old, now()).filter(x => !have.has(x.id));
        if (rows.length) { busy = true; try { await sending; take((await post({ action: 'import', rows })).data); } finally { busy = false; } }
      }
    } catch (e) { S.secErr = e.message; }
    rebuild(); if (!typing()) render();
  }
  const typing = () => document.activeElement && document.activeElement.id === 'q';
  let loading = null; // 받는 동안 또 부르면 같은 것을 기다림
  function refresh() { return S.demo || busy || queue.length || sending ? Promise.resolve(true) : loading = loading || pull().finally(() => { loading = null; }); }
  async function pull() {
    const mine = turn, asked = askSheet(); if (S.failed) { S.failed = ''; S.waiting = true; render(); }
    try { const d = (await post({ action: 'get' })).data, first = S.waiting; if (mine === turn) { take(d); if (!typing()) render(first ? 'first' : ''); } }
    catch (e) { if (S.waiting) { S.waiting = false; S.failed = e.message; render(); } else toast(e.lost ? '인터넷에 연결되면 새로 불러올게요' : e.message); S.late = false; return false; }
    loadAssets(asked); return true;
  }

  // ───────── 푸시. 아이폰은 홈 화면에 추가한 앱에서만 되고, 권한은 버튼을 눌렀을 때만 물을 수 있음 ─────────
  async function push(on) {
    const old = await window.pushManager.getSubscription();
    if (!on) { if (old) { await post({ action: 'pushOff', sub: old.toJSON() }); await old.unsubscribe(); } return store.set('abPush', null); }
    if (await Notification.requestPermission() !== 'granted') throw new Error('알림이 꺼져 있어요. 아이폰 설정 → 알림 → Account Book에서 켜주세요.');
    const key = (await post({ action: 'pushKey' })).key, bin = atob(key.replace(/-/g, '+').replace(/_/g, '/')); if (old) await old.unsubscribe();
    const sub = await window.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: Uint8Array.from(bin, c => c.charCodeAt(0)) });
    await post({ action: 'pushOn', sub: sub.toJSON() }); store.set('abPush', '1');
  }

  // ───────── 화면 ─────────
  let tt; function toast(m, undo) {
    const t = $('toast'); if (S.sheets && dlgOpen()) $('dlg').append(t); else document.body.append(t); // 시트가 열려 있으면 그 위에
    t.innerHTML = `<span></span>${undo ? '<button type="button">되돌리기</button>' : ''}`; t.firstChild.textContent = m; if (undo) t.lastChild.onclick = ev => { ev.stopPropagation(); hush(); sheets.close(); undo(); };
    void t.offsetWidth; t.classList.add('on'); clearTimeout(tt); tt = setTimeout(hush, undo ? 4500 : 2400);
  }
  const hush = () => $('toast').classList.remove('on'), dlgOpen = () => $('dlg').open;
  const V = Views(S); Object.assign(S, { newId: () => [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, '0')).join(''), commit, save, toast, push, segs: mountSegs, pushed: () => !!store.get('abPush'),
    importRows: rows => exclusive({ action: 'import', rows }, () => { S.data.old = (S.data.old || []).concat(rows); }), importClear: () => exclusive({ action: 'importClear' }, () => { S.data.old = []; }),
    async connect(u, p) { const d = (await post({ action: 'get' }, u, p)).data; S.api = u; pin = p; S.demo = false; store.set('abApi', u); store.set('abPin', p); S.sec = null; store.set('abNoSec', null); const asked = askSheet(); take(d); render('first'); loadAssets(asked); } });
  const sheets = S.sheets = Sheets(S, V);

  // 버튼 묶음은 화면을 다시 그려도 같은 요소를 다시 꽂아야 유리 상자가 미끄러짐
  const SEG = { fix: [[['', '전체'], ['1', '고정비 빼고']], () => st.nofix, k => { st.nofix = k; store.set('abNofix', k || null); render(); }, '고정비'], line: [V.LINES, () => st.line, k => { st.line = k; render(); }, '자산 종류'], span: [V.SPANS, () => st.from ? '' : st.span, k => { st.span = k; st.from = ''; render(); }, '기간'], grow: [V.GROWS, () => st.grow, k => { st.grow = k; st.from = ''; render(); }, '성장률 단위'], weeks: [V.WEEKS, () => st.weeks, k => { st.weeks = k; store.set('abWeeks', k); render(); }, '몇 주 평균'], dir: [[['out', '쓴 돈'], ['in', '받은 돈']], () => 'out', k => sheets.setDir(k), '종류'] };
  const segEls = {};
  function mountSegs(root) {
    root.querySelectorAll('[data-seg]').forEach(p => {
      const k = p.dataset.seg, [items, cur, pick, label] = SEG[k]; let el = k === 'dir' ? null : segEls[k];
      if (!el) { el = document.createElement('div'); el.setAttribute('aria-label', label); el.className = k === 'fix' ? '' : 'wide'; segEls[k] = el; }
      p.replaceWith(el); LG.segmented(el, items, cur(), pick);
    });
  }
  const TABS = [['home', '내역', 'list'], ['report', '분석', 'report'], ['assets', '자산', 'assets']], wide = matchMedia('(min-width: 900px)');
  const top = { key: '' }, scrolls = {}; let seen = 0, last = 'home', heads = [];
  function renderTop() {
    const key = st.tab + st.ym; if (top.key === key) return; top.key = key;
    $('top').innerHTML = st.tab === 'find' ? `<label class="search">${svg('find')}<input id="q" type="search" placeholder="가게, 사람, 메모" aria-label="검색" autocomplete="off" enterkeyhint="search" value="${V.esc(st.q)}"></label><button type="button" class="gb" data-act="leaveFind">취소</button>`
      : `${st.tab === 'assets' ? '<h1 class="title">자산</h1>' : `<button type="button" class="gb" id="btnMonth" data-act="months" aria-haspopup="menu" aria-expanded="false">${V.monthName(st.ym)}${svg('down')}</button>`}<span class="peek" id="mini" aria-hidden="true"></span><span class="acts"><button type="button" class="gb sq" ${st.tab === 'assets' ? 'data-own="" aria-label="자산 직접 추가"' : 'data-act="add" aria-label="직접 적기"'}>${svg('plus')}</button><button type="button" class="gb sq" data-act="settings" aria-label="설정">${svg('more')}</button></span>`;
  }
  function render(fresh) {
    const p = V.page(st.tab), y = scrollY; if (!fresh) document.body.classList.remove('first'); document.body.dataset.tab = st.tab; document.body.classList.toggle('calendar', st.tab === 'home' && !!st.cal);
    renderTop(); $('hero').innerHTML = p.hero(); if (!(st.tab === 'find' && $('strip').dataset.tab === 'find' && !fresh)) { const x = $('strip').querySelector('.chips'); const sx = x ? x.scrollLeft : 0; $('strip').innerHTML = p.strip(); if (x && $('strip').querySelector('.chips')) $('strip').querySelector('.chips').scrollLeft = sx; } $('strip').dataset.tab = st.tab;
    $('view').innerHTML = p.view(); mountSegs($('hero')); mountSegs($('view')); roll(fresh === 'tab');
    LG.tabBar($('tabs'), TABS.map(([k, n, i]) => [k, `${svg(i)}<span>${n}</span>${k === 'home' && V.todo() ? '<em></em>' : ''}`]), st.tab, k => go(k)); $('tabs').setAttribute('aria-label', '화면'); $('orb').setAttribute('aria-pressed', st.tab === 'find');
    if ($('mini')) { const t = $('total'); $('mini').textContent = t ? Number(t.dataset.v).toLocaleString() + '원' : ''; }
    if (fresh) { const c = fresh === 'first' ? 'first' : 'enter'; document.body.classList.remove('enter', 'first'); void document.body.offsetWidth; document.body.classList.add(c); } else scrollTo(0, y);
    if (!S.waiting && !S.failed) store.set('abTodo', V.todo() ? '1' : null); // 다음에 켤 때 실루엣이 자리를 맞춤
    measure();
  }
  /** 큰 숫자는 깜빡이지 않고 이전 값에서 굴러감 */
  let rollId = 0; function roll(skip) {
    const el = $('total'), id = ++rollId; if (!el) return; const to = +el.dataset.v, from = seen; seen = to; if (skip || calm() || from === to || !from) return;
    const t0 = performance.now(), f = t => { if (id !== rollId || !el.isConnected) return; const k = Math.min(1, (t - t0) / 520), e = 1 - Math.pow(1 - k, 4); el.textContent = Math.round(from + (to - from) * e).toLocaleString(); if (k < 1) requestAnimationFrame(f); }; el.textContent = from.toLocaleString(); requestAnimationFrame(f);
  }
  function go(tab) {
    if (tab === st.tab) return scrollTo({ top: 0, behavior: calm() ? 'auto' : 'smooth' });
    scrolls[st.tab] = scrollY; if (st.tab !== 'find') last = st.tab; st.tab = tab; seen = 0; LG.holdShrink($('tabs')); render('tab'); scrollTo(0, tab === 'find' ? 0 : scrolls[tab] || 0); measure();
  }
  function setMonth(ym) { if (ym > today().ym || ym < V.firstYm()) return false; if (ym !== st.ym) { st.ym = ym; scrolls.home = scrolls.report = 0; const y = Math.min(scrollY, $('hero').offsetHeight); render(); if (scrollY > y) scrollTo(0, y); } return true; }

  // 목록을 내리면 하루 막대가 따라오고, 막대를 문지르면 목록이 그날로 감
  const line = () => wide.matches ? 24 : $('top').offsetHeight + (document.body.classList.contains('calendar') || st.tab !== 'home' ? 0 : $('strip').offsetHeight) + 6;
  let edge = 0; function measure() { edge = line(); heads = [...$('view').querySelectorAll('.day[data-d]')].map(e => ({ e, d: e.dataset.d, y: e.getBoundingClientRect().top + scrollY })); spy(); }
  let ticking = false; addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(() => { ticking = false; spy(); }); } }, { passive: true });
  function spy() {
    const h = $('hero').offsetHeight; document.body.classList.toggle('folded', !wide.matches && h > 0 && scrollY > h - 24);
    if (scrub || st.tab !== 'home' || st.cal) return; let on = ''; if (scrollY > h - 8 || (wide.matches && scrollY > 40)) for (const x of heads) { if (x.y - scrollY <= edge + 2) on = x.d; else break; } mark(on ? +on.slice(8) : 0);
  }
  function mark(day, read) { const s = $('scrub'); if (!s) return; [...s.children].forEach((b, i) => b.classList.toggle('on', i + 1 === day)); s.classList.toggle('pick', !!day); const r = $('read'), t = $('ticks'); r.hidden = !read; t.style.visibility = read ? 'hidden' : ''; if (read) { r.textContent = read; const w = s.clientWidth, x = (day - .5) / s.children.length * w, half = r.offsetWidth / 2; r.style.transform = `translateX(${Math.max(0, Math.min(w - 2 * half, x - half)).toFixed(1)}px)`; } }
  function jump(date, smooth) { const x = heads.find(h => h.d <= date) || heads[heads.length - 1]; if (x) scrollTo({ top: x.y - edge, behavior: smooth && !calm() ? 'smooth' : 'auto' }); }
  let scrub = null;
  const dayAt = x => { const r = $('scrub').getBoundingClientRect(), n = +$('scrub').getAttribute('aria-valuemax'), lim = st.ym === today().ym ? today().day : n; return Math.max(1, Math.min(lim, Math.floor((x - r.left) / r.width * n) + 1)); };
  function toDay(day) {
    const d = `${st.ym}-${String(day).padStart(2, '0')}`, v = C.month(st.nofix ? S.book.entries.filter(e => !e.fixed) : S.book.entries, st.ym).days[day - 1]; mark(day, `${V.dayName(d).replace('요일', '')} · ${v ? C.won(v) : '쓴 돈 없음'}`); $('scrub').setAttribute('aria-valuenow', day); $('scrub').setAttribute('aria-valuetext', `${day}일 ${C.won(v)}`); return d;
  }
  $('strip').addEventListener('pointerdown', ev => { if (!ev.target.closest('#scrub,.ticks')) return; scrub = { live: document.body.classList.contains('folded') || wide.matches, day: dayAt(ev.clientX) }; try { $('strip').setPointerCapture(ev.pointerId); } catch (e) {} const d = toDay(scrub.day); if (scrub.live) jump(d); });
  $('strip').addEventListener('pointermove', ev => { if (!scrub) return; const day = dayAt(ev.clientX); if (day === scrub.day) return; scrub.day = day; const d = toDay(day); if (scrub.live) jump(d); });
  $('strip').addEventListener('pointerup', () => { if (!scrub) return; const { day, live } = scrub; if (!live) jump(`${st.ym}-${String(day).padStart(2, '0')}`, true); setTimeout(() => { scrub = null; spy(); }, live ? 500 : 900); });
  $('strip').addEventListener('pointercancel', () => { scrub = null; spy(); });
  $('strip').addEventListener('keydown', ev => { const k = { ArrowLeft: -1, ArrowRight: 1 }[ev.key]; if (!k || ev.target.id !== 'scrub') return; ev.preventDefault(); const day = Math.max(1, Math.min(st.ym === today().ym ? today().day : C.daysIn(st.ym), +$('scrub').getAttribute('aria-valuenow') + k)); jump(toDay(day)); });

  // 숫자 쪽을 옆으로 밀면 달이 바뀜
  let sw = null; const hero = $('hero');
  hero.addEventListener('pointerdown', ev => { sw = ev.target.closest('button,.seg') || st.tab === 'assets' ? null : { x: ev.clientX, y: ev.clientY }; });
  addEventListener('pointerup', ev => { if (!sw) return; const dx = ev.clientX - sw.x, dy = ev.clientY - sw.y; sw = null; if (Math.abs(dx) > 50 && Math.abs(dy) < 40 && setMonth(C.shiftYm(st.ym, dx > 0 ? -1 : 1)) && !calm()) hero.animate([{ opacity: .2, transform: `translateX(${dx > 0 ? -26 : 26}px)` }, { opacity: 1, transform: 'none' }], { duration: 320, easing: 'cubic-bezier(.2,.8,.2,1)' }); });
  addEventListener('pointercancel', () => { sw = null; });

  // 달 메뉴: 누른 버튼에서 자라남
  const menu = $('menu');
  function months() { if (!menu.hidden) return hideMenu(); const b = $('btnMonth'), r = b.getBoundingClientRect(); menu.innerHTML = V.months(); menu.hidden = $('scrim').hidden = false; menu.style.left = Math.max(10, r.left - 4) + 'px'; menu.style.top = r.top - 4 + 'px'; b.setAttribute('aria-expanded', 'true'); const c = menu.querySelector('[aria-checked="true"]'); if (c) { menu.scrollTop = c.offsetTop - 90; c.focus({ preventScroll: true }); } if (!calm()) menu.animate([{ opacity: 0, transform: 'scale(.4,.2)' }, { opacity: 1, transform: 'none' }], { duration: 380, easing: 'cubic-bezier(.25,1.25,.4,1)' }); }
  function hideMenu() { if (menu.hidden) return; $('scrim').hidden = true; const b = $('btnMonth'); if (b) b.setAttribute('aria-expanded', 'false'); if (calm()) { menu.hidden = true; return; } menu.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'scale(.6,.4)' }], { duration: 160, easing: 'ease-in' }).onfinish = () => { menu.hidden = true; }; }
  addEventListener('keydown', ev => { if (ev.key === 'Escape') hideMenu(); });
  // 메뉴 뒤의 투명한 막: 바깥을 누르면 닫기만 함. 아이폰은 빈 곳의 click이 안 올 때가 있어 touchend로 받음
  $('scrim').addEventListener('touchend', ev => { ev.preventDefault(); hideMenu(); }); $('scrim').addEventListener('click', hideMenu); $('scrim').addEventListener('wheel', hideMenu, { passive: true });

  // 누른 자리에서 빛이 번짐
  addEventListener('pointerdown', ev => { const b = ev.target.closest && ev.target.closest('.gb,.orb,.primary,.go'); if (b) { const r = b.getBoundingClientRect(); b.style.setProperty('--x', ev.clientX - r.left + 'px'); b.style.setProperty('--y', ev.clientY - r.top + 'px'); } }, { passive: true });

  const acts = { ...sheets.acts, months, retry: () => refresh(), toggleCal() { st.cal = st.cal ? '' : '1'; store.set('abCal', st.cal || null); LG.smoothHeight($('strip'), () => render()); setTimeout(measure, 450); }, leaveFind() { st.q = st.cat = ''; go(last); }, disconnect() { ['abApi', 'abPin', 'abCache', 'abSec', 'abNoSec', 'abTodo'].forEach(k => store.set(k, null)); location.reload(); } };
  function findBy(q, cat) { sheets.close(); st.q = q; st.cat = cat || ''; if (st.tab === 'find') { top.key = ''; render('tab'); } else go('find'); }
  document.addEventListener('click', ev => {
    const b = ev.target.closest('button'); if (!menu.hidden && !(b && (b.id === 'btnMonth' || menu.contains(b)))) { hideMenu(); if (!b || !b.closest('.dock')) return; }
    if (!b || b.disabled) return; const d = b.dataset;
    if (sheets.click(b, d)) return;
    if (b.id === 'orb') { if (st.tab !== 'find') { st.q = st.cat = ''; go('find'); } $('q').focus({ preventScroll: true }); return; } // 누른 순간 바로 초점을 줘야 아이폰 자판이 올라옴
    if (d.ym) { hideMenu(); return setMonth(d.ym); }
    if (d.jump) return jump(d.jump, true);
    if (d.cat) return sheets.category(d.cat);
    if (d.fcat != null) { st.cat = d.fcat; $('strip').querySelectorAll('[data-fcat]').forEach(x => x.setAttribute('aria-pressed', x === b)); return render(); }
    if (d.find) return findBy(d.find);
    if (d.group) { const g = $('g-' + d.group); return g && scrollTo({ top: g.getBoundingClientRect().top + scrollY - (wide.matches ? 24 : $('top').offsetHeight + 4), behavior: calm() ? 'auto' : 'smooth' }); }
    if (d.from) { st.from = st.from === d.from ? '' : d.from; render(); const c = $('chart'), y = c ? c.getBoundingClientRect().top - $('top').offsetHeight - 90 : 0; if (y < 0) scrollTo({ top: scrollY + y, behavior: calm() ? 'auto' : 'smooth' }); return; }
    if (d.more) { st.open[d.more] = true; return render(); }
    if (d.own != null) return sheets.own(d.own);
    if (acts[d.act]) acts[d.act]();
  });
  document.addEventListener('input', ev => { if (ev.target.id === 'q') { st.q = ev.target.value; $('view').innerHTML = V.page('find').view(); scrollTo(0, 0); } });
  document.addEventListener('keydown', ev => { if (ev.target.id === 'q' && ev.key === 'Enter') ev.target.blur(); });
  // 그래프의 값: 마우스는 올리면, 손가락은 옆으로 문지르거나 가만히 누르면. 스크롤하거나 손을 떼면 사라짐
  let press = null; const unchart = () => { press = null; clearTimeout(hold); if ($('tip')) { $('tip').hidden = true; $('cross').setAttribute('d', ''); } }; let hold = 0;
  document.addEventListener('pointerdown', ev => { unchart(); if (ev.pointerType === 'mouse') return chart(ev); if ($('chart') && $('chart').contains(ev.target)) { press = { x: ev.clientX, on: false }; hold = setTimeout(() => { if (press) { press.on = true; chart(ev); } }, 140); } });
  document.addEventListener('pointermove', ev => { if (ev.pointerType === 'mouse') return chart(ev); if (press && (press.on || Math.abs(ev.clientX - press.x) > 6)) { press.on = true; chart(ev); } });
  document.addEventListener('pointerup', ev => { if (ev.pointerType !== 'mouse') unchart(); }); document.addEventListener('pointercancel', unchart); addEventListener('scroll', () => { if (press || ($('tip') && !$('tip').hidden)) unchart(); }, { passive: true });
  function chart(ev) {
    const p = $('chart'), h = V.hover(); if (!p || !h) return; const tip = $('tip'), cross = $('cross');
    if (!press && !p.contains(ev.target)) return unchart();
    const r = p.getBoundingClientRect(), i = Math.max(0, Math.min(h.n - 1, Math.round((ev.clientX - r.left) / r.width * (h.n - 1)))), x = i / Math.max(1, h.n - 1);
    cross.setAttribute('d', `M${x * 600},0V157`); tip.hidden = false; tip.innerHTML = h.tip(i); const w = tip.offsetWidth / 2; tip.style.left = Math.max(w, Math.min(r.width - w, x * r.width)) + 'px';
  }
  // 앱처럼: 두 손가락 확대와 글자·그림 끌기를 막음 (아이폰은 viewport의 확대 금지를 무시함)
  ['gesturestart', 'gesturechange', 'dragstart'].forEach(t => document.addEventListener(t, ev => ev.preventDefault(), { passive: false }));
  document.addEventListener('touchmove', ev => { if (ev.touches.length > 1 && ev.cancelable) ev.preventDefault(); }, { passive: false });
  addEventListener('resize', measure); document.fonts && document.fonts.ready.then(measure);
  let live = today().ym; // 켜 둔 채로 달이 바뀌면 새 달로
  LG.shrinkOnScroll($('tabs')); LG.pullToSync({ onSync: refresh, canStart: () => !S.demo && menu.hidden, ignore: '.chart,.seg,#strip,.chips,input' });
  document.addEventListener('visibilitychange', () => { if (document.hidden || dlgOpen()) return; const m = today().ym; if (m !== live && st.ym === live) { st.ym = m; render(); } live = m; refresh(); });
  if (!('switch' in HTMLInputElement.prototype)) document.documentElement.classList.add('noswitch');

  // ───────── 시작 ─────────
  const ask = new URLSearchParams(location.search).get('ask'); if (ask) history.replaceState(null, '', location.pathname); // 푸시를 눌러서 열림
  if (S.demo) { S.data = demoData(now()); S.sec = Assets.fromSheet(S.data.sheet); rebuild(); render('first'); }
  else {
    try { const c = store.get('abCache'), a = store.get('abSec'); if (a) S.sec = Assets.fromSheet(JSON.parse(a)); if (c) { safe = c; S.data = JSON.parse(c); } else S.waiting = true; rebuild(); } catch (e) { S.sec = null; S.data = { raws: [], rules: [], decisions: {} }; S.waiting = true; rebuild(); } // 지난번에 본 것을 먼저 보여줌
    render(S.waiting ? '' : 'first'); if (ask && !V.find(ask)) toast('방금 온 결제를 불러오고 있어요'); if (!ask || !V.find(ask)) await refresh(); else refresh();
  }
  if (ask) sheets.quick(ask);
})();
