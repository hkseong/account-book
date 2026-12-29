/* 실행: ./tests/run.sh  (맥에 들어 있는 jsc 사용, 설치할 것 없음) */
load('core.js');
let pass = 0, fail = 0;
const eq = (name, got, want) => { const g = JSON.stringify(got), w = JSON.stringify(want); if (g === w) pass++; else { fail++; print(`✗ ${name}\n   나온 값 ${g}\n   기대 값 ${w}`); } };
let n = 0;
// 주의: '실제 양식' 묶음 말고는 모두 가상의 예시. 실제 체크카드·카카오페이 문구를 받으면 교체할 것
const N = (app, at, title, body, id) => ({ id: id || 'n' + (++n), app, at: `2026-12-${at}:00+09:00`, title, subtitle: '', body });
const P = (app, title, body) => { const r = Core.parse(N(app, '01T12:00', title, body)); return [r.kind, r.dir, r.amount, r.party]; };

// 해석
eq('체크카드 결제', P('hana', '하나은행', '체크카드 결제 8,500원 | 메가커피 중앙점 | 잔액 120,000원'), ['pay', 'out', 8500, '메가커피 중앙점']);
eq('국민카드 승인', P('kbcard', '17,000원 결제', 'KB국민카드 ⎸ 김밥천국(일시불)'), ['pay', 'out', 17000, '김밥천국']);
eq('출금', P('kb', '출금 48,000원', '카카오페이 잔액 52,000원'), ['move', 'out', 48000, '카카오페이']);
eq('금액에 원이 없음', P('kb', 'KB국민은행', '12/01 14:20 123-**-456 홍길상회 출금 3,200 잔액 88,800'), ['move', 'out', 3200, '홍길상회']);
eq('입금', P('kb', '입금 500,000원', '급여 | 잔액 552,000원'), ['move', 'in', 500000, '급여']);
eq('페이 결제', P('kakaopay', '카카오페이', '12,000원 결제 완료\n행복식당'), ['pay', 'out', 12000, '행복식당']);
eq('페이 송금', P('kakaopay', '카카오페이', '김민수님에게 12,000원을 보냈어요'), ['move', 'out', 12000, '김민수']);
eq('페이 받음', P('kakaopay', '카카오페이', '김민수님이 12,000원을 보냈어요'), ['move', 'in', 12000, '김민수']);
eq('자모 분리 한글', P('hana', '결제 1,000원'.normalize('NFD'), '이디야'.normalize('NFD')), ['pay', 'out', 1000, '이디야']);
eq('두 글자 가게', P('hana', '체크카드 결제 1,000원', 'CU 중앙점'), ['pay', 'out', 1000, 'CU 중앙점']);
eq('인증번호는 거래 아님', P('hana', '인증번호 [482910]', '12,000원 결제')[0], 'skip');
eq('거절은 거래 아님', P('hana', '결제 거절', '12,000원 한도초과')[0], 'skip');
eq('모르는 문구', P('hana', '공지', '점검이 있습니다')[0], 'unread');
eq('할부', Core.parse(N('kbcard', '01T12:00', '300,000원 승인', '애플스토어 3개월 할부')).months, 3);
eq('해외결제', Core.parse(N('hanacard', '01T12:00', '해외 승인', 'USD 20.00 OPENAI')).cur, { code: 'USD', amount: 20 });

const B = (raws, rules, dec) => Core.build(raws, rules, dec);
// 여러 가지를 파는 곳은 매번 물음
{
  const c = (p, rules, amt) => { const r = Core.build([N('hana', '05T12:00', `체크카드 결제 ${(amt || 20000).toLocaleString('en-US')}원`, p)], rules || [], {}).entries[0]; return [r.status, r.category]; };
  ['쿠팡', '쿠팡(쿠페이)_나이스', '쿠팡_주', '11번가', '네이버페이', '당근페이', '주식회사 카카오', '알리익스프레스'].forEach(p => eq('매번 물음: ' + p, c(p), ['review', '']));
  eq('배달은 식비', c('쿠팡이츠_KICC'), ['ok', '식비']);
  eq('멤버십은 구독', [c('쿠팡(와우멤버십)_KCP'), c('네이버플러스멤버십')], [['ok', '구독·통신'], ['ok', '구독·통신']]);
  eq('택시·한 분야 가게는 그대로', [c('카카오_택시8'), c('무신사'), c('올리브영')], [['ok', '교통'], ['ok', '쇼핑'], ['ok', '쇼핑']]);
  eq('내 규칙이 있으면 그대로', c('쿠팡', [{ match: '쿠팡', category: '식비', min: 15000, max: 25000 }]), ['ok', '식비']);
  eq('한 건 답해도 다음 건은 다시 물음', Core.build([N('hana', '05T12:00', '체크카드 결제 20,000원', '쿠팡', 'c1'), N('hana', '06T12:00', '체크카드 결제 9,000원', '쿠팡', 'c2')], [], { c1: { category: '식비' } }).entries.map(e => e.status), ['ok', 'review']);
  const old = [{ id: 'o1', at: '2026-12-05T03:00:00Z', t: '지출', c: '온라인쇼핑', s: '인터넷쇼핑', n: '쿠팡', a: -20000, p: '하나' }];
  eq('파일을 가져와도 물어볼 알림은 남음', Core.build([N('hana', '05T12:00', '체크카드 결제 20,000원', '쿠팡')], [], {}, old).entries.map(e => [e.app, e.status]), [['hana', 'review']]);
  eq('알림 없는 과거 내역은 묻지 않음', Core.build([], [], {}, old).entries.map(e => [e.category, e.status]), [['쇼핑', 'ok']]);
}
// 새 분류 이름, 고정비, 푸시 문구
{
  const one = (p, rules, dec) => Core.build([N('hana', '05T12:00', '체크카드 결제 20,000원', p, 'c')], rules || [], dec || {}).entries[0];
  eq('가게별 분류', ['다이소 중앙점', 'GS25 중앙점', '이마트24 역점', '스타벅스', '행복PC방', '기숙사비'].map(p => one(p).category), ['생활비', '카페·편의점', '카페·편의점', '카페·편의점', '여가', '주거']);
  eq('대형마트는 물음', one('이마트 중앙점').status, 'review');
  eq('예전 이름으로 저장한 것도 새 이름으로', [one('행복상회', [{ match: '행복상회', category: '생활·세탁' }]).category, one('행복상회', [], { c: { category: '편의점·마트' } }).category], ['생활비', '카페·편의점']);
  eq('뒤에 번호가 바뀌는 이름', [one('삼성화12005', [{ match: '삼성화', starts: true, category: '교통', name: '보험' }]).name, one('삼성화12005', [{ match: '삼성화', category: '교통' }]).status], ['보험', 'review']);
  eq('고정비 표시', [one('월세').fixed, one('넷플릭스').fixed, one('김밥천국').fixed, one('김밥천국', [{ match: '김밥천국', category: '식비', fixed: true }]).fixed, one('넷플릭스', [], { c: { fixed: false } }).fixed], [true, true, false, true, false]);
  const say = (raws, id, rules) => Core.reply(Core.build(raws, rules || [], {}), id);
  eq('푸시: 카드 승인과 겹친 출금은 조용히', say([N('kbcard', '01T12:00', '9,000원 결제', '김밥천국', 'a'), N('kb', '01T12:01', '출금 9,000원', '체크카드 잔액 91,000원', 'b')], 'b').show, '');
  eq('푸시: 내 계좌끼리', say([N('hana', '01T12:00', '출금 9,000원', '홍길동', 'a'), N('kb', '01T12:00', '입금 9,000원', '홍길동', 'b')], 'a').show, '9,000원 · 하나은행 → 국민은행');
  eq('사람일 수 있는 이름은 규칙으로 안 만듦', ['홍길동', '토스 홍길동', '쿠팡', '나이스페이', '행복한 가게'].map(p => Core.learnable(one(p))), [false, false, false, false, true]);
}
// 실제 양식 (2026-12-23 확인, 토스로 하나→국민 이체). 이름·계좌·잔액은 바꿔 적음. 하나은행은 전각 공백(\u3000)을 씀
const HANA = (bal, acct) => `출금 10,000원 토스\u3000홍길동\u3000 잔액 ${bal}원\n12/23 01:00 ${acct || '123-******-45678'}`;
const KB = bal => `홍*동님 12/23 01:00 123456-**-***789 홍길동 전자금융입금 10,000 잔액${bal}`;
const real = (title, body, app) => { const r = Core.parse(N(app || 'auto', '23T01:00', title, body)); return [r.app, r.kind, r.dir, r.amount, r.balance, r.party]; };
eq('실제 하나은행 출금', real('', HANA('300,000')), ['hana', 'move', 'out', 10000, 300000, '토스 홍길동']);
eq('실제 하나은행: 제목과 본문이 나뉘어도 같음', real(...HANA('300,000').split('\n')), ['hana', 'move', 'out', 10000, 300000, '토스 홍길동']);
eq('실제 국민은행 입금', real('입금 10,000원', KB('200,000')), ['kb', 'move', 'in', 10000, 200000, '홍길동']);
{
  const r = B([N('auto', '23T01:00', '', HANA('300,000')), N('auto', '23T01:00', '입금 10,000원', KB('200,000'))]);
  eq('실제 하나→국민 이체는 지출도 수입도 아님', [r.entries.length, r.internal.length, r.gaps.length], [0, 2, 0]);
}
eq('같은 은행의 다른 계좌는 잔액을 섞지 않음', B([N('auto', '23T01:00', '', HANA('300,000')), N('auto', '23T02:00', '', HANA('50,000', '999-******-11111'))]).gaps.length, 0);
// 체크카드 결제: 알림함 화면에서 확인한 항목(출금·금액·가게·계좌·잔액). 푸시의 거래 종류 단어는 아직 몰라서 여러 경우를 다 시험
['체크카드출금', '현대카드출금', '카드출금', '전자금융출금', '출금', ''].forEach(w => {
  const raw = N('auto', '23T00:11', '출금 3,000원', `홍*동님 12/23 00:11 123456-**-***789 행복PC중앙 ${w} 3,000 잔액497,000`), r = B([raw]);
  eq('국민은행 체크카드 결제: ' + (w || '표시 없음'), [real(raw.title, raw.body), r.entries.length, Core.sum(Core.spend(r.entries))], [['kb', 'move', 'out', 3000, 497000, '행복PC중앙'], 1, 3000]);
});
{
  const a = N('auto', '23T19:57', '입금 1원', '홍*동님 12/23 19:57 123456-**-***789 김밥손님 전자금융입금 1 잔액497,001'), b = N('auto', '23T20:00', '출금 3,000원', '홍*동님 12/23 20:00 123456-**-***789 행복PC중앙 체크카드출금 3,000 잔액494,001');
  const r = B([a, b]); eq('1원 인증은 묻지 않고 잔액 계산에만 씀', [r.review.length, r.skipped.length, r.gaps.length], [1, 1, 0]);
  const o1 = N('auto', '23T20:20', '출금 1원', '홍*동님 12/23 20:20 123456-**-***789 토스홍길동 오픈뱅킹출금 1 잔액499,880', 'o1'), i1 = N('auto', '23T20:20', '', '입금 1원 홍길동  잔액 639,900원\n12/23 20:20 163-******-12345', 'i1');
  const r1 = B([o1, i1]); eq('1원도 내 계좌끼리면 묻지 않음', [r1.review.length, r1.entries.length, r1.internal.length, r1.skipped.length], [0, 0, 2, 0]);
  const o2 = N('auto', '23T20:23', '출금 100원', '홍*동님 12/23 20:23 123456-**-***789 토스홍길동 오픈뱅킹출금 100 잔액499,780', 'o2'), i2 = N('auto', '23T20:23', '', '입금 100원 홍길동  잔액 640,000원\n12/23 20:23 163-******-12345', 'i2');
  eq('이름 뒤에 금액이 남지 않음', Core.parse(o2).party, '토스홍길동');
  eq('내 이름이어도 짝이 없으면 물음', B([o2]).review.length, 1);
  eq('짝이 오면 지출 아님', Core.reply(B([o2, i2]), 'o2').show, '100원 · 국민은행 → 하나은행');
  eq('남에게 보낸 돈은 물음', B([N('auto', '23T20:23', '출금 100원', '홍*동님 12/23 20:23 123456-**-***789 토스김철수 오픈뱅킹출금 100 잔액499,780', 'o3')]).review.length, 1);
  eq('1원 이체 푸시', [Core.reply(r1, 'o1').show, Core.reply(r1, 'i1').show, Core.reply(B([i1]), 'i1').show], ['1원 · 국민은행 → 하나은행', '', '']);
}
eq('은행을 모르는 알림은 추측하지 않음', real('공지', '점검이 있습니다').slice(0, 2), ['auto', 'unread']);
const brief = r => r.entries.map(e => [e.name, e.dir, e.amount, e.share, e.category, e.status]);

eq('카드 승인+계좌 출금은 한 건', brief(B([N('kbcard', '01T12:00', '9,000원 결제', '김밥천국'), N('kb', '01T12:01', '출금 9,000원', '체크카드 잔액 91,000원')])), [['김밥천국', 'out', 9000, 9000, '식비', 'ok']]);
eq('세탁기 연달아 두 번은 두 건', B([N('hana', '01T20:00', '결제 1,500원', '코인엠'), N('hana', '01T20:01', '결제 1,500원', '코인엠')]).entries.length, 2);
eq('내 은행끼리 이체', B([N('hana', '01T12:00', '출금 100,000원', '홍길동 잔액 0원'), N('kb', '01T12:00', '입금 100,000원', '홍길동 잔액 100,000원')]).entries.length, 0);
eq('페이 결제와 은행 출금 짝', brief(B([N('hana', '01T12:00', '출금 12,000원', '카카오페이 잔액 5,000원'), N('kakaopay', '01T12:00', '카카오페이', '12,000원 결제 완료\n행복식당')])), [['행복식당', 'out', 12000, 12000, '식비', 'ok']]);
{
  const r = B([N('hana', '01T12:00', '출금 20,000원', '카카오페이'), N('kakaopay', '01T12:00', '카카오페이', '12,000원 결제 완료\n행복식당'), N('hana', '01T13:00', '입금 8,000원', '카카오페이')]);
  eq('만 원 단위 충전 뒤 남은 돈 회수', brief(r), [['행복식당', 'out', 12000, 12000, '식비', 'ok']]);
}
{
  const r = B([N('hana', '01T12:00', '출금 12,000원', '카카오페이')]);
  eq('용도 모르는 페이 출금은 확인함으로', [r.review.length, r.entries[0].ask, r.entries[0].share], [1, 'category', 12000]);
}
{
  const raws = [N('hana', '01T19:00', '체크카드 결제 48,000원', '수원갈비', 'meal'), N('kakaopay', '02T10:00', '카카오페이', '김민수님이 36,000원을 보냈어요', 'back'), N('hana', '02T10:05', '입금 36,000원', '카카오페이')];
  const r = B(raws);
  eq('정산 후보 제안', [r.review.length, r.review[0].candidates[0].id, r.review[0].candidates[0].note], [1, 'meal', '4명 중 3명 몫']);
  eq('확정 전엔 지출 그대로', Core.sum(Core.spend(r.entries)), 48000);
  const c = B(raws, [], { back: { settles: 'meal' } });
  eq('정산 확정 → 내 몫만 지출', [Core.sum(Core.spend(c.entries)), c.review.length], [12000, 0]);
  { // 대신 낸 결제: 미리 걷은 돈, 여러 명, 여러 결제
    const R = (id, at, a) => ({ id, at: `2026-07-${at}:00+09:00`, t: a < 0 ? '지출' : '이체', c: a < 0 ? '여행/숙박' : '이체', s: '', n: a < 0 ? '가짜펜션' + id : '김*' + id, a, p: '카카오페이 머니' });
    const pot = [R('a', '10T10:00', 40000), R('b', '10T11:00', 40000), R('c', '10T12:00', 40000), R('p', '12T10:00', -100000), R('q', '13T10:00', -50000)], go = dec => Core.build([], [], dec, pot), get = (r, id) => r.entries.find(e => e.id === id), tot = r => Core.month(r.entries, '2026-07').total;
    const one = go({ a: { settles: 'p' }, b: { settles: 'p' }, c: { settles: 'p' } });
    eq('미리 걷은 돈도 채우고, 남은 돈은 정산에서 뺌', [get(one, 'p').share, get(one, 'c').share, Core.month(one.entries, '2026-07').cats.find(c => c.name === Core.NET).total], [0, 20000, -20000]);
    eq('이어도 합계는 그대로', [tot(go({})), tot(one)], [30000, 30000]);
    const two = go({ a: { settles: 'p' }, b: { settles: 'p' }, c: { settles: ['q', 'p'] } }); eq('남은 돈은 다음 결제로', [get(two, 'p').share, get(two, 'q').share, tot(two)], [0, 30000, 30000]);
    const adv = B([N('kb', '01T10:00', '입금 40,000원', '김하나', 'in1')], [], { in1: { category: Core.NET } }); eq('미리 걷은 돈으로 표시', [adv.review.length, Core.sum(Core.flow(adv.entries))], [0, -40000]);
  }
  eq('정산을 결제 제외 뒤에도 깨지지 않음', B(raws.slice(1), [], { back: { settles: 'meal' } }).review.length, 1);
}
eq('송금은 용도를 물음', B([N('kakaopay', '01T19:00', '카카오페이', '김민수님에게 12,000원을 보냈어요')]).review[0].ask, 'send');
eq('취소', B([N('hana', '01T12:00', '결제 9,000원', '이디야'), N('hana', '02T12:00', '결제 취소 9,000원', '이디야')]).entries.map(e => [e.hidden, e.by]), [[true, '결제 취소']]);
eq('카드대금은 지출 아님', Core.spend(B([N('hana', '01T12:00', '출금 300,000원', '카드대금')]).entries).length, 0);
eq('광고 단어가 섞인 결제도 기록', P('hana', '결제 완료 5,000원', '이벤트플라워')[0], 'pay');

// 규칙
const wash = [{ match: '토스페이먼츠', category: '생활비', name: '기숙사 세탁기', min: 1000, max: 2000 }];
eq('대행사 + 금액대 규칙', brief(B([N('hana', '01T20:00', '결제 1,500원', '토스페이먼츠'), N('hana', '01T21:00', '결제 39,000원', '토스페이먼츠')], wash)).map(x => [x[0], x[4], x[5]]), [['기숙사 세탁기', '생활비', 'ok'], ['토스페이먼츠', '', 'review']]);
eq('겹치는 규칙은 물음', Core.classify('토스페이먼츠', 1500, 20, wash.concat({ match: '토스페이먼츠', category: '식비', min: 1000, max: 3000 })).category, '');
eq('자정 넘는 시간대', Core.classify('가게', 100, 1, [{ match: '가게', category: '기타', from: 22, to: 2 }]).category, '기타');
eq('직접 지정이 규칙보다 우선', B([N('hana', '01T20:00', '결제 1,500원', '토스페이먼츠', 'z')], wash, { z: { category: '식비' } }).entries[0].category, '식비');

// 누락 감지
eq('잔액이 이어지면 이상 없음', B([N('kb', '01T10:00', '출금 1,000원', '가 잔액 9,000원'), N('kb', '01T11:00', '출금 2,000원', '나 잔액 7,000원')]).gaps.length, 0);
eq('잔액이 안 이어지면 누락', B([N('kb', '01T10:00', '출금 1,000원', '가 잔액 9,000원'), N('kb', '01T11:00', '출금 2,000원', '나 잔액 4,000원')]).gaps.map(g => g.diff), [-3000]);

// 날짜
eq('한국 시간 자정 경계', Core.kst('2026-12-31T15:30:00Z').date, '2027-01-01');
eq('달 이동', [Core.shiftYm('2026-01', -1), Core.shiftYm('2026-12', 1), Core.daysIn('2028-02')], ['2025-12', '2027-01', 29]);
{
  const m = i => ({ id: 's' + i, app: 'kbcard', at: `2026-${String(i).padStart(2, '0')}-05T09:00:00+09:00`, title: '13,500원 승인', body: '넷플릭스' });
  eq('구독 찾기', Core.recurring(B([9, 10, 11, 12].map(m)).entries, Date.parse('2026-12-20')).map(x => [x.name, x.amount]), [['넷플릭스', 13500]]);
}
// 뱅크샐러드 파일 (지어낸 내역)
{
  const H = ['날짜', '시간', '타입', '대분류', '소분류', '내용', '금액', '화폐', '결제수단', '메모'], D = 46357; // 2026-12-01
  const R = (h, t, c, s, n, a, p, u) => [D, h / 24, t, c, s, n, a, u || 'KRW', p || '저축예금', null];
  const O = rows => Core.fromBanksalad([H, ...rows]), run = (rows, raws, rules, dec) => Core.build(raws || [], rules || [], dec || {}, O(rows).rows);
  const net = r => Core.month(r.entries, '2026-12').total;
  const buy = R(12, '지출', '식비', '한식', '행복식당', -9000);
  { // 후불교통: 이용 내역이 지난달에 있으면 대금은 빼고, 없으면 대금을 교통비로
    const at = (d, r) => [d, ...r.slice(1)], bill = at(46372, R(19, '이체', '카드대금', '미분류', '현대카드대금', -5850)), ride = at(46355, R(1, '지출', '교통', '대중교통', '티머니지하철', -5850));
    const tot = (r, ym) => Core.month(r.entries, ym).total;
    eq('후불교통 두 번 세지 않기', [tot(run([ride, bill]), '2026-11'), tot(run([ride, bill]), '2026-12')], [5850, 0]);
    eq('이용 내역이 없으면 대금을 교통비로', run([bill]).entries.map(e => [e.category, e.name, e.hidden]), [['교통', '현대후불교통카드', false]]);
    const live = B([N('kb', '15T19:26', '출금 5,850원', '현대카드대금')]); eq('알림으로 온 대금도', live.entries.map(e => [e.category, e.share]), [['교통', 5850]]);
  }
  eq('엑셀 날짜는 한국 시간', O([buy]).rows[0].at, '2026-12-01T03:00:00.000Z');
  eq('다시 가져와도 같은 id, 같은 초 두 건은 다른 id', [O([buy, buy]).rows[0].id === O([buy]).rows[0].id, new Set(O([buy, buy]).rows.map(r => r.id)).size], [true, 2]);
  eq('외화·0원은 넣지 않음', [O([R(1, '지출', '식비', '', 'a', -5, '', 'USD'), R(1, '지출', '식비', '', 'a', 0)]).rows.length, O([R(1, '지출', '식비', '', 'a', -5, '', 'USD')]).bad], [0, 1]);
  let bad = ''; try { Core.fromBanksalad([['a']]); } catch (e) { bad = e.message; } eq('다른 파일 거부', /아니에요/.test(bad), true);
  eq('내 계좌끼리 이체 제외', run([R(1, '이체', '내계좌이체', '', '나', -5e4, 'A'), R(1, '이체', '내계좌이체', '', '나', 5e4, 'B')]).entries.length, 0);
  eq('적금·청약 납입은 지출 아님', net(run([R(1, '지출', '건강', '', '12345678901234', -1e5), R(2, '지출', '교육/학습', '', '123**22 ,2601-34회차', -1e5)])), 0);
  eq('취소된 결제 제외', run([buy, R(13, '지출', '식비', '한식', '행복식당', 9000)]).entries.length, 0);
  eq('짝 없는 환불은 뺌', net(run([buy, R(13, '지출', '식비', '한식', '다른식당', 2000)])), 7000);
  eq('친구에게 받은 정산은 뺌', net(run([buy, R(13, '이체', '이체', '', '김*수', 4500, '카카오페이 머니')])), 4500);
  const rent = [R(1, '이체', '이체', '', '토스 홍길동', -3e5), R(2, '이체', '이체', '', '토스 홍길동', -3e5)], q = run(rent);
  eq('모르는 송금은 묶어서 한 번 묻고, 답하기 전엔 세지 않음', [q.asks.length, q.asks[0].n, q.review.length, net(q)], [1, 2, 0, 0]);
  const w = run(rent, [], [{ match: '토스 홍길동', dir: 'out', category: '기타' }]); eq('묶음 답이 모두에 적용', [w.asks.length, net(w)], [0, 6e5]);
  eq('지출 아님 규칙', net(run(rent, [], [{ match: '토스 홍길동', dir: 'out', hide: true }])), 0);
  const S = [{ amount: 4e5, category: '교통', name: '차 할부' }, { amount: 12e4, category: '생활비', name: '기숙사비' }], sp = [{ match: '토스 홍길동', dir: 'out', category: '교통', min: 52e4, max: 52e4, split: S }];
  const s = run([R(1, '이체', '이체', '', '토스 홍길동', -52e4)], [], sp);
  eq('한 번에 보낸 돈을 용도별로 나눔', [s.entries.map(e => [e.name, e.amount, e.category]), net(s)], [[['차 할부', 4e5, '교통'], ['기숙사비', 12e4, '생활비']], 52e4]);
  eq('알림으로 온 같은 송금도 나눔', B([N('auto', '01T01:00', '', HANA('300,000').replace('10,000원', '520,000원'))], sp).entries.map(e => e.amount), [4e5, 12e4]);
  eq('다른 금액에는 적용 안 함', run([R(1, '이체', '이체', '', '토스 홍길동', -6e5)], [], sp).asks.length, 1);
  eq('빌렸다 갚은 돈은 없던 일', run([R(1, '이체', '이체', '', '홍길동', 7e4, 'A'), R(9, '이체', '이체', '', '토스 홍길동', -7e4, 'B')]).entries.length, 0);
  eq('모르겠어요는 그때까지만', [run(rent, [], [{ match: '토스 홍길동', dir: 'out', category: '기타', until: '2026-12-31T00:00:00Z' }]).asks.length, run(rent, [], [{ match: '토스 홍길동', dir: 'out', category: '기타', until: '2026-11-01T00:00:00Z' }]).asks.length], [0, 1]);
  const al = [N('hana', '01T12:01', '결제 9,000원', '행복식당', 'al')];
  eq('알림과 겹치면 한 번만', [net(run([buy], al)), net(run([buy], al, [], { al: { category: '교육' } }))], [9000, 9000]);
  eq('손댄 알림이 우선', run([buy], al, [], { al: { category: '교육' } }).entries.map(e => e.category), ['교육']);
  eq('시각이 다르면 별개 결제', net(run([buy], [N('hana', '01T18:00', '결제 9,000원', '행복식당')])), 18000);
}
// 자산: 모두 지어낸 숫자
load('assets.js');
{
  const T = (d, acct, kind, code, q, p, ccy, fx, a, memo) => [d, acct, kind, code, code, q, p, ccy || 'KRW', fx || 1, a, 0, 0, memo || ''];
  const raw = { tickers: [['AAA', '가나다', 'KRW', '가'], ['SOXX', '반도체', 'USD', '']], prices: [['2026-11-02', 'USDKRW', 1000], ['2026-11-02', 'AAA', 110], ['2026-11-02', 'SOXX', 150], ['2026-11-04', 'SOXX', 150.14], ['2026-11-05', 'SOXX', 160], ['2026-11-05', 'AAA', 120]],
    trades: [T('2026-11-02', 'ISA', '입금', '', 0, 0, '', 1, 100000), T('2026-11-02', 'ISA', '매수', 'AAA', 100, 100, '', 1, 10000), T('2026-11-02', '종합', '입금', '', 0, 0, '', 1, 1000000), T('2026-11-02', '종합', '환전', '', 0, 0, '', 1000, 900000), T('2026-11-03', '종합', '매수', 'SOXX', 2, 450, 'USD', 1, 900),
      T('2026-11-03', 'CMA', '입금', '', 0, 0, '', 1, 900000, '문자자동 09:00 잔액=900000'), T('2026-11-03', 'CMA', '입금', '', 0, 0, '', 1, 900000, '엑셀 이체입금'),
      T('2026-11-06', 'CMA', '출금', '', 0, 0, '', 1, 300000, '문자자동 22:41 잔액=600005'), T('2026-11-07', 'CMA', '출금', '', 0, 0, '', 1, 50000, '문자자동 9:29 잔액=550005'), T('2026-11-08', 'CMA', '출금', '', 0, 0, '', 1, 70000, '문자자동 10:00 잔액=480005'), T('2026-11-08', 'ISA', '입금', '', 0, 0, '', 1, 70000, '문자자동 10:00 잔액=160000')] };
  const sec = Assets.fromSheet(raw), b = [N('kb', '01T10:00', '입금 1,000원', '급여 | 잔액 5,000원')], v = Assets.build(sec, b, [{ id: 'o', name: '청약', group: 'save', amount: 200000 }], '2026-12-02'), A = Object.fromEntries(v.accounts.map(a => [a.name, Math.round(a.value)]));
  eq('계좌별 잔고 (문자 잔액 우선, 분할 반영, 엑셀 중복 제외)', A, { ISA: 172000, 종합: 1060000, CMA: 480005, 국민은행: 5000, 청약: 200000 });
  eq('총자산', Math.round(v.total), 1917005);
  eq('넣은 돈', v.put, 1170000);
  eq('소급 조정된 분할 전 시세도 끊기지 않음', v.series.invest.filter(x => x.d >= '2026-11-03' && x.d <= '2026-11-05').map(x => Math.round(x.v)), [1101000, 1101840, 1162000]);
  eq('분포 합 = 투자', Math.round(v.holdings.reduce((s, h) => s + h.value, 0)), Math.round(v.invest));
  const f = Assets.flows(sec), old = [{ id: 'k1', at: '2026-11-07T00:29:30Z', t: '이체', c: '내계좌이체', s: '', n: '홍길동', a: 50000, p: '저축예금' }], sp = Assets.spent(f, [], old);
  eq('비상금에서 바로 쓴 돈만 고름', sp.map(x => x.a), [-300000]);
  eq('다시 읽어도 같은 id', Assets.flows(Assets.fromSheet(raw))[1].id, f[1].id);
  const ask = Core.build([], [], {}, sp); eq('무엇인지 한 번 물음', ask.asks.map(g => [g.party, g.total]), [['CMA 출금', 300000]]);
  eq('답하면 지출', Core.build([], [{ match: 'CMA 출금', dir: 'out', category: '쇼핑', name: '노트북', min: 300000, max: 300000 }], {}, sp).entries.map(e => [e.name, e.category, e.share, e.hidden]), [['노트북', '쇼핑', 300000, false]]);
  const mv = Core.build([N('kb', '03T10:00', '출금 40,000원', '토스 홍길동 | 잔액 1,000원')], [], {}, [], [{ id: 'z', at: '2026-12-03T01:01:00Z', acct: 'CMA', dir: 'in', amount: 40000 }]);
  eq('은행에서 증권으로 옮긴 돈은 지출 아님', [mv.entries.length, mv.internal[0].why], [0, '내 증권 계좌와 이체']);
  const late = Core.build([N('hana', '03T10:00', '입금 300,000원', '홍길동')], [], {}, [{ ...sp[0], at: '2026-12-03T00:59:00Z' }], [{ id: 'z', at: '2026-12-03T00:59:00Z', acct: 'CMA', dir: 'out', amount: 300000 }]);
  eq('늦게 온 은행 알림과도 짝지음', [late.entries.length, late.asks.length], [0, 0]);
  { // CMA에서 나간 돈은 바로 묻고, 내 계좌에 들어온 것이 나중에 밝혀지면 뺌
    const cma = T('2026-12-03', 'CMA', '출금', '', 0, 0, '', 1, 100000, '문자자동 18:21 잔액=900000'), S = l => Assets.flows(Assets.fromSheet({ tickers: [], prices: [], trades: l })), f1 = S([cma]), rows = Assets.spent(f1, [], []);
    const see = (raws, old, sec, d) => { const b = Core.build(raws, [], d || {}, old, sec); return [b.asks.length, b.entries.filter(e => !e.hidden && e.dir === 'out').length]; };
    eq('나가자마자 바로 묻고, 답하기 전에는 지출에 안 넣음', [rows.length, ...see([], rows, f1)], [1, 1, 0]);
    eq('분류하면 지출', see([], rows, f1, { [rows[0].id]: { category: '식비' } }), [0, 1]);
    eq('내 은행 입금 알림이 늦게 오면 빠짐', see([N('kb', '03T18:22', '입금 100,000원', '홍길동 | 잔액 200,000원')], rows, f1), [0, 0]);
    eq('다른 증권 계좌 입금 문자가 늦게 오면 빠짐', see([], rows, S([cma, T('2026-12-03', 'ISA', '입금', '', 0, 0, '', 1, 100000, '문자자동 18:23 잔액=100000')])), [0, 0]);
    eq('은행 내역 파일로 나중에 밝혀져도 빠짐', see([], rows.concat({ id: 'k9', at: '2026-12-03T09:22:00Z', t: '이체', c: '내계좌이체', s: '', n: '홍길동', a: 100000, p: '저축예금' }), f1), [0, 0]);
    { const two = Assets.spent(S([cma, T('2026-12-04', 'CMA', '출금', '', 0, 0, '', 1, 30000, '문자자동 10:00 잔액=870000')]), [], []); eq('CMA에서 보낸 돈은 적은 금액도 한 건씩 묻고 답도 그 건만', [see([], two, [])[0], ...see([], two, [], { [two[0].id]: { category: '식비' } })], [2, 1, 1]); }
    eq('금액이 다른 입금은 상관없음', see([N('kb', '03T18:22', '입금 90,000원', '홍길동 | 잔액 200,000원')], rows, f1), [1, 0]);
  }
  const auto = Assets.fromSheet({ tickers: [['QQ', '큐', 'USD', '']], prices: [['2026-11-02', 'USDKRW', 1000], ['2026-11-02', 'QQ', 10]], trades: [T('2026-11-02', '종합', '입금', '', 0, 0, '', 1, 50000, '문자자동 09:00 잔액=50000'), T('2026-11-03', '종합', '매수', 'QQ', 2, 10, 'USD', '', 20, '문자자동 01:00 주문번호=1 '), T('2026-11-05', '종합', '입금', '', 0, 0, '', 1, 10000, '문자자동 09:00 잔액=40000'), T('2026-11-06', '종합', '매수', 'QQ', 1, 10, 'USD', '', 10, '문자자동 01:00 주문번호=2 ')] });
  eq('자동환전된 매수를 두 번 빼지 않음', Math.round(Assets.build(auto, [], [], '2026-12-02').total), 60000);
  {
    const own = [{ id: 'c', name: '청약', group: 'save', amount: 1000000, since: '2026-12-01T00:00:00Z', feed: ['123400', '주택청약'] }];
    const pay = [N('auto', '26T20:00', '', '홍*동님 12/26 20:00 123456-**-***789 123400**11 ,2612-45회차 자동이체출금 50,000 잔액100,000', 'p1'), N('auto', '27T09:00', '', '홍*동님 12/27 09:00 123456-**-***789 김밥천국 체크카드출금 5,000 잔액95,000', 'p2')];
    const file = [{ id: 'f1', at: '2026-12-26T11:00:30Z', t: '이체', c: '내계좌이체', s: '', n: '123400**11 ,2612-45회차', a: -50000, p: 'KB' }, { id: 'f0', at: '2026-11-26T11:00:00Z', t: '이체', c: '내계좌이체', s: '', n: '123400**11 ,2611-44회차', a: -50000, p: 'KB' }];
    const val = (r, o) => Assets.build(null, r, own, '2026-12-28', o).accounts.find(a => a.id === 'c');
    eq('적금: 적은 뒤의 자동이체만 더함', [val(pay, []).value, val(pay, []).n], [1050000, 1]);
    eq('적금: 알림과 파일에 같은 이체가 있어도 한 번', val(pay, file).value, 1050000);
    eq('적금: 이체는 지출 아님', Core.build(pay, [], {}, [], [], own).entries.map(e => [e.amount, e.hidden, e.status]), [[50000, true, 'ok'], [5000, false, 'ok']]);
    eq('글자를 안 적은 자산은 그대로', Assets.build(null, pay, [{ ...own[0], feed: [] }], '2026-12-28').accounts.find(a => a.id === 'c').value, 1000000);
  }
  { // 전체 자산의 하루하루: 은행 잔액을 알기 전은 내역으로 되짚음
    const R = (at, a, p, n, c, t) => ({ id: at + a + p, at: at + ':00+09:00', t: t || '이체', c: c || '이체', s: '', n: n || '아무개', a, p });
    const old = [R('2026-10-01T10:00', 100000, '저축예금', '급여', '급여', '수입'), R('2026-10-05T10:00', -30000, '저축예금', '1111222233334'), R('2026-10-20T10:00', -30000, '저축예금', '1111222233334'),
      R('2026-10-25T10:00', -5000, '어떤카드', '식당', '식비', '지출'), R('2026-11-03T10:00', 80000, '저축예금', '홍길동', '내계좌이체'), R('2026-11-10T20:00', -20000, 'KB통장', '1234,2611-1회차'), R('2026-11-10T20:00', 20000, '주택청약', '입금 내역'), R('2026-11-12T10:00', -9000, 'CMA', 'CMA 출금')];
    const own = [{ id: 'c', name: '청약', group: 'save', amount: 50000, since: '2026-12-01T00:00:00Z', feed: ['1234'] }], raws = [N('hana', '02T10:00', '입금 1,000원', '급여 | 잔액 200,000원'), N('kb', '03T10:00', '입금 1,000원', '급여 | 잔액 10,000원')];
    const all = Assets.build(null, raws, own, '2026-12-04', old).series.all, on = d => (all.find(x => x.d === d) || {}).v;
    eq('첫날부터 오늘까지 하루도 안 빠짐', [all[0].d, all[all.length - 1].d, all.length], ['2026-10-01', '2026-12-04', 65]);
    eq('마지막 날 = 지금 총자산', on('2026-12-04'), Assets.build(null, raws, own, '2026-12-04', old).total);
    eq('저축으로 옮긴 날은 총액이 그대로 (청약·깬 적금)', [on('2026-11-09') === on('2026-11-10'), on('2026-10-19') === on('2026-10-20'), on('2026-11-02') === on('2026-11-03')], [true, true, true]);
    eq('쓴 날만 그만큼 줄어듦', on('2026-10-24') - on('2026-10-25'), 5000);
    const save = N('kb', '02T04:40', '출금 40,000원', '1234 적금 | 잔액 60,000원'), gap = Assets.build(null, [N('hana', '01T10:00', '입금 1,000원', '급여 | 잔액 5,000원'), save], own, '2026-12-04', old).series.all, g = d => gap.find(x => x.d === d).v;
    eq('파일에 없는 적금 이체가 첫 잔액 알림이어도 총액은 그대로', g('2026-12-01') - g('2026-12-02'), 0);
    eq('달마다 성장', Assets.monthly([{ d: '2026-10-01', v: 100, gain: 0 }, { d: '2026-10-31', v: 110, gain: 5 }, { d: '2026-11-30', v: 99, gain: 1 }]).map(m => [m.ym, m.d, m.gain, +m.rate.toFixed(2)]), [['2026-10', 10, 5, .1], ['2026-11', -11, -4, -.1]]);
  }
  { // 성장률 평균, 요금이 바뀐 고정비
    const l = [{ d: '2024-12-31', v: 100 }, { d: '2025-12-31', v: 200 }, { d: '2026-12-31', v: 400 }], a = Assets.average(l), b = Assets.average(l, '2025-12-31');
    eq('해마다 두 배면 1년 평균 100%, 한 달 평균 5.9%', [+a.year.rate.toFixed(3), +a.month.rate.toFixed(3), +b.rate.toFixed(3), Math.round(a.year.d)], [1, .059, 1, 150]);
    eq('기록이 두 달이 안 되거나 0원에서 시작하면 평균 없음', [Assets.average([{ d: '2026-12-01', v: 1 }, { d: '2026-12-20', v: 2 }]), Assets.average([{ d: '2026-01-01', v: 0 }, { d: '2026-12-20', v: 2 }]), Assets.average([])], [null, null, null]);
    eq('해마다 성장', Assets.yearly(l).map(y => [y.ym, y.d, y.rate]), [['2024', 0, 0], ['2025', 100, 1], ['2026', 200, 1]]);
    const pay = (at, a) => ({ at, date: at.slice(0, 10), dir: 'out', name: '통신비', share: a, amount: a, fixed: true, category: '구독·통신' }), T = 'T03:00:00Z';
    eq('요금이 바뀐 고정비도 다음 달을 예상', Core.recurring([pay('2026-07-26' + T, 18000), pay('2026-08-25' + T, 18000), pay('2026-09-26' + T, 50000), pay('2026-10-26' + T, 51000), pay('2026-11-25' + T, 51000)], Date.parse('2026-12-10' + T)).map(r => r.amount), [51000]);
  }
  { // 카카오페이손해보험은 카카오페이가 아니라 보험. 고정비 평균은 다 지나간 석 달만
    const n = (name, id) => N('auto', '25T14:29', '출금 5,400원', `홍*동님 12/25 14:29 123456-**-***789 ${name} FBS출금 5,400 잔액100,000`, id), rule = [{ match: '카카오페이손', starts: true, dir: 'out', category: '구독·통신', name: '폰 보험' }];
    const b = Core.build([n('카카오페이손', 'a')], rule, {}).entries[0], k = Core.build([n('카카오페이', 'b')], rule, {}).entries[0];
    eq('카카오페이손은 보험료로 읽음', [b.name, b.category, b.fixed, b.status], ['폰 보험', '구독·통신', true, 'ok']);
    eq('카카오페이 결제는 그대로 물음', [k.party, k.status], ['카카오페이', 'review']);
    const f = (ym, a) => ({ id: ym + a, at: ym + '-10T03:00:00Z', date: ym + '-10', ym, dir: 'out', name: '통신비', share: a, amount: a, fixed: true, category: '구독·통신', settled: [] }), now = Date.parse('2026-12-29T03:00:00Z');
    eq('고정비 평균은 9~11월만', Core.fixedMonthly([f('2026-08', 900000), f('2026-09', 100), f('2026-10', 200), f('2026-11', 300), f('2026-12', 5000)], now), 200);
    eq('석 달이 안 되면 평균 없음', Core.fixedMonthly([f('2026-09', 100), f('2026-10', 200)], now), 0);
  }
  { // 은행에서 받은 내역(거래 뒤 잔액 b)과 뱅크샐러드 파일을 같이 넣은 경우
    const R = (at, a, p, n, t, b) => ({ id: Core.idOf(at + a + p + n + b), at: at + ':00+09:00', t: t || '지출', c: '', s: '', n, a, p, ...(b == null ? {} : { b }) });
    const bank = [R('2026-08-01T10:00', 50000, '하나은행', '급여', '수입', 150000), R('2026-08-10T10:00', -20000, '하나은행', '김밥천국', '지출', 130000), R('2026-09-02T10:00', -7000, '하나은행', '약국', '지출', 123000)];
    const file = [R('2026-09-01T09:00', -3000, '카카오페이 간편결제', '분식집'), { ...R('2026-09-01T09:00', -3000, '카카오페이 간편결제', '분식집'), id: 'f'.repeat(32) }, R('2026-09-02T10:00', -7000, '하나체크', '약국'), R('2026-10-01T10:00', -10000, '저축예금', '카카오페이', '이체'), R('2026-10-01T10:00', -10000, '카카오페이 간편결제', '문구점')];
    const e = Core.build([], [], {}, bank.concat(file)).entries.filter(x => !x.hidden);
    eq('겹치는 날은 한 번만, 두 번 적힌 간편결제도 한 번만', e.map(x => [x.date.slice(5), x.share]), [['08-01', 50000], ['08-10', 20000], ['09-01', 3000], ['09-02', 7000], ['10-01', 10000]]);
    eq('내가 손댄 줄을 남김', Core.tidyOld(file, { ['f'.repeat(32)]: {} }).rows[0].id, 'f'.repeat(32));
    const at = raws => { const l = Assets.build(null, raws, [], '2026-12-04', bank.concat(file)).series.all; return d => Math.round(l.find(x => x.d === d).v); };
    const g = at([N('hana', '02T10:00', '입금 1,000원', '급여 | 잔액 114,000원')]); eq('실제 잔액에서 시작해 지금으로 이어짐 (자동충전은 한 번만 뺌)', [g('2026-08-01'), g('2026-08-10'), g('2026-09-02'), g('2026-10-01'), g('2026-12-02')], [150000, 130000, 123000, 113000, 114000]);
    const h = at([N('hana', '02T10:00', '입금 1,000원', '급여 | 잔액 204,000원')]); eq('안 맞는 차이는 기간에 나눔', [h('2026-09-02') - 123000 < 2000, h('2026-10-20') > 130000 && h('2026-10-20') < 180000, h('2026-12-02')], [true, true, 204000]);
  }
  { // 정산 완료, 이름
    const m = N('hana', '01T12:00', '출금 30,000원', '김밥천국', 'm'), i = N('hana', '01T13:00', '입금 10,000원', '홍길동', 'i'), of = d => Core.build([m, i], [], d).entries;
    eq('이은 뒤 남은 돈', of({ i: { settles: 'm' } }).find(e => e.id === 'i').left, 0);
    eq('정산을 끝낸 결제는 후보에서 빠짐', [of({}).find(e => e.id === 'i').candidates.length, of({ m: { done: true } }).find(e => e.id === 'i').candidates.length], [1, 0]);
    const k = Core.build([], [], {}, [{ id: 'k', at: '2026-10-01T10:00:00Z', t: '지출', c: '금융', s: '은행', n: '송금 내역', a: -5000, p: '카카오페이 머니' }]).entries[0]; eq('카카오페이로 보낸 돈은 그렇게 적음', [k.name, Core.via(k)], ['카카오페이 송금', '카카오페이']);
    const lost = [{ match: '세무서', dir: 'in', hide: true, why: '기억 안 남', until: '2027-01-01T00:00:00Z' }], tax = [{ id: 'z', at: '2026-06-09T01:00:00Z', t: '이체', c: '이체', s: '', n: '세무서', a: 64000, p: '저축예금' }];
    eq('기억 안 남도 다시 고칠 수 있음', Core.build([], lost, { z: { income: true, name: '세금 환급' } }, tax).entries.map(e => [e.name, e.category, e.hidden]), [['세금 환급', '수입', false]]);
  }
  { // 계좌 이동, 나눠 적기, 밥값 정산
    const R = (id, at, a, n, p, c) => ({ id, at: `2026-10-${at}:00Z`, t: '이체', c: c || '내계좌이체', s: '', n, a, p }), K = 'KB국민ONE통장-보통예금';
    const mv = Core.build([], [], {}, [R('a', '10T10:00', -5000, '토스 홍길동', '저축예금'), R('b', '10T10:00', 5000, '홍길동', K), R('c', '11T10:00', -7000, '토스 홍길동', '저축예금'), R('d', '12T10:00', -9000, '토스 홍길동', K)], [{ at: '2026-10-11T10:01:00Z', acct: 'CMA', dir: 'in', amount: 7000 }]);
    eq('두 통장이 다 보이면 한 줄로', mv.moves.map(m => [m.name, m.amount, m.ids]), [['하나은행 → 국민은행', 5000, ['a', 'b']]]);
    eq('한쪽만 보이는 이체', mv.entries.map(e => [e.name, e.hidden, e.move]), [['하나은행 → CMA', true, true], ['국민은행 → 내 다른 계좌', true, true]]);
    const sv = Core.build([N('hana', '05T04:40', '출금 40,000원', '하나은행 | 잔액 1,000원', 'v')], [], {}, [R('s1', '20T10:00', -100000, '123**22 ,2610-34회차', K), R('s2', '20T10:00', 100000, '입금 내역', '주택청약종합저축'), { ...R('s3', '21T10:00', -200000, '12345678901234', '저축예금'), t: '지출' }], [], [{ name: '청년적금', feed: ['하나은행'] }]);
    eq('청약과 적금으로 간 돈', [sv.moves.map(m => [m.name, m.by]), sv.entries.map(e => [e.name, e.hidden, e.by]), Core.reply(sv, 'v').show], [[['국민은행 → 주택청약', '저축·투자']], [['하나은행 → 적금', true, '저축·투자'], ['하나은행 → 적금', true, '저축·투자']], '40,000원 · 하나은행 → 적금']);
    eq('계좌 이동은 쓴 돈이 아님', Core.sum(Core.flow(mv.entries.concat(mv.moves))), 0);
    const P = (id, at, text, who, app) => N(app || 'kb', at, text, who, id), meal = P('m', '05T12:00', '체크카드 결제 100,000원', '김밥천국'), back = at => P('b', at, '입금 75,000원', '홍길동 | 잔액 80,000원');
    const go = (raws, dec) => { const r = Core.build(raws, [{ match: '김밥천국', category: '식비' }], dec || {}, [R('z', '01T10:00', -1000, '토스 홍길동', '저축예금')]); return r; };
    const mine = r => [r.entries.find(e => e.id === 'm').share, Core.month(r.entries, '2026-12').total], D = { b: { settles: ['m'], done: true }, m: { done: true } };
    eq('밥값 10만, 나중에 7만 5천 입금', mine(go([meal, back('06T12:00')], D)), [25000, 25000]);
    eq('입금이 먼저여도 같음', mine(go([back('04T12:00'), meal], D)), [25000, 25000]);
    const pay = ['가나다', '라마바', '사아자'].map((n, i) => N('kakaopay', `05T13:0${i}`, `${n}님이 25,000원을 보냈어요`, '카카오페이', 'k' + i)), both = go([meal, ...pay, back('05T14:00')], { k0: { settles: ['m'] }, k1: { settles: ['m'] }, k2: { settles: ['m'] } });
    eq('카카오페이 알림도 왔으면 은행으로 옮긴 돈은 다시 안 셈', [mine(both), both.entries.some(e => e.id === 'b')], [[25000, 25000], false]);
    const sp = [[400000, [300000, 100000]], [450000, [300000, 0, 150000]], [600000, [300000, 180000, 120000]]].map(([a, [x, y, z]]) => ({ match: '토스 홍길순', dir: 'out', category: '교통', name: '차 할부', min: a, max: a, split: [{ amount: x, category: '교통', name: '차 할부' }, { amount: y, category: '교통', name: '자동차 보험' }, { amount: z || 0, category: '주거', name: '기숙사비' }] }));
    eq('금액마다 다르게 나눔', [400000, 450000, 600000].map(a => Core.build([], sp, {}, [R('s', '20T10:00', -a, '토스 홍길순', K, '이체')]).entries.map(e => e.share)), [[300000, 100000], [300000, 150000], [300000, 180000, 120000]]);
  }
  { // 묶어서 정산
    const m = N('hana', '05T12:00', '체크카드 결제 100,000원', '김밥천국', 'm'), b = N('hana', '06T12:00', '입금 75,000원', '홍길순', 'b'), Q = { q: { group: '밥값', ids: ['m', 'b'] } }, go = (r, d) => Core.build(r, [], d), see = r => [r.entries.map(e => e.share), Core.month(r.entries, '2026-12').total, r.review.length];
    eq('밥값도 묶어서 정산', see(go([m, b], Q)), [[25000, 0], 25000, 0]);
    eq('묶음은 이어 둔 것보다 앞서고, 풀면 원래대로', [see(go([m, b], { ...Q, b: { settles: 'm' } }))[1], go([m, b], { b: { settles: 'm' } }).entries[1].settles], [25000, ['m']]);
    eq('뺐던 돈도 묶으면 셈', see(go([m, b], { ...Q, b: { hidden: true } })), [[25000, 0], 25000, 0]);
    const X = (id, at, a, n, p, t, c) => ({ id, at: `2026-${at}:00+09:00`, t: t || '이체', c: c || '이체', s: '', n, a, p: p || '카카오페이 머니' });
    // 3명에게 11만, 10만씩 미리 걷고, 늦게 온 1명은 189,000원, 먼저 낸 사람에겐 21,000원씩 돌려줌
    const trip = [...[1, 2, 3].flatMap(i => [X('a' + i, `10-11T1${i}:00`, 110000, '친구' + i), X('c' + i, `10-21T1${i}:00`, 100000, '친구' + i), X('r' + i, `11-01T1${i}:00`, -21000, '송금 내역', '', '지출', '금융')]), X('l', '11-01T09:00', 189000, '친구4', '저축예금'),
      X('p1', '10-12T10:00', -600000, '어떤펜션', '카드', '지출', '여행/숙박'), X('p2', '10-30T10:00', -300000, '어떤마트', '카드', '지출', '식비'), X('s', '10-31T10:00', -20000, '친구5')], T = { t: { group: '여행', ids: trip.map(x => x.id), done: true } };
    const r = Core.build([], [], T, trip), g = r.groups[0], sh = id => r.entries.find(e => e.id === id).share;
    eq('여행: 나간 돈 - 받은 돈 = 내가 쓴 돈', [g.paid, g.got, g.net, g.done, g.list.length], [983000, 819000, 164000, true, trip.length]);
    eq('내가 쓴 돈은 결제한 날과 분류로', [sh('p1'), sh('p2'), sh('s'), sh('r1'), Core.month(r.entries, '2026-10').total, Core.month(r.entries, '2026-11').total], [109333, 54667, 0, 0, 164000, 0]);
    eq('묶은 돈은 다시 묻지 않음', [r.asks.length, Core.build([], [], {}, trip).asks.length > 0], [0, true]);
    const early = Core.build([], [], { t: { group: '여행', ids: ['a1', 'a2', 'a3', 'p2'] } }, trip.filter(x => /^(a|p2)/.test(x.id))); eq('덜 썼으면 남은 돈만큼 뺌', [early.groups[0].net, Core.month(early.entries, '2026-10').total], [-30000, -30000]);
    const more = Core.build([], [], { t: { group: '모임', ids: ['p2', 's'] } }, trip.filter(x => /^(s|p2)$/.test(x.id))); eq('받은 돈이 없으면 쓴 그대로', more.entries.map(e => e.share), [300000, 20000]);
  }
  eq('증권 연결이 없어도 계산', Assets.build(null, b, [], '2026-12-02').total, 5000);
}
// '취소'라는 말 없이 입금으로 돌아온 환불
{
  const kb = (at, dir, amt, who, bal = '') => N('auto', at, `${dir} ${amt.toLocaleString('en-US')}원`, `홍*동님 123456-**-***789 ${who}  FBS${dir} ${amt.toLocaleString('en-US')}${bal}`);
  const out = (at, amt, who) => kb(at, '출금', amt, who), inn = (at, amt, who) => kb(at, '입금', amt, who);
  const go = (l, d) => { const r = B(l, [], d), c = r.entries.find(e => e.dir === 'in'); return { r, on: r.entries.filter(e => e.dir === 'out' && !e.hidden).length, off: r.entries.filter(e => e.undone).length, ask: c && c.status === 'review' ? c.cancels.length : -1, c }; };
  const say = x => [x.on, x.off, x.ask], P = 'PAYCO자동결', H = '현대카드(';
  const real = [out('23T19:58', 14000, P), inn('23T20:03', 14000, H), out('23T20:04', 14000, P)];
  let x = go(real); eq('취소하고 다시 결제하면 한 번만 셈', [say(x), Core.sum(Core.flow(x.r.entries))], [[1, 1, -1], 14000]);
  eq('취소된 결제는 앞의 것', x.r.entries.find(e => e.undone).id, real[0].id);
  eq('취소 푸시', Core.reply(x.r, real[1].id).show, '14,000원 · 결제 취소');
  const pid = l => l.map(k => k.id);
  x = go(real, { [real[0].id]: { category: '식비' } }); eq('분류를 고른 결제도 취소', say(x), [1, 1, -1]);
  x = go(real, { [real[1].id]: { cancels: false } }); eq('취소가 아니라고 하면 되돌리고 물음', say(x), [2, 0, 1]);
  x = go([out('10T10:00', 14000, P), inn('13T10:00', 14000, H)]); eq('며칠 뒤에 오면 물음', say(x), [1, 0, 1]);
  let l = [out('10T10:00', 14000, P), out('10T12:00', 14000, '맛나분식'), inn('10T13:00', 14000, H)]; x = go(l); eq('후보가 둘이면 물음', say(x), [2, 0, 2]);
  x = go(l, { [l[2].id]: { cancels: l[1].id } }); eq('고른 결제만 취소', [say(x), x.r.entries.find(e => e.undone).id], [[1, 1, -1], l[1].id]);
  x = go(l, { [l[2].id]: { cancels: 'f'.repeat(32) } }); eq('고른 결제가 없어졌으면 다시 물음', say(x), [2, 0, 2]);
  x = go([out('10T10:00', 14000, '맛나분식'), inn('10T13:00', 14000, H)]); eq('간편결제가 아니면 물음', say(x), [1, 0, 1]);
  x = go([out('10T10:00', 14000, P), inn('10T13:00', 14000, '김철수')]); eq('사람이 보낸 돈은 취소가 아님', say(x), [1, 0, 0]);
  x = go([out('10T10:00', 14000, P), inn('10T13:00', 14000, '네이버페이김철수')]); eq('간편결제로 사람이 보낸 돈도 아님', say(x), [1, 0, 0]);
  x = go([out('10T10:00', 14000, P), inn('10T13:00', 14000, '현대카드캐시백')]); eq('캐시백은 취소가 아님', say(x), [1, 0, 0]);
  x = go([out('10T10:00', 14000, P), inn('10T13:00', 13000, H)]); eq('금액이 다르면 취소가 아님', say(x), [1, 0, 0]);
  x = go([inn('10T09:00', 14000, H), out('10T10:00', 14000, P)]); eq('나중 결제는 취소되지 않음', say(x), [1, 0, 0]);
  x = go([out('01T10:00', 52000, '무신사스토어'), inn('09T13:00', 52000, '무신사스토어')]); eq('같은 가게면 며칠 뒤에도 취소', say(x), [0, 1, -1]);
  x = go([out('10T10:00', 14000, '맛나분식'), inn('12T13:00', 14000, '')]); eq('이름 없는 입금은 자동으로 지우지 않음', say(x), [1, 0, 1]);
  x = go([N('hana', '10T10:00', '출금 14,000원', P), inn('10T13:00', 14000, H)]); eq('다른 은행이면 자동으로 지우지 않음', say(x), [1, 0, 1]);
}
// 금액만 같은 남의 거래를 지우거나 합치지 않음
{
  const pay = (at, amt, who, app = 'hana') => N(app, at, `체크카드 결제 ${amt.toLocaleString('en-US')}원`, who), undo = (at, amt, who) => N('hana', at, `결제 취소 ${amt.toLocaleString('en-US')}원`, who);
  const out = (at, amt, who, app = 'kb') => N(app, at, `출금 ${amt.toLocaleString('en-US')}원`, who), inn = (at, amt, who, app = 'hana') => N(app, at, `입금 ${amt.toLocaleString('en-US')}원`, who);
  const l = r => r.entries.map(e => [e.party, e.share, e.status === 'review']), tot = r => Core.sum(Core.flow(r.entries));
  let r = B([pay('01T10:00', 30000, '무신사'), pay('01T12:00', 10000, '수원갈비'), undo('02T10:00', 10000, '무신사')]);
  eq('일부 취소는 그 가게에서만 뺌', [l(r), r.entries[0].back], [[['무신사', 20000, false], ['수원갈비', 10000, false]], 10000]);
  r = B([pay('01T10:00', 30000, '무신사'), undo('02T10:00', 10000, '무신사'), undo('03T10:00', 5000, '무신사')]); eq('일부 취소 두 번', l(r), [['무신사', 15000, false]]);
  r = B([pay('01T12:00', 10000, '수원갈비'), undo('02T10:00', 10000, '코레일')]); eq('결제를 못 찾은 취소는 물음', [l(r)[0], r.review.length], [['수원갈비', 10000, false], 1]);
  r = B([out('01T12:00', 10000, '행복PC중앙'), undo('02T10:00', 10000, '행복PC중앙')]); eq('은행 출금으로 온 결제의 취소', r.entries.filter(e => !e.hidden).length, 0);
  r = B([pay('01T10:00', 9000, '이디야'), pay('01T11:00', 9000, '이디야'), undo('02T10:00', 9000, '이디야'), N('kb', '02T10:01', '결제 취소 9,000원', '이디야')]); eq('카드와 은행이 같은 취소를 따로 알려도 한 번', l({ entries: r.entries.filter(e => !e.hidden) }), [['이디야', 9000, false]]);
  r = B([N('hana', '01T10:00', '결제 9,000원', '이디야 잔액 91,000원'), N('hana', '02T10:00', '결제 취소 3,000원', '이디야 잔액 94,000원')]); eq('일부 취소가 잔액 비교를 흔들지 않음', [r.gaps.length, tot(r)], [0, 6000]);
  r = B([pay('01T12:00', 10000, '학식당', 'hanacard'), out('01T12:03', 10000, '김민수')]); eq('결제 직후 같은 금액의 송금은 따로 묻고 셈', [l(r), tot(r)], [[['학식당', 10000, false], ['김민수', 10000, true]], 20000]);
  r = B([pay('01T12:00', 10000, '학식당', 'hanacard'), out('01T12:01', 10000, '김민수'), out('01T12:03', 10000, '학식당')]); eq('이름이 같은 출금과 먼저 짝지음', l(r).map(x => x[0]), ['학식당', '김민수']);
  r = B([pay('01T12:00', 10000, '학식당', 'hanacard'), out('01T12:20', 10000, '학식당')]); eq('늦게 온 출금 알림도 한 건', l(r), [['학식당', 10000, false]]);
  r = B([pay('01T12:00', 10000, '학식당', 'hanacard'), out('01T12:01', 10000, '나이스페이')]); eq('대행사 이름의 출금은 같은 거래', r.entries.length, 1);
  r = B([out('01T12:00', 20000, '김민수'), inn('01T12:05', 20000, '박지훈')]); eq('남과 주고받은 같은 금액은 이체가 아님', [r.internal.length, r.review.length], [0, 2]);
  r = B([out('01T12:00', 20000, '홍길동'), inn('01T12:05', 20000, '홍길동')]); eq('내 이름끼리는 이체', [r.entries.length, r.moves.length], [0, 1]);
}
print(`${pass}개 통과, ${fail}개 실패`);
if (fail) throw new Error('테스트 실패');
