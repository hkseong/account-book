/* Code.gs를 가짜 구글 서비스로 실행 */
const sheets = {}, props = { PIN: '123456' }, cache = {}; let uid = 0;
class Sheet {
  constructor() { this.r = []; }
  getLastRow() { return this.r.length; } getLastColumn() { return Math.max(...this.r.map(x => x.length)); } getMaxRows() { return Math.max(1000, this.r.length); } insertRowsAfter() {} setFrozenRows() {}
  appendRow(a) { this.r.push(a.slice()); } deleteRow(n) { this.r.splice(n - 1, 1); }
  getRange(r, c, h, w) { const s = this; h = h || 1; w = w || 1; const o = { setNumberFormat: () => o, setFontWeight: () => o,
    setValues(v) { v.forEach((row, i) => { s.r[r - 1 + i] = s.r[r - 1 + i] || []; row.forEach((x, j) => { s.r[r - 1 + i][c - 1 + j] = x; }); }); return o; }, setValue(v) { s.r[r - 1][c - 1] = v; return o; },
    clearContent() { s.r.splice(r - 1, h); return o; }, getValues() { return Array.from({ length: h }, (_, i) => Array.from({ length: w }, (_, j) => s.r[r - 1 + i][c - 1 + j])); } }; return o; }
}
var console = { log() {} };
var SpreadsheetApp = { flush() {}, getActive: () => ({ getSheetByName: n => sheets[n] || null, insertSheet: n => (sheets[n] = new Sheet()) }) };
var PropertiesService = { getScriptProperties: () => ({ getProperty: k => props[k] || null, setProperty: (k, v) => { props[k] = v; } }) };
let triggers = []; var ScriptApp = { getProjectTriggers: () => triggers.slice(), deleteTrigger: t => { triggers = triggers.filter(x => x !== t); },
  newTrigger: f => ({ timeBased: () => ({ after: () => ({ create: () => triggers.push({ getHandlerFunction: () => f }) }) }) }) };
var CacheService = { getScriptCache: () => ({ get: k => cache[k] || null, put: (k, v) => { cache[k] = v; }, remove: k => { delete cache[k]; } }) };
var LockService = { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) };
var ContentService = { MimeType: { JSON: 1 }, createTextOutput: t => ({ t, setMimeType() { return this; } }) };
var Utilities = { getUuid: () => (++uid).toString(16).padStart(32, '0'), formatDate: d => d.toISOString(), DigestAlgorithm: {}, Charset: {},
  computeDigest: (a, s) => { let h = 7; return Array.from({ length: 32 }, (_, i) => { for (const c of s) h = (h * 31 + c.charCodeAt(0) + i) | 0; return (h & 255) - 128; }); } };
load('core.js'); load('apps-script/Code.gs'); load('apps-script/Assets.gs'); load('apps-script/Push.gs');
var sent = [], pushCode = 201, UrlFetchApp = { fetch: (u, o) => { sent.push([u, o]); return { getResponseCode: () => pushCode }; } }; Utilities.sleep = () => {};
var Sheets = { Spreadsheets: { Values: { batchGet: (id) => { if (id !== 'S1') throw new Error('시트를 찾을 수 없음'); return { valueRanges: [{ values: [[46300, 'CMA', '출금', '', '', 0, 0, 'KRW', 1, 5000, 0, 0, '문자자동 10:00 잔액=1000'], ['2026-10-05', 'ISA', '입금']] }, { values: [['AAA', '가', 'KRW', '']] }, { values: [['2026-10-05', 'AAA', 1, 2, 3, 4], ['2026-10-05', 'IDX_SPX', 1, 2, 3, 4]] }] }; } } } };
let pass = 0, fail = 0; const ok = (n, v) => { if (v) pass++; else { fail++; print('✗ ' + n); } };
const post = o => JSON.parse(doPost({ postData: { contents: JSON.stringify(o) } }).t);
setup(); const token = props.NOTI_TOKEN, n = { action: 'notify', token, app: 'hana', title: '결제 1,500원', body: '코인엠', at: '2026-12-01T20:00:00+09:00' };
ok('틀린 토큰 거부', !post({ ...n, token: 'x' }).ok); ok('토큰 없음 거부', !post({ ...n, token: undefined }).ok);
ok('저장', post(n).ok); ok('재전송은 한 건', post(n).result === '이미 받은 알림'); ok('시각이 다르면 별개', post({ ...n, at: '2026-12-01T20:01:00+09:00' }).result === '저장했습니다');
ok('은행 자동 구분용 auto 허용', post({ ...n, app: 'auto', at: '2026-12-01T19:00:00+09:00' }).ok); ok('모르는 앱 거부', !post({ ...n, app: 'zzz' }).ok); ok('인증번호 저장 안 함', /저장하지/.test(post({ ...n, title: '인증번호 123456' }).result));
ok('시각이 없으면 표시', post({ ...n, at: '', title: '=HYPERLINK("x")' }).ok);
{ // 전송이 끊겼던 알림은 다음 알림과 함께 들어옴
  const count = () => sheets['알림'].r.length, L = (m, amt) => JSON.stringify({ title: `출금 ${amt}원`, subtitle: '', body: `카카오페이\n잔액 ${amt}`, at: `2026-12-03T19:0${m}:00+09:00` }), send = log => post({ action: 'notify', token, app: 'kb', log }), at0 = count();
  post({ action: 'notify', token, app: 'kb', ...JSON.parse(L(1, 5400)) });
  let q = send([L(1, 5400), L(2, 57000), L(3, 5000)].join('\n') + '\n'); ok('끊겼던 알림도 저장, 이미 받은 것은 그대로', q.added === 2 && count() === at0 + 3);
  q = send([L(1, 5400), L(2, 57000), L(3, 5000)].join('\r\n')); ok('같은 묶음을 다시 보내도 늘지 않음', q.ok && q.added === 0 && count() === at0 + 3);
  q = send([L(4, 100), '{깨진 줄', L(5, 200)].join('\n')); ok('깨진 줄이 있어도 나머지는 저장', q.added === 2 && q.bad === 1);
  ok('묶음도 토큰 필요', !post({ action: 'notify', token: 'x', app: 'kb', log: L(6, 1) }).ok && count() === at0 + 5);
  const blank = JSON.stringify({ title: '', subtitle: '', body: '', at: '' }); q = send([L(7, 300), ...Array(40).fill(blank)].join('\n')); ok('빈 줄이 많아도 밀린 알림이 묻히지 않음', q.added === 1 && q.bad === 0);
  let reads = 0; const gr = sheets['알림'].getRange; sheets['알림'].getRange = function (...a) { reads++; return gr.apply(this, a); }; q = send(Array.from({ length: 30 }, (_, i) => L(i % 10, 1000 + i)).join('\n')); delete sheets['알림'].getRange;
  ok('줄이 많아도 시트는 한 번만 읽음', q.added === 30 && reads === 1);
  sheets['알림'].r.splice(at0); }
ok('수식 방지', sheets['알림'].r.every(r => !/^[=+]/.test(r[3]) && !/^[=+]/.test(r[4])));
ok('PIN 없이 못 읽음', !post({ action: 'get' }).ok); const g = post({ action: 'get', pin: '123456' }); ok('읽기', g.ok && g.data.raws.length === 4 && g.data.raws.some(r => r.timeGuessed));
const id = g.data.raws[0].id; let s = post({ action: 'save', pin: '123456', items: [{ type: 'decide', id, value: { category: '생활비' } }, { type: 'rule', id: '', value: { match: '코인엠', category: '생활비' } }] });
ok('결정과 규칙 저장', s.data.decisions[id].category === '생활비' && s.data.rules.length === 1 && s.data.rules[0].id);
s = post({ action: 'save', pin: '123456', items: [{ type: 'decide', id, value: null }, { type: 'rule', id: s.data.rules[0].id, value: null }] }); ok('취소', !s.data.decisions[id] && !s.data.rules.length);
s = post({ action: 'save', pin: '123456', items: [{ type: 'manual', value: { amount: 5000, party: '현금 붕어빵', category: '식비', at: '2026-12-02T03:00:00Z' } }] }); ok('직접 입력', s.data.raws.some(r => r.app === 'manual' && r.entry.amount === 5000));
{ const id = 'c'.repeat(32), put = (amount, k) => post({ action: 'save', pin: '123456', items: [{ type: 'manual', id: k || id, value: { amount, party: '재시도', category: '식비', at: '2026-12-02T04:00:00Z' } }] }), mine = r => r.data.raws.filter(x => x.id === id).map(x => x.entry.amount);
  put(700); ok('다시 보낸 직접 입력은 한 건', mine(put(700)).join() === '700'); ok('고쳐서 다시 보내면 고친 값', mine(put(900)).join() === '900');
  ok('알림 원문은 덮어쓰지 않음', !put(1, g.data.raws[0].id).ok); ok('이상한 id 거부', !put(1, 'x').ok); }
const row = i => ({ id: i.toString(16).padStart(32, '0'), at: '2026-01-02T03:00:00Z', t: '지출', c: '식비', s: '', n: '=1+1', a: -1000 - i, p: '카드' }), rows = Array.from({ length: 1500 }, (_, i) => row(i));
ok('가져오기는 PIN 필요', !post({ action: 'import', rows }).ok);
s = post({ action: 'import', pin: '123456', rows }); ok('한꺼번에 가져오기', s.added === 1500 && s.data.old.length === 1500);
s = post({ action: 'import', pin: '123456', rows: [...rows, row(9999)] }); ok('다시 가져오면 새것만', s.added === 1 && s.data.old.length === 1501);
ok('가져온 내용도 수식 방지', sheets['과거내역'].r.every(r => !/^[=+]/.test(r[2])));
ok('잘못된 줄이 있으면 통째로 거부', !post({ action: 'import', pin: '123456', rows: [row(7777), { id: 'x' }] }).ok && post({ action: 'get', pin: '123456' }).data.old.length === 1501);
s = post({ action: 'importClear', pin: '123456' }); ok('가져온 것만 지우기', s.data.old.length === 0 && s.data.raws.length > 0);
ok('증권 시트를 안 정하면 비어 있음', post({ action: 'assets', pin: '123456' }).data === null);
props.ASSET_SHEET = 'S1'; const as = post({ action: 'assets', pin: '123456' }).data; ok('증권 시트 읽기', as.trades[0][0] === '2026-10-05' && as.trades.length === 2 && as.prices.length === 1 && as.prices[0][2] === 4);
ok('증권 시트도 PIN 필요', !post({ action: 'assets' }).ok);
props.ASSET_SHEET = 'X'; ok('증권 시트가 사라져도 가계부는 열림', !post({ action: 'assets', pin: '123456' }).ok && post({ action: 'get', pin: '123456' }).ok);
s = post({ action: 'save', pin: '123456', items: [{ type: 'asset', id: '', value: { name: '청약', group: 'save', amount: 100000 } }] }); ok('직접 적은 자산', s.data.assets.length === 1 && s.data.assets[0].amount === 100000 && s.data.assets[0].id);
ok('자산 값 확인', !post({ action: 'save', pin: '123456', items: [{ type: 'asset', id: '', value: { name: '', amount: 1 } }] }).ok);
s = post({ action: 'save', pin: '123456', items: [{ type: 'asset', id: s.data.assets[0].id, value: null }] }); ok('자산 지우기', s.data.assets.length === 0);
// 푸시
const hex = b => b.map(x => x.toString(16).padStart(2, '0')).join('');
ok('SHA-256', hex(WebPush.sha(WebPush.utf8('abc'))) === 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
{ // RFC 8291 부록 A의 예시와 한 글자도 다르지 않아야 함
  const q = [WebPush.unb64('DGv6ra1nlYgDCS1FRnbzlw'), WebPush.unb64('yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw')]; q[1][31]--; // scalar()가 1을 더하므로
  const c = WebPush.b64(WebPush.encrypt('When I grow up, I want to be a watermelon', 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4', 'BTBZMqHH6r4Tts7J_aSIgg', () => q.shift()));
  ok('표준 예시대로 암호화', c === 'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN');
}
const sub = { endpoint: 'https://web.push.apple.com/abc', keys: { p256dh: 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4', auth: 'BTBZMqHH6r4Tts7J_aSIgg' } }, pay = (at, t, b) => post({ ...n, at, title: t, body: b });
ok('푸시는 PIN 필요', !post({ action: 'pushOn', sub }).ok && !post({ action: 'pushKey' }).ok); const key = post({ action: 'pushKey', pin: '123456' }).key; ok('공개키는 켤 때마다 같음', key.length === 87 && key === post({ action: 'pushKey', pin: '123456' }).key);
pay('2026-12-03T09:00:00+09:00', '체크카드 결제 8,500원', '김밥천국'); ok('켠 기기가 없으면 안 보냄', !sent.length);
ok('아무 주소로나 보내지 않음', !post({ action: 'pushOn', pin: '123456', sub: { ...sub, endpoint: 'https://evil.example/push.apple.com/' } }).ok && !sent.length);
pushCode = 403; ok('시험 발송이 실패하면 저장 안 함', !post({ action: 'pushOn', pin: '123456', sub }).ok && !props.PUSH_SUBS); pushCode = 201;
ok('켜기', post({ action: 'pushOn', pin: '123456', sub }).ok && post({ action: 'pushOn', pin: '123456', sub }).ok && JSON.parse(props.PUSH_SUBS).length === 1);
const later = () => { const real = Date.now, t = real() + 20000; Date.now = () => t; sendLater(); Date.now = real; };
sent = []; const said = []; const enc = WebPush.encrypt; WebPush.encrypt = (t, ...a) => { said.push(JSON.parse(t)); return enc(t, ...a); };
const r1 = pay('2026-12-03T12:00:00+09:00', '체크카드 결제 8,500원', '김밥천국'); pay('2026-12-03T12:00:00+09:00', '체크카드 결제 8,500원', '김밥천국'); pay('2026-12-03T13:00:00+09:00', '체크카드 결제 18,900원', '쿠팡');
later(); ok('결제마다 한 번, 재전송은 조용히', said.length === 2); ok('분류를 알려줌', said[0].notification.title === '8,500원 · 식비' && said[0].notification.body === '김밥천국');
ok('애매하면 고르라고 함', said[1].notification.title === '18,900원 · 쿠팡' && /눌러서/.test(said[1].notification.body) && /\?ask=[0-9a-f]{32}$/.test(said[1].notification.navigate));
ok('단축어에는 내용을 돌려주지 않음', JSON.stringify(r1) === '{"ok":true,"result":"저장했습니다"}');
ok('보내는 형식', sent[0][1].headers['Content-Encoding'] === 'aes128gcm' && /^vapid t=.+\..+\..+, k=/.test(sent[0][1].headers.Authorization) && sent[0][1].payload.every(b => b >= -128 && b < 128));
{ // 출금 → 응답 → 3초 뒤 입금 → 예약 실행
  const say = (title, body) => { clock += 3000; return post({ action: 'notify', token, app: 'auto', title, body, at: new Date(clock).toISOString() }); }, real = Date.now, wait = Utilities.sleep;
  const go = () => { clock += 12000; sendLater(); }; // 첫 알림 15초 뒤
  let clock = Date.parse('2026-12-03T13:30:00+09:00'), slept = 0; Date.now = () => clock; Utilities.sleep = ms => { clock += ms; slept += ms; };
  const out = () => say('출금 100원', '홍*동님 12/03 13:30 123456-**-***789 토스홍길동 오픈뱅킹출금 100 잔액499,780');
  said.length = 0; out(); say('', '입금 100원 홍길동  잔액 640,000원\n12/03 13:30 163-******-12345');
  ok('폰을 기다리게 하지 않고 예약은 하나만', !slept && !said.length && triggers.length === 1);
  go(); ok('입금이 뒤따라오면 어디로 옮겼는지 한 번만', said.length === 1 && said[0].notification.title === '100원 · 국민은행 → 하나은행' && !triggers.length && props.PUSH_QUEUE === '[]');
  clock += 20 * 60000; said.length = 0; out(); go(); ok('짝이 없으면 물음', said.length === 1 && /눌러서/.test(said[0].notification.body));
  clock += 20 * 60000; said.length = 0; out(); clock += 6 * 60000; out(); go(); ok('예약이 멈췄어도 다음 알림이 되살림', said.length === 2 && triggers.length === 0);
  clock += 20 * 60000; said.length = 0; say('출금 8,500원', '홍*동님 12/03 13:30 123456-**-***789 김밥천국 FBS출금 8,500 잔액100,000');
  ok('분류가 정해진 출금은 바로 알림', said.length === 1 && said[0].notification.title === '8,500원 · 식비' && !triggers.length);
  clock += 20 * 60000; said.length = 0; say('출금 57,000원', '홍*동님 12/03 13:30 123456-**-***789 카카오페이 FBS출금 57,000 잔액43,000');
  ok('카카오페이로 나간 돈도 바로 물음', said.length === 1 && /눌러서/.test(said[0].notification.body) && !triggers.length);
  Date.now = real; Utilities.sleep = wait;
}
UrlFetchApp.fetch = () => { throw new Error('x'); }; ok('푸시가 실패해도 저장은 됨', pay('2026-12-03T14:00:00+09:00', '체크카드 결제 1,000원', '김밥천국').ok); later(); UrlFetchApp.fetch = () => ({ getResponseCode: () => 410 });
pay('2026-12-03T15:00:00+09:00', '체크카드 결제 1,000원', '김밥천국'); later(); ok('앱을 지운 기기는 빼기', props.PUSH_SUBS === '[]');
for (let i = 0; i < 5; i++) post({ action: 'get', pin: 'x' }); ok('5번 틀리면 잠금', /잠겼/.test(post({ action: 'get', pin: '123456' }).error));
print(`서버: ${pass}개 통과, ${fail}개 실패`); if (fail) throw new Error('테스트 실패');
