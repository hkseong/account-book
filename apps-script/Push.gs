/**
 * 홈 화면에 추가한 가계부 앱으로 푸시 보내기 (표준 Web Push: RFC 8291 암호화 + RFC 8292 서명).
 * 내용은 폰의 키로 암호화해서 보내므로 애플·구글 푸시 서버도 읽을 수 없다.
 * Apps Script에는 타원곡선과 AES가 없어서 WebPush 안에 직접 구현했다. 구글과 무관한 순수 함수라 tests/push.html에서 브라우저 암호 기능과 맞춰본다.
 *
 * 스크립트 속성: VAPID_KEY(서명용 비밀키, 처음 켤 때 만듦), PUSH_SUBS(알림을 켠 기기 목록), PUSH_QUEUE(곧 보낼 알림 id)
 */
var WebPush = (function () {
  // Apps Script는 1n 같은 표기를 읽지 못해서 BigInt()로 만들어 둠
  const [n0, n1, n2, n3, n4, n8, n96, n120, n127, n192, n224, n255, n256] = [0, 1, 2, 3, 4, 8, 96, 120, 127, 192, 224, 255, 256].map(BigInt);
  const P = n2 ** n256 - n2 ** n224 + n2 ** n192 + n2 ** n96 - n1, B = BigInt('0x5ac635d8aa3a93e7b3ebbd55769886bc651d06b0cc53b0f63bce3c3e27d2604b');
  const N = BigInt('0xffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551');
  const G = [BigInt('0x6b17d1f2e12c4247f8bce6e563a440f277037d812deb33a0f4a13945d898c296'), BigInt('0x4fe342e2fe1a7f9b8ee7eb4a7c0f9e162bce33576b315ececbb6406837bf51f5')];
  const mod = (a, m) => ((a % m) + m) % m;
  const inv = (a, m) => { let [x, y, u, v] = [mod(a, m), m, n1, n0]; while (x > n1) { const q = y / x; [x, y, u, v] = [y - q * x, x, v - q * u, u]; } return mod(u, m); };
  // 야코비안 좌표: 곱셈마다 역원을 구하지 않아 빠름
  const dbl = ([X, Y, Z]) => { if (!Z || !Y) return [n0, n1, n0]; const d = mod(Z * Z, P), g = mod(Y * Y, P), b = mod(X * g, P), a = mod(n3 * (X - d) * (X + d), P), x = mod(a * a - n8 * b, P); return [x, mod(a * (n4 * b - x) - n8 * g * g, P), mod((Y + Z) * (Y + Z) - g - d, P)]; };
  const add = (p, q) => { if (!p[2]) return q; if (!q[2]) return p; const z1 = mod(p[2] * p[2], P), z2 = mod(q[2] * q[2], P), u1 = mod(p[0] * z2, P), u2 = mod(q[0] * z1, P), s1 = mod(p[1] * q[2] * z2, P), s2 = mod(q[1] * p[2] * z1, P);
    if (u1 === u2) return s1 === s2 ? dbl(p) : [n0, n1, n0]; const h = mod(u2 - u1, P), r = mod(s2 - s1, P), h2 = mod(h * h, P), h3 = mod(h * h2, P), v = mod(u1 * h2, P), x = mod(r * r - h3 - n2 * v, P); return [x, mod(r * (v - x) - s1 * h3, P), mod(p[2] * q[2] * h, P)]; };
  const mul = (k, [x, y]) => { let r = [n0, n1, n0]; const p = [x, y, n1]; for (let i = n255; i >= n0; i--) { r = dbl(r); if ((k >> i) & n1) r = add(r, p); } const zi = inv(r[2], P), z2 = mod(zi * zi, P); return [mod(r[0] * z2, P), mod(r[1] * z2 * zi, P)]; };

  const big = b => b.reduce((s, x) => (s << n8) | BigInt(x), n0), bytes = (n, len) => { const o = Array(len).fill(0); for (let i = len - 1; i >= 0; i--) { o[i] = Number(n & n255); n >>= n8; } return o; };
  const point = b => { if (b.length !== 65 || b[0] !== 4) throw new Error('기기 키가 잘못됐습니다.'); const x = big(b.slice(1, 33)), y = big(b.slice(33)); if (x >= P || y >= P || mod(y * y - x * x * x + n3 * x - B, P)) throw new Error('기기 키가 잘못됐습니다.'); return [x, y]; };
  const raw = ([x, y]) => [4, ...bytes(x, 32), ...bytes(y, 32)];
  const utf8 = s => { const o = []; for (const ch of s) { const c = ch.codePointAt(0); if (c < 0x80) o.push(c); else if (c < 0x800) o.push(192 | c >> 6, 128 | c & 63); else if (c < 0x10000) o.push(224 | c >> 12, 128 | c >> 6 & 63, 128 | c & 63); else o.push(240 | c >> 18, 128 | c >> 12 & 63, 128 | c >> 6 & 63, 128 | c & 63); } return o; };
  const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
  const b64 = b => { let s = ''; for (let i = 0; i < b.length; i += 3) { const n = b[i] << 16 | (b[i + 1] || 0) << 8 | (b[i + 2] || 0); s += A[n >> 18] + A[n >> 12 & 63] + (i + 1 < b.length ? A[n >> 6 & 63] : '') + (i + 2 < b.length ? A[n & 63] : ''); } return s; };
  const unb64 = s => { const o = []; let n = 0, k = 0; for (const c of String(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')) { const v = A.indexOf(c); if (v < 0) throw new Error('기기 키가 잘못됐습니다.'); n = (n << 6 | v) & 0xffffff; k += 6; if (k >= 8) { k -= 8; o.push(n >> k & 255); } } return o; };

  // SHA-256의 상수는 소수의 세제곱근·제곱근 소수부
  const K = [], H0 = []; for (let n = 2; K.length < 64; n++) { let p = true; for (let i = 2; i * i <= n; i++) if (n % i === 0) { p = false; break; } if (p) { if (H0.length < 8) H0.push((Math.sqrt(n) % 1) * 2 ** 32 | 0); K.push((Math.cbrt(n) % 1) * 2 ** 32 | 0); } }
  const sha = m => { const h = H0.slice(), L = m.length, b = m.concat(0x80); while (b.length % 64 !== 56) b.push(0); b.push(...bytes(BigInt(L * 8), 8)); const R = (x, n) => x >>> n | x << 32 - n;
    for (let o = 0; o < b.length; o += 64) { const w = []; for (let i = 0; i < 64; i++) w[i] = i < 16 ? b[o + i * 4] << 24 | b[o + i * 4 + 1] << 16 | b[o + i * 4 + 2] << 8 | b[o + i * 4 + 3] : (R(w[i - 2], 17) ^ R(w[i - 2], 19) ^ w[i - 2] >>> 10) + w[i - 7] + (R(w[i - 15], 7) ^ R(w[i - 15], 18) ^ w[i - 15] >>> 3) + w[i - 16] | 0;
      let [a, c, d, e, f, g, i2, j] = h; for (let i = 0; i < 64; i++) { const t1 = j + (R(f, 6) ^ R(f, 11) ^ R(f, 25)) + (f & g ^ ~f & i2) + K[i] + w[i] | 0, t2 = (R(a, 2) ^ R(a, 13) ^ R(a, 22)) + (a & c ^ a & d ^ c & d) | 0; j = i2; i2 = g; g = f; f = e + t1 | 0; e = d; d = c; c = a; a = t1 + t2 | 0; } [a, c, d, e, f, g, i2, j].forEach((v, i) => { h[i] = h[i] + v | 0; }); }
    return h.flatMap(x => [x >>> 24, x >>> 16 & 255, x >>> 8 & 255, x & 255]); };
  const hmac = (k, m) => { const q = (k.length > 64 ? sha(k) : k).concat(Array(64).fill(0)).slice(0, 64); return sha(q.map(x => x ^ 0x5c).concat(sha(q.map(x => x ^ 0x36).concat(m)))); };

  const SB = (() => { const s = [99]; let p = 1, q = 1; do { p = (p ^ p << 1 ^ (p & 128 ? 0x11b : 0)) & 255; q ^= q << 1; q ^= q << 2; q ^= q << 4; q &= 255; if (q & 128) q ^= 9; const r = n => (q << n | q >> 8 - n) & 255; s[p] = q ^ r(1) ^ r(2) ^ r(3) ^ r(4) ^ 99; } while (p !== 1); return s; })();
  const X2 = a => (a << 1 ^ (a & 128 ? 0x1b : 0)) & 255;
  const aes = key => { const w = []; for (let i = 0; i < 4; i++) w.push(key.slice(i * 4, i * 4 + 4)); for (let i = 4, rc = 1; i < 44; i++) { let t = w[i - 1]; if (i % 4 === 0) { t = [SB[t[1]] ^ rc, SB[t[2]], SB[t[3]], SB[t[0]]]; rc = X2(rc); } w.push(w[i - 4].map((v, j) => v ^ t[j])); } const rk = r => w.slice(r * 4, r * 4 + 4).flat();
    return blk => { let s = blk.map((v, i) => v ^ rk(0)[i]); for (let r = 1; r <= 10; r++) { s = s.map((_, i) => SB[s[(i + 4 * (i % 4)) % 16]]); if (r < 10) s = s.map((v, i) => { const c = i - i % 4, a = s.slice(c, c + 4), k = i % 4; return X2(a[k]) ^ X2(a[(k + 1) % 4]) ^ a[(k + 1) % 4] ^ a[(k + 2) % 4] ^ a[(k + 3) % 4]; }); const k = rk(r); s = s.map((v, i) => v ^ k[i]); } return s; }; };
  const gcm = (key, iv, plain) => { const E = aes(key), h = big(E(Array(16).fill(0))), RR = BigInt(0xe1) << n120, ctr = n => [...iv, ...bytes(BigInt(n), 4)];
    const gm = x => { let z = n0, v = h; for (let i = n127; i >= n0; i--) { if ((x >> i) & n1) z ^= v; v = v & n1 ? v >> n1 ^ RR : v >> n1; } return z; };
    const out = []; for (let i = 0; i < plain.length; i += 16) { const k = E(ctr(i / 16 + 2)); plain.slice(i, i + 16).forEach((v, j) => out.push(v ^ k[j])); }
    let y = n0; for (let i = 0; i < out.length; i += 16) y = gm(y ^ big(out.slice(i, i + 16).concat(Array(16).fill(0)).slice(0, 16))); y = gm(y ^ BigInt(out.length * 8));
    const t = E(ctr(1)), g = bytes(y, 16); return out.concat(t.map((v, i) => v ^ g[i])); };

  const scalar = rnd => { const k = mod(big(rnd), N - n1) + n1; return k; };
  /** 본문 암호화. rnd: 안전한 난수 바이트를 n개 주는 함수 */
  function encrypt(text, p256dh, auth, rnd) {
    const ua = unb64(p256dh), a = unb64(auth), salt = rnd(16), d = scalar(rnd(32)), as = raw(mul(d, G)), shared = bytes(mul(d, point(ua))[0], 32);
    if (a.length !== 16) throw new Error('기기 키가 잘못됐습니다.');
    const ikm = hmac(hmac(a, shared), [...utf8('WebPush: info'), 0, ...ua, ...as, 1]), prk = hmac(salt, ikm), info = s => [...utf8('Content-Encoding: ' + s), 0, 1];
    return [...salt, 0, 0, 16, 0, 65, ...as, ...gcm(hmac(prk, info('aes128gcm')).slice(0, 16), hmac(prk, info('nonce')).slice(0, 12), [...utf8(text), 2])];
  }
  /** 보낸 곳이 나임을 증명하는 서명 */
  function vapid(priv, aud, sub, now, rnd) {
    const d = big(unb64(priv)), msg = b64(utf8('{"typ":"JWT","alg":"ES256"}')) + '.' + b64(utf8(JSON.stringify({ aud, exp: Math.floor(now / 1000) + 12 * 3600, sub }))), z = big(sha(utf8(msg)));
    let r, s; do { const k = scalar(rnd(32)); r = mod(mul(k, G)[0], N); s = mod(inv(k, N) * (z + r * d), N); } while (!r || !s);
    return `vapid t=${msg}.${b64([...bytes(r, 32), ...bytes(s, 32)])}, k=${pub(priv)}`;
  }
  const newKey = rnd => b64(bytes(scalar(rnd(32)), 32)), pub = priv => b64(raw(mul(big(unb64(priv)), G)));
  return { encrypt, vapid, newKey, pub, sha, b64, unb64, utf8 };
})();

const APP_URL = 'https://hkseong.github.io/account-book/';
/** 구글의 안전한 난수(UUID)를 섞어서 씀. Math.random은 예측할 수 있어서 쓰지 않음 */
function rnd_(n) { return WebPush.sha(WebPush.utf8([1, 2, 3, 4].map(() => Utilities.getUuid()).join())).slice(0, n); }
function prop_(k, v) { const p = PropertiesService.getScriptProperties(); if (v !== undefined) p.setProperty(k, v); return p.getProperty(k); }
const subs_ = () => JSON.parse(prop_('PUSH_SUBS') || '[]');

/** 앱에서 알림 켜기/끄기 (PIN 필요, Code.gs에서 확인) */
function pushAction_(req) {
  if (req.action === 'pushKey') return { ok: true, key: WebPush.pub(prop_('VAPID_KEY') || prop_('VAPID_KEY', WebPush.newKey(rnd_))) };
  const s = req.sub || {}, url = String(s.endpoint || '');
  if (!/^https:\/\/([a-z0-9-]+\.)*(push\.apple\.com|fcm\.googleapis\.com|push\.services\.mozilla\.com)\//.test(url) || url.length > 1000) throw new Error('지원하지 않는 푸시 주소입니다.');
  const rest = subs_().filter(x => x.endpoint !== url);
  if (req.action === 'pushOff') { prop_('PUSH_SUBS', JSON.stringify(rest)); return { ok: true }; }
  const me = { endpoint: url, p256dh: String((s.keys || {}).p256dh || ''), auth: String((s.keys || {}).auth || '') };
  const code = sendOne_(me, '알림이 켜졌어요', '돈이 나가면 이렇게 알려드릴게요', ''); // 실제로 가는지 확인하고 나서 저장
  if (code < 200 || code > 299) throw new Error('푸시를 보내지 못했습니다. (' + code + ')');
  prop_('PUSH_SUBS', JSON.stringify([...rest, me].slice(-5)));
  return { ok: true };
}
function sendOne_(s, title, body, id) {
  const notification = { title, body, navigate: APP_URL + (id ? '?ask=' + id : ''), lang: 'ko', dir: 'ltr', silent: false };
  const data = WebPush.encrypt(JSON.stringify({ web_push: 8030, notification }), s.p256dh, s.auth, rnd_);
  const res = UrlFetchApp.fetch(s.endpoint, { method: 'post', contentType: 'application/octet-stream', payload: data.map(b => b > 127 ? b - 256 : b), muteHttpExceptions: true,
    headers: { 'Content-Encoding': 'aes128gcm', TTL: '86400', Urgency: 'high', Authorization: WebPush.vapid(prop_('VAPID_KEY'), s.endpoint.match(/^https:\/\/[^/]+/)[0], APP_URL, Date.now(), rnd_) } });
  return res.getResponseCode();
}

const PAIR_WAIT = 15000;
const queue_ = q => JSON.parse(prop_('PUSH_QUEUE', q && JSON.stringify(q)) || '[]');
const timers_ = () => ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === 'sendLater');

/** 방금 저장한 알림을 폰에 알림. 여기서 실패해도 저장은 이미 끝난 뒤.
 *  분류가 정해졌으면 바로 보냄. 아직 모르는 은행 입출금만 상대 은행 알림이 뒤따라와 '내 계좌끼리'로 밝혀질 수 있어 나중에 보냄
 *  (카카오페이로 나간 돈은 짝이 될 수 없어 바로). 아이폰은 응답을 받아야 다음 단축어를 돌리므로 여기서 기다리면 뒤 알림도
 *  못 옴 → 줄만 세워 두고 바로 응답, 보내는 건 예약 실행(sendLater). 예약은 구글 사정으로 1~2분 늦게 돌기도 함 */
function pushFor_(list) {
  if (!subs_().length) return;
  const mayPair = n => { const e = Core.parse(n); return e.type === 'bank' && ['move', 'pay'].includes(e.kind) && e.party !== '카카오페이'; };
  const maybe = new Set(list.filter(mayPair).map(n => n.id)), wait = pushNow_(list.map(n => n.id), maybe);
  if (!wait.length) return;
  const now = Date.now();
  locked_(() => {
    const q = queue_(), stuck = q.some(x => now - x.t > 5 * 60000); // 예약이 실패해 남은 것
    queue_(q.concat(wait.map(id => ({ id, t: now }))));
    const old = timers_(); if (old.length && !stuck) return;
    old.forEach(t => ScriptApp.deleteTrigger(t));
    ScriptApp.newTrigger('sendLater').timeBased().after(PAIR_WAIT).create();
  });
}

/** 예약 실행: 받은 지 15초가 지난 것부터 보내고, 줄이 빌 때까지 반복 */
function sendLater() {
  locked_(() => timers_().forEach(t => ScriptApp.deleteTrigger(t)));
  for (let i = 0; i < 10; i++) {
    const ready = locked_(() => { const now = Date.now(), q = queue_(), r = q.filter(x => now - x.t >= PAIR_WAIT); if (r.length) queue_(q.filter(x => !r.includes(x))); return r; });
    if (ready.length) pushNow_(ready.map(x => x.id));
    const left = queue_(); if (!left.length) return;
    Utilities.sleep(Math.max(1000, PAIR_WAIT - (Date.now() - left[0].t)));
  }
}

/** @param maybe 아직 물어볼 상태면 보내지 않고 돌려줄 id들 */
function pushNow_(ids, maybe) {
  const all = readAll_(300), book = Core.build(all.raws, all.rules, all.decisions, [], [], all.assets), gone = [], wait = [];
  ids.forEach(id => {
    const r = Core.reply(book, id); if (r.ask && maybe && maybe.has(id)) { wait.push(id); return; } if (!r.show) return;
    subs_().forEach(s => { try { const c = sendOne_(s, r.show, r.ask ? '눌러서 분류를 골라주세요' : r.sub, id); if (c === 404 || c === 410) gone.push(s.endpoint); } catch (err) { console.log('푸시 실패: ' + err.message); } });
  });
  if (gone.length) prop_('PUSH_SUBS', JSON.stringify(subs_().filter(s => !gone.includes(s.endpoint)))); // 앱을 지운 기기
  return wait;
}
