/** 서버를 연결하기 전 화면을 보기 위한 가상의 알림. 이름·금액·문구 모두 지어낸 것 */
window.demoData = function (now) {
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const pick = a => a[Math.floor(rnd() * a.length)], r = (a, b, u) => Math.round((a + rnd() * (b - a)) / u) * u;
  const raws = [], decisions = {}; let n = 0;
  const at = (back, h, m, s) => { const k = Core.kst(now - back * 864e5); return new Date(`${k.date}T${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s || 0).padStart(2, '0')}+09:00`).toISOString(); };
  const add = (app, t, title, body) => { if (Date.parse(t) > now) return null; const id = (++n).toString(16).padStart(32, '0'); raws.push({ id, app, at: t, title, subtitle: '', body }); return id; };
  const card = (t, shop, a, app) => add(app || 'hana', t, '하나은행', `체크카드 결제 ${a.toLocaleString()}원 | ${shop}`);
  for (let back = 125; back >= 0; back--) {
    const k = Core.kst(now - back * 864e5), day = k.day, wk = k.dow === 0 || k.dow === 6;
    if (rnd() < 0.8) card(at(back, 12, r(0, 50, 1)), pick(['학식당', '김밥천국 중앙점', '한마음국밥', '마라공방', '행복한식당']), r(5500, 11000, 100));
    if (rnd() < (wk ? 0.35 : 0.6)) card(at(back, 13, r(0, 55, 1)), pick(['메가커피 중앙점', '메가커피 중앙점', '스타벅스 시청점', '컴포즈커피']), r(2000, 5500, 100));
    if (rnd() < 0.35) card(at(back, 21, r(0, 55, 1)), pick(['CU 기숙사점', 'GS25 중앙점']), r(1800, 9000, 100), 'kbcard');
    if (rnd() < (wk ? 0.45 : 0.1)) card(at(back, 18, r(0, 55, 1)), pick(['수원갈비', '황금치킨', '스시하루']), r(16000, 34000, 1000));
    if (rnd() < 0.12) card(at(back, 15, r(0, 55, 1)), pick(['유니클로', '무신사', '올리브영 광주점']), r(12000, 46000, 100), 'kbcard');
    if (k.dow === 5 && rnd() < 0.7) card(at(back, 17, 20), '코레일', pick([12600, 25200, 47100]));
    if (k.dow === 0) card(at(back, 20, 10), '토스페이먼츠', 1500);
    if (day === 5) card(at(back, 9, 0), '넷플릭스', 13500, 'kbcard');
    if (day === 12) card(at(back, 9, 0), '유튜브 프리미엄', 14900, 'kbcard');
    if (day === 18) card(at(back, 9, 0), 'SK텔레콤', 42000);
    if (day === 15) add('hana', at(back, 10, 0), '입금 1,200,000원', '장학금');
  }
  // 최근 며칠: 확인함에 들어갈 상황들
  card(at(3, 19, 12), '수원갈비', 96000);
  card(at(1, 21, 40), '쿠팡(쿠페이)', 18900, 'kbcard'); // 여러 가지를 파는 곳은 매번 물음
  add('kakaopay', at(2, 11, 3), '카카오페이', '김민수님이 72,000원을 보냈어요'); add('hana', at(2, 11, 6), '입금 72,000원', '카카오페이');
  add('hana', at(1, 13, 20), '출금 14,000원', '카카오페이'); add('kakaopay', at(1, 13, 20, 5), '카카오페이', '이서연님에게 14,000원을 보냈어요');
  add('hana', at(1, 16, 41), '출금 23,500원', '카카오페이');
  card(at(2, 20, 30), '나이스페이', 2000); card(at(4, 14, 10), '홍길상회', 6800);
  add('kb', at(6, 9, 0), '출금 50,000원', '홍길동 | 잔액 310,000원'); add('hana', at(6, 9, 0, 9), '입금 50,000원', '홍길동');
  add('kb', at(2, 8, 0), '출금 10,000원', '시외버스터미널 | 잔액 276,000원');
  card(at(5, 16, 5), '무신사', 189000, 'kbcard');
  raws.sort((a, b) => a.at < b.at ? -1 : 1);
  // 알림을 받기 전 여덟 달은 가져온 내역으로
  const old = [], past = (back, h, n, c, a, t) => old.push({ id: 'o' + old.length, at: at(back, h, 0), t: t || '지출', c, s: '', n, a, p: '저축예금' });
  for (let back = 365; back > 125; back--) {
    const k = Core.kst(now - back * 864e5);
    if (k.day === 15) past(back, 10, '장학금', '급여', 1200000, '수입');
    if (back % 3 === 0) past(back, 12, pick(['한마음국밥', '마라공방', '행복한식당']), '식비', -r(30000, 90000, 100));
    if (back % 7 === 0) past(back, 18, pick(['무신사', '올리브영 광주점']), '온라인쇼핑', -r(50000, 170000, 100));
  }
  // 가상의 증권 시트와 직접 적은 자산
  const dd = back => Core.kst(now - back * 864e5).date, sheet = { trades: [], tickers: [['A1', '미국 주식 ETF', 'KRW', ''], ['B1', '반도체 ETF', 'KRW', ''], ['C1', '금 ETF', 'KRW', '']], prices: [] };
  const T = (back, acct, t, code, q, p, memo) => sheet.trades.push([dd(back), acct, t, code, '', q, p, 'KRW', 1, 0, 0, 0, memo || '']), cash = (back, acct, t, a, memo) => { T(back, acct, t, '', 0, 0, memo); sheet.trades[sheet.trades.length - 1][9] = a; };
  let pa = 10000, pb = 20000, pc = 15000; const buys = { 400: 1, 300: 1, 200: 1, 100: 1, 30: 1 }; cash(400, 'CMA', '입금', 1500000);
  for (let back = 400; back >= 0; back--) {
    pa *= 1.0006 + (rnd() - .5) * .018; pb *= 1.0009 + (rnd() - .5) * .036; pc *= 1.0003 + (rnd() - .5) * .012;
    [['A1', pa], ['B1', pb], ['C1', pc]].forEach(([c, v]) => sheet.prices.push([dd(back), c, Math.round(v)]));
    if (buys[back]) { cash(back, 'ISA', '입금', 900000); T(back, 'ISA', '매수', 'A1', 70, Math.round(pa)); cash(back, '종합', '입금', 600000); T(back, '종합', '매수', 'B1', 14, Math.round(pb)); T(back, '종합', '매수', 'C1', 10, Math.round(pc)); }
  }
  cash(20, 'CMA', '입금', 200000, '문자자동 10:00 잔액=1712000');
  const assets = [{ id: 'o1', name: '주택청약', group: 'save', amount: 4200000, at: dd(9) }];
  return { raws, old, decisions, sheet, assets, rules: [{ id: 'd1', match: '토스페이먼츠', category: '생활비', name: '기숙사 세탁기', min: 1000, max: 2000 }] };
};
