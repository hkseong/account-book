(async function () {
  'use strict';
  const $ = id => document.getElementById(id), C = Core, won = C.won;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const store = { get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set(k, v) { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch (e) {} } };
  const icon = c => (C.CATEGORIES.find(x => x.name === c) || {}).icon || ({ 수입: '💰', 정산: '🤝', [C.NET]: '🤝' }[c] || '<b class="unk">?</b>');
  const now = () => Date.now(), today = () => C.kst(now());
  const DOW = '일월화수목금토', dayName = d => { const t = today().date, y = C.kst(now() - 864e5).date; return d === t ? '오늘' : d === y ? '어제' : `${+d.slice(5, 7)}월 ${+d.slice(8)}일 ${DOW[new Date(d + 'T00:00:00Z').getUTCDay()]}요일`; };
  const short = n => n >= 1e4 ? (n / 1e4).toFixed(n >= 1e5 ? 0 : 1).replace(/\.0$/, '') + '만' : n.toLocaleString();
  const chev = '<svg class="chev" viewBox="0 0 24 24"><path d="m9 6 6 6-6 6"/></svg>';

  let api = store.get('abApi') || '', pin = store.get('abPin') || '', demo = !api;
  let data = { raws: [], rules: [], decisions: {} }, book, state = { tab: 'home', ym: today().ym, q: '', cat: '', day: '', line: 'invest', span: 90, nofix: store.get('abNofix') || '' }, busy = false;
  let sec = null, secErr = '', worth; // 증권 시트. 못 불러와도 가계부는 그대로 동작
  const OK_URL = /^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/;

  // ───────── 데이터 ─────────
  async function post(body) {
    const r = await fetch(api, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ pin, ...body }) });
    const j = await r.json(); if (!j.ok) throw new Error(j.error || '서버 오류'); return j;
  }
  const call = async (items, extra) => (await post({ action: items ? 'save' : 'get', items, ...extra })).data;
  function applyDemo(items) {
    items.forEach(it => {
      if (it.type === 'decide') { if (it.value) data.decisions[it.id] = it.value; else delete data.decisions[it.id]; }
      if (it.type === 'rule') { data.rules = data.rules.filter(r => r.id !== it.id); if (it.value) data.rules.push({ ...it.value, id: it.id || 'r' + now() }); }
      if (it.type === 'asset') { data.assets = (data.assets || []).filter(r => r.id !== it.id); if (it.value) data.assets.push({ ...it.value, id: it.id || 'o' + now() }); }
      if (it.type === 'manual') data.raws.push({ id: 'ab' + now().toString(16).padStart(30, '0'), app: 'manual', at: it.value.at, title: it.value.party, entry: it.value });
    });
  }
  async function save(items, msg) {
    if (busy) return false; busy = true;
    try { if (demo) applyDemo(items); else data = await call(items); rebuild(); close(); render(); toast(msg || '저장했어요'); return true; }
    catch (e) { const el = $('sheet').querySelector('.err'); if ($('dlg').open && el) el.textContent = e.message; else toast(e.message); return false; }
    finally { busy = false; }
  }
  const rebuild = () => { book = C.build(data.raws, data.rules, data.decisions, data.old, sec ? Assets.flows(sec) : [], (data.assets || []).flatMap(a => a.feed || [])); worth = Assets.build(sec, data.raws, data.assets, today().date, data.old); };
  /** 증권 시트는 가계부를 먼저 띄운 뒤 따로 불러옴. 비상금에서 바로 쓴 돈은 가계부 시트에 옮겨 적어 연결이 끊겨도 남게 함 */
  async function loadAssets() {
    try {
      const raw = await call(null, { action: 'assets' }); secErr = '';
      sec = raw && raw.trades ? Assets.fromSheet(raw) : null;
      if (sec && !busy) {
        const have = new Set((data.old || []).map(x => x.id)), rows = Assets.spent(Assets.flows(sec), data.raws, data.old || [], now()).filter(x => !have.has(x.id));
        if (rows.length) { busy = true; try { data = await call(null, { action: 'import', rows }); } finally { busy = false; } }
      }
    } catch (e) { secErr = e.message; }
    rebuild(); if (!$('dlg').open && !(state.tab === 'list' && document.activeElement.id === 'q')) { const y = scrollY; render(); scrollTo(0, y); }
  }
  const dec = (id, patch) => ({ type: 'decide', id, value: { ...(data.decisions[id] || {}), ...patch } });
  const todo = () => book.review.length + book.unread.length + book.asks.length;
  const find = id => book.entries.find(e => e.id === id);
  let tt; function toast(m) { $('toast').textContent = m; $('toast').classList.add('on'); clearTimeout(tt); tt = setTimeout(() => $('toast').classList.remove('on'), 2200); }

  // ───────── 공통 조각 ─────────
  const TABS = [['home', '홈', 'M4 11 12 4l8 7v8a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z'], ['list', '내역', 'M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6'], ['review', '확인', 'M4 13h4l2 3h4l2-3h4M4 13l3-8h10l3 8v6H4z'], ['report', '분석', 'M5 20v-7M12 20V5M19 20v-10'], ['assets', '자산', 'M4 8a2 2 0 0 1 2-2h11v3M4 8v9a2 2 0 0 0 2 2h14V9H6a2 2 0 0 1-2-1zM16 14h.01']];
  function chrome() {
    $('tabs').innerHTML = TABS.map(([k, n, d]) => `<button type="button" data-tab="${k}" ${state.tab === k ? 'aria-current="page"' : ''}><svg viewBox="0 0 24 24"><path d="${d}"/></svg>${n}${k === 'review' && todo() ? `<i>${todo()}</i>` : ''}</button>`).join('');
    $('banner').hidden = !demo;
    $('banner').innerHTML = '<span>지금 보이는 건 <b>지어낸 예시</b>예요. 바꿔도 저장되지 않아요.</span><button type="button" class="link" data-act="settings">내 알림 연결</button>';
  }
  function item(e) {
    const sub = [e.time, e.status === 'review' ? '' : e.category || e.by, e.fixed ? '고정비' : '', e.pay || C.APPS[e.app].name].filter(Boolean).join(' · ');
    const extra = e.share !== e.amount && e.dir === 'out' ? `<small>전체 ${won(e.amount)}</small>` : '';
    return `<button type="button" class="it ${e.hidden ? 'off' : ''}" data-entry="${e.id}"><span class="ic">${e.hidden ? '↔️' : icon(e.category)}</span><span class="tx"><b>${esc(e.name)}</b><small>${e.status === 'review' ? '<span class="flag">확인 필요</span> · ' : ''}${esc(e.hidden ? `지출 아님 · ${e.by}` : sub)}</small></span><span class="am ${e.dir === 'in' ? 'in' : ''}">${e.cur && !e.amount ? esc(e.cur.code + ' ' + e.cur.amount) : (e.dir === 'in' ? '+' : '') + won(e.dir === 'in' ? e.amount : e.share)}${extra}</span></button>`;
  }
  /** 홈과 분석에서 보는 내역. '고정비 빼고'를 고르면 평소 씀씀이만 */
  const view = () => state.nofix ? book.entries.filter(e => !e.fixed) : book.entries;
  const fixPick = () => `<div class="chips" style="margin-bottom:14px">${[['', '전체'], ['1', '고정비 빼고']].map(([k, n]) => `<button type="button" class="chip" data-nofix="${k}" aria-pressed="${!!k === !!state.nofix}">${n}</button>`).join('')}</div>`;
  const catBars = (cats, max, limit) => cats.slice(0, limit).map(c => `<button type="button" class="bar" data-cat="${esc(c.name)}"><span class="ic">${icon(c.name)}</span><span class="nm">${esc(c.name)}</span><b>${won(c.total)}</b><span class="track"><i style="width:${Math.max(0, c.total / max * 100)}%"></i></span></button>`).join('');
  const chips = (cur, attr) => `<div class="chips">${C.CATEGORIES.map(c => `<button type="button" class="chip" data-${attr}="${c.name}" aria-pressed="${c.name === cur}">${c.icon} ${c.name}</button>`).join('')}</div>`;

  // ───────── 홈 ─────────
  let hover; // 그래프에서 손가락 위치의 값: { n, tip(i) }
  function pace(cur, prev, upto) {
    const acc = a => { let s = 0; return a.map(v => s += v); }, n = Math.max(cur.days.length, prev.days.length), a = acc(cur.days).slice(0, upto), b = acc(prev.days);
    const max = Math.max(...a, ...b, 1), min = Math.min(...a, ...b, 0), W = 600, H = 170, x = i => i / (n - 1) * W, y = v => H - 4 - (v - min) / (max - min) * (H - 18), zero = y(0).toFixed(1); // 정산받은 돈이 더 많으면 0 아래로도 내려감
   
    const line = l => l.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(''), li = a.length - 1;
    hover = { n, tip: i => `${i + 1}일까지${a[i] != null ? `<br>${+cur.ym.slice(5)}월 ${won(a[i])}` : ''}${b[i] != null ? `<br>${+prev.ym.slice(5)}월 ${won(b[i])}` : ''}` };
    return `<div class="pace" id="pace" role="img" aria-label="이번 달 누적 ${won(a[li] || 0)}, 지난달 전체 ${won(b[b.length - 1] || 0)}"><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none"><path class="base" d="M0,${zero}H${W}" vector-effect="non-scaling-stroke"/>
      <path class="prev" d="${line(b)}" vector-effect="non-scaling-stroke"/><path class="area" d="${line(a)}L${x(li)},${zero}L0,${zero}Z"/><path class="cur" d="${line(a)}" vector-effect="non-scaling-stroke"/><path class="cross" id="cross" d="" vector-effect="non-scaling-stroke"/></svg><div class="tip" id="paceTip" hidden></div></div>
      <div class="axis"><span>1일</span><span>${Math.round(n / 2)}일</span><span>${n}일</span></div><div class="lgd"><span><i></i>${+cur.ym.slice(5)}월</span><span><i class="p"></i>${+prev.ym.slice(5)}월</span></div>`;
  }
  function home() {
    const t = today(), live = state.ym === t.ym, len = C.daysIn(state.ym), upto = live ? t.day : len, pym = C.shiftYm(state.ym, -1);
    const cur = C.month(view(), state.ym), prevAll = C.month(view(), pym), prev = live ? C.month(view(), pym, upto) : prevAll;
    const diff = cur.total - prev.total, max = Math.max(...cur.days, 1), first = new Date(state.ym + '-01T00:00:00Z').getUTCDay(), n = todo();
    const cmp = !prev.total ? '<span class="sub">비교할 지난달 기록이 아직 없어요</span>' : `지난달 ${live ? '이맘때' : '전체'}보다 <b>${won(Math.abs(diff))} ${diff > 0 ? '더' : '덜'}</b> 썼어요`;
    const recent = book.entries.filter(e => e.ym === state.ym && !e.hidden).slice(-5).reverse();
    return `<div class="grid"><div class="col"><section>
      <div class="monthnav"><button type="button" data-month="-1" aria-label="이전 달"><svg viewBox="0 0 24 24"><path d="m15 6-6 6 6 6"/></svg></button>${+state.ym.slice(0, 4) === +t.ym.slice(0, 4) ? '' : state.ym.slice(0, 4) + '년 '}${+state.ym.slice(5)}월에 쓴 돈<button type="button" data-month="1" aria-label="다음 달" ${live ? 'disabled' : ''}><svg viewBox="0 0 24 24"><path d="m9 6 6 6-6 6"/></svg></button></div>
      ${fixPick()}<div class="big">${cur.total.toLocaleString()}<em>원</em></div><div class="cmp">${cmp}</div>${pace(cur, prevAll, upto)}</section>
      ${n ? `<section><button type="button" class="ask" data-tab="review"><span class="n">${n}</span><span><b>확인할 내역이 있어요</b><small>어디에 썼는지, 정산인지 알려주세요</small></span>${chev}</button></section>` : ''}
      <section><div class="head"><h2>최근 내역</h2><button type="button" class="link" data-tab="list">전체 보기</button></div>${recent.map(item).join('') || '<p class="sub">이 달에는 기록이 없어요.</p>'}</section></div>
      <div class="col"><section><div class="head"><h2>어디에 썼나</h2></div>${cur.cats.length ? catBars(cur.cats, cur.cats[0].total, 7) : '<p class="sub">아직 지출이 없어요.</p>'}</section>
      <section><div class="head"><h2>날짜별</h2><small>진할수록 많이 쓴 날</small></div><div class="cal">${[...DOW].map(d => `<span>${d}</span>`).join('')}${'<span></span>'.repeat(first)}${cur.days.map((v, i) => { const p = v > 0 ? 14 + Math.sqrt(v / max) * 86 : 0; return `<button type="button" data-day="${state.ym}-${String(i + 1).padStart(2, '0')}" title="${won(v)}" aria-label="${i + 1}일 ${won(v)}" class="${p > 62 ? 'hi' : ''} ${live && i + 1 === t.day ? 'now' : ''}" style="--v:${p.toFixed(0)}%" ${i >= upto ? 'disabled' : ''}>${i + 1}</button>`; }).join('')}</div></section></div></div>`;
  }

  // ───────── 내역 ─────────
  function listBody() {
    const q = C.keyOf(state.q);
    const l = book.entries.filter(e => (!state.day || e.date === state.day) && (state.day || q || e.ym === state.ym) && (!state.cat || (e.category || '미분류') === state.cat) && (!q || C.keyOf(e.name + e.party + e.note + e.category).includes(q))).reverse();
    const by = new Map(); l.forEach(e => { if (!by.has(e.date)) by.set(e.date, []); by.get(e.date).push(e); });
    return [...by].map(([d, a]) => `<div class="day"><span>${dayName(d)}</span><span>${won(C.sum(C.flow(a)))}</span></div>${a.map(item).join('')}`).join('') || '<div class="empty"><b>해당하는 내역이 없어요</b><span class="sub">검색어나 분류를 바꿔보세요.</span></div>';
  }
  function list() {
    const live = state.ym === today().ym;
    const names = ['', ...C.CATEGORIES.map(c => c.name), '미분류', '수입', '정산', C.NET];
    return `<div class="review"><section>${state.day ? `<div class="head"><h2>${dayName(state.day)}</h2><button type="button" class="link" data-act="clearDay">한 달 전체 보기</button></div>` : `<div class="monthnav"><button type="button" data-month="-1" aria-label="이전 달"><svg viewBox="0 0 24 24"><path d="m15 6-6 6 6 6"/></svg></button>${state.ym.slice(0, 4)}년 ${+state.ym.slice(5)}월<button type="button" data-month="1" aria-label="다음 달" ${live ? 'disabled' : ''}><svg viewBox="0 0 24 24"><path d="m9 6 6 6-6 6"/></svg></button></div>`}
      <input class="field" id="q" type="search" placeholder="가게, 사람, 메모 검색" aria-label="검색" value="${esc(state.q)}"><div class="chips scroll">${names.map(c => `<button type="button" class="chip" data-fcat="${c}" aria-pressed="${state.cat === c}">${c || '전체'}</button>`).join('')}</div><div id="listBody">${listBody()}</div></section></div>`;
  }

  // ───────── 확인 ─────────
  function review() {
    const card = e => {
      const top = `<div class="top"><div><b>${esc(e.name)}</b><div class="why">${dayName(e.date)} ${e.time} · ${esc(e.reason)}</div></div><div class="amt">${e.amount ? (e.dir === 'in' ? '+' : '') + won(e.amount) : esc(e.cur.code + ' ' + e.cur.amount)}</div></div>`;
      if (e.ask === 'income') {
        const c = (e.candidates || []).map(x => ({ ...x, e: find(x.id) })).slice(0, 3);
        return `<section class="q">${top}${c.map((x, i) => `<button type="button" class="cand ${i ? '' : 'first'}" data-settle="${e.id}" data-to="${x.id}"><span>${esc(x.e.name)} ${won(x.e.amount)}<small>${dayName(x.e.date)}${x.note ? ' · ' + x.note : ''}</small></span><small>내 몫 ${won(x.e.share - e.amount)}</small></button>`).join('')}<div class="chips"><button type="button" class="chip" data-entry="${e.id}">다른 결제 찾기</button><button type="button" class="chip" data-income="${e.id}">수입이에요</button><button type="button" class="chip" data-hide="${e.id}">내 돈 옮긴 거예요</button></div></section>`;
      }
      if (e.ask === 'amount') return `<section class="q">${top}<button type="button" class="chip" data-entry="${e.id}">원화 금액 입력</button></section>`;
      const cats = [...C.CATEGORIES].sort((a, b) => (b.name === e.guess) - (a.name === e.guess));
      return `<section class="q">${top}<div class="chips">${cats.map(c => `<button type="button" class="chip" data-pick="${c.name}" data-id="${e.id}">${c.icon} ${c.name}</button>`).join('')}<button type="button" class="chip" data-hide="${e.id}">지출 아님</button></div></section>`;
    };
    // 가져온 내역은 상대별로 묶어서 한 번만 물음. 답은 규칙으로 저장돼 앞으로 오는 알림에도 적용
    const group = g => {
      const by = new Map(); g.list.forEach(e => by.set(e.amount, (by.get(e.amount) || 0) + 1));
      const amts = [...by].sort((a, b) => b[1] - a[1] || b[0] - a[0]), on = state.gamt && state.gamt.key === g.key ? state.gamt.amt : 0;
      return groupCard(g, amts.length > 1 && amts.length <= 12 ? `<div class="lb sub">금액마다 다르면 금액을 먼저 고르세요</div><div class="chips" style="margin-bottom:12px">${amts.map(([a, n]) => `<button type="button" class="chip" data-gamt="${a}" data-g="${esc(g.key)}" aria-pressed="${a === on}">${won(a)}${n > 1 ? ` × ${n}` : ''}</button>`).join('')}</div>` : '');
    };
    const groupCard = (g, amts) => `<section class="q"><div class="top"><div><b>${esc(g.party)}</b><div class="why">${g.list[0].pay === Assets.RESERVE ? '비상금 계좌' : '가져온 내역'} ${g.n}건 · ${esc(g.reason)}</div></div><div class="amt">${g.dir === 'in' ? '+' : ''}${won(g.total)}</div></div>${amts}<div class="chips">${(g.dir === 'in' ? [['수입', '💰 수입'], [C.NET, '🤝 정산받은 돈']] : [...C.CATEGORIES.map(c => [c.name, `${c.icon} ${c.name}`]), [C.NET, '🤝 정산해 준 돈']]).map(([v, n]) => `<button type="button" class="chip" data-gcat="${v}" data-g="${esc(g.key)}">${n}</button>`).join('')}<button type="button" class="chip" data-gcat="" data-g="${esc(g.key)}">${g.dir === 'in' ? '내 돈 옮긴 거예요' : '지출 아님'}</button><button type="button" class="chip" data-gcat="?" data-g="${esc(g.key)}">🤷 모르겠어요</button><button type="button" class="chip" data-gsee="${esc(g.key)}">내역 보기</button></div></section>`;
    const raw = id => data.raws.find(r => r.id === id) || {};
    const gaps = book.gaps.slice(-3).reverse().map(g => `<div class="ins"><b>${C.APPS[g.app].name} 잔액이 ${won(Math.abs(g.diff))} 안 맞아요</b><span class="sub">${dayName(C.kst(g.from).date)}~${dayName(C.kst(g.to).date)} 사이 ${g.diff < 0 ? '출금' : '입금'} 알림이 빠졌을 수 있어요. 은행 앱에서 확인하고 직접 입력해 주세요.</span></div>`).join('');
    return `<div class="review"><h1>${todo() ? `${todo()}건만 확인해 주세요` : '모두 확인했어요'}</h1><p>${todo() ? '한 번 알려준 가게는 다음부터 자동으로 분류하고, 쿠팡처럼 여러 가지를 파는 곳은 매번 물어봐요.' : '새로 헷갈리는 내역이 생기면 여기에 모아둘게요.'}</p>
      ${[...book.review].reverse().map(card).join('')}${book.asks.map(group).join('')}${book.unread.map(u => { const r = raw(u.id); return `<section class="q"><div class="top"><div><b>읽지 못한 알림</b><div class="why">${C.APPS[u.app].name} · ${dayName(C.kst(u.at).date)}</div></div></div><div class="raw">${esc([r.title, r.subtitle, r.body].filter(Boolean).join('\n'))}</div><div class="chips" style="margin-top:12px"><button type="button" class="chip" data-hide="${u.id}">거래 아님</button></div></section>`; }).join('')}
      ${gaps ? `<section><div class="head"><h2>빠진 알림이 있을 수 있어요</h2></div>${gaps}</section>` : ''}</div>`;
  }

  // ───────── 분석 ─────────
  function report() {
    const t = today(), sp = C.flow(view()).sort((a, b) => a.at < b.at ? -1 : 1), cur = C.month(view(), t.ym), ins = C.insights(view(), now()), all = C.recurring(book.entries, now()), rec = all.filter(r => !r.fixed), fix = C.fixedCosts(book.entries, now()), next = Object.fromEntries(all.map(r => [r.name, r.next]));
    const wk = (a, b) => C.sum(sp.filter(e => { const d = (Date.parse(t.date) - Date.parse(e.date)) / 864e5; return d >= a && d < b; })), w0 = wk(0, 7), w1 = wk(7, 14);
    const months = [5, 4, 3, 2, 1, 0].map(i => C.month(view(), C.shiftYm(t.ym, -i))).filter((m, i, a) => m.total || a.slice(0, i).some(x => x.total)), mm = Math.max(...months.map(m => m.total), 1);
    const from = sp.length ? Math.max(Date.parse(sp[0].date), Date.parse(t.date) - 55 * 864e5) : 0, dow = Array(7).fill(0), cnt = Array(7).fill(0);
    if (from) for (let d = from; d <= Date.parse(t.date); d += 864e5) cnt[new Date(d).getUTCDay()]++;
    sp.forEach(e => { if (Date.parse(e.date) >= from) dow[e.dow] += e.share; });
    const avg = dow.map((v, i) => cnt[i] ? v / cnt[i] : 0), dm = Math.max(...avg, 1), top = {}; cur.list.forEach(e => { const o = top[e.name] = top[e.name] || { n: 0, s: 0, c: e.category }; o.n++; o.s += e.share; });
    const col = (v, m, l, on, title) => `<div class="${on ? 'on' : ''}" title="${title}"><span>${short(Math.round(v))}</span><i style="height:${Math.max(0, v / m * 72)}%"></i><span>${l}</span></div>`;
    return `<div class="grid"><div class="col"><section>${fixPick()}<div class="sub">최근 7일</div><div class="big">${w0.toLocaleString()}<em>원</em></div><div class="cmp" style="margin-bottom:0">${w1 ? `그 전 7일보다 <b>${won(Math.abs(w0 - w1))} ${w0 > w1 ? '더' : '덜'}</b> 썼어요` : '<span class="sub">비교할 기록이 아직 없어요</span>'}</div></section>
      <section><div class="head"><h2>눈에 띄는 점</h2></div>${ins.map(i => `<div class="ins"><b>${esc(i.title)}</b><span class="sub">${esc(i.body)}</span></div>`).join('') || '<p class="sub">기록이 조금 더 쌓이면 보여드릴게요.</p>'}</section>
      <section><div class="head"><h2>고정비</h2>${fix.total ? `<b>한 달 평균 ${won(fix.total / fix.months)}</b>` : ''}</div>${fix.list.map(f => `<div class="it"><span class="ic">${icon(f.category)}</span><span class="tx"><b>${esc(f.name)}</b><small>${next[f.name] ? `다음 ${dot(C.kst(next[f.name]).date)}쯤` : `마지막 ${dot(f.date)}`}</small></span><span class="am">${won(f.last)}${f.n > 1 ? `<small>${f.n}번 ${won(f.total)}</small>` : ''}</span></div>`).join('') || '<p class="sub">기숙사비, 할부, 보험, 구독처럼 정해진 돈이 여기에 모여요.</p>'}</section>
      ${rec.length ? `<section><div class="head"><h2>매달 비슷하게 나가는 돈</h2>${rec.length ? `<b>${won(rec.reduce((s, r) => s + r.amount, 0))}</b>` : ''}</div>${rec.map(r => `<div class="it"><span class="ic">${icon(r.category)}</span><span class="tx"><b>${esc(r.name)}</b><small>다음 결제 ${dayName(C.kst(r.next).date)}쯤</small></span><span class="am">${won(r.amount)}</span></div>`).join('') || ''}</section>` : ''}</div>
      <div class="col"><section><div class="head"><h2>달마다</h2><small>${+t.ym.slice(5)}월은 ${t.day}일까지</small></div><div class="cols">${months.map(m => col(m.total, mm, +m.ym.slice(5) + '월', m.ym === t.ym, won(m.total))).join('')}</div></section>
      <section><div class="head"><h2>요일별 하루 평균</h2><small>최근 8주</small></div><div class="cols">${[1, 2, 3, 4, 5, 6, 0].map(i => col(avg[i], dm, DOW[i], avg[i] === Math.max(...avg) && avg[i] > 0, won(avg[i]))).join('')}</div></section>
      <section><div class="head"><h2>이번 달 많이 쓴 곳</h2></div>${Object.entries(top).sort((a, b) => b[1].s - a[1].s).slice(0, 5).map(([n, o]) => `<div class="it"><span class="ic">${icon(o.c)}</span><span class="tx"><b>${esc(n)}</b><small>${o.n}번</small></span><span class="am">${won(o.s)}</span></div>`).join('') || '<p class="sub">아직 지출이 없어요.</p>'}</section></div></div>`;
  }

  // ───────── 자산 ─────────
  const dot = d => `${+d.slice(0, 4) === +today().ym.slice(0, 4) ? '' : d.slice(2, 4) + '년 '}${+d.slice(5, 7)}월 ${+d.slice(8)}일`, LINES = [['invest', '투자'], ['reserve', '비상금'], ['all', '전체']], SPANS = [[90, '3개월'], [365, '1년'], [0, '처음부터']];
  function growth() {
    const from = state.span ? C.kst(now() - state.span * 864e5).date : '', l = worth.series[state.line].filter(x => x.d >= from);
    if (l.length < 2) return `<p class="sub">${state.line === 'all' ? '은행 잔액은 알림이 온 날부터 알 수 있어요. 며칠 쌓이면 전체 변화를 보여드릴게요.' : '이 기간에는 기록이 없어요.'}</p>`;
    const put = state.line === 'invest', W = 600, H = 170, n = l.length, all = l.map(x => x.v).concat(put ? l.map(x => x.put) : []), max = Math.max(...all, 1), min = Math.min(...all, 0), y = v => H - 4 - (v - min) / (max - min) * (H - 18), x = i => i / (n - 1) * W;
    const line = k => l.map((o, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(o[k]).toFixed(1)}`).join(''), zero = y(0).toFixed(1), diff = l[n - 1].v - l[0].v, moved = put ? l[n - 1].put - l[0].put : 0;
    hover = { n, tip: i => `${dot(l[i].d)}<br>${won(l[i].v)}${put ? `<br>넣은 돈 ${won(l[i].put)}` : ''}` };
    return `<div class="cmp">${dot(l[0].d)}보다 <b>${won(Math.abs(diff))} ${diff >= 0 ? '늘었어요' : '줄었어요'}</b>${moved ? `<br><span class="sub">${moved > 0 ? '새로 넣은' : '뺀'} 돈 ${won(Math.abs(moved))}을 빼면 ${won(Math.abs(diff - moved))} ${diff >= moved ? '벌었어요' : '잃었어요'}</span>` : ''}</div><div class="pace" id="pace" role="img" aria-label="${dot(l[0].d)} ${won(l[0].v)}에서 ${dot(l[n - 1].d)} ${won(l[n - 1].v)}"><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none"><path class="base" d="M0,${zero}H${W}" vector-effect="non-scaling-stroke"/>
      <path class="area" d="${line('v')}L${W},${zero}L0,${zero}Z"/>${put ? `<path class="prev" d="${line('put')}" vector-effect="non-scaling-stroke"/>` : ''}<path class="cur" d="${line('v')}" vector-effect="non-scaling-stroke"/><path class="cross" id="cross" d="" vector-effect="non-scaling-stroke"/></svg><div class="tip" id="paceTip" hidden></div></div>
      <div class="axis"><span>${dot(l[0].d)}</span><span>${dot(l[n - 1].d)}</span></div>${put ? '<div class="lgd"><span><i></i>평가액</span><span><i class="p"></i>넣은 돈</span></div>' : ''}`;
  }
  function assets() {
    const w = worth, pos = w.groups.reduce((s, g) => s + Math.max(0, g.total), 0) || 1, gain = w.invest - w.put, hm = w.holdings.length ? Math.max(1, w.holdings[0].value) : 1, hs = w.holdings.reduce((s, h) => s + h.value, 0) || 1;
    const pick = (list, cur, attr) => `<div class="chips">${list.map(([k, n]) => `<button type="button" class="chip" data-${attr}="${k}" aria-pressed="${k === cur}">${n}</button>`).join('')}</div>`;
    const row = a => { const sub = a.own ? `${a.auto ? (a.n ? '자동이체 반영' : '자동이체 대기') : '직접 입력'}${a.at ? ' · ' + dot(a.at) : ''}` : a.group === 'bank' ? `${a.sub ? a.sub + ' · ' : ''}${dot(a.at)} 알림` : a.group === 'reserve' ? `마지막 거래 ${dot(a.at)}` : `그중 현금 ${won(a.cash)}`;
      return `<${a.own ? `button type="button" data-own="${esc(a.id)}"` : 'div'} class="it"><span class="ic">${Assets.GROUPS[a.group][1]}</span><span class="tx"><b>${esc(a.name)}</b><small>${esc(sub)}</small></span><span class="am">${won(a.value)}</span></${a.own ? 'button' : 'div'}>`; };
    const warn = secErr ? `<section><div class="ins"><b>증권 계좌를 불러오지 못했어요</b><span class="sub">가계부는 그대로 쓸 수 있어요. ${esc(secErr)}</span></div></section>` : '';
    if (!w.accounts.length) return `<div class="review">${warn}<section class="empty"><b>아직 보여드릴 자산이 없어요</b><span class="sub">잔액이 찍힌 은행 알림이 오거나 증권 시트를 연결하면 채워져요.</span><div class="chips" style="justify-content:center;margin-top:16px"><button type="button" class="chip" data-own="">직접 추가</button></div></section></div>`;
    return `<div class="grid"><div class="col">${warn}<section><div class="sub">내 자산</div><div class="big">${Math.round(w.total).toLocaleString()}<em>원</em></div><div class="cmp">${w.put > 0 && sec ? `투자에 넣은 돈보다 <b>${won(Math.abs(gain))} ${gain >= 0 ? '많아요' : '적어요'}</b> (${(gain / w.put * 100).toFixed(1)}%)` : ''}</div>
      ${w.groups.map(g => `<div class="bar"><span class="ic">${g.icon}</span><span class="nm">${g.name} <small>${g.total > 0 ? Math.round(g.total / pos * 100) + '%' : ''}</small></span><b>${won(g.total)}</b><span class="track"><i style="width:${Math.max(0, g.total / pos * 100)}%"></i></span></div>`).join('')}</section>
      ${sec ? `<section><div class="head"><h2>변화</h2></div>${pick(LINES, state.line, 'line')}<div style="margin-top:14px">${growth()}</div><div style="margin-top:14px">${pick(SPANS, state.span, 'span')}</div></section>` : ''}</div>
      <div class="col"><section><div class="head"><h2>계좌</h2><button type="button" class="link" data-own="">직접 추가</button></div>${w.groups.flatMap(g => g.list).map(row).join('')}</section>
      ${w.holdings.length ? `<section><div class="head"><h2>투자 분포</h2>${w.asof ? `<small>${dot(w.asof)} 종가</small>` : ''}</div>${w.holdings.slice(0, 10).map(h => `<div class="bar plain"><span class="nm">${esc(h.name)} <small>${(h.value / hs * 100).toFixed(1)}%</small></span><b>${won(h.value)}</b><span class="track"><i style="width:${Math.max(0, h.value / hm * 100)}%"></i></span></div>`).join('')}${w.holdings.length > 10 ? `<p class="sub">그 밖에 ${w.holdings.length - 10}개, ${won(w.holdings.slice(10).reduce((s, h) => s + h.value, 0))}</p>` : ''}</section>` : ''}</div></div>`;
  }

  // ───────── 시트 ─────────
  let form = {};
  const open = html => { $('sheet').innerHTML = html; if (!$('dlg').open) $('dlg').showModal(); $('dlg').scrollTop = 0; }, close = () => { if ($('dlg').open) $('dlg').close(); };
  const head = t => `<div class="head"><h2>${esc(t)}</h2><button type="button" class="round" data-act="close" aria-label="닫기"><svg viewBox="0 0 24 24"><path d="m6 6 12 12M18 6 6 18"/></svg></button></div>`;
  const rawText = e => e.src.map(id => data.raws.find(r => r.id === id)).filter(r => r && r.app !== 'manual').map(r => `[${C.APPS[r.app].name}]\n${[r.title, r.subtitle, r.body].filter(Boolean).join('\n')}`).join('\n\n');

  function edit(id, cat) {
    const e = find(id); if (!e) return;
    if (e.whole) return open(`${head(won(e.whole))}<p class="why">${dayName(e.date)} ${e.time} · ${esc(e.party)} · 규칙대로 나눠 기록했어요</p>${book.entries.filter(x => x.id === id).map(x => `<div class="it"><span class="ic">${icon(x.category)}</span><span class="tx"><b>${esc(x.name)}</b><small>${esc(x.category)}</small></span><span class="am">${won(x.amount)}</span></div>`).join('')}<div class="err"></div><button type="button" class="second" data-hide="${id}">이 건은 지출에서 제외</button>`);
    const canRule = e.party && !e.person && e.party !== '카카오페이' && e.app !== 'manual', pg = C.PG.test(e.party);
    form = { id, cat: cat || e.category, rule: canRule && e.status === 'review' && !C.mixed(e.party), scope: pg || C.mixed(e.party) ? 'near' : 'all', time: false, canRule };
    const orig = rawText(e);
    if (e.dir === 'in') {
      const pool = book.entries.filter(x => x.dir === 'out' && !x.hidden && x.share > 0 && x.at < e.at).slice(-25).reverse();
      return open(`${head('+' + won(e.amount))}<p class="why">${esc(e.name)} · ${dayName(e.date)} ${e.time}</p>${e.settles ? `<p>${esc((find(e.settles) || {}).name)} 결제의 정산으로 연결했어요.</p><button type="button" class="primary" data-act="undo">연결 풀기</button>` : `<div class="row"><div class="lb">어느 결제의 정산인가요?</div>${pool.map(x => `<button type="button" class="cand" data-settle="${id}" data-to="${x.id}"><span>${esc(x.name)}<small>${dayName(x.date)}</small></span><b>${won(x.share)}</b></button>`).join('') || '<p class="sub">앞선 결제가 없어요.</p>'}</div>${e.status === 'review' ? `<button type="button" class="primary" data-income="${id}">수입으로 기록</button>` : ''}`}<button type="button" class="second" data-hide="${id}">내 돈 옮긴 거예요, 제외하기</button><div class="err"></div>${orig ? `<div class="lb sub">받은 알림</div><div class="raw">${esc(orig)}</div>` : ''}`);
    }
    open(`${head(e.amount ? won(e.amount) : e.cur.code + ' ' + e.cur.amount)}<p class="why">${dayName(e.date)} ${e.time} · ${esc(e.pay || C.APPS[e.app].name)}${e.months ? ` · ${e.months}개월 할부` : ''}${e.by ? ' · ' + esc(e.by) : ''}</p>
      ${!e.amount || e.cur ? `<div class="row"><label for="fAmt">원화 금액</label><input class="field" id="fAmt" inputmode="numeric" value="${e.amount || ''}"></div>` : ''}
      <div class="row"><label for="fName">이름</label><input class="field" id="fName" value="${esc(e.name)}"></div><div class="row"><div class="lb">분류</div><div id="fCats">${chips(form.cat, 'fc')}</div></div>
      ${e.amount ? `<div class="row"><label for="fShare">내 몫 <span id="shareNote"></span></label><input class="field" id="fShare" inputmode="numeric" value="${e.share}" ${e.settled.length ? 'disabled' : ''}>${e.settled.length ? e.settled.map(s => `<p class="sub">${esc(s.name)}에게 ${won(s.amount)} 받음 <button type="button" class="link" data-unlink="${s.id}">연결 풀기</button></p>`).join('') : `<div class="chips" style="margin-top:8px">${[1, 2, 3, 4, 5].map(k => `<button type="button" class="chip" data-split="${k}">${k === 1 ? '전부 내 돈' : k + '명'}</button>`).join('')}</div>`}</div>` : ''}
      ${canRule ? `<div class="row"><label class="check"><input type="checkbox" id="fRule" ${form.rule ? 'checked' : ''}>다음부터 ‘${esc(e.party)}’은(는) 이렇게 분류</label><div id="fScope" ${form.rule ? '' : 'hidden'}><div class="chips">${[['near', `${won(e.amount)} 안팎만`], ['all', '금액 상관없이']].map(([k, n]) => `<button type="button" class="chip" data-scope="${k}" aria-pressed="${form.scope === k}">${n}</button>`).join('')}<button type="button" class="chip" data-time aria-pressed="false">${(e.hour + 22) % 24}~${(e.hour + 2) % 24}시만</button></div>${pg ? '<p class="sub">결제대행사 이름이라 다른 가게도 같은 이름으로 올 수 있어요.</p>' : C.mixed(e.party) ? '<p class="sub">켜면 이 조건에 맞는 결제는 더 묻지 않아요. 정기배송처럼 늘 같은 걸 살 때만 켜세요.</p>' : ''}</div></div>` : ''}
      ${e.amount ? `<div class="row"><label class="check"><input type="checkbox" id="fFix" ${e.fixed ? 'checked' : ''}>고정비로 보기</label></div>` : ''}
      <div class="row"><label for="fNote">메모</label><input class="field" id="fNote" value="${esc(e.note)}"></div><div class="err"></div><button type="button" class="primary" data-act="saveEntry">저장</button>${e.hidden ? '<button type="button" class="second" data-act="undo">처음 상태로 되돌리기</button>' : `<button type="button" class="second" data-hide="${id}">지출에서 제외</button>`}${orig ? `<div class="lb sub">받은 알림</div><div class="raw">${esc(orig)}</div>` : ''}`);
  }
  /** 푸시를 눌러서 열었을 때: 분류만 바로 고르는 화면 */
  function quick(id) {
    const x = book.internal.find(i => i.id === id), e = find(id) || (x && book.entries.find(o => (o.src || []).includes(id))); // 카드 승인과 겹친 출금은 그 결제를 보여줌
    if (!e && x) { const k = C.kst(x.at); return open(`${head(won(x.amount))}<p class="why">${esc(x.party || '')} · ${dayName(k.date)} ${k.time}</p><p><b>${esc(x.why)}</b>로 보고 쓴 돈에 넣지 않았어요. 따로 고를 것은 없어요.</p><button type="button" class="primary" data-act="close">확인</button>`); }
    if (!e) return go('review');
    id = e.id;
    if (e.hidden || e.whole || e.dir === 'in' || !e.amount) return edit(id);
    const ok = e.status !== 'review', cats = [...C.CATEGORIES].sort((a, b) => (b.name === e.guess) - (a.name === e.guess));
    open(`${head(won(e.amount))}<p class="why">${esc(e.name)} · ${dayName(e.date)} ${e.time}${ok ? '' : ' · ' + esc(e.reason)}</p><div class="row"><div class="lb">${ok ? '분류가 다르면 바꿔주세요' : '무엇에 썼나요?'}</div><div class="chips">${cats.map(c => `<button type="button" class="chip" data-quick="${c.name}" data-id="${id}" aria-pressed="${ok && c.name === e.category}">${c.icon} ${c.name}</button>`).join('')}</div></div><div class="err"></div><button type="button" class="second" data-hide="${id}">지출 아님</button><button type="button" class="second" data-entry="${id}">자세히 적기 (내 몫, 메모)</button>`);
  }
  function quickSave(id, category) {
    const e = find(id), items = [dec(id, { category, hidden: false })], learn = e.status === 'review' && C.learnable(e);
    if (learn) items.push({ type: 'rule', id: '', value: { match: e.party, category } });
    save(items, learn ? `${category}로 저장했어요. 다음부터는 자동으로 분류해요` : `${category}로 저장했어요`);
  }
  // 푸시 켜기. 아이폰은 홈 화면에 추가한 앱에서만 되고, 권한은 버튼을 눌렀을 때만 물을 수 있음
  const canPush = () => 'pushManager' in window && 'Notification' in window;
  async function pushOn() {
    const err = $('sheet').querySelector('.err');
    try {
      if (await Notification.requestPermission() !== 'granted') throw new Error('알림이 꺼져 있어요. 아이폰 설정 → 알림 → Account Book에서 켜주세요.');
      err.textContent = '연결하고 있어요…';
      const key = (await post({ action: 'pushKey' })).key, bin = atob(key.replace(/-/g, '+').replace(/_/g, '/')), bytes = Uint8Array.from(bin, c => c.charCodeAt(0));
      const old = await window.pushManager.getSubscription(); if (old) await old.unsubscribe();
      const sub = await window.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes });
      await post({ action: 'pushOn', sub: sub.toJSON() }); store.set('abPush', '1'); settings(); toast('알림을 켰어요');
    } catch (e) { err.textContent = e.message; }
  }
  async function pushOff() {
    const err = $('sheet').querySelector('.err');
    try { const s = await window.pushManager.getSubscription(); if (s) { await post({ action: 'pushOff', sub: s.toJSON() }); await s.unsubscribe(); } store.set('abPush', null); settings(); toast('알림을 껐어요'); } catch (e) { err.textContent = e.message; }
  }
  /** 알림이 오지 않는 자산(청약, 적금 등)은 잔액을 직접 적음 */
  function ownAsset(id) {
    const o = (data.assets || []).find(x => x.id === id) || { name: '', group: 'save', amount: '' }, cur = id ? Math.abs(worth.accounts.find(a => a.id === id).value) : ''; form = { own: id, group: o.group };
    open(`${head(id ? o.name : '자산 직접 추가')}<div class="row"><label for="oName">이름</label><input class="field" id="oName" placeholder="주택청약" value="${esc(o.name)}"></div><div class="row"><label for="oAmt">지금 잔액</label><input class="field" id="oAmt" inputmode="numeric" placeholder="0" value="${cur}"></div><div class="row"><div class="lb">종류</div><div class="chips">${['save', 'invest', 'bank', 'reserve', 'debt'].map(k => `<button type="button" class="chip" data-kind="${k}" aria-pressed="${k === o.group}">${Assets.GROUPS[k][1]} ${Assets.GROUPS[k][0]}</button>`).join('')}</div></div><div class="row"><label for="oFeed">자동이체에 찍히는 글자 (선택)</label><input class="field" id="oFeed" placeholder="예: 주택청약, 575700" value="${esc((o.feed || []).join(', '))}"><p class="sub">은행 출금 알림에 이 글자가 있으면 지출로 세지 않고 여기 잔액에 더해요.</p></div><p class="sub">잔액이 안 맞으면 여기서 고쳐주세요. 고친 뒤의 이체부터 다시 더해요. 알림이나 증권 시트에 이미 나오는 계좌는 넣지 않아도 돼요.</p><div class="err"></div><button type="button" class="primary" data-act="saveOwn">저장</button>${id ? '<button type="button" class="second" data-act="dropOwn">지우기</button>' : ''}`);
  }
  function saveOwn() {
    const name = $('oName').value.trim(), v = $('oAmt').value.trim(), err = $('sheet').querySelector('.err'); if (!name || !/\d/.test(v)) { err.textContent = '이름과 잔액을 입력해 주세요.'; return; }
    save([{ type: 'asset', id: form.own, value: { name, group: form.group, amount: digits(v), at: today().date, since: new Date().toISOString(), feed: $('oFeed').value.split(',').map(x => x.trim()).filter(x => x.length >= 2) } }]);
  }
  const digits = v => +String(v).replace(/[^\d]/g, '');
  function saveEntry() {
    const e = find(form.id), err = $('sheet').querySelector('.err'); if (!form.cat || form.cat === '정산') { err.textContent = '분류를 골라주세요.'; return; }
    const name = $('fName').value.trim(), p = { category: form.cat, note: $('fNote').value.trim() }; p.name = name && name !== e.party ? name : '';
    if ($('fAmt')) { const a = digits($('fAmt').value); if (!a) { err.textContent = '원화 금액을 입력해 주세요.'; return; } p.amount = a; }
    if ($('fShare') && !$('fShare').disabled && $('fShare').value !== String(e.share)) { const s = digits($('fShare').value); if (s > e.amount) { err.textContent = '내 몫이 결제 금액보다 커요.'; return; } p.share = s; }
    const fixed = $('fFix') && $('fFix').checked !== !!e.fixed ? $('fFix').checked : null; if (fixed != null) p.fixed = fixed;
    const items = [dec(e.id, p)]; items[0].value.hidden = false;
    if (form.canRule && $('fRule').checked) {
      const v = { match: e.party, category: form.cat, name: p.name, ...(fixed != null ? { fixed } : {}) };
      if (form.scope === 'near') { v.min = Math.floor(e.amount * 0.7); v.max = Math.ceil(e.amount * 1.3); }
      if (form.time) { v.from = (e.hour + 22) % 24; v.to = (e.hour + 2) % 24; }
      // 같은 조건의 옛 규칙은 새 규칙으로 바꿈
      const old = data.rules.find(r => C.keyOf(r.match) === C.keyOf(v.match) && r.min == v.min && r.max == v.max && r.from == v.from && r.to == v.to);
      items.push({ type: 'rule', id: old ? old.id : '', value: v });
    }
    save(items);
  }
  function add() {
    const k = today(); form = { cat: '', dir: 'out' };
    open(`${head('직접 입력')}<div class="chips row"><button type="button" class="chip" data-dir="out" aria-pressed="true">지출</button><button type="button" class="chip" data-dir="in" aria-pressed="false">수입</button></div><div class="row"><label for="mAmt">금액</label><input class="field" id="mAmt" inputmode="numeric" placeholder="0"></div><div class="row"><label for="mName">어디에서</label><input class="field" id="mName"></div><div class="row two"><div><label class="sub" for="mDate">날짜</label><input class="field" type="date" id="mDate" value="${k.date}" max="${k.date}"></div><div><label class="sub" for="mTime">시각</label><input class="field" type="time" id="mTime" value="${k.time}"></div></div><div class="row" id="mCats"><div class="lb">분류</div><div id="fCats">${chips('', 'fc')}</div></div><div class="err"></div><button type="button" class="primary" data-act="saveManual">저장</button>`);
  }
  function saveManual() {
    const err = $('sheet').querySelector('.err'), amount = digits($('mAmt').value), party = $('mName').value.trim(), at = new Date(`${$('mDate').value}T${$('mTime').value || '12:00'}:00+09:00`);
    if (!amount || !party || isNaN(at)) { err.textContent = '금액, 장소, 날짜를 입력해 주세요.'; return; } if (form.dir === 'out' && !form.cat) { err.textContent = '분류를 골라주세요.'; return; }
    save([{ type: 'manual', value: { dir: form.dir, amount, party, category: form.dir === 'out' ? form.cat : '', at: at.toISOString() } }]);
  }
  // ───────── 과거 내역 가져오기 ─────────
  let picked;
  function importer() {
    const old = data.old || [];
    open(`${head('과거 내역 가져오기')}<p class="why">뱅크샐러드 → 설정 → 데이터 내보내기로 받은 엑셀을 골라주세요. 날짜, 금액, 내용, 결제수단만 저장하고 신용점수 같은 개인정보는 읽지 않아요.</p>
      <div class="row"><label for="fFile">엑셀 파일</label><input class="field" id="fFile" type="file" accept=".xlsx"></div><div id="fSum"></div><div class="err"></div><button type="button" class="primary" data-act="runImport" id="fGo" disabled>가져오기</button>
      ${old.length ? `<p class="sub" style="margin-top:16px">지금 ${old.length.toLocaleString()}건을 가져와 뒀어요. 같은 파일을 다시 골라도 겹치지 않아요.</p><button type="button" class="second" data-act="askClear">가져온 내역 모두 지우기</button>` : ''}`);
  }
  async function readFile(f) {
    const err = $('sheet').querySelector('.err'); picked = null; $('fGo').disabled = true; $('fSum').innerHTML = ''; err.textContent = ''; if (!f) return;
    try {
      const book = await readXlsx(await f.arrayBuffer()), rows = book['가계부 내역'];
      if (!rows) throw new Error('‘가계부 내역’ 시트가 없어요. 뱅크샐러드에서 받은 파일인지 확인해 주세요.');
      const r = C.fromBanksalad(rows), have = new Set((data.old || []).map(x => x.id)), fresh = r.rows.filter(x => !have.has(x.id)), days = r.rows.map(x => C.kst(x.at).date).sort();
      if (!r.rows.length) throw new Error('파일에 거래가 없어요.');
      $('fSum').innerHTML = `<div class="ins"><b>${days[0]} ~ ${days[days.length - 1]}</b><span class="sub">${r.rows.length.toLocaleString()}건 중 새로 넣을 내역 ${fresh.length.toLocaleString()}건${r.bad ? ` · 외화 등 읽지 못한 ${r.bad}건 제외` : ''}</span></div>`;
      picked = fresh; $('fGo').disabled = !fresh.length;
    } catch (e) { err.textContent = e.message; }
  }
  async function runImport() {
    if (busy || !picked || !picked.length) return; busy = true; const err = $('sheet').querySelector('.err'), n = picked.length; $('fGo').disabled = true; err.textContent = '저장하는 중…';
    try {
      if (demo) data.old = (data.old || []).concat(picked);
      else { const d = await call(null, { action: 'import', rows: picked }); if (!d.old) throw new Error('서버 코드가 예전 버전이에요. Apps Script를 새 버전으로 배포해 주세요.'); data = d; }
      picked = null; rebuild(); close(); render(); toast(`${n.toLocaleString()}건을 가져왔어요`);
    } catch (e) { err.textContent = e.message; $('fGo').disabled = false; } finally { busy = false; }
  }
  const askClear = () => open(`${head('가져온 내역을 지울까요?')}<p>파일로 가져온 ${data.old.length.toLocaleString()}건이 구글 시트에서 지워져요. 알림으로 받은 내역과 분류 규칙은 그대로 있어요.</p><div class="err"></div><button type="button" class="primary" data-act="clearOld">지우기</button><button type="button" class="second" data-act="importer">취소</button>`);
  async function clearOld() {
    if (busy) return; busy = true;
    try { if (demo) data.old = []; else data = await call(null, { action: 'importClear' }); rebuild(); close(); render(); toast('가져온 내역을 지웠어요'); }
    catch (e) { $('sheet').querySelector('.err').textContent = e.message; } finally { busy = false; }
  }
  function settings() {
    const last = data.raws.filter(r => r.app !== 'manual').slice(-1)[0];
    open(`${head('내 알림 연결')}<p class="why">구글 Apps Script 주소와 PIN을 넣으면 내 가계부가 열려요. 이 기기에만 저장돼요.</p><div class="row"><label for="sApi">Apps Script 주소</label><input class="field" id="sApi" type="url" placeholder="https://script.google.com/macros/s/…/exec" value="${esc(api)}"></div><div class="row"><label for="sPin">PIN</label><input class="field" id="sPin" type="password" inputmode="numeric" autocomplete="current-password"></div><div class="err"></div><button type="button" class="primary" data-act="connect">연결</button>${demo ? '' : `<button type="button" class="second" data-act="disconnect">이 기기에서 연결 끊기</button><p class="sub">마지막 알림: ${last ? dayName(C.kst(last.at).date) + ' ' + C.kst(last.at).time : '아직 없음'}</p>`}${demo ? '' : !canPush() ? '<p class="sub">결제 알림은 아이폰 홈 화면에 추가한 앱에서 켤 수 있어요.</p>' : store.get('abPush') ? '<button type="button" class="second" data-act="pushOff">결제 알림 끄기</button>' : '<button type="button" class="second" data-act="pushOn">결제 알림 켜기</button><p class="sub">돈이 나가면 금액과 분류를 푸시로 알려줘요. 누르면 바로 분류를 고를 수 있어요.</p>'}<button type="button" class="second" data-act="importer">과거 내역 가져오기</button>
      ${data.rules.length ? `<div class="row" style="margin-top:16px"><div class="lb">기억한 분류 규칙</div>${data.rules.map(r => `<div class="it"><span class="ic">${icon(r.category)}</span><span class="tx"><b>${esc(r.name || r.match)}</b><small>${esc([r.match + (r.starts ? '…' : ''), r.dir === 'in' ? '받은 돈' : '', r.hide ? '집계 제외' : r.category, r.max != null ? (r.min === r.max ? won(r.min) : `${won(r.min)}~${won(r.max)}`) : '', r.split ? r.split.map(p => `${p.name} ${won(p.amount)}`).join(' + ') : '', r.from != null ? `${r.from}~${r.to}시` : ''].filter(Boolean).join(' · '))}</small></span><button type="button" class="link" data-delrule="${esc(r.id)}">삭제</button></div>`).join('')}</div>` : ''}`);
  }
  async function connect() {
    const err = $('sheet').querySelector('.err'), u = $('sApi').value.trim(), p = $('sPin').value.trim();
    if (!OK_URL.test(u)) { err.textContent = 'https://script.google.com/…/exec 형식의 주소를 넣어주세요.'; return; } if (!p) { err.textContent = 'PIN을 입력해 주세요.'; return; }
    const old = [api, pin]; api = u; pin = p; err.textContent = '연결하는 중…';
    try { data = await call(); demo = false; store.set('abApi', u); store.set('abPin', p); sec = null; rebuild(); close(); render(); toast('연결했어요'); loadAssets(); } catch (e) { [api, pin] = old; err.textContent = e.message === 'Failed to fetch' || e.message === 'Load failed' ? '서버에 닿지 못했어요. 주소와 배포 권한을 확인해 주세요.' : e.message; }
  }

  // ───────── 이벤트 ─────────
  const go = tab => { state.tab = tab; render(); scrollTo(0, 0); };
  function render() { chrome(); $('view').innerHTML = { home, list, review, report, assets }[state.tab](); }
  const press = (sel, el) => { $('sheet').querySelectorAll(sel).forEach(b => b.setAttribute('aria-pressed', b === el)); };
  document.addEventListener('click', ev => {
    if (ev.target === $('dlg')) return close();
    const b = ev.target.closest('button'); if (!b) return; const d = b.dataset;
    if (b.id === 'btnAdd') return add(); if (b.id === 'btnSet') return settings();
    if (d.tab) { if (d.tab === 'list') { state.day = ''; state.cat = ''; state.q = ''; } return go(d.tab); }
    if (d.month) { state.ym = C.shiftYm(state.ym, +d.month); state.day = ''; return render(); }
    if (d.day) { state.day = d.day; state.cat = ''; state.q = ''; return go('list'); }
    if (d.cat) { state.cat = d.cat; state.day = ''; state.q = ''; return go('list'); }
    if (d.fcat != null) { state.cat = d.fcat; const s = b.parentNode.scrollLeft; render(); document.querySelector('.scroll').scrollLeft = s; return; }
    if (d.settle) return save([{ type: 'decide', id: d.settle, value: { settles: d.to } }], '정산으로 연결했어요');
    if (d.income) return save([{ type: 'decide', id: d.income, value: { income: true } }], '수입으로 기록했어요');
    if (d.hide) return save([dec(d.hide, { hidden: true })], '지출에서 뺐어요');
    if (d.unlink) return save([{ type: 'decide', id: d.unlink, value: null }], '연결을 풀었어요');
    if (d.delrule) return save([{ type: 'rule', id: d.delrule, value: null }], '규칙을 지웠어요');
    if (d.nofix != null) { state.nofix = d.nofix; store.set('abNofix', d.nofix || null); const y = scrollY; render(); return scrollTo(0, y); }
    if (d.gamt) { const same = state.gamt && state.gamt.key === d.g && state.gamt.amt === +d.gamt; state.gamt = same ? null : { key: d.g, amt: +d.gamt }; const y = scrollY; render(); return scrollTo(0, y); }
    if (d.gcat != null || d.gsee) {
      const g = book.asks.find(x => x.key === (d.gsee || d.g)); if (!g) return;
      if (d.gsee) { state.q = g.party; state.day = ''; state.cat = ''; return go('list'); }
      const amt = state.gamt && state.gamt.key === g.key ? state.gamt.amt : 0, n = amt ? g.list.filter(e => e.amount === amt).length : g.n;
      // 모르겠어요: 나간 돈은 쓴 돈이니 '기타' 지출로, 들어온 돈은 수입도 정산도 아닌 것으로. 앞으로 오는 건 다시 물음
      const ans = d.gcat === '?' ? { until: new Date().toISOString(), ...(g.dir === 'in' ? { hide: true, why: '기억 안 남' } : { category: '기타' }) } : d.gcat ? { category: d.gcat } : { hide: true };
      state.gamt = null;
      return save([{ type: 'rule', id: '', value: { match: g.party, dir: g.dir, ...ans, ...(amt ? { min: amt, max: amt } : {}) } }], `${n}건을 정리했어요`);
    }
    if (d.line || d.span) { if (d.line) state.line = d.line; else state.span = +d.span; const y = scrollY; render(); return scrollTo(0, y); }
    if (d.own != null) return ownAsset(d.own);
    if (d.kind) { form.group = d.kind; return press('[data-kind]', b); }
    if (d.quick) return quickSave(d.id, d.quick);
    if (d.pick) return edit(d.id, d.pick);
    if (d.entry) return edit(d.entry);
    if (d.fc) { form.cat = d.fc; return press('[data-fc]', b); }
    if (d.scope) { form.scope = d.scope; return press('[data-scope]', b); }
    if ('time' in d) { form.time = !form.time; return b.setAttribute('aria-pressed', form.time); }
    if (d.split) { const e = find(form.id); $('fShare').value = Math.round(e.amount / d.split); return press('[data-split]', b); }
    if (d.dir) { form.dir = d.dir; $('mCats').hidden = d.dir === 'in'; return press('[data-dir]', b); }
    ({ close, settings, importer, runImport, askClear, clearOld, connect, saveEntry, saveManual, saveOwn, pushOn, pushOff, dropOwn() { save([{ type: 'asset', id: form.own, value: null }], '지웠어요'); }, clearDay() { state.day = ''; render(); }, undo() { save([{ type: 'decide', id: form.id, value: null }], '되돌렸어요'); },
      disconnect() { store.set('abApi', null); store.set('abPin', null); location.reload(); } }[d.act] || (() => {}))();
  });
  document.addEventListener('input', ev => { if (ev.target.id === 'q') { state.q = ev.target.value; $('listBody').innerHTML = listBody(); } if (ev.target.id === 'fRule') $('fScope').hidden = !ev.target.checked; });
  document.addEventListener('change', ev => { if (ev.target.id === 'fFile') readFile(ev.target.files[0]); });
  document.addEventListener('pointermove', ev => {
    const p = $('pace'); if (!p) return; const tip = $('paceTip'), cross = $('cross');
    if (!p.contains(ev.target)) { tip.hidden = true; cross.setAttribute('d', ''); return; }
    const r = p.getBoundingClientRect(), { n, tip: text } = hover, i = Math.max(0, Math.min(n - 1, Math.round((ev.clientX - r.left) / r.width * (n - 1)))), x = i / (n - 1);
    cross.setAttribute('d', `M${x * 600},0V166`); tip.hidden = false; tip.style.left = Math.max(70, Math.min(r.width - 70, x * r.width)) + 'px';
    tip.innerHTML = text(i);
  });
  async function refresh() { if (demo || busy || $('dlg').open || (state.tab === 'list' && document.activeElement.id === 'q')) return; try { data = await call(); rebuild(); render(); } catch (e) { return toast(e.message); } loadAssets(); }
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });

  const ask = new URLSearchParams(location.search).get('ask'); if (ask) history.replaceState(null, '', location.pathname); // 푸시를 눌러서 열림
  if (demo) { data = demoData(now()); sec = Assets.fromSheet(data.sheet); rebuild(); render(); } else { rebuild(); render(); if (ask) toast('불러오는 중이에요…'); await refresh(); }
  if (ask) quick(ask);
})();
