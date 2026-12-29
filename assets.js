/**
 * 자산 계산 (화면·구글과 무관한 순수 함수). core.js 다음에 불러온다.
 *
 *   증권 시트의 줄 ──fromSheet──▶ 공통 형식 ──build──▶ 계좌별 잔고, 분포, 날짜별 변화
 *   은행 알림의 잔액 ──banks───▶        │
 *
 * 증권 시트의 열 순서와 메모 문구를 아는 곳은 fromSheet 하나뿐이다. 나중에 증권 문자를 직접 받거나
 * 다른 곳에서 가져오게 되면 fromSheet만 바꾸면 된다.
 */
(function (root) {
  'use strict';
  const C = root.Core, FX = 'USDKRW', MIN = 6e4;
  const RESERVE = 'CMA'; // 투자가 아니라 비상금으로 보는 계좌
  // 주식 분할: date부터 새 단위로 거래. prev는 분할 직전 종가(시세가 이미 소급 조정됐는지 구별하는 데 씀)
  const SPLITS = [{ code: 'SOXX', date: '2026-11-05', ratio: 3, prev: 450.42 }];
  const KIND = { 매수: 'buy', 매도: 'sell', 입금: 'in', 출금: 'out', 이자: 'income', 배당: 'income', 분배금: 'income', 세금: 'tax', 환전: 'toUsd', 재환전: 'toKrw' };
  const num = v => +String(v == null ? '' : v).replace(/[,$\s]/g, '') || 0;

  /** 시트의 줄 → 공통 형식 {moves, ticks, px} */
  function fromSheet(raw) {
    const moves = raw.trades.map(r => {
      const memo = String(r[12] || ''), hm = (memo.match(/^문자자동 (\d{1,2}:\d{2})/) || [])[1], bal = memo.match(/잔액=(\d+)/), usd = memo.match(/잔액USD=([\d.]+)/);
      const kind = KIND[String(r[2] || '').trim()], qty = num(r[5]), price = num(r[6]);
      return { date: String(r[0]).slice(0, 10), time: hm ? hm.padStart(5, '0') : '', acct: String(r[1] || '').trim(), kind, code: String(r[3] || '').trim(), name: String(r[4] || ''), qty, price,
        ccy: String(r[7] || 'KRW').trim().toUpperCase() || 'KRW', fx: num(r[8]) || 1, amount: num(r[9]) || qty * price, fee: num(r[10]), tax: num(r[11]),
        balance: bal && (kind === 'in' || kind === 'out') ? +bal[1] : null, usdBalance: usd && (kind === 'toUsd' || kind === 'toKrw') ? +usd[1] : null,
        settle: memo.includes('선환전차액'), // 환전 정산금: 내가 넣거나 뺀 돈이 아님
        bulk: memo.startsWith('엑셀') }; // 증권사 엑셀로 나중에 채운 줄: 같은 날 문자 잔액이 있으면 이미 포함된 돈
    }).filter(m => m.kind && m.acct && /^\d{4}-\d{2}-\d{2}$/.test(m.date)).map((m, i) => ({ ...m, i })).sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : a.i - b.i);
    const ticks = {}, px = {};
    (raw.tickers || []).forEach(r => { ticks[String(r[0]).trim()] = { name: String(r[3] || r[1] || r[0]).trim(), ccy: String(r[2] || 'KRW').trim().toUpperCase() }; });
    moves.forEach(m => { if (m.code && !ticks[m.code]) ticks[m.code] = { name: m.name || m.code, ccy: m.ccy }; });
    (raw.prices || []).forEach(r => { if (+r[2] > 0) (px[r[1]] = px[r[1]] || {})[r[0]] = +r[2]; });
    SPLITS.forEach(s => { // 분할 전 시세가 소급 조정돼 있으면 당시 거래 단위로 되돌림
      const p = px[s.code], d = p && Object.keys(p).filter(k => k < s.date).sort().pop();
      if (d && Math.abs(p[d] - s.prev) > Math.abs(p[d] - s.prev / s.ratio)) Object.keys(p).forEach(k => { if (k < s.date) p[k] *= s.ratio; });
    });
    return { moves, ticks, px };
  }

  /** 증권 계좌에 들어오고 나간 원화 (시각을 아는 것만). inner = 내 증권 계좌끼리 옮긴 돈 */
  function flows(sec) {
    const l = sec.moves.filter(m => (m.kind === 'in' || m.kind === 'out') && !m.settle && m.ccy === 'KRW' && m.amount > 0);
    return l.filter(m => m.time).map(m => ({ id: C.idOf(['sec', m.acct, m.date, m.time, m.kind, m.amount, m.balance].join('|')), at: new Date(`${m.date}T${m.time}:00+09:00`).toISOString(), acct: m.acct, dir: m.kind, amount: m.amount,
      inner: l.some(x => x.acct !== m.acct && x.kind !== m.kind && x.amount === m.amount && x.date === m.date) }));
  }

  /** 비상금 계좌에서 바로 쓴 돈 → 가계부에 저장할 줄. 내 은행이나 다른 증권 계좌로 간 돈은 뺌.
   *  기다리지 않고 바로 저장함. 내 계좌에 들어온 알림이 더 늦게 오면 core.js의 build가 그때 지출에서 뺌 */
  function spent(list, raws, old) {
    const into = raws.map(C.parse).filter(e => e.dir === 'in' && e.amount).concat(old.filter(r => r.a > 0).map(r => ({ at: r.at, amount: r.a })));
    return list.filter(f => f.acct === RESERVE && f.dir === 'out' && !f.inner && !into.some(e => e.amount === f.amount && Math.abs(new Date(e.at) - new Date(f.at)) <= 10 * MIN))
      .map(f => ({ id: f.id, at: f.at, t: '이체', c: '이체', s: '증권', n: RESERVE + ' 출금', a: -f.amount, p: RESERVE }));
  }

  /** 은행 알림에 찍힌 잔액 → 계좌별 마지막 잔액과 그때그때의 잔액(log) */
  function banks(raws) {
    const by = {};
    raws.map(C.parse).filter(e => e.type === 'bank' && e.balance != null).sort((a, b) => a.at < b.at ? -1 : 1).forEach(e => {
      const b = by[e.app + '|' + e.acct] = by[e.app + '|' + e.acct] || { id: e.app + '|' + e.acct, name: C.APPS[e.app].name, acct: e.acct, log: [] };
      b.value = e.balance; b.at = e.at; b.log.push({ t: +new Date(e.at), v: e.balance });
    });
    return Object.values(by);
  }

  /** 증권 거래를 첫날부터 다시 따라가며 날짜별 잔고를 계산 */
  function replay(sec, today) {
    const { moves, ticks, px } = sec, A = {}, last = {}, days = []; if (!moves.length) return { accts: A, days, last, fx: 0 };
    const start = moves[0].date, fxDays = px[FX] || {}, before = Object.keys(fxDays).filter(d => d <= start).sort().pop();
    let fx = before ? fxDays[before] : 0, i = 0;
    const acc = k => A[k] = A[k] || { krw: 0, usd: 0, put: 0, hold: {}, at: '' };
    const snap = new Set(moves.flatMap(m => [m.balance != null && m.acct + m.date + 'KRW', m.usdBalance != null && m.acct + m.date + 'USD']).filter(Boolean));
    const cash = (m, ccy, v) => { if (m.bulk && snap.has(m.acct + m.date + ccy)) return; acc(m.acct)[ccy === 'USD' ? 'usd' : 'krw'] += v; };
    const apply = m => {
      const a = acc(m.acct); a.at = m.date;
      if (m.kind === 'buy' || m.kind === 'sell') {
        const s = m.kind === 'buy' ? 1 : -1; a.hold[m.code] = (a.hold[m.code] || 0) + s * m.qty; if (a.hold[m.code] < 1e-7) delete a.hold[m.code];
        if (last[m.code] == null && m.price) last[m.code] = m.price; // 시세가 없으면 산 가격으로
        cash(m, m.ccy, s > 0 ? -(m.amount + m.fee) : m.amount - m.fee - m.tax);
      } else if (m.kind === 'in' || m.kind === 'income') cash(m, m.ccy, m.amount);
      else if (m.kind === 'out' || m.kind === 'tax') cash(m, m.ccy, -m.amount);
      else { const s = m.kind === 'toUsd' ? 1 : -1; cash(m, 'KRW', -s * m.amount); cash(m, 'USD', s * m.amount / m.fx); }
      if (!m.settle && (m.kind === 'in' || m.kind === 'out')) a.put += (m.kind === 'in' ? 1 : -1) * m.amount;
      if (m.balance != null) { // 증권사가 알려준 실제 잔액이 우선
        const gap = m.balance - a.krw; a.krw = m.balance;
        if (gap < 0 && a.usd < 0 && fx) a.usd = Math.min(0, a.usd - gap / fx); // 원화로 산 미국 주식은 환전 문자 없이 원화가 빠짐: 모자란 달러를 그만큼 채움
      }
      if (m.usdBalance != null) a.usd = m.usdBalance;
    };
    const until = d => { while (i < moves.length && moves[i].date <= d) apply(moves[i++]); };
    const splits = SPLITS.map(s => ({ ...s })), dates = [...new Set([...Object.values(px).flatMap(Object.keys), ...moves.map(m => m.date)])].filter(d => d >= start && d <= today).sort();
    const stock = a => Object.entries(a.hold).reduce((s, [c, q]) => s + q * (last[c] || 0) * ((ticks[c] || {}).ccy === 'USD' ? fx : 1), 0);
    dates.forEach(d => {
      splits.filter(s => !s.done && d >= s.date).forEach(s => {
        while (i < moves.length && moves[i].date < s.date) apply(moves[i++]);
        Object.values(A).forEach(a => { if (a.hold[s.code]) a.hold[s.code] *= s.ratio; }); if (last[s.code]) last[s.code] /= s.ratio; s.done = true;
      });
      if (fxDays[d]) fx = fxDays[d];
      until(d);
      for (const c in px) if (c !== FX && px[c][d]) last[c] = px[c][d];
      const row = { d, v: {}, put: {} };
      for (const k in A) { row.v[k] = stock(A[k]) + A[k].krw + A[k].usd * fx; row.put[k] = A[k].put; }
      days.push(row);
    });
    return { accts: A, days, last, fx, stock, asof: Object.values(px).flatMap(Object.keys).filter(d => d <= today).sort().pop() };
  }

  /** 직접 적은 자산에 들어간 자동이체. feed: 이체에 찍히는 글자들. 알림과 파일에 같은 이체가 있으면 한 번만 */
  function feeds(o, raws, old) {
    const hits = [], take = (at, a) => { const t = +new Date(at); if (!hits.some(h => h.a === a && Math.abs(h.t - t) <= 5 * MIN)) hits.push({ t, a, at }); };
    if (!o.feed || !o.feed.length || !o.since) return hits;
    old.filter(r => r.a < 0 && C.mentions(r, o.feed)).forEach(r => take(r.at, -r.a));
    raws.filter(r => C.mentions(r, o.feed)).map(C.parse).filter(e => e.type === 'bank' && e.dir === 'out' && e.amount && ['move', 'pay'].includes(e.kind)).forEach(e => take(e.at, e.amount));
    return hits.sort((a, b) => a.t - b.t);
  }
  /** 그때의 잔액 = 적은 잔액 + 적은 뒤의 이체. 적기 전이면 그 사이의 이체를 뺌 */
  const ownAt = (o, hits, t) => { const t0 = +new Date(o.since); return hits.reduce((s, h) => s + (h.t > t0 && h.t <= t ? h.a : h.t <= t0 && h.t > t ? -h.a : 0), +o.amount); };

  /** 깬 적금: 지금 자산에 없는 계좌로 넣던 돈과, 넣은 돈 이상으로 한꺼번에 돌아온 입금을 짝지음 */
  function closed(old, own, sec) {
    const words = own.flatMap(o => o.feed || []), by = {}, L = old.map(r => ({ ...r, t: +new Date(r.at) })).sort((a, b) => a.t - b.t), used = new Set();
    L.filter(r => r.a < 0 && /^\d{10,}$/.test(r.n) && !C.mentions(r, words)).forEach(r => (by[r.n] = by[r.n] || []).push(r));
    return Object.values(by).map(pays => {
      const sum = pays.reduce((s, r) => s - r.a, 0), end = pays[pays.length - 1].t;
      const back = L.find(r => r.a >= sum && r.t > end && r.t - end < 190 * 864e5 && r.c === '내계좌이체' && !used.has(r.id)
        && !L.some(q => q.a === -r.a && Math.abs(q.t - r.t) <= 3 * MIN) && !sec.some(f => f.dir === 'out' && f.amount === r.a && Math.abs(new Date(f.at) - r.t) <= 10 * MIN));
      return back && (used.add(back.id), { t: back.t, v: back.a, pays });
    }).filter(Boolean);
  }
  const closedAt = (x, t) => t >= x.t ? 0 : x.v - x.pays.reduce((s, r) => s - (r.t > t ? r.a : 0), 0);

  /**
   * 하루하루의 전체 자산. v = 총액, gain = 그날까지 투자로 번 돈
   * 은행은 알림에 찍힌 잔액을 쓰고, 모든 은행을 알기 전은 가져온 내역으로 거꾸로 되짚는다. 카드가 어느 통장에서 빠지는지는
   * 내역에 없으므로 은행·카드·페이를 한 덩어리로 센다(통장 사이를 오간 돈은 서로 지워짐).
   */
  function daily(r, B, raws, own, old, sec, today, logs) {
    // 카카오페이가 결제하면서 저절로 충전한 돈: 은행 출금과 페이 결제가 둘 다 적혀 있으므로 출금 쪽을 뺌 (지갑에 충전 줄이 따로 있으면 서로 지워지니 둠)
    const pay = x => C.KAKAO.test(x.p || ''), twice = new Set(old.filter(x => x.a < 0 && !pay(x) && C.KAKAO.test(x.n) && !old.some(y => pay(y) && y.a === -x.a && Math.abs(new Date(y.at) - new Date(x.at)) <= 3 * MIN)));
    const last = (log, t) => (log.filter(x => x.t <= t).pop() || log[0]).v, known = Math.max(0, ...B.map(b => b.log[0].t)), base = B.reduce((s, b) => s + last(b.log, known), 0);
    const rows = old.filter(x => x.b == null && !twice.has(x) && x.p !== RESERVE && !/적금|청약/.test(x.p || '')).map(x => ({ t: +new Date(x.at), a: x.a })), n = rows.length;
    // 파일을 받은 뒤 잔액을 처음 알기까지의 빈틈은 은행 알림의 금액으로 채움. 파일에도 있는 거래는 한 번만
    raws.map(C.parse).filter(e => e.type === 'bank' && e.amount && ['pay', 'move', 'cancel'].includes(e.kind)).forEach(e => { const t = +new Date(e.at), a = e.dir === 'in' ? e.amount : -e.amount; if (!rows.slice(0, n).some(x => x.a === a && Math.abs(x.t - t) <= 5 * MIN)) rows.push({ t, a }); });
    const back = t => t >= known ? B.reduce((s, b) => s + last(b.log, t), 0) : base - rows.reduce((s, x) => s + (x.t > t && x.t <= known + MIN ? x.a : 0), 0);
    // 은행에서 받은 내역이 있는 때는 실제 잔액. 그 끝과 지금 사이에 남는 차이는 기간에 고르게 나눔 (그 사이 내역도 받으면 사라짐)
    const L = Object.values(logs), real = t => L.reduce((s, l) => s + (t < l[0].t ? l[0].v - l[0].a : last(l, t)), 0), A = Math.min(...L.map(l => l[l.length - 1].t)), gap = L.length && known > A ? back(A) - real(A) : 0;
    const cash = t => !L.length || t >= known ? back(t) : t <= A ? real(t) : back(t) - gap * (known - t) / (known - A);
    const from = !B.length ? (r.days[0] || {}).d : C.kst(Math.min(known, ...rows.map(x => x.t), ...L.map(l => l[0].t))).date; if (!from) return [];
    const gone = closed(old, own, sec ? flows(sec) : []), mine = own.map(o => { const h = feeds(o, raws, old); return t => { const v = ownAt(o, h, t); return o.group === 'debt' ? -Math.abs(v) : Math.max(0, v); }; });
    const add = (o, skip) => Object.keys(o).reduce((s, k) => s + (k === skip ? 0 : o[k]), 0), out = []; let j = 0;
    for (let T = Date.parse(from); T <= Date.parse(today); T += 864e5) {
      const d = new Date(T).toISOString().slice(0, 10), t = T + 15 * 36e5 - 1; // 그날(한국)이 끝나는 순간
      while (j < r.days.length && r.days[j].d <= d) j++;
      const x = j ? r.days[j - 1] : { v: {}, put: {} };
      out.push({ d, gain: add(x.v, RESERVE) - add(x.put, RESERVE), v: cash(t) + add(x.v) + gone.reduce((s, g) => s + closedAt(g, t), 0) + mine.reduce((s, f) => s + f(t), 0) });
    }
    return out;
  }

  const GROUPS = { invest: ['투자', '📈'], reserve: ['비상금', '🛟'], bank: ['은행', '🏦'], save: ['저축·청약', '🌱'], debt: ['갚을 돈', '💳'] };

  /** 전부 합치기. sec은 fromSheet 결과(없으면 null), own은 직접 적은 자산 */
  function build(sec, raws, own, today, old) {
    const { rows, logs } = C.tidyOld(old), r = replay(sec || { moves: [], ticks: {}, px: {} }, today), B = banks(raws), accounts = [], hold = {};
    Object.entries(r.accts).forEach(([k, a]) => {
      const st = r.stock(a), money = a.krw + a.usd * r.fx;
      accounts.push({ id: k, name: k, group: k === RESERVE ? 'reserve' : 'invest', value: st + money, stock: st, cash: money, put: a.put, at: a.at });
      if (k === RESERVE) return;
      Object.entries(a.hold).forEach(([c, q]) => { hold[c] = (hold[c] || 0) + q * (r.last[c] || 0) * ((sec.ticks[c] || {}).ccy === 'USD' ? r.fx : 1); });
    });
    B.forEach(b => accounts.push({ id: b.id, name: b.name, group: 'bank', value: b.value, sub: b.acct, at: C.kst(b.at).date }));
    (own || []).forEach(o => { const h = feeds(o, raws, rows), after = h.filter(x => x.t > +new Date(o.since)), g = { value: ownAt(o, h, Infinity), n: after.length, last: after.length && after[after.length - 1].at }; accounts.push({ id: o.id, name: o.name, group: GROUPS[o.group] ? o.group : 'save', value: o.group === 'debt' ? -Math.abs(g.value) : g.value, at: g.last ? C.kst(g.last).date : o.at, own: true, auto: !!(o.feed && o.feed.length), n: g.n }); });
    const total = accounts.reduce((s, a) => s + a.value, 0);
    const groups = Object.entries(GROUPS).map(([key, [name, icon]]) => { const l = accounts.filter(a => a.group === key).sort((a, b) => b.value - a.value); return { key, name, icon, list: l, total: l.reduce((s, a) => s + a.value, 0) }; }).filter(g => g.list.length);
    const inv = accounts.filter(a => a.group === 'invest' && !a.own), idle = inv.reduce((s, a) => s + a.cash, 0);
    const holdings = Object.entries(hold).map(([code, value]) => ({ code, name: (sec.ticks[code] || {}).name || code, value })).concat(idle >= 1 ? [{ code: '', name: '투자 대기 현금', value: idle }] : []).sort((a, b) => b.value - a.value);
    // 날짜별: 투자·비상금은 첫 거래부터, 전체는 가져온 내역의 첫날부터
    const add = (o, f) => Object.entries(o).filter(([k]) => f(k)).reduce((s, [, v]) => s + v, 0), isInv = k => k !== RESERVE;
    const series = { invest: r.days.filter(x => Object.keys(x.v).some(isInv)).map(x => ({ d: x.d, v: add(x.v, isInv), put: add(x.put, isInv) })), reserve: r.days.filter(x => RESERVE in x.v).map(x => ({ d: x.d, v: x.v[RESERVE] })), all: daily(r, B, raws, own || [], rows, sec, today, logs) };
    return { total, accounts, groups, holdings, series, asof: r.asof || '', put: inv.reduce((s, a) => s + a.put, 0), invest: inv.reduce((s, a) => s + a.value, 0) };
  }

  /** 달마다 얼마나 자랐는지. 첫 달은 비교할 앞 달이 없으므로 기록의 첫날과 비교 */
  function monthly(all) {
    const end = {}; all.forEach(x => { end[x.d.slice(0, 7)] = x; }); let was = all[0];
    return Object.entries(end).map(([ym, x]) => { const o = { ym, v: x.v, d: x.v - was.v, gain: x.gain - was.gain, rate: was.v > 0 ? (x.v - was.v) / was.v : 0 }; was = x; return o; });
  }

  /** 해마다 얼마나 자랐는지 */
  function yearly(all) {
    const end = {}; all.forEach(x => { end[x.d.slice(0, 4)] = x; }); let was = all[0];
    return Object.entries(end).map(([ym, x]) => { const o = { ym, v: x.v, d: x.v - was.v, rate: was.v > 0 ? (x.v - was.v) / was.v : 0 }; was = x; return o; });
  }
  /** 두 날 사이의 평균 성장. 달마다 같은 비율로 자랐다고 볼 때의 비율(복리)과, 한 달·한 해에 늘어난 돈 */
  function average(all, from) {
    const A = from ? all.filter(x => x.d <= from).pop() || all[0] : all[0], Z = all[all.length - 1], days = A ? (Date.parse(Z.d) - Date.parse(A.d)) / 864e5 : 0; if (days < 60 || A.v <= 0 || Z.v <= 0) return null;
    const per = n => ({ rate: Math.pow(Z.v / A.v, n / days) - 1, d: (Z.v - A.v) * n / days });
    return { from: A.d, days, rate: Z.v / A.v - 1, d: Z.v - A.v, month: per(365 / 12), year: per(365) };
  }

  root.Assets = { fromSheet, flows, spent, banks, build, monthly, yearly, average, GROUPS, RESERVE };
})(typeof globalThis !== 'undefined' ? globalThis : this);
