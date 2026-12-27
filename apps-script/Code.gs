/**
 * Account Book - Apps Script (보관함 + API)
 * 알림은 해석하지 않고 원문 그대로 쌓는다. 해석은 화면(core.js)이 한다.
 * 결제 직후 푸시(Push.gs)의 문구만 서버에서 core.js와 같은 파일(Core.gs)로 만든다. 분류를 고치면 Core.gs도 새로 붙여넣고 배포할 것.
 *
 * 시트: 알림(원문, 절대 고치지 않음) / 규칙 / 결정 / 과거내역(파일과 CMA에서 가져온 것) / 자산(직접 적은 잔액)
 * 스크립트 속성: PIN(화면용), NOTI_TOKEN(단축어용, makeToken이 만듦), ASSET_SHEET(증권 시트 id, Assets.gs)
 *
 * 쓰기 권한은 이 시트 하나로만 제한한다. 다른 시트는 Assets.gs가 읽기만 한다 (appsscript.json).
 * @OnlyCurrentDoc
 */
const CODE_VERSION = '5';
const SHEETS = {
  noti: ['알림', ['id', '받은시각', '앱', '미리보기', '원본(JSON)']],
  rule: ['규칙', ['id', '원본(JSON)']],
  dec: ['결정', ['알림 id', '원본(JSON)']],
  old: ['과거내역', ['id', '시각', '미리보기', '원본(JSON)']],
  asset: ['자산', ['id', '원본(JSON)']],
};
const APP_KEYS = ['auto', 'hana', 'kb', 'hanacard', 'kbcard', 'kakaopay'];

/** 맨 위 함수: 편집기에서 실수로 실행을 눌러도 아무 일 없음 */
function 아무것도_안_함() { console.log('위 선택칸에서 실행할 함수를 고르세요.'); }

/** 최초 1회 실행: 시트를 만들고 단축어용 토큰을 로그에 보여줌. 이미 있으면 그대로 둠 */
function setup() {
  Object.keys(SHEETS).forEach(sheet_);
  const p = PropertiesService.getScriptProperties();
  if (!p.getProperty('NOTI_TOKEN')) makeToken();
  else console.log('토큰은 이미 있습니다. 새로 만들려면 makeToken을 실행하세요.');
  if (!p.getProperty('PIN')) console.log('프로젝트 설정 > 스크립트 속성에 PIN(6자리 이상)을 추가하세요.');
}
function makeToken() {
  const t = Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '');
  PropertiesService.getScriptProperties().setProperty('NOTI_TOKEN', t);
  console.log('단축어에 넣을 token: ' + t);
}

function doGet() { return ContentService.createTextOutput('Account Book API'); }

function doPost(e) {
  let out;
  try {
    const req = JSON.parse(e.postData.contents);
    out = req.action === 'notify' ? notify_(req) : userAction_(req);
  } catch (err) { out = { ok: false, error: err.message }; }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}

/** 단축어 → 알림 한 건 저장. 토큰은 쓰기 전용이라 새어 나가도 가계부를 읽을 수는 없음 */
function notify_(req) {
  const saved = PropertiesService.getScriptProperties().getProperty('NOTI_TOKEN');
  if (!saved || req.token !== saved) throw new Error('token이 맞지 않습니다.');
  return req.log ? backlog_(req) : receive_(req);
}

/** 폰에 쌓아 둔 최근 알림(한 줄에 JSON 하나)을 통째로 받음. 전에 전송이 끊긴 알림이 다음 전송과 함께 들어옴.
 *  이미 받은 줄은 id로 걸러지고, 깨진 줄이 있어도 나머지는 저장함. 내용이 빈 줄(직접 실행, 다시 보내기)은 세지 않음 */
function backlog_(req) {
  let bad = 0; const skip = err => { bad++; console.log('못 읽은 줄: ' + err.message); return null; };
  const lines = String(req.log).split(/\r?\n/).filter(l => l.trim()).map(l => { try { return JSON.parse(l); } catch (err) { return skip(err); } }).filter(x => x && (x.title || x.body)).slice(-30);
  const added = save_(lines.map(x => { try { return read_({ app: req.app, ...x }); } catch (err) { return skip(err); } }).filter(Boolean));
  return { ok: true, result: `새로 ${added}건 저장`, added, bad };
}

function receive_(req) {
  const n = read_(req); if (!n) return { ok: true, result: '인증 알림이라 저장하지 않음' };
  return { ok: true, result: save_([n]) ? '저장했습니다' : '이미 받은 알림' };
}

/** 받은 내용을 저장할 모양으로. 인증번호·로그인 알림은 저장하지 않음(null) */
function read_(req) {
  const app = String(req.app || '').trim().toLowerCase();
  if (!APP_KEYS.includes(app)) throw new Error('app 값은 ' + APP_KEYS.join(', ') + ' 중 하나여야 합니다.');
  const cut = s => String(s == null ? '' : s).normalize('NFC').slice(0, 1000);
  const n = { app, title: cut(req.title), subtitle: cut(req.subtitle), body: cut(req.body) };
  if (!n.title && !n.body) throw new Error('알림 내용이 비어 있습니다.');
  if (/인증\s*번호|OTP|일회용|비밀번호/i.test(n.title + n.subtitle + n.body)) return null;
  const t = new Date(req.at);
  n.timeGuessed = !req.at || isNaN(t); // 시각을 못 받으면 서버 시각을 쓰고 표시해 둠
  n.at = (n.timeGuessed ? new Date() : t).toISOString();
  // 같은 알림의 재전송만 걸러냄. 시각이 다르면 내용이 같아도 별개 거래(세탁기 두 번 등)
  n.id = hash_([app, n.at, n.title, n.subtitle, n.body].join('\u0001'));
  return n;
}

/** 아직 없는 알림만 저장하고 푸시. 줄이 여럿이어도 시트는 한 번만 읽음. @returns 새로 저장한 수 */
function save_(list) {
  if (!list.length) return 0;
  const fresh = locked_(() => {
    const sh = sheet_('noti'), last = sh.getLastRow(), from = Math.max(2, last - 499);
    const seen = new Set(last > 1 ? sh.getRange(from, 1, last - from + 1, 1).getValues().map(r => r[0]) : []);
    return list.filter(n => !seen.has(n.id) && seen.add(n.id)).map(n => { append_(sh, n); return n; });
  });
  if (fresh.length) try { pushFor_(fresh); } catch (err) { console.log('푸시 실패: ' + err.message); }
  return fresh.length;
}

function append_(sh, n) { sh.appendRow(line_(n)); }
function line_(n) {
  const local = Utilities.formatDate(new Date(n.at), 'Asia/Seoul', 'yyyy-MM-dd HH:mm:ss');
  // 미리보기는 '['로 시작해서 =, + 로 시작하는 알림 내용이 수식으로 실행되지 않음
  return [n.id, local, n.app, '[' + n.app + '] ' + [n.title, n.subtitle, n.body].filter(Boolean).join(' / '), JSON.stringify(n)];
}

/** 화면에서 오는 요청. 모두 PIN 필요. items에 여러 변경을 담아 한 번에 처리 */
function userAction_(req) {
  checkPin_(req.pin);
  if (req.action === 'assets') return { ok: true, data: readAssets_() }; // 따로 불러서 증권 쪽이 실패해도 가계부는 열림
  if (/^push/.test(req.action)) return pushAction_(req);
  if (req.action === 'import') { const added = locked_(() => import_(req.rows)); return { ok: true, added, data: readAll_() }; }
  if (req.action === 'importClear') locked_(() => { const sh = sheet_('old'), n = sh.getLastRow(); if (n > 1) sh.getRange(2, 1, n - 1, 4).clearContent(); });
  const items = req.items || [];
  if (!Array.isArray(items) || items.length > 50) throw new Error('요청이 잘못됐습니다.');
  if (items.length) locked_(() => items.forEach(change_));
  return { ok: true, data: readAll_() };
}

/** 과거 내역 저장. 이미 있는 id는 건너뛰므로 같은 파일을 다시 가져와도 늘지 않음 */
function import_(rows) {
  if (!Array.isArray(rows) || !rows.length || rows.length > 5000) throw new Error('가져올 내역은 1~5000건이어야 합니다.');
  const sh = sheet_('old'), n = sh.getLastRow(), have = {}, cut = s => String(s == null ? '' : s).slice(0, 100);
  if (n > 1) sh.getRange(2, 1, n - 1, 1).getValues().forEach(r => { have[r[0]] = 1; });
  const add = [];
  rows.forEach(r => {
    const at = new Date(r.at), a = +r.a;
    if (!/^[0-9a-f]{32}$/.test(r.id) || isNaN(at) || !a || !isFinite(a)) throw new Error('읽을 수 없는 내역이 있습니다.');
    if (have[r.id]) return;
    have[r.id] = 1;
    const v = { id: r.id, at: at.toISOString(), t: cut(r.t), c: cut(r.c), s: cut(r.s), n: cut(r.n), a, p: cut(r.p) };
    add.push([v.id, Utilities.formatDate(at, 'Asia/Seoul', 'yyyy-MM-dd HH:mm:ss'), '[' + v.t + '] ' + v.n + ' ' + a, JSON.stringify(v)]);
  });
  if (add.length) {
    const from = sh.getLastRow() + 1, short = from + add.length - 1 - sh.getMaxRows();
    if (short > 0) sh.insertRowsAfter(sh.getMaxRows(), short);
    sh.getRange(from, 1, add.length, 4).setNumberFormat('@').setValues(add);
  }
  return add.length;
}

function change_(it) {
  const id = String(it.id || '');
  if (it.type === 'decide') { // value가 null이면 결정 취소
    if (!/^[0-9a-f]{16,40}$/.test(id)) throw new Error('알림 id가 잘못됐습니다.');
    upsert_('dec', id, it.value);
  } else if (it.type === 'rule') {
    upsert_('rule', id || uid_(), it.value);
  } else if (it.type === 'asset') {
    if (it.value && (!it.value.name || !isFinite(+it.value.amount))) throw new Error('이름과 금액을 확인하세요.');
    upsert_('asset', id || uid_(), it.value);
  } else if (it.type === 'manual') {
    const v = it.value || {}, at = new Date(v.at), party = String(v.party || '').slice(0, 100);
    if (!(+v.amount > 0) || isNaN(at)) throw new Error('금액과 날짜를 확인하세요.');
    // 화면이 정한 id. 저장은 됐는데 답이 끊겨 다시 보내면 새 줄 대신 그 줄을 고쳐 씀
    if (id && !/^[0-9a-f]{32}$/.test(id)) throw new Error('내역 id가 잘못됐습니다.');
    const n = { id: id || uid_(), app: 'manual', at: at.toISOString(), title: party, subtitle: '', body: '',
      entry: { dir: v.dir === 'in' ? 'in' : 'out', amount: +v.amount, party, category: String(v.category || '').slice(0, 30) } };
    const sh = sheet_('noti'), last = sh.getLastRow(), from = Math.max(2, last - 499), at0 = !id || last < 2 ? -1 : sh.getRange(from, 1, last - from + 1, 1).getValues().findIndex(r => r[0] === id);
    if (at0 < 0) append_(sh, n);
    else if (sh.getRange(from + at0, 3).getValues()[0][0] === 'manual') sh.getRange(from + at0, 1, 1, 5).setValues([line_(n)]);
    else throw new Error('내역 id가 겹칩니다.');
  } else throw new Error('알 수 없는 요청: ' + it.type);
}

/** recent를 주면 최근 알림만, 과거내역은 빼고 읽음 (푸시 문구용) */
function readAll_(recent) {
  const rows = k => { const sh = sheet_(k), n = sh.getLastRow(), from = recent && k === 'noti' ? Math.max(2, n - recent + 1) : 2; return n < 2 ? [] : sh.getRange(from, 1, n - from + 1, sh.getLastColumn()).getValues(); };
  const parse = s => { try { return JSON.parse(s); } catch (e) { return null; } };
  const decisions = {};
  rows('dec').forEach(r => { const v = parse(r[1]); if (v) decisions[r[0]] = v; });
  return {
    raws: rows('noti').map(r => parse(r[4])).filter(Boolean),
    rules: rows('rule').map(r => { const v = parse(r[1]); return v && Object.assign(v, { id: String(r[0]) }); }).filter(Boolean),
    assets: rows('asset').map(r => { const v = parse(r[1]); return v && Object.assign(v, { id: String(r[0]) }); }).filter(Boolean),
    old: recent ? [] : rows('old').map(r => parse(r[3])).filter(Boolean),
    decisions, version: CODE_VERSION,
  };
}

function upsert_(k, id, value) {
  const sh = sheet_(k), n = sh.getLastRow();
  const i = n < 2 ? -1 : sh.getRange(2, 1, n - 1, 1).getValues().findIndex(r => String(r[0]) === id);
  if (value == null) { if (i >= 0) sh.deleteRow(i + 2); return; }
  const json = JSON.stringify(value);
  if (json.length > 5000 || json[0] !== '{') throw new Error('저장할 값이 잘못됐습니다.');
  if (i >= 0) sh.getRange(i + 2, 2).setValue(json); else sh.appendRow([id, json]);
}

function checkPin_(pin) {
  const saved = PropertiesService.getScriptProperties().getProperty('PIN');
  if (!saved) throw new Error('스크립트 속성에 PIN이 없습니다.');
  const cache = CacheService.getScriptCache(), fails = +(cache.get('pinFails') || 0);
  if (fails >= 5) throw new Error('PIN을 5회 틀려 10분간 잠겼습니다.');
  if (String(pin) !== saved) { cache.put('pinFails', String(fails + 1), 600); throw new Error('PIN이 틀렸습니다. (' + (fails + 1) + '/5)'); }
  if (fails) cache.remove('pinFails');
}

function sheet_(k) {
  const [name, head] = SHEETS[k], ss = SpreadsheetApp.getActive();
  let sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
    sh.getRange(1, 1, sh.getMaxRows(), head.length).setNumberFormat('@'); // id·시각이 숫자나 날짜로 바뀌지 않게
    sh.getRange(1, 1, 1, head.length).setValues([head]).setFontWeight('bold');
    sh.setFrozenRows(1);
  }
  return sh;
}
/** 잠금을 풀기 전에 시트에 바로 반영. 안 그러면 동시에 도는 다른 요청이 방금 쓴 줄을 못 볼 수 있음 */
function locked_(fn) { const l = LockService.getScriptLock(); l.waitLock(15000); try { const v = fn(); SpreadsheetApp.flush(); return v; } finally { l.releaseLock(); } }
function uid_() { return Utilities.getUuid().replace(/-/g, ''); }
function hash_(s) {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, s, Utilities.Charset.UTF_8).slice(0, 16).map(b => ('0' + (b & 255).toString(16)).slice(-2)).join('');
}
