/** 화면을 글자(HTML)로 만드는 곳. 상태를 바꾸지 않음. S = { book, worth, sec, secErr, demo, state } */
window.Views = S => {
  'use strict';
  const C = Core, won = C.won, { svg, tile, tone } = Icons;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const today = () => C.kst(Date.now()), DOW = '일월화수목금토', dowOf = d => new Date(d + 'T00:00:00Z').getUTCDay();
  const dayName = d => { const t = today().date, y = C.kst(Date.now() - 864e5).date; return d === t ? '오늘' : d === y ? '어제' : `${monthName(d.slice(0, 7))} ${+d.slice(8)}일 ${DOW[dowOf(d)]}요일`; };
  const dot = d => `${d.slice(0, 4) === today().ym.slice(0, 4) ? '' : d.slice(2, 4) + '년 '}${+d.slice(5, 7)}월 ${+d.slice(8)}일`;
  const monthName = ym => `${ym.slice(0, 4) === today().ym.slice(0, 4) ? '' : ym.slice(0, 4) + '년 '}${+ym.slice(5)}월`;
  /** 막대 밑의 짧은 달 이름. 올해가 아니면 '25.7' */
  const tiny = ym => ym.slice(0, 4) === today().ym.slice(0, 4) ? `${+ym.slice(5)}월` : `${ym.slice(2, 4)}.${+ym.slice(5)}`;
  const short = n => { const a = Math.abs(n), s = n < 0 ? '−' : ''; return s + (a >= 1e8 ? (a / 1e8).toFixed(a >= 1e10 ? 0 : 1).replace(/\.0$/, '') + '억' : a >= 1e4 ? (a / 1e4).toFixed(a >= 1e5 ? 0 : 1).replace(/\.0$/, '') + '만' : a >= 1e3 ? (a / 1e3).toFixed(1).replace(/\.0$/, '') + '천' : a); };
  const big = n => `${n < 0 ? '−' : ''}<span id="total" data-v="${Math.abs(Math.round(n))}">${Math.abs(Math.round(n)).toLocaleString()}</span><em>원</em>`;
  /** 자릿수가 아주 많으면 화면 폭에 맞춰 줄임 */
  const fitN = n => { const k = Math.round(n).toLocaleString().length; return k > 11 ? ` style="font-size:min(46px,calc((min(100vw,420px) - 2 * var(--side)) / ${(k * .6 + .8).toFixed(1)}))"` : ''; };
  /** 늘면 빨강, 줄면 파랑 */
  const ud = d => d > 0 ? 'up' : d < 0 ? 'down' : '';
  const todo = () => S.book.review.length + S.book.unread.length + S.book.asks.length;
  /** 화면에 보이는 줄: 내역 + 내 계좌 사이를 옮긴 돈 */
  const rows = () => S.book.entries.concat(S.book.moves).sort((a, b) => a.at < b.at ? -1 : a.at > b.at ? 1 : 0);
  const bagOf = id => S.book.groups.find(g => g.id === id);
  const find = id => S.book.entries.find(e => e.id === id);
  /** 합계에 쓰는 내역. '고정비 빼고'를 고르면 평소 씀씀이만 */
  const pool = () => S.state.nofix ? S.book.entries.filter(e => !e.fixed) : S.book.entries;
  const firstYm = () => S.book.entries.length ? S.book.entries[0].ym : today().ym;
  /** 받침에 맞는 조사. josa('쇼핑', '으로', '로') */
  const josa = (w, a, b) => { const c = String(w).trim().slice(-1).charCodeAt(0) - 0xac00; if (c < 0 || c > 11171) return `${w}${a}(${b})`; const f = c % 28; return w + (f && !(a === '으로' && f === 8) ? a : b); };
  const section = (title, body, side) => `<section><div class="head"><h2>${title}</h2>${side || ''}</div>${body}</section>`;
  const none = t => `<p class="sub">${t}</p>`;

  // ───────── 목록 ─────────
  function item(e) {
    const ask = e.status === 'review', off = e.hidden, sub = e.undone ? ['취소됨'] : e.move && off ? [e.by === '저축·투자' ? e.by : '계좌 이동', e.note] : off ? ['지출 아님', e.by] : ask ? ['무엇이었는지 알려주세요'] : [e.group ? `${bagOf(e.group).name} 묶음` : '', e.group && e.dir === 'in' ? '' : e.settles ? `${(find(e.settles[0]) || {}).name}에 연결` : e.category || e.by, e.dir === 'in' || e.person ? C.via(e) : '', e.owes > 0 && !e.done ? `받을 돈 ${won(e.owes)}` : '', e.back ? `${won(e.back)} 취소됨` : '', e.note];
    const amt = e.cur && !e.amount ? esc(e.cur.code + ' ' + e.cur.amount) : (e.dir === 'in' ? '+' : '') + won(e.dir === 'in' ? e.amount : e.share);
    return `<button type="button" class="it ${off ? 'off' : ''}" data-entry="${e.id}">${tile(off ? '정산' : ask ? '' : e.category)}<span class="tx"><b>${esc(e.name)}</b><small class="${ask && !off ? 'warn' : ''}">${e.fixed && !off ? '<i class="tag">고정비</i>' : ''}${esc(sub.filter(Boolean).join(' · '))}</small></span><span class="am ${e.dir === 'in' && !off ? 'in' : ''}">${amt}${e.share !== e.amount && e.dir === 'out' ? `<small>전체 ${won(e.amount)}</small>` : `<small>${e.time}</small>`}</span></button>`;
  }
  /** 묶음은 한 달에 한 줄. 내 몫이 하루에만 있으면(밥값) 그날에, 여러 날이면(여행) 목록 맨 위에 둠 */
  function bags(ym) {
    const top = [], at = new Map();
    S.book.groups.forEach(g => {
      const l = pool().filter(e => e.group === g.id && e.ym === ym); if (!l.length) return;
      const f = C.flow(l), v = C.sum(f), on = [...new Set(f.map(e => e.date))], d = on[0] || l[l.length - 1].date;
      const row = `<button type="button" class="it" data-bag="${g.id}">${tile('정산')}<span class="tx"><b>${esc(g.name)}</b><small>${g.list.length}건 묶음 · ${g.done ? '정산 완료' : '정산 중'}</small></span><span class="am">${won(v)}${v !== g.net ? `<small>모두 ${won(g.net)}</small>` : ''}</span></button>`;
      if (on.length > 1) top.push(row); else at.set(d, (at.get(d) || []).concat({ row, v }));
    });
    return { top, at };
  }
  const byDay = l => { const by = new Map(); l.forEach(e => { if (!by.has(e.date)) by.set(e.date, []); by.get(e.date).push(e); }); return [...by]; };
  /** at: 그날에 놓을 묶음 줄. count: 날짜별 합계에 넣을 줄 */
  const days = (l, at = new Map(), count = () => true) => {
    const by = new Map(byDay(l)); at.forEach((_, d) => { if (!by.has(d)) by.set(d, []); });
    return [...by].sort((a, b) => a[0] < b[0] ? 1 : -1).map(([d, a]) => { const g = at.get(d) || [], s = C.sum(C.flow(a.filter(count))) + g.reduce((t, x) => t + x.v, 0); return `<div class="day" data-d="${d}"><h3>${dayName(d)}</h3><span>${s ? won(s) : ''}</span></div>${g.map(x => x.row).join('')}${a.map(item).join('')}`; }).join('');
  };

  // ───────── 잉크 위의 막대 ─────────
  /** 큰돈이 나간 하루가 나머지를 납작하게 만들지 않도록 상한을 둠. 넘은 날은 위를 끊어 표시 */
  function scale(v) {
    const s = v.filter(x => x > 0).sort((a, b) => a - b); if (!s.length) return () => [0, false];
    const max = s[s.length - 1], cap = Math.min(max, Math.max(s[Math.floor(s.length * .85)] * 1.4, max * .12));
    return x => x <= 0 ? [0, false] : [Math.max(6, Math.min(1, x / cap) * 100), x > cap * 1.001];
  }
  function dayBars(m, upto) {
    const f = scale(m.days), live = upto < m.days.length || m.ym === today().ym;
    return `<div class="bars" id="scrub" role="slider" tabindex="0" aria-label="날짜 고르기" aria-valuemin="1" aria-valuemax="${m.days.length}" aria-valuenow="${upto}">${m.days.map((v, i) => { const [h, cut] = f(v), w = dowOf(`${m.ym}-${String(i + 1).padStart(2, '0')}`); return `<span class="b ${i >= upto ? 'yet' : ''} ${cut ? 'cut' : ''} ${live && i + 1 === upto ? 'today' : ''} ${w === 0 || w === 6 ? 'we' : ''}"><i style="height:${h.toFixed(0)}%"></i></span>`; }).join('')}</div>
      <div class="ticks" id="ticks">${m.days.map((_, i) => `<span>${i % 7 === 0 ? i + 1 : ''}</span>`).join('')}</div><div class="read" id="read" hidden></div>`;
  }
  function calendar(m, upto) {
    const first = dowOf(m.ym + '-01');
    return `<div class="cal">${[...DOW].map(d => `<span class="dw">${d}</span>`).join('')}${'<span></span>'.repeat(first)}${m.days.map((v, i) => { const d = `${m.ym}-${String(i + 1).padStart(2, '0')}`; return `<button type="button" data-jump="${d}" class="${m.ym === today().ym && i + 1 === upto ? 'now' : ''}" ${i >= upto ? 'disabled' : ''} aria-label="${i + 1}일 ${won(v)}"><b>${i + 1}</b><small>${v ? short(v) : ''}</small></button>`; }).join('')}</div>`;
  }
  function monthBars() {
    const t = today(), l = []; for (let ym = C.shiftYm(t.ym, -11); ym <= t.ym; ym = C.shiftYm(ym, 1)) l.push(C.month(pool(), ym));
    const max = Math.max(...l.map(m => m.total), 1);
    return `<div class="months" role="group" aria-label="달 고르기">${l.map(m => `<button type="button" data-ym="${m.ym}" aria-pressed="${m.ym === S.state.ym}" ${m.ym < firstYm() ? 'disabled' : ''} aria-label="${monthName(m.ym)} ${won(m.total)}"><span class="v">${m.total ? short(m.total) : ''}</span><span class="t"><i style="height:${m.total > 0 ? Math.max(3, m.total / max * 100) : 0}%"></i></span><span>${tiny(m.ym)}</span></button>`).join('')}</div>`;
  }

  // ───────── 내역 ─────────
  const span = () => { const t = today(), live = S.state.ym === t.ym; return { t, live, upto: live ? t.day : C.daysIn(S.state.ym), prev: C.shiftYm(S.state.ym, -1) }; };
  function compare(p) {
    const { live, upto, prev } = p, a = C.month(pool(), S.state.ym).total, b = C.month(pool(), prev, live ? upto : 0).total, d = a - b, when = live ? '지난달 이맘때' : monthName(prev);
    return !b ? '' : Math.abs(d) < 1000 ? `${josa(when, '과', '와')} 비슷하게 썼어요` : `${when}보다 <b class="${ud(d)}">${won(Math.abs(d))} ${d > 0 ? '더' : '덜'}</b> 썼어요`;
  }
  const fixedOf = ym => C.month(S.book.entries.filter(e => e.fixed), ym).total;
  const fixNote = () => { const f = S.state.nofix ? fixedOf(S.state.ym) : 0; return f ? `고정비 ${won(f)}은 뺀 금액이에요` : ''; };
  const home = {
    hero() {
      const p = span(), m = C.month(pool(), S.state.ym), c = compare(p), f = fixNote();
      return `<div class="sum"><div class="total"${fitN(m.total)}>${big(m.total)}</div><p>${c || (m.total ? '비교할 지난달 기록이 아직 없어요' : '아직 쓴 돈이 없어요')}</p>${f ? `<p class="dim">${f}</p>` : ''}</div>
        <div class="tools"><div data-seg="fix"></div><button type="button" class="gb sq" data-act="toggleCal" aria-label="${S.state.cal ? '막대로 보기' : '달력으로 보기'}">${svg(S.state.cal ? 'bars' : 'cal')}</button></div>`;
    },
    strip() { const p = span(), m = C.month(pool(), S.state.ym); return S.state.cal ? calendar(m, p.upto) : dayBars(m, p.upto); },
    view() {
      const l = rows().filter(e => e.ym === S.state.ym && !e.group).reverse(), g = bags(S.state.ym), n = todo(), r = [...S.book.review].reverse()[0], body = days(l, g.at, e => !S.state.nofix || !e.fixed);
      const what = r ? `${esc(r.name)}${r.amount ? ' ' + won(r.amount) : ''}${n > 1 ? ` 외 ${n - 1}건` : ''}` : S.book.asks[0] ? `${esc(S.book.asks[0].party)}${n > 1 ? ` 외 ${n - 1}건` : ''}` : '읽지 못한 알림';
      const gaps = S.book.gaps.slice(-2).reverse().map(g => `<div class="note"><b>${C.APPS[g.app].name} 잔액이 ${won(Math.abs(g.diff))} 안 맞아요</b><span>${dayName(C.kst(g.from).date)}~${dayName(C.kst(g.to).date)} 사이 ${g.diff < 0 ? '출금' : '입금'} 알림이 빠졌을 수 있어요. 은행 앱에서 보고 직접 적어주세요.</span></div>`).join('');
      return `${demoNote()}${n ? `<button type="button" class="todo" data-act="review"><span class="tx"><b>${n}건만 알려주세요</b><small>${what}</small></span><span class="go">확인하기</span></button>` : ''}
        ${g.top.length ? `<div class="day"><h3>묶어서 정산</h3></div>${g.top.join('')}` : ''}${body || g.top.length ? body : `<div class="empty"><b>아직 기록이 없어요</b><span class="sub">결제 알림이 오면 여기에 저절로 적혀요.</span></div>`}${gaps ? `<div class="notes">${gaps}</div>` : ''}`;
    },
  };
  const demoNote = () => S.demo ? '<div class="demo"><span>지금 보이는 건 지어낸 예시예요</span><button type="button" class="link" data-act="settings">내 알림 연결</button></div>' : '';

  // ───────── 분석 ─────────
  /** 누적 곡선. 고른 달과 그 전달 */
  function pace(cur, prev, upto) {
    const acc = a => { let s = 0; return a.map(v => s += v); }, n = Math.max(cur.days.length, prev.days.length), a = acc(cur.days).slice(0, upto), b = prev.total ? acc(prev.days) : [];
    const N = monthName;
    return line({ n, a, b, names: [N(cur.ym), N(prev.ym)], ends: ['1일', `${n}일`], label: `${N(cur.ym)} 누적 ${won(a[a.length - 1] || 0)}`, tip: i => `<b>${i + 1}일까지</b>${[a[i] != null && `${N(cur.ym)} ${won(a[i])}`, b[i] != null && `${N(prev.ym)} ${won(b[i])}`].filter(Boolean).join('<br>') || '아직 기록이 없어요'}` });
  }
  let hover = null; // 그래프에서 손가락 위치의 값
  function line({ n, a, b, names, ends, label, tip }) {
    const all = a.concat(b), max = Math.max(...all, 1), min = Math.min(...all, 0), W = 600, H = 160, x = i => i / Math.max(1, n - 1) * W, y = v => H - 3 - (v - min) / (max - min) * (H - 14);
    const path = l => l.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(''), li = a.length - 1, z = y(0).toFixed(1);
    hover = { n, tip };
    return `<div class="chart" id="chart" role="img" aria-label="${label}"><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none"><path class="base" d="M0,${z}H${W}"/>${b.length ? `<path class="was" d="${path(b)}"/>` : ''}<path class="area" d="${path(a)}L${x(li)},${z}L0,${z}Z"/><path class="cur" d="${path(a)}"/><path class="cross" id="cross" d=""/></svg><span class="end" style="left:${(x(li) / W * 100).toFixed(2)}%;top:${(y(a[li] || 0) / H * 100).toFixed(2)}%"></span><div class="tip" id="tip" hidden></div></div>
      <div class="axis"><span>${ends[0]}</span>${names && b.length ? `<span class="lgd"><i></i>${names[0]}<i class="was"></i>${names[1]}</span>` : ''}<span>${ends[1]}</span></div>`;
  }
  const report = {
    hero() {
      const m = C.month(pool(), S.state.ym), top = m.cats.find(c => c.name !== '미분류' && c.name !== C.NET), f = fixNote();
      return `<div class="sum say"><h1>${top ? `${esc(top.name)}에<br>가장 많이 썼어요` : '아직 살펴볼<br>기록이 없어요'}</h1><p>${top ? (m.total > 0 && top.total <= m.total ? `${won(m.total)} 가운데 <b>${won(top.total)}</b>, ${Math.round(top.total / m.total * 100)}%예요` : `<b>${won(top.total)}</b>을 썼어요. 받은 돈을 빼면 모두 ${won(m.total).replace('-', '−')}이에요`) : '기록이 쌓이면 여기에 정리해 드릴게요'}</p>${f ? `<p class="dim">${f}</p>` : ''}</div><div class="tools"><div data-seg="fix"></div></div>`;
    },
    strip: monthBars,
    view() {
      const p = span(), E = pool(), cur = C.month(E, S.state.ym), was = C.month(E, p.prev), same = p.live ? C.month(E, p.prev, p.upto) : was, now = Date.now(); hover = null;
      if (!cur.list.length && !was.list.length) return demoNote() + `<div class="empty"><b>${monthName(S.state.ym)}에는 기록이 없어요</b></div>`;
      const max = cur.cats.length ? Math.max(cur.cats[0].total, 1) : 1, old = n => (same.cats.find(c => c.name === n) || {}).total || 0;
      const cats = cur.cats.map(c => { const d = c.total - old(c.name); return `<button type="button" class="cat ${tone(c.name)}" data-cat="${esc(c.name)}">${tile(c.name === '미분류' ? '' : c.name)}<span class="tx"><b>${esc(c.name)}</b><span class="track"><i style="width:${Math.max(0, c.total / max * 100).toFixed(1)}%"></i></span></span><span class="am">${won(c.total)}${!same.total ? '' : Math.abs(d) < 1000 ? '<small>비슷</small>' : `<small class="${ud(d)}">${d > 0 ? '+' : '−'}${short(Math.abs(d))}</small>`}</span></button>`; }).join('');
      const w = (a, b) => C.sum(C.flow(E).filter(e => { const d = (Date.parse(p.t.date) - Date.parse(e.date)) / 864e5; return d >= a && d < b; })), w0 = w(0, 7), w1 = w(7, 14);
      const ins = p.live ? [{ title: `최근 7일 동안 ${won(w0)}`, body: w1 ? `그 전 7일보다 ${won(Math.abs(w0 - w1))} ${w0 > w1 ? '더' : '덜'} 썼어요` : '' }, ...C.insights(E, now)] : [];
      const top = {}; cur.list.forEach(e => { const o = top[e.name] = top[e.name] || { n: 0, s: 0, c: e.category }; o.n++; o.s += e.share; });
      const tops = Object.entries(top).sort((a, b) => b[1].s - a[1].s).slice(0, 5);
      const usual = C.fixedMonthly(S.book.entries, now), fm = C.month(S.book.entries.filter(e => e.fixed), S.state.ym), paid = fm.list;
      const kept = S.book.entries.concat(S.book.moves).filter(e => e.ym === S.state.ym && e.move && e.by === '저축·투자' && e.dir === 'out').reduce((s, e) => s + e.amount, 0), rec = p.live ? C.recurring(S.book.entries, now) : [], due = rec.filter(r => r.fixed && C.kst(r.next).ym === p.t.ym && !paid.some(e => e.name === r.name)), soon = rec.filter(r => !r.fixed), weeks = +S.state.weeks;
      const row = (c, name, sub, am, am2) => `<div class="it">${tile(c)}<span class="tx"><b>${esc(name)}</b><small>${esc(sub)}</small></span><span class="am">${am}${am2 ? `<small>${am2}</small>` : ''}</span></div>`;
      const from = E.length ? Math.max(Date.parse(E[0].date), Date.parse(p.t.date) - (weeks * 7 - 1) * 864e5) : 0, dow = Array(7).fill(0), cnt = Array(7).fill(0);
      if (from) for (let d = from; d <= Date.parse(p.t.date); d += 864e5) cnt[new Date(d).getUTCDay()]++;
      C.flow(E).forEach(e => { if (Date.parse(e.date) >= from) dow[e.dow] += e.share; });
      const avg = dow.map((v, i) => cnt[i] ? v / cnt[i] : 0), dm = Math.max(...avg, 1);
      return `${demoNote()}${section(p.live ? '지난달과 비교' : `${monthName(p.prev)}과 비교`, `<p class="lead">${compare(p) || '비교할 기록이 아직 없어요'}</p>${pace(cur, was, p.upto)}`)}
        ${section('분류', cats || none('아직 지출이 없어요.'), same.total ? `<small>${p.live ? '지난달 이맘때와' : monthName(p.prev) + '과'} 비교</small>` : '')}
        ${ins.length ? section('눈에 띄는 점', ins.map(i => `<div class="note"><b>${i.kind === 'up' || i.kind === 'down' ? esc(i.title).replace(/[\d,]+원.*/, m => `<span class="${i.kind}">${m}</span>`) : esc(i.title)}</b>${i.body ? `<span>${esc(i.body)}</span>` : ''}</div>`).join('')) : ''}
        ${section('고정비', paid.length || due.length ? `<p class="lead">${monthName(S.state.ym)}에 <b>${won(fm.total)}</b> 나갔어요${usual ? `<small>최근 석 달은 한 달 평균 ${won(Math.round(usual))}</small>` : ''}${kept ? `<small>청약과 적금 ${won(kept)}은 저축이라 따로예요</small>` : ''}</p>${fold('fix', [...due.map(r => [C.kst(r.next).date, row(r.category, r.name, `${dot(C.kst(r.next).date)}쯤 나갈 예정`, won(r.amount))]), ...paid.map(e => [e.date, row(e.category, e.name, dot(e.date), won(e.share))])].sort((a, b) => (a[0] > b[0]) - (a[0] < b[0])).map(x => x[1]))}` : none('이 달에 나간 고정비가 없어요.'))}
        ${soon.length ? section('매달 비슷하게 나가는 돈', soon.map(r => row(r.category, r.name, `다음 ${dot(C.kst(r.next).date)}쯤`, won(r.amount))).join('')) : ''}
        ${section('많이 쓴 곳', tops.map(([n, o]) => `<button type="button" class="it" data-find="${esc(n)}">${tile(o.c)}<span class="tx"><b>${esc(n)}</b><small>${o.n}번</small></span><span class="am">${won(o.s)}</span></button>`).join('') || none('아직 지출이 없어요.'))}
        ${section('요일별 하루 평균', `<div data-seg="weeks"></div><div class="cols">${[1, 2, 3, 4, 5, 6, 0].map(i => `<div class="${avg[i] === dm ? 'on' : ''}"><span>${short(Math.round(avg[i]))}</span><i style="height:${Math.max(2, avg[i] / dm * 84).toFixed(0)}px"></i><span>${DOW[i]}</span></div>`).join('')}</div>`, '<small>오늘까지</small>')}`;
    },
  };
  const fold = (key, rows, n = 5) => S.state.open[key] || rows.length <= n + 1 ? rows.join('') : rows.slice(0, n).join('') + `<button type="button" class="more" data-more="${key}">${rows.length - n}개 더 보기</button>`;

  /** 분류 하나를 자세히 */
  function category(name) {
    const E = pool(), mine = E.filter(e => (e.category || '미분류') === name), t = today(), ym = S.state.ym, l = []; for (let i = 5; i >= 0; i--) l.push(C.month(mine, C.shiftYm(ym, -i)));
    const max = Math.max(...l.map(m => m.total), 1), cur = l[5], list = mine.filter(e => e.ym === ym && !e.hidden).reverse(), past = l.slice(0, 5).filter(m => m.total), avg = past.length ? past.reduce((s, m) => s + m.total, 0) / past.length : 0;
    return { title: name, body: `<div class="sheetsum"><b>${won(cur.total)}</b><span>${monthName(ym)}${ym === t.ym ? ` ${t.day}일까지` : ''}${avg ? ` · 앞선 달 평균 ${won(avg)}` : ''}</span></div>
      <div class="cols tall">${l.map((m, i) => `<div class="${i === 5 ? 'on' : ''}"><span>${m.total ? short(m.total) : ''}</span><i style="height:${Math.max(2, m.total / max * 84).toFixed(0)}px"></i><span>${tiny(m.ym)}</span></div>`).join('')}</div>${days(list) || none('이 달에는 없어요.')}` };
  }

  // ───────── 자산 ─────────
  const LINES = [['all', '전체'], ['invest', '투자'], ['reserve', '비상금']], SPANS = [['90', '3개월'], ['365', '1년'], ['0', '전체']], GROWS = [['m', '달마다'], ['y', '해마다']], WEEKS = [['4', '4주'], ['8', '8주'], ['12', '12주'], ['26', '반년'], ['52', '1년']];
  const pct = v => `${v < 0 ? '−' : '+'}${Math.abs(v * 100).toFixed(1)}%`, signed = v => `${v < 0 ? '−' : '+'}${won(Math.abs(v))}`;
  /** 늘어난 돈을 모은 돈과 투자로 번 돈으로 나눔 */
  const split = (d, gain) => S.sec ? `${signed(d - gain)} 모으고, 투자로 ${won(Math.abs(gain))} ${gain >= 0 ? '벌었어요' : '잃었어요'}`.replace(/^\+/, '').replace(/^−(.*?) 모으고/, '$1 꺼내 쓰고') : '';
  /** 그래프가 시작하는 날. 막대에서 고른 달(또는 해)이 있으면 그 직전 날 */
  const startOf = st => st.from ? (st.from.length === 4 ? `${st.from - 1}-12-31` : `${C.shiftYm(st.from, -1)}-31`) : +st.span ? C.kst(Date.now() - st.span * 864e5).date : '';
  function growth() {
    const st = S.state, from = startOf(st), whole = S.worth.series[st.line], k = st.from ? whole.filter(x => x.d <= from).length - 1 : -1, l = k > 0 ? whole.slice(k) : whole.filter(x => x.d >= from); hover = null;
    if (l.length < 2) return none(st.line === 'all' ? '은행 알림이 며칠 쌓이거나 과거 내역을 가져오면 보여드릴게요.' : '이 기간에는 기록이 없어요.');
    const all = st.line === 'all', put = st.line === 'invest', n = l.length, A = l[0], Z = l[n - 1], d = Z.v - A.v, moved = put ? Z.put - A.put : 0, rate = (x, y) => all && x.v > 0 ? ` (${pct((y.v - x.v) / x.v)})` : '';
    const note = all ? split(d, Z.gain - A.gain) : moved ? `${moved > 0 ? '새로 넣은' : '뺀'} 돈 ${won(Math.abs(moved))}을 빼면 ${won(Math.abs(d - moved))} ${d >= moved ? '벌었어요' : '잃었어요'}` : '';
    const grew = all && A.v > 0, size = grew ? `${Math.abs(d / A.v * 100).toFixed(1)}%` : won(Math.abs(d));
    return `<p class="lead">${dot(A.d)}보다 <b class="${ud(d)}">${size} ${d >= 0 ? '늘었어요' : '줄었어요'}</b>${grew ? `<small>${won(A.v)}에서 ${won(Z.v)}으로</small>` : ''}${note ? `<small>${note}</small>` : ''}</p>
      ${line({ n, a: l.map(x => x.v), b: put ? l.map(x => x.put) : [], names: ['평가액', '넣은 돈'], ends: [dot(A.d), dot(Z.d)], label: `${dot(A.d)} ${won(A.v)}에서 ${won(Z.v)}`, tip: i => `<b>${dot(l[i].d)}</b>${won(l[i].v)}${rate(A, l[i])}${put ? `<br>넣은 돈 ${won(l[i].put)}` : ''}` })}`;
  }
  /** 달마다·해마다 성장률과 그 평균. 막대를 누르면 위의 그래프가 그때부터로 바뀜 */
  function rates() {
    const all = S.worth.series.all, yr = S.state.grow === 'y', l = (yr ? Assets.yearly(all) : Assets.monthly(all)).slice(-12); if (Assets.monthly(all).length < 2) return '';
    const ago = C.kst(Date.now() - 365 * 864e5).date, one = Assets.average(all, ago), ever = Assets.average(all), long = ever && ever.days > 380, stat = (t, r, sub) => `<div><span>${t}</span><b class="${ud(r)}">${pct(r)}</b><small>${sub}</small></div>`;
    const stats = !one || !ever ? '' : yr ? stat(long ? '최근 1년' : `${dot(ever.from)}부터`, one.rate, signed(one.d)) + (long ? stat('전체 기간, 1년 평균', ever.year.rate, `한 해에 ${signed(ever.year.d)}`) : '')
      : stat(long ? '최근 1년, 한 달 평균' : '한 달 평균', one.month.rate, `한 달에 ${signed(one.month.d)}`) + (long ? stat('전체 기간, 한 달 평균', ever.month.rate, `한 달에 ${signed(ever.month.d)}`) : '');
    const max = Math.max(...l.map(m => Math.abs(m.rate)), .001), neg = m => m.rate <= -.005, up = Math.max(...l.map(m => m.rate), 0) / max, down = Math.max(...l.map(m => neg(m) ? -m.rate : 0)) / max, H = 84, name = k => yr ? `${k}년` : monthName(k);
    return `<h3 class="sub2">성장률</h3><div data-seg="grow"></div>${stats ? `<div class="stats">${stats}</div>` : ''}<div class="rates ${yr ? 'yr' : ''}">${l.map(m => { const h = Math.max(2, Math.abs(m.rate) / max * H), n = Math.abs(m.rate * 100).toFixed(yr ? 1 : 0); return `<button type="button" class="${neg(m) ? 'neg' : ''}" data-from="${m.ym}" aria-pressed="${S.state.from === m.ym}" aria-label="${name(m.ym)} ${pct(m.rate)}, ${signed(m.d)}. 이때부터 보기"><span class="v" style="height:${(up * H + 20).toFixed(0)}px">${neg(m) ? '' : `<em>${n}</em><i style="height:${h.toFixed(0)}px"></i>`}</span><span class="w" style="height:${(down ? down * H + 20 : 0).toFixed(0)}px">${neg(m) ? `<i style="height:${h.toFixed(0)}px"></i><em>−${n}</em>` : ''}</span><small>${yr ? m.ym : tiny(m.ym)}</small></button>`; }).join('')}</div><p class="sub">단위 %. 막대를 누르면 위 그래프가 그때부터로 바뀌어요.</p>`;
  }
  const plus = () => S.worth.groups.filter(g => g.total > 0), share = (v, all) => (v / all < .01 ? '1% 미만' : Math.round(v / all * 100) + '%');
  const assets = {
    hero() {
      if (S.late) return skAssets.hero(); const w = S.worth, gain = w.invest - w.put;
      return `<div class="sum"><div class="total"${fitN(w.total)}>${big(w.total)}</div><p>${w.put > 0 && S.sec ? `투자에 넣은 돈보다 <b class="${ud(gain)}">${won(Math.abs(gain))} ${gain >= 0 ? '많아요' : '적어요'}</b> (${gain >= 0 ? '+' : '−'}${Math.abs(gain / w.put * 100).toFixed(1)}%)` : S.secErr && !S.sec ? '증권 계좌를 못 받아서 뺀 금액이에요' : w.accounts.length ? '내가 가진 돈을 모두 더했어요' : '아직 보여드릴 자산이 없어요'}</p></div>`;
    },
    strip() {
      if (S.late) return skAssets.strip(); const g = plus(), all = g.reduce((s, x) => s + x.total, 0); if (!all) return '';
      return `<div class="mix">${g.map((x, i) => `<button type="button" class="m${i}" data-group="${x.key}" style="flex-grow:${(x.total / all * 1000).toFixed(0)}" aria-label="${x.name} ${won(x.total)}"></button>`).join('')}</div><div class="mixl">${g.map((x, i) => `<button type="button" data-group="${x.key}"><i class="m${i}"></i>${x.name} <b>${share(x.total, all)}</b></button>`).join('')}</div>`;
    },
    view() {
      const w = S.worth, warn = S.secErr ? `<div class="note"><b>증권 계좌를 불러오지 못했어요</b><span>가계부는 그대로 쓸 수 있어요. ${esc(S.secErr)}</span></div>` : '', add = '<button type="button" class="more" data-own="">자산 직접 추가</button>';
      if (!w.accounts.length && !S.late) return `${demoNote()}${warn}<div class="empty"><b>아직 자산이 없어요</b><span class="sub">잔액이 찍힌 은행 알림이 오거나 증권 시트를 연결하면 채워져요.</span></div>${add}`;
      const row = a => { const sub = a.own ? `${a.auto ? (a.n ? '자동이체 반영' : '자동이체 대기') : '직접 입력'}${a.at ? ' · ' + dot(a.at) : ''}` : a.group === 'bank' ? `${a.sub ? a.sub + ' · ' : ''}${dot(a.at)} 알림` : a.group === 'reserve' ? `마지막 거래 ${dot(a.at)}` : `그중 현금 ${won(a.cash)}`, T = a.own ? 'button' : 'div';
        return `<${T} ${a.own ? `type="button" data-own="${esc(a.id)}"` : ''} class="it">${tile(a.group)}<span class="tx"><b>${esc(a.name)}</b><small>${esc(sub)}</small></span><span class="am">${won(a.value)}</span></${T}>`; };
      const hs = w.holdings.reduce((s, h) => s + h.value, 0) || 1, hm = w.holdings.length ? Math.max(1, w.holdings[0].value) : 1;
      return `${demoNote()}${warn}${S.late ? skAssets.grow() : section('성장', `<div data-seg="line"></div>${growth()}<div data-seg="span"></div>${S.state.line === 'all' ? rates() : ''}`)}
        ${w.groups.map(g => `<div class="day" id="g-${g.key}"><h3>${g.name}</h3><span>${won(g.total)}</span></div>${g.list.map(row).join('')}`).join('')}
        ${w.holdings.length ? section('투자 분포', fold('hold', w.holdings.map(h => `<div class="cat plain"><span class="tx"><b>${esc(h.name)}</b><span class="track"><i style="width:${Math.max(0, h.value / hm * 100).toFixed(1)}%"></i></span></span><span class="am">${won(h.value)}<small>${share(h.value, hs)}</small></span></div>`), 6), w.asof ? `<small>${dot(w.asof)} 종가</small>` : '') : ''}`;
    },
  };

  // ───────── 검색 ─────────
  const search = {
    hero: () => '',
    strip: () => `<div class="chips">${['', ...C.CATEGORIES.map(c => c.name), '미분류', '수입', C.NET].map(c => `<button type="button" data-fcat="${c}" aria-pressed="${S.state.cat === c}">${c || '전체'}</button>`).join('')}</div>`,
    view() {
      const { q, cat } = S.state, k = C.keyOf(q); if (!k && !cat) return '<div class="empty"><b>무엇을 찾을까요?</b><span class="sub">가게, 사람, 메모로 전체 기간을 찾아요.</span></div>';
      const l = rows().filter(e => (!cat || (!e.move && (e.category || '미분류') === cat)) && (!k || C.keyOf(e.name + e.party + e.note + e.category + (e.group ? bagOf(e.group).name : '')).includes(k))).reverse(), max = 200;
      return l.length ? `<div class="found"><b>${l.length.toLocaleString()}건</b><span>쓴 돈 ${won(C.sum(C.flow(l)))}</span></div>${days(l.slice(0, max))}${l.length > max ? `<p class="sub mid">최근 ${max}건만 보여드려요. 더 자세히 적으면 좁혀져요.</p>` : ''}` : '<div class="empty"><b>찾는 기록이 없어요</b><span class="sub">다른 이름으로 적혀 있을 수 있어요.</span></div>';
    },
  };

  /** 달 고르기 메뉴 */
  function months() {
    const l = []; for (let ym = today().ym; ym >= firstYm() && l.length < 24; ym = C.shiftYm(ym, -1)) l.push(ym);
    return l.map(ym => `<button type="button" role="menuitemradio" aria-checked="${ym === S.state.ym}" data-ym="${ym}"><span>${monthName(ym)}</span><small>${won(C.month(pool(), ym).total)}</small></button>`).join('');
  }

  // ───────── 첫 모습 ─────────
  // 아직 모르는 값은 0으로 쓰지 않고 실루엣으로 둠. 실제 부품의 틀에 막대만 넣어 값이 와도 자리가 그대로임. 내역 화면의 실루엣은 index.html에 있음
  const sk = (w, h) => `<span class="sk" style="width:${w}${h ? `;height:${h}px` : ''}"></span>`, SEG = '<div class="tools"><div data-seg="fix"></div></div>', wave = (h, n = 12) => Array.from({ length: n }, (_, i) => h * (.45 + .4 * Math.abs(Math.sin(i * 1.7 + 1))));
  const skLine = `<div class="chart"><svg viewBox="0 0 600 160" preserveAspectRatio="none"><path class="ghost" d="M0,150C90,140 130,112 210,104S330,82 400,58S530,34 600,22"/></svg></div><div class="axis"><span>${sk('32px')}</span><span>${sk('40px')}</span></div>`;
  const skRow = c => `<div class="${c}"><span class="tile sk"></span><span class="tx"><b>${sk('38%')}</b>${c === 'cat' ? '<span class="track"></span>' : `<small>${sk('24%')}</small>`}</span><span class="am">${sk('74px')}<small class="${c === 'cat' ? 'up' : ''}">${sk('34px')}</small></span></div>`;
  const skAssets = { hero: () => `<div class="sum"><div class="total">${sk('220px', 38)}</div><p>${sk('66%')}</p></div>`, strip: () => '<div class="mix"><span class="sk"></span></div><div class="mixl"><button type="button" disabled>' + sk('72%') + '</button><button type="button" disabled>' + sk('44%') + '</button></div>', grow: () => section('성장', `<div data-seg="line"></div><p class="lead">${sk('56%')}<small>${sk('70%')}</small><small>${sk('78%')}</small></p>${skLine}<div data-seg="span"></div>`) };
  const waits = {
    home: { hero: () => S.sk.hero, strip: () => S.sk.strip, view: () => S.sk.view },
    report: { hero: () => `<div class="sum say"><h1>${sk('45%', 28)}<br>${sk('66%', 28)}</h1><p>${sk('72%')}</p></div>${SEG}`,
      strip: () => `<div class="months">${wave(100).map(h => `<button type="button" disabled><span class="v"></span><span class="t"><i style="height:${h.toFixed(0)}%"></i></span><span>${sk('18px')}</span></button>`).join('')}</div>`,
      view: () => section('지난달과 비교', `<p class="lead">${sk('70%')}</p>${skLine}`) + section('분류', skRow('cat').repeat(5)) },
    assets: { hero: skAssets.hero, strip: skAssets.strip, view: () => skAssets.grow() + `<div class="day"><h3>${sk('40px')}</h3><span>${sk('70px')}</span></div>${skRow('it').repeat(3)}` },
    find: { hero: () => '', strip: () => search.strip(), view: () => '<div class="empty"><b>기록을 불러오고 있어요</b></div>' },
  };
  const lost = { hero: () => `<div class="sum say"><h1>기록을<br>받지 못했어요</h1><p>${esc(S.failed)}</p></div><div class="tools"><button type="button" class="gb" data-act="retry">다시 받기</button></div>`, strip: () => '', view: () => '' };
  /** 지금 그릴 화면. 받는 중이면 실루엣, 못 받았으면 다시 받기 */
  const page = tab => S.waiting ? waits[tab] : S.failed ? lost : { home, report, assets, find: search }[tab];

  return { josa, page, pages: { home, report, assets, find: search }, category, months, item, days, todo, find, bagOf, hover: () => hover, esc, today, dayName, dot, monthName, short, firstYm, LINES, SPANS, WEEKS, GROWS };
};
