/**
 * Account Book 핵심 로직 (화면·구글과 무관한 순수 함수)
 * 알림 원문 + 규칙 + 내가 내린 결정 → 가계부. 매번 원문부터 다시 계산하므로 파서를 고치면 지난 알림도 새로 해석된다.
 *
 * 하나·국민은행의 계좌이체 입출금은 실제 문구로 확인했다. 체크카드 결제와 카카오페이는 아직 못 봐서 공통 단어(결제/출금/잔액…)로 읽는다.
 * 실제 알림이 쌓이면 tests/run.js에 예시를 추가하고 여기를 다듬을 것.
 */
(function (root) {
  'use strict';

  const CATEGORIES = [
    ['식비', '🍚'], ['카페·편의점', '☕'], ['생활비', '🧺'], ['쇼핑', '🛍️'], ['교통', '🚌'], ['주거', '🏠'],
    ['구독·통신', '📱'], ['여가', '🎬'], ['건강', '💊'], ['교육', '📚'], ['경조사·선물', '🎁'], ['기타', '📎'],
  ].map(([name, icon]) => ({ name, icon }));
  // 예전 분류 이름으로 저장된 규칙과 결정은 읽을 때 새 이름으로 바꿈
  const RENAMED = { '카페·간식': '카페·편의점', '편의점·마트': '카페·편의점', '생활·세탁': '생활비', '문화·여가': '여가' };
  const nowName = v => !v || typeof v !== 'object' ? v : { ...v, ...(RENAMED[v.category] ? { category: RENAMED[v.category] } : {}), ...(v.split ? { split: v.split.map(nowName) } : {}) };
  // 고정비는 분류가 아니라 표시. 이미 정해져 있어 줄이기 어려운 돈 (매달 나가지 않아도 됨)
  const isFixed = e => e.dir === 'out' && !e.hidden && (e.category === '주거' || e.category === '구독·통신' || /할부|보험|월세/.test(e.name + e.party));

  // 앱 이름표(단축어에서 보내는 값) → 화면 이름. type: bank=계좌, card=카드, wallet=카카오페이
  const APPS = {
    hana: { name: '하나은행', type: 'bank' }, kb: { name: '국민은행', type: 'bank' },
    hanacard: { name: '하나카드', type: 'card' }, kbcard: { name: '국민카드', type: 'card' },
    kakaopay: { name: '카카오페이', type: 'wallet' }, manual: { name: '직접 입력', type: 'manual' },
    bs: { name: '뱅크샐러드', type: 'import' }, // 파일로 가져온 과거 내역
    auto: { name: '은행', type: 'bank' }, // 단축어 하나로 여러 은행을 받을 때. 계좌번호 모양으로 은행을 알아냄
  };

  // 이름만으로는 실제 가게를 알 수 없는 결제대행사
  const PG = /토스페이먼츠|나이스페이|NICE|이니시스|KCP|다날|페이코|네이버페이|카카오페이|헥토|세틀뱅크|갤럭시아|페이레터|KSNET|KICC|스마트로|한국정보통신|PAYU|나이스_?결제/i;
  const KAKAO = /카카오\s*페이(?!손(해|\s|$))|kakao\s*pay|카카오머니/i; // '카카오페이손(해보험)'은 카카오페이로 옮긴 돈이 아니라 보험료
  const TRANSIT = /티머니|마이비|캐시비|이즐|시내버스|지하철/;
  const CARD_BILL = /카드\s*대금|(하나|국민|KB)\s*카드(?!.*(결제|승인))/i;
  const INVEST = /증권|적금|예금|청약|펀드/;

  // 온갖 것을 파는 곳. 가게 이름으로는 분류를 알 수 없어서 결제할 때마다 물음 (배달·구독처럼 용도가 정해진 이름은 빼고)
  const MIXED = /쿠팡|쿠페이|11번가|십일번가|지마켓|G마켓|옥션|위메프|티몬|알리익스프레스|ALIEXPRESS|테무|TEMU|아마존|AMAZON|네이버\s?(페이|쇼핑|파이낸셜)|에스에스지|SSG|당근(페이|마켓)|인터넷쇼핑몰|토스\s?쇼핑|카카오톡?\s?쇼핑|(?<!스)마트(?!\s?24)|코스트코|트레이더스|GS\s?(수퍼|더프레시)|^(주식회사|\(주\))?\s*카카오$/i;
  const mixed = party => MIXED.test(party) && !/이츠|멤버십|플레이|웹서비스|WEB\s*SERVICES|AWS/i.test(party);

  const KEYWORDS = [
    ['주거', /기숙사비|월세|관리비|관리단|전기요금|한국전력|도시가스|가스요금|수도요금/i],
    ['생활비', /다이소|세탁|페이오티|런드리|워시|빨래|미용|헤어/i],
    ['카페·편의점', /스타벅스|투썸|이디야|메가(엠지씨)?커피|컴포즈|빽다방|커피|카페|베이커리|파리바게|뚜레쥬르|던킨|배스킨|디저트|CU\b|씨유|GS\s?25|지에스\s?25|GSPay|세븐일레븐|코리아세븐|이마트\s?24|미니스톱|편의점|코레일유통/i],
    ['교통', /택시|카카오\s?T\b|코레일(?!유통)|KTX|SRT|버스|지하철|티머니|고속|주유|쏘카|항공|철도|전기차|자동차환|주차/i],
    ['구독·통신', /(와우|네이버\S*)\s?멤버십|넷플릭스|NETFLIX|유튜브|YOUTUBE|스포티파이|SPOTIFY|APPLE|애플|멜론|디즈니|티빙|웨이브|SKT|SK텔레콤|\bKT(?=\d{6}|\b)|LG\s?U|(?<!정보)통신|OPENAI|CLAUDE|ANTHROPIC|GOOGLE/i],
    ['쇼핑', /쿠팡(?!이츠)|11번가|지마켓|무신사|올리브영|네이버쇼핑|유니클로|오늘의집/i],
    ['식비', /배달의민족|우아한형제|요기요|쿠팡이츠|식당|김밥|국밥|치킨|피자|버거|맥도날드|롯데리아|분식|갈비|고기|삼겹|초밥|스시|라멘|학식|푸드|푸디스트|반점|마라/i],
    ['건강', /약국|병원|의원|치과|안과|피트니스|헬스|짐\b/i],
    ['여가', /CGV|메가박스|롯데시네마|노래|PC방|피씨방|볼링|STEAM|스팀|XSOLLA|티켓|인터파크/i],
    ['교육', /서점|교보|예스24|알라딘|인쇄|복사|학원|강의|등록금/i],
  ];

  const DAY = 864e5, MIN = 6e4;
  const norm = s => String(s == null ? '' : s).normalize('NFC').replace(/\r/g, '').replace(/[ \t\u00a0\u3000]+/g, ' ').trim();
  const keyOf = s => norm(s).replace(/\s+/g, '').toLowerCase();
  const num = s => +String(s).replace(/,/g, '');
  const won = n => Math.round(n).toLocaleString('ko-KR') + '원';

  /** 한국 시간 기준 날짜 조각 (기기 시간대와 무관) */
  function kst(at) {
    const d = new Date(new Date(at).getTime() + 9 * 36e5), p = n => String(n).padStart(2, '0');
    const y = d.getUTCFullYear(), m = p(d.getUTCMonth() + 1), day = p(d.getUTCDate());
    return { ym: `${y}-${m}`, date: `${y}-${m}-${day}`, day: d.getUTCDate(), hour: d.getUTCHours(), time: `${p(d.getUTCHours())}:${p(d.getUTCMinutes())}`, dow: d.getUTCDay() };
  }
  const daysIn = ym => new Date(Date.UTC(+ym.slice(0, 4), +ym.slice(5, 7), 0)).getUTCDate();
  const shiftYm = (ym, n) => { const d = new Date(Date.UTC(+ym.slice(0, 4), +ym.slice(5, 7) - 1 + n, 1)); return d.toISOString().slice(0, 7); };

  // ───────── 알림 한 건 해석 ─────────
  const NOISE = [
    /(현대|삼성|신한|롯데|우리|비씨|BC|농협|NH|하나|국민|KB)?\s?(체크)?카드\s?(출금|결제|승인|사용)/g,
    /\[[^\]]*(발신|은행|카드|페이|알림)[^\]]*\]/g, /(KB)?국민은행|하나은행|KB국민(체크|카드)?|(하나|국민)(체크)?카드|카카오페이머니|KB스타뱅킹|하나원큐|KB\s?Pay/gi,
    /잔액\s*:?\s*[\d,]+\s*원?/g, /누적\s*(금액)?\s*:?\s*[\d,]+\s*원?/g,
    /\d{4}[-./]\d{1,2}[-./]\d{1,2}|\d{1,2}[/.]\d{1,2}(?=\s|$)|\d{1,2}월\s?\d{1,2}일/g, /\d{1,2}:\d{2}(:\d{2})?/g,
    /[\d*]{2,}[-*][\d*-]*\*[\d*-]*|\d{2,}-\d{2,}-\d{2,}/g, /\(\d{3,4}\)/g, /[가-힣]\*[가-힣]?\s?님?/g,
    /(USD|EUR|JPY|CNY|GBP)\s*[\d,.]+/g, /-?[\d,]+\s*원/g, /\b\d{1,3}(,\d{3})+\b/g, /\d+\s*개월(\s*할부)?/g,
    /체크카드|신용카드|스마트폰|인터넷뱅킹|전자금융|오픈뱅킹|타행|당행|입출금|자동이체|일시불|할부|해외|국내/g,
    /(결제|승인|취소|출금|입금|이체|송금|환불|사용|완료|성공|안내|알림|내역)(이|가|을|를)?\s*(되었|됐|완료|했)?(습니다|어요|습니다\.)?/g,
  ];

  function partyOf(text) {
    const segs = text.split(/\n|\||⎸|·|\/(?!\d)/).map(s => {
      NOISE.forEach(re => { s = s.replace(re, ' '); });
      return s.replace(/\(\s*\)/g, ' ').replace(/^[\s:()\-,.!~]+|[\s:(\-,.!~]+$/g, '').replace(/\s+/g, ' ').trim();
    }).filter(s => /[가-힣A-Za-z]{2,}/.test(s) || /^[A-Z]{2}\b/.test(s));
    return segs.sort((a, b) => b.length - a.length)[0] || '';
  }

  // 계좌번호 모양 (일부가 *로 가려져 옴): 하나 3-6-5, 국민 6-2-6
  const ACCOUNTS = [['hana', /(?<![\d*-])[\d*]{3}-[\d*]{6}-[\d*]{5}(?![\d*-])/], ['kb', /(?<![\d*-])[\d*]{6}-[\d*]{2}-[\d*]{6}(?![\d*-])/]];
  function accountOf(text) {
    for (const [app, re] of ACCOUNTS) { const m = text.match(re); if (m) return { app, acct: m[0] }; }
    return null;
  }

  /** @returns kind: pay 결제 / move 입출금·송금 / charge 충전 / cancel 취소 / skip 거래 아님 / unread 읽지 못함 */
  function parse(raw) {
    const text = [raw.title, raw.subtitle, raw.body].map(norm).filter(Boolean).join('\n'), acc = accountOf(text);
    let app = APPS[raw.app] ? raw.app : 'auto';
    if (app === 'auto' && acc) app = acc.app;
    const type = APPS[app].type;
    const base = { id: raw.id, at: raw.at, app, type, acct: acc ? acc.acct : '', dir: 'out', amount: 0, balance: null, party: '', person: false, cur: null, months: 0 };
    if (type === 'manual') {
      const m = raw.entry || {};
      return { ...base, kind: 'pay', dir: m.dir === 'in' ? 'in' : 'out', amount: +m.amount || 0, party: norm(m.party), manualCat: m.category || '' };
    }
    if (!text) return { ...base, kind: 'unread' };
    if (/인증\s*번호|OTP|일회용|로그인|비밀번호/i.test(text)) return { ...base, kind: 'skip', why: '인증·보안 알림' };
    if (/\(광고\)|이벤트|혜택|쿠폰/.test(text) && !/출금|입금|승인|결제\s*(완료|되)/.test(text)) return { ...base, kind: 'skip', why: '광고' };
    if (/거절|결제\s*실패|한도\s*초과|잔액\s*부족/.test(text)) return { ...base, kind: 'skip', why: '승인되지 않은 결제' };

    const bal = text.match(/잔액\s*:?\s*([\d,]+)/);
    const rest = text.replace(/(잔액|누적\s*(금액)?)\s*:?\s*[\d,]+\s*원?/g, ' ');
    const fx = rest.match(/(USD|EUR|JPY|CNY|GBP)\s*([\d,.]+)/);
    const amt = rest.match(/([\d,]*\d)\s*원/) || rest.match(/(?:출금|입금|결제|승인|이체|송금|취소)\s*:?\s*([\d,]*\d)(?![\d:/*-])/) || rest.match(/\b(\d{1,3}(?:,\d{3})+)\b/);
    const amount = amt ? num(amt[1]) : 0;
    const out = { ...base, amount, balance: bal ? num(bal[1]) : null, months: +(rest.match(/(\d+)\s*개월/) || [])[1] || 0 };
    if (!amount && fx) out.cur = { code: fx[1], amount: num(fx[2]) };
    if (!amount && !fx) return { ...out, kind: 'unread' };

    if (type === 'wallet') {
      const to = rest.match(/([^\s\n]+?)\s?님(?:에게|께)/), from = rest.match(/([^\s\n]+?)\s?님(?:이|으로부터|에게서)/);
      if (/충전/.test(rest) && !/결제/.test(rest)) return { ...out, kind: 'charge', dir: 'in' };
      if (/에게서|받았|받으|입금|도착/.test(rest) || (from && /보냈|보내/.test(rest))) return { ...out, kind: 'move', dir: 'in', party: ((from || [])[1] || partyOf(rest)), person: true };
      if (to || /송금|보냈/.test(rest)) return { ...out, kind: 'move', party: ((to || [])[1] || partyOf(rest)), person: true };
    }
    const kakaoParty = KAKAO.test(rest);
    out.party = partyOf(type === 'wallet' ? rest.replace(new RegExp(KAKAO.source, 'gi'), ' ') : rest) || (kakaoParty ? '카카오페이' : '');
    if (amount) out.party = out.party.replace(new RegExp(`\\s${amount}$`), ''); // '토스홍길동 100'처럼 쉼표 없는 금액이 이름 뒤에 남는 경우
    if (type === 'bank' && kakaoParty) out.party = '카카오페이';
    if (/취소|환불/.test(rest)) return { ...out, kind: 'cancel', dir: 'in' };
    if (/입금/.test(rest) && type === 'bank' && amount === 1) return { ...out, kind: 'move', dir: 'in', verify: true }; // 1원 계좌 인증일 수 있음. build에서 짝이 없을 때만 무시
    if (/입금/.test(rest)) return { ...out, kind: 'move', dir: 'in' };
    if (/결제|승인/.test(rest) || (/체크카드/.test(rest) && !/출금|이체/.test(rest))) return { ...out, kind: 'pay' };
    if (/출금|이체|송금/.test(rest)) return { ...out, kind: 'move' };
    return { ...out, kind: 'unread' };
  }

  // ───────── 분류 ─────────
  function ruleFits(r, party, amount, hour, dir, at) {
    if (r.until && at && new Date(at) > new Date(r.until)) return false; // '모르겠어요'는 그때까지의 내역에만 적용
    if ((r.dir || 'out') !== (dir || 'out')) return false;
    const m = keyOf(r.match), p = keyOf(party);
    if (r.starts ? !m || !p.startsWith(m) : m !== p) return false; // starts: '삼성화12005'처럼 뒤에 달마다 다른 번호가 붙는 이름
    if (r.min != null && amount < r.min) return false;
    if (r.max != null && amount > r.max) return false;
    if (r.from != null && r.to != null) { // 22~2시처럼 자정을 넘는 구간도 허용
      const inside = r.from <= r.to ? hour >= r.from && hour <= r.to : hour >= r.from || hour <= r.to;
      if (!inside) return false;
    }
    return true;
  }
  const ruleWeight = r => (r.min != null || r.max != null ? 1 : 0) + (r.from != null ? 1 : 0);

  function classify(party, amount, hour, rules, dir, at) {
    const hit = rules.filter(r => ruleFits(r, party, amount, hour, dir, at));
    if (hit.length) {
      const top = Math.max(...hit.map(ruleWeight)), best = hit.filter(r => ruleWeight(r) === top);
      const last = best[best.length - 1];
      if (new Set(best.map(r => r.category + '|' + (r.name || '') + '|' + !!r.hide)).size > 1) return { category: '', reason: '규칙이 겹쳐요', guess: last.category };
      return { category: last.category, name: last.name || '', by: '내 규칙', hide: !!last.hide, why: last.why || '', parts: last.split || null, fixed: last.fixed, rule: true };
    }
    if (dir === 'in') return { category: '' };
    if (!party) return { category: '', reason: '사용처가 알림에 없어요' };
    const many = mixed(party), kw = KEYWORDS.find(([, re]) => re.test(party)); // '쿠팡_KICC'처럼 가게와 대행사가 같이 오면 가게로 판단
    if (many) return { category: kw ? kw[0] : '', by: '이름으로 추정', reason: '여러 가지를 파는 곳이에요. 무엇을 샀나요?', mixed: true };
    if (!kw && PG.test(party)) return { category: '', reason: '결제대행사 이름만 보여요' };
    return kw ? { category: kw[0], by: '이름으로 추정' } : { category: '', reason: '처음 보는 곳이에요' };
  }

  /** 받은 돈이 어느 결제의 정산인지 후보를 고름. 확정은 하지 않음 */
  function settleCandidates(income, entries) {
    const t = +new Date(income.at);
    return entries.filter(e => e.dir === 'out' && !e.hidden && !e.done && !e.group && e.share >= income.amount && t > +new Date(e.at) && t - new Date(e.at) <= 14 * DAY && !e.person)
      .map(e => {
        const days = (t - new Date(e.at)) / DAY;
        let fit = 0, note = '';
        for (let k = 2; k <= 30; k++) {
          const one = e.amount / k;
          for (let j = 1; j < (k > 10 ? 2 : k); j++) { // j명 몫을 받은 경우. 10원·100원 단위 반올림 허용
            if (Math.abs(income.amount - one * j) <= Math.max(10, one * j * 0.01)) { const s = 1 / (1 + (k - 2) * 0.12 + (j - 1) * 0.1); if (s > fit) { fit = s; note = `${k}명 중 ${j}명 몫`; } }
          }
        }
        const group = /식비|카페|여가|교통/.test(e.category) ? 0.25 : 0;
        return { id: e.id, score: fit + group + Math.max(0, 0.6 - days * 0.1), note };
      }).filter(c => c.score >= 0.5).sort((a, b) => b.score - a.score).slice(0, 4);
  }

  // ───────── 뱅크샐러드 파일 ─────────
  const NET = '송금·정산'; // 사람끼리 주고받은 돈. 보낸 돈은 더하고 받은 돈은 빼서 실제로 쓴 만큼만 남김
  const BS_CAT = { 식비: '식비', '술/유흥': '식비', '카페/간식': '카페·편의점', 교통: '교통', 자동차: '교통', 온라인쇼핑: '쇼핑', '패션/쇼핑': '쇼핑', '문화/여가': '여가', '여행/숙박': '여가', '의료/건강': '건강', '교육/학습': '교육', '경조/선물': '경조사·선물', 생활: '생활비', '주거/통신': '주거', '뷰티/미용': '생활비' };
  const BS_SUB = { 편의점: '카페·편의점', 마트: '생활비', 생필품: '생활비', '가구/가전': '쇼핑', 화장품: '쇼핑', 서비스구독: '구독·통신', 앱스토어: '구독·통신', 휴대폰: '구독·통신', 인터넷: '구독·통신', 항공권: '교통' };
  const BS_WEAK = /^(금융|미분류|자동차|이체|현금)$|결제\/충전|생활서비스|항공권/; // 뱅크샐러드 분류보다 가게 이름이 더 믿을 만한 곳

  /** 같은 거래면 언제 다시 가져와도 같은 id (32자리 16진수) */
  function idOf(s) {
    return [0x811c9dc5, 0x1b873593, 0xcc9e2d51, 0x9e3779b9].map(h => {
      for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
      h = Math.imul(h ^ (h >>> 16), 0x85ebca6b); h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
      return ((h ^ (h >>> 16)) >>> 0).toString(16).padStart(8, '0');
    }).join('');
  }

  /** '가계부 내역' 시트의 줄들 → 저장할 기록. 엑셀 날짜(한국 시간)를 실제 시각으로 바꿈 */
  function fromBanksalad(rows) {
    const h = rows.findIndex(r => r && ['날짜', '시간', '타입', '내용', '금액', '결제수단'].every(k => r.includes(k)));
    if (h < 0) throw new Error('뱅크샐러드 가계부 내역이 아니에요.');
    const at = k => rows[h].indexOf(k), I = { d: at('날짜'), h: at('시간'), t: at('타입'), c: at('대분류'), s: at('소분류'), n: at('내용'), a: at('금액'), u: at('화폐'), p: at('결제수단') };
    const seen = {}, out = []; let bad = 0;
    rows.slice(h + 1).forEach(r => {
      if (!r || r[I.d] == null) return;
      const a = +r[I.a], day = +r[I.d], cur = r[I.u] || 'KRW';
      if (!(day > 0) || !isFinite(a) || cur !== 'KRW') { bad++; return; }
      if (!a) return;
      const x = { at: new Date((Math.round((day + (+r[I.h] || 0)) * 86400) - 25569 * 86400 - 9 * 3600) * 1000).toISOString(), t: norm(r[I.t]), c: norm(r[I.c]), s: norm(r[I.s]), n: norm(r[I.n]), a, p: norm(r[I.p]) };
      const k = [x.at, x.a, x.p, x.n].join('\u0001'); seen[k] = (seen[k] || 0) + 1; // 같은 초의 같은 결제 두 번도 구분
      out.push({ id: idOf(k + '\u0001' + seen[k]), ...x });
    });
    return { rows: out, bad };
  }

  /**
   * 가져온 줄 정리 → { rows: 가계부에 쓸 줄, logs: 은행별 실제 잔액 }
   * 은행에서 받은 내역은 거래 뒤 잔액(b)이 있음. 뱅크샐러드가 시작된 날부터는 같은 거래가 양쪽에 있으므로 은행 쪽은 잔액만 씀.
   * 뱅크샐러드는 간편결제 한 건을 똑같은 줄로 두 번 내보내기도 해서 하나만 남김 (은행 내역과 대조해 확인함)
   */
  function tidyOld(old, decisions) {
    const T = r => +new Date(r.at), logs = {}, seen = {}, file = (old || []).filter(r => r.b == null && r.s !== '증권'), start = file.length ? kst(Math.min(...file.map(T))).date : '9999';
    (old || []).forEach(r => { if (r.b != null) (logs[r.p] = logs[r.p] || []).push({ t: T(r), v: r.b, a: r.a, i: r.i || 0 }); });
    Object.values(logs).forEach(l => l.sort((x, y) => x.t - y.t || x.i - y.i));
    const twin = r => r.a < 0 && /간편결제/.test(r.p) ? [r.at, r.a, r.p, r.n].join('\u0001') : r.id;
    (old || []).forEach(r => { const k = twin(r); if (!seen[k] || (!(decisions || {})[seen[k]] && (decisions || {})[r.id])) seen[k] = r.id; });
    return { rows: (old || []).filter(r => seen[twin(r)] === r.id && (r.b == null || kst(r.at).date < start)), logs };
  }

  /** 통장 이름 → 은행 이름. 뱅크샐러드는 은행이 아니라 상품 이름을 적음('저축예금'은 하나은행 통장). 적금과 청약은 그대로 */
  const SAVE = '저축·투자', saveOf = s => /청약/.test(s) ? '주택청약' : /적금/.test(s) ? '적금' : '';
  const bankOf = p => saveOf(p) ? saveOf(p) : /국민|KB/i.test(p) ? '국민은행' : /하나|^저축예금$/.test(p) ? '하나은행' : /토스뱅크/.test(p) ? '토스뱅크' : '';
  /** 이름에서 '토스 홍길동'의 토스처럼 보낸 앱을 뗌 */
  const bare = n => keyOf(String(n).replace(/^(토스|토뱅|카카오페이)\s+/, ''));
  /** 내 계좌 사이를 옮긴 돈 한 줄. 쓴 돈이 아니라 보여주기만 함. ids: 이 줄로 합쳐진 거래들 */
  function transfer(x, from, to, ids, by) {
    const k = kst(x.at);
    return { id: x.id, at: x.at, date: k.date, ym: k.ym, time: k.time, dow: k.dow, dir: 'out', kind: 'move', amount: x.amount, share: x.amount, party: x.party, name: `${from} → ${to}`, note: '', category: '', settled: [], status: 'ok', hidden: true, move: true, by: by || '계좌 이동', ids };
  }

  /** 가져온 기록 해석. 몇백 건을 하나씩 묻지 않고, 모르는 상대는 묶어서 한 번만 물음 */
  function buildOld(old, rules, decisions, sec) {
    const internal = [], moves = [], used = new Set(), groups = {}, L = old.map(r => ({ ...r, T: +new Date(r.at), amt: Math.abs(r.a), out: r.a < 0 })).sort((a, b) => a.T - b.T);
    const drop = (r, why) => { used.add(r.id); internal.push({ id: r.id, at: r.at, app: 'bs', dir: r.out ? 'out' : 'in', amount: r.amt, party: r.n, why }); };
    // 1) 내 계좌 사이를 오간 두 줄
    L.forEach((r, i) => {
      for (let j = i + 1; j < L.length && !used.has(r.id) && L[j].T - r.T <= 3 * MIN; j++) {
        const q = L[j];
        if (used.has(q.id) || q.a !== -r.a || q.p === r.p || (r.t !== '이체' && q.t !== '이체')) continue;
        if (r.c !== '내계좌이체' && q.c !== '내계좌이체' && !/예금|적금|저축|청약/.test((r.out ? q : r).p)) continue;
        drop(r, '내 계좌끼리 이체'); drop(q, '내 계좌끼리 이체');
        const [o, i] = r.out ? [r, q] : [q, r], from = bankOf(o.p), to = bankOf(i.p);
        if (from && to) moves.push(transfer({ id: o.id, at: o.at, amount: o.amt, party: o.n }, from, to, [o.id, i.id], saveOf(from + to) && SAVE));
      }
    });
    // 2) 결제와 그 취소
    L.filter(r => r.t === '지출' && !r.out).forEach(r => {
      const p = L.filter(q => !used.has(q.id) && q.t === '지출' && q.out && q.amt === r.amt && q.n === r.n && Math.abs(q.T - r.T) <= 30 * DAY).sort((a, b) => Math.abs(a.T - r.T) - Math.abs(b.T - r.T))[0];
      if (p) { drop(p, '취소된 결제'); drop(r, '결제 취소'); }
    });
    // 3) 같은 사람과 같은 금액이 며칠 안에 오가면 잠깐 빌렸다 갚은 돈
    const who = r => bare(r.n), human = r => r.t === '이체' && r.c === '이체' && !KAKAO.test(r.n) && !(decisions[r.id] || {}).group;
    L.filter(r => human(r) && !r.out).forEach(r => {
      const q = L.filter(x => !used.has(x.id) && human(x) && x.out && x.amt === r.amt && who(x) === who(r) && Math.abs(x.T - r.T) <= 7 * DAY)[0];
      if (q && !used.has(r.id)) { drop(q, '빌렸다 갚은 돈'); drop(r, '빌렸다 갚은 돈'); }
    });
    // 상대별로 묶어 물음. 비상금에서 보낸 돈은 받는 사람을 몰라 이름이 모두 같으므로 한 건씩
    const ask = (x, r, reason) => { if (x.group) return; const k = x.dir + keyOf(r.n) + (r.s === '증권' ? r.id : ''), g = groups[k] = groups[k] || { key: k, party: r.n, dir: x.dir, list: [], reason, one: r.s === '증권' }; g.list.push(x); };
    const entries = L.filter(r => !used.has(r.id)).map(r => {
      const k = kst(r.at), d = decisions[r.id] || {}, dir = r.out ? 'out' : 'in';
      const x = { id: r.id, at: r.at, date: k.date, ym: k.ym, time: k.time, hour: k.hour, dow: k.dow, app: 'bs', pay: r.p, dir, kind: r.t === '이체' ? 'move' : 'pay', amount: r.amt, share: r.amt, party: r.n, name: d.name || (r.n === '송금 내역' && KAKAO.test(r.p) ? '카카오페이 송금' : r.n), done: !!d.done, person: false, cur: null, months: 0, src: [r.id], category: '', by: '', status: 'ok', hidden: false, note: d.note || '', settled: [] };
      const hide = by => { x.hidden = true; x.by = by; return x; };
      // 한쪽만 적힌 이체. 반대쪽이 증권 계좌면 그 이름을, 모르면 모르는 대로 적음
      const moved = (by, side) => {
        const f = side ? null : (sec || []).find(f => f.dir !== dir && f.amount === r.amt && Math.abs(new Date(f.at) - r.T) <= 10 * MIN);
        const me = bankOf(r.p) || r.p, other = side || (f ? f.acct : /^토뱅\s/.test(r.n) ? '토스뱅크' : '내 다른 계좌');
        x.move = true; if (!d.name) x.name = r.out ? `${me} → ${other}` : `${other} → ${me}`;
        return hide(by);
      };
      const cat = (c, by) => { x.category = c; x.by = by; return x; };
      if (d.hidden) return hide('제외함');
      if (d.group) { x.group = d.group; if (!r.out) return cat(NET, '묶음 정산'); }
      if (d.settles) { x.settles = d.settles; return cat('정산', '정산'); }
      if (d.income) return cat('수입', '직접 지정');
      if (d.category) { if (!r.out && d.category === NET) x.offset = true; return cat(d.category, '직접 지정'); }
      const c = classify(r.n, r.amt, k.hour, rules, dir, r.at);
      if (c.rule) {
        if (c.name && !d.name) x.name = c.name;
        if (c.hide) return hide(c.why || '내 규칙');
        if (c.parts) x.parts = c.parts;
        if (c.fixed != null) x.fixed = c.fixed;
        if (!r.out && c.category === NET) x.offset = true;
        return cat(c.category, '내 규칙');
      }
      if (r.out && (/^\d{10,}$/.test(r.n) || /\d+-\d+회차$/.test(r.n))) return moved(SAVE, /회차$/.test(r.n) ? '주택청약' : '적금'); // 자동이체
      if (r.c === '내계좌이체' && KAKAO.test(r.p)) return moved('내 계좌로 이체', '내 은행 계좌');
      if (r.c === '내계좌이체') return moved('내 계좌로 이체', KAKAO.test(r.n) ? '카카오페이' : '');
      if (r.t === '수입') {
        if (/카드/.test(r.n)) return hide('카드 취소로 돌려받은 돈'); // 카드 쪽에 취소로 이미 있음
        if (/환불/.test(r.n)) { x.offset = true; return cat('쇼핑', '환불'); }
        return cat('수입', '뱅크샐러드');
      }
      if (r.t === '이체') {
        if (KAKAO.test(r.n)) return moved('카카오페이로 옮긴 돈', '카카오페이'); // 쓴 내역은 카카오페이 쪽에 있음
        if (CARD_BILL.test(r.n)) { x.bill = true; return hide('카드대금'); }
        if (r.out && c.category) return cat(c.category, c.by);
        if (!r.out && /^(저축|투자|현금)$/.test(r.c)) return cat('수입', '입금');
        if (!r.out && r.n === '입금 내역' && r.amt < 1000) return cat('수입', '예금 이자');
        x.person = true; x.offset = !r.out; cat(NET, '사람끼리 송금');
        if (!KAKAO.test(r.p)) ask(x, r, r.out ? '보낸 돈이에요. 무엇이었나요?' : '받은 돈이에요. 무엇이었나요?');
        return x;
      }
      if (r.n === '송금 내역') { x.person = true; return cat(NET, '사람끼리 송금'); }
      if (!r.out) x.offset = true; // 짝을 못 찾은 환불은 그 분류에서 뺌
      if (PG.test(r.n) && /결제\/충전|카드/.test(r.s) && !c.category) { x.vague = true; if (r.out) ask(x, r, '결제대행사 이름만 남아 있어요. 어디였나요?'); return x; }
      const weak = BS_WEAK.test(r.c) || BS_WEAK.test(r.s);
      return weak && c.category ? cat(c.category, c.by) : cat(BS_SUB[r.s] || BS_CAT[r.c] || '기타', '뱅크샐러드');
    });
    const asks = Object.values(groups).map(g => ({ ...g, n: g.list.length, total: g.list.reduce((s, e) => s + e.amount, 0) })).filter(g => g.one || g.total >= 5e4 || g.n >= 10).sort((a, b) => b.total - a.total);
    asks.forEach(g => g.list.forEach(e => { if (e.kind === 'move') { e.hidden = true; e.by = '확인 전'; e.offset = false; e.category = ''; } }));
    return { entries, internal, asks, moves };
  }

  /** 알림과 파일에 같은 거래가 있으면 한쪽만 남김. 내가 손댄 알림과 물어볼 알림(쿠팡 등)이 우선, 아니면 정보가 많은 파일 쪽 */
  function overlap(ev, old, decisions, rules) {
    const gone = new Set(), taken = new Set();
    if (!old.length) return gone;
    ev.filter(e => ['pay', 'move', 'cancel', 'charge'].includes(e.kind) && e.type !== 'manual' && e.amount).forEach(e => {
      const near = old.filter(r => !taken.has(r.id) && Math.abs(r.a) === e.amount && (r.a < 0) === (e.dir === 'out') && Math.abs(new Date(r.at) - e.t) <= 5 * MIN)
        .sort((a, b) => ((b.t === '이체') - (a.t === '이체')) * (e.kind === 'move' ? 1 : -1) || Math.abs(new Date(a.at) - e.t) - Math.abs(new Date(b.at) - e.t));
      if (!near.length) return;
      if (decisions[e.id] || (e.dir === 'out' && classify(e.party, e.amount, kst(e.at).hour, rules, 'out', e.at).mixed)) { const a = near[0], b = near.find(r => (r.t === '이체') !== (a.t === '이체')); [a, b].forEach(r => { if (r) { gone.add(r.id); taken.add(r.id); } }); }
      else { gone.add(e.id); taken.add(near[0].id); }
    });
    return gone;
  }

  /** 알림 원문이나 가져온 줄에 이 글자들 중 하나가 있는지 (공백 무시) */
  const mentions = (r, words) => { const t = keyOf([r.title, r.subtitle, r.body, r.n].filter(Boolean).join(' ')); return words.some(w => keyOf(w).length >= 2 && t.includes(keyOf(w))); };

  /** 묶음 정산: 여러 결제와 주고받은 돈을 한 덩어리로 봄. 나간 돈 - 받은 돈 = 내가 쓴 돈.
   *  내가 쓴 돈은 결제한 날과 분류에 금액 비율대로 나눠 담고, 돌려준 돈과 받은 돈은 0원으로 둠. 결제보다 더 썼을 때만 보낸 돈에도 담음 */
  function pool(g, entries) {
    const list = entries.filter(e => e.group === g.id), outs = list.filter(e => e.dir === 'out'), ins = list.filter(e => e.dir === 'in');
    list.forEach(e => { e.hidden = e.move = e.offset = false; if (e.ask === 'send' || (!e.category && e.status !== 'review')) { e.category = NET; e.status = 'ok'; delete e.ask; delete e.reason; } });
    const paid = sum(outs), got = ins.reduce((s, e) => s + e.amount, 0), net = paid - got, buys = outs.filter(e => e.category !== NET), room = sum(buys);
    const spread = (l, total) => { const all = sum(l); let run = 0, given = 0; l.forEach(e => { run += e.share; const upto = all ? Math.round(total * run / all) : 0; e.share = upto - given; given = upto; }); };
    spread(outs.filter(e => e.category === NET), Math.max(0, net - room)); spread(buys, Math.min(Math.max(0, net), room));
    ins.forEach((e, i) => { e.share = i === ins.length - 1 && net < 0 ? -net : 0; e.offset = e.share > 0; }); // 아직 덜 쓴 돈은 받은 돈으로 남음
    return { ...g, list, paid, got, net };
  }

  const tidy = n => String(n || '').replace(/[\s(]*FBS$/, ''); // 국민은행 알림에서 이름 뒤에 붙는 글자
  /** 두 이름이 같은 곳인지. 'same' 같음 / 'near' 한쪽이 다른 쪽을 품음 / 'unknown' 이름이 없거나 결제대행사라 모름 / '' 다름 */
  function alike(a, b) {
    const x = keyOf(tidy(a)), y = keyOf(tidy(b));
    if (x && x === y) return 'same';
    if (!x || !y || PG.test(a) || PG.test(b)) return 'unknown';
    return x.length > 1 && y.length > 1 && (x.includes(y) || y.includes(x)) ? 'near' : '';
  }
  const PERSON = /^[가-힣]{2,4}$/;
  // '취소'라는 말 없이 입금으로 돌아오는 환불. 카드사·결제대행사 이름으로 오고, 뒤에 사람 이름이 붙으면 그 사람이 보낸 돈
  const EASY = /PAYCO|간편결제|[가-힣]페이(?!스)/i, REFUNDER = new RegExp(`카드|PAYCO|${PG.source}`, 'i');
  const refunder = n => REFUNDER.test(n) && !/캐시백|포인트/.test(n) && !PERSON.test(n.replace(new RegExp(`(현대|하나|국민|신한|삼성|롯데|우리|농협|비씨)?(${REFUNDER.source})|[^가-힣]`, 'gi'), ''));
  /** 이 입금이 취소된 결제의 환불일 수 있을 때, 금액이 똑같은 앞선 결제들. 이름이 같은 것 먼저, 그다음 가까운 것 */
  function cancelCandidates(c, entries) {
    const t = +new Date(c.at), same = e => /same|near/.test(alike(e.party, c.party)), any = c.kind === 'cancel' || !tidy(c.party) || refunder(c.party), seen = new Set();
    return entries.filter(e => e.dir === 'out' && !e.hidden && (e.whole || e.amount) === c.amount && t >= +new Date(e.at) && t - new Date(e.at) <= 60 * DAY && (any || same(e)) && !seen.has(e.id) && seen.add(e.id))
      .sort((a, b) => same(b) - same(a) || new Date(b.at) - new Date(a.at)).slice(0, 4).map(e => ({ id: e.id }));
  }

  /** 알림(+ 가져온 과거 내역) 전체 → 가계부. sec: 증권 계좌 입출금(assets.js의 flows). 내 은행과 오간 돈을 알아보는 데만 씀.
   *  saving: 직접 적은 자산 [{ name, feed }]. feed(이체에 찍히는 글자)가 알림에 있으면 지출이 아니라 그 자산으로 간 저축 */
  function build(raws, rules, decisions, old, sec, saving) {
    const bags = Object.entries(decisions || {}).filter(([, v]) => v && v.group && Array.isArray(v.ids)).map(([id, v]) => ({ id, name: v.group, done: !!v.done, ids: v.ids }));
    decisions = { ...decisions }; bags.forEach(g => g.ids.forEach(k => { decisions[k] = { ...decisions[k], group: g.id, hidden: false }; }));
    rules = (rules || []).map(nowName); old = tidyOld(old, decisions).rows; decisions = Object.fromEntries(Object.entries(decisions || {}).map(([k, v]) => [k, nowName(v)]));
    const ev = raws.map(parse).sort((a, b) => new Date(a.at) - new Date(b.at) || (a.id < b.id ? -1 : 1));
    ev.forEach(e => { e.t = +new Date(e.at); e.src = [e.id]; const d = decisions[e.id]; if (d && d.amount > 0) { e.amount = d.amount; if (e.kind === 'unread') { e.kind = 'pay'; } } });
    if (saving && saving.length) { const byRaw = {}; raws.forEach(r => { byRaw[r.id] = r; }); ev.forEach(e => { const o = e.type === 'bank' && e.dir === 'out' && saving.find(o => mentions(byRaw[e.id], o.feed || [])); e.saving = o ? saveOf(o.name) || o.name : ''; }); }
    const gaps = findGaps(ev); // 아래에서 금액을 줄이기 전에
    const skipped = ev.filter(e => e.kind === 'skip'), unread = ev.filter(e => e.kind === 'unread' && !(decisions[e.id] || {}).hidden);
    const gone = overlap(ev, old.filter(r => r.s !== '증권'), decisions, rules);
    // 비상금(CMA)에서 나가 저장해 둔 돈이 내 은행이나 다른 증권 계좌에 들어온 것으로 나중에 밝혀진 경우
    const inner = new Set((sec || []).filter(f => f.inner).map(f => f.id)), came = ev.filter(e => e.type === 'bank' && e.dir === 'in').map(e => ({ t: e.t, amount: e.amount })).concat(old.filter(r => r.s !== '증권' && r.a > 0).map(r => ({ t: +new Date(r.at), amount: r.a })));
    old.filter(r => r.s === '증권').forEach(r => { if (inner.has(r.id) || came.some(x => x.amount === -r.a && Math.abs(x.t - new Date(r.at)) <= 10 * MIN)) gone.add(r.id); });
    const past = buildOld(old.filter(r => !gone.has(r.id)), rules, decisions, sec);
    let live = ev.filter(e => !['skip', 'unread'].includes(e.kind) && !gone.has(e.id));
    const used = new Set(), internal = past.internal, moves = past.moves;
    const self = new Set(old.filter(r => r.c === '내계좌이체').map(r => bare(r.n)).filter(n => /^[가-힣]{2,4}$/.test(n) && !KAKAO.test(n))); // 내 이름
    const drop = (e, why) => { used.add(e.id); internal.push({ ...e, why }); };
    const nearest = (e, pool, ok, win) => pool.filter(x => x !== e && !used.has(x.id) && Math.abs(x.t - e.t) <= win && ok(x)).sort((a, b) => Math.abs(a.t - e.t) - Math.abs(b.t - e.t))[0];

    // 1) 카드 승인 + 계좌 출금 = 한 건. 정보가 많은 승인 쪽을 남김. 이름이 같은 출금이 먼저이고, 늦게 와도(30분) 알아봄.
    //    금액만 같고 이름이 다르면 따로 보낸 돈일 수 있어 합치지 않고 물음
    const buys = live.filter(e => e.kind === 'pay' && e.type !== 'wallet' && e.type !== 'manual' && e.amount), taken = (p, x) => x.kind === 'move' && x.dir === 'out' && x.type === 'bank' && x.amount === p.amount && x.party !== '카카오페이';
    const join = (p, w) => { if (!w) return; p.joined = true; p.src.push(w.id); if (!p.party) p.party = w.party; drop(w, '카드 승인과 같은 거래'); };
    buys.forEach(p => join(p, nearest(p, live, x => taken(p, x) && /same|near/.test(alike(p.party, x.party)), 30 * MIN)));
    buys.filter(p => !p.joined).forEach(p => join(p, nearest(p, live, x => taken(p, x) && alike(p.party, x.party) === 'unknown', 5 * MIN)));
    buys.filter(p => !p.joined).forEach(p => { const w = nearest(p, live, x => taken(p, x), 5 * MIN); if (w) w.doubt = p.party; });

    // 2) 내 은행끼리 옮긴 돈. 양쪽에 서로 다른 사람 이름이 찍혔으면(내 이름은 빼고) 남과 주고받은 별개의 두 건
    const strangers = (o, i) => { const a = bare(o.party), b = bare(i.party); return a !== b && PERSON.test(a) && PERSON.test(b) && !self.has(a) && !self.has(b); };
    live.filter(e => e.kind === 'move' && e.dir === 'out' && e.type === 'bank' && !used.has(e.id) && e.party !== '카카오페이').forEach(o => {
      const i = nearest(o, live, x => x.kind === 'move' && x.dir === 'in' && x.type === 'bank' && (x.app !== o.app || (x.acct && o.acct && x.acct !== o.acct)) && x.amount === o.amount && x.party !== '카카오페이' && !strangers(o, x), 10 * MIN);
      if (!i) return;
      drop(o, '내 계좌끼리 이체'); drop(i, '내 계좌끼리 이체'); if (alike(o.party, i.party)) [o, i].forEach(x => { const n = bare(x.party); if (PERSON.test(n)) self.add(n); });
      moves.push(transfer(o, APPS[o.app].name, o.app === i.app ? `${APPS[i.app].name} 다른 계좌` : APPS[i.app].name, [o.id, i.id]));
    });

    live.filter(e => e.verify && !used.has(e.id)).forEach(e => { used.add(e.id); skipped.push({ ...e, kind: 'skip', why: '1원 계좌 인증' }); });

    // 2-1) 내 은행과 내 증권 계좌 사이
    (sec || []).forEach(f => {
      const w = nearest({ t: +new Date(f.at) }, live, x => x.kind === 'move' && x.type === 'bank' && x.dir !== f.dir && x.amount === f.amount && x.party !== '카카오페이' && !decisions[x.id], 10 * MIN);
      if (w) { drop(w, '내 증권 계좌와 이체'); const b = APPS[w.app].name; moves.push(transfer(w, w.dir === 'out' ? b : f.acct, w.dir === 'out' ? f.acct : b, [w.id])); }
    });

    // 3) 카카오페이: 은행→페이 출금은 실제 사용 내역과 짝지음. 자동충전이 만 원 단위로 되는 경우도 처리
    let wallet = 0;
    live.forEach(e => {
      if (used.has(e.id)) return;
      // 카카오페이에서 빼 온 돈은 은행에 내 이름으로 찍힘
      if (e.type === 'bank' && e.kind !== 'cancel' && (e.party === '카카오페이' || (e.dir === 'in' && e.amount <= wallet && self.has(bare(e.party)) && !decisions[e.id]))) {
        if (e.dir === 'out') {
          const u = nearest(e, live, x => x.type === 'wallet' && x.dir === 'out' && !x.funded && (x.amount === e.amount || (e.amount % 1e4 === 0 && x.amount < e.amount && e.amount - x.amount < 1e4)), 10 * MIN);
          if (u) { u.funded = true; u.src.push(e.id); wallet += e.amount; drop(e, '카카오페이로 옮긴 돈'); }
        } else if (wallet > 0) {
          const covered = Math.min(wallet, e.amount); wallet -= covered;
          if (covered === e.amount) drop(e, '카카오페이에서 옮긴 돈'); else e.amount -= covered;
        }
      } else if (e.type === 'wallet') {
        if (e.kind === 'charge') drop(e, '충전');
        else if (e.dir === 'in') wallet += e.amount;
        else wallet = Math.max(0, wallet - e.amount);
      }
    });

    // 4) 취소는 같은 가게의 앞선 결제(체크카드는 은행 출금으로도 옴)를 지움. 일부만 취소했으면 그만큼 뺌. 가게가 다르면 지우지 않고 물음.
    //    지운 결제는 '취소됨'으로 남겨 두고(undo) 되돌릴 수 있게 함. decisions의 cancels: 결제 id면 그 결제를, false면 취소가 아님
    const undone = [], undo = new Map();
    const before = (c, win) => live.filter(x => !used.has(x.id) && !undo.has(x.id) && (x.kind === 'pay' || x.type === 'bank') && x.dir === 'out' && x.type !== 'manual' && x.t <= c.t && c.t - x.t <= win);
    const cancel = (p, c) => { undo.set(p.id, c); drop(c, '결제 취소'); undone.push(c); };
    live.filter(e => e.amount && !used.has(e.id) && (decisions[e.id] || {}).cancels == null).forEach(c => {
      if (c.kind === 'cancel') {
        if (undone.some(x => x.app !== c.app && x.amount === c.amount && c.t - x.t <= 30 * MIN && alike(x.party, c.party))) return drop(c, '이미 뺀 취소'); // 카드와 은행이 같은 취소를 따로 알림
        const past = before(c, 60 * DAY), full = past.filter(x => x.amount === c.amount), by = k => full.filter(x => alike(x.party, c.party) === k).pop();
        const p = by('same') || by('near') || (full.length === 1 && full[0].kind === 'pay' && by('unknown'));
        if (p) return cancel(p, c);
        const part = !decisions[c.id] && past.filter(x => x.amount > c.amount && alike(x.party, c.party) === 'same').pop();
        if (part) { part.amount -= c.amount; part.back = (part.back || 0) + c.amount; part.src.push(c.id); drop(c, '일부 취소'); undone.push(c); }
        return;
      }
      // '취소'라는 말이 없는 입금. 금액이 우연히 같을 수 있어 확실할 때만 지우고 나머지는 물음(cancelCandidates)
      if (c.kind !== 'move' || c.dir !== 'in' || c.type !== 'bank' || decisions[c.id] || (!REFUNDER.test(c.party) && PERSON.test(bare(tidy(c.party)))) || KAKAO.test(c.party)) return;
      const full = before(c, 60 * DAY).filter(x => x.amount === c.amount && x.app.startsWith(c.app) && !(x.acct && c.acct && x.acct !== c.acct) && !['group', 'hidden'].some(k => (decisions[x.id] || {})[k])), day = full.filter(x => c.t - x.t <= DAY);
      const p = !REFUNDER.test(c.party) ? full.filter(x => /same|near/.test(alike(x.party, c.party))).pop() : refunder(c.party) && day.length === 1 && (EASY.test(day[0].party) || PG.test(day[0].party)) && day[0];
      if (p) cancel(p, c);
    });

    // 5) 분류
    let entries = live.filter(e => !used.has(e.id)).map(e => {
      const k = kst(e.at), d = decisions[e.id] || {};
      const x = { id: e.id, at: e.at, date: k.date, ym: k.ym, time: k.time, hour: k.hour, dow: k.dow, app: e.app, dir: e.dir, kind: e.kind, amount: e.amount, share: e.amount,
        party: e.party, name: d.name || e.party || APPS[e.app].name, done: !!d.done, person: e.person, cur: e.cur, months: e.months, src: e.src, back: e.back || 0, category: '', by: '', status: 'ok', hidden: false, note: d.note || '', settled: [] };
      if (d.hidden) { x.hidden = true; x.by = '제외함'; return x; }
      if (d.group) x.group = d.group;
      if (!x.amount) { x.status = 'review'; x.ask = 'amount'; x.reason = `${e.cur.code} ${e.cur.amount} 결제예요. 원화 금액을 알려주세요`; return x; }
      if (e.dir === 'in') {
        if (d.group) { x.category = NET; x.by = '묶음 정산'; return x; }
        if (d.settles) { x.settles = d.settles; x.by = '정산'; x.category = '정산'; return x; }
        if (d.income) { x.category = '수입'; x.by = '직접 지정'; return x; }
        if (d.category === NET) { x.category = NET; x.by = '직접 지정'; x.offset = true; return x; }
        if (e.kind === 'pay') { x.category = '수입'; x.by = '직접 입력'; return x; }
        if (/급여|월급|장학|연구비|인건비|이자/.test(e.party)) { x.category = '수입'; x.by = '이름으로 추정'; return x; }
        const c = classify(e.party, e.amount, k.hour, rules, 'in', e.at);
        if (c.rule) { if (c.name && !d.name) x.name = c.name; if (c.hide) { x.hidden = true; x.by = '내 규칙'; } else { x.category = c.category; x.by = '내 규칙'; x.offset = c.category === NET; } return x; }
        x.status = 'review'; x.ask = 'income'; x.reason = e.kind === 'cancel' ? '짝이 되는 결제를 못 찾은 취소예요' : '정산받은 돈인가요?'; return x;
      }
      const own = classify(e.party, e.amount, k.hour, rules, 'out', e.at);
      if (own.hide && !d.category) { x.hidden = true; x.by = own.why || '내 규칙'; return x; }
      if (own.parts && !d.category) x.parts = own.parts;
      if (own.fixed != null) x.fixed = own.fixed;
      const save = e.type === 'bank' && e.kind === 'move' && !CARD_BILL.test(e.party) ? saveOf(e.party) : '';
      if ((e.saving || save) && !d.category) { x.hidden = true; x.move = true; x.by = SAVE; if (!d.name) x.name = `${APPS[e.app].name} → ${save || e.saving}`; return x; }
      if (e.type === 'bank' && e.kind === 'move' && !d.category && (CARD_BILL.test(e.party) || INVEST.test(e.party))) {
        x.hidden = true; x.bill = CARD_BILL.test(e.party); x.by = x.bill ? '카드대금' : SAVE; return x;
      }
      if (d.category) { x.category = d.category; x.by = '직접 지정'; }
      else if (e.manualCat) { x.category = RENAMED[e.manualCat] || e.manualCat; x.by = '직접 입력'; }
      else if (e.doubt && !own.rule) { x.status = 'review'; x.ask = 'category'; x.reason = `${e.doubt} 결제와 금액이 같아요. 따로 보낸 돈이면 분류를, 같은 돈이면 지출 아님을 골라주세요`; x.guess = own.category || ''; x.vague = true; }
      else if (e.person && !own.rule) { x.status = 'review'; x.ask = 'send'; x.reason = `${e.party || '누군가'}에게 보낸 돈이에요. 무엇이었나요?`; x.guess = k.hour >= 11 ? '식비' : ''; }
      else if (e.type === 'bank' && e.party === '카카오페이') { x.status = 'review'; x.ask = 'category'; x.reason = '카카오페이로 나갔지만 어디에 썼는지 몰라요'; x.vague = true; }
      else {
        const c = own.mixed ? { category: '', reason: own.reason, guess: own.category } : own;
        x.category = c.category; x.by = c.by || ''; if (c.name && !d.name) x.name = c.name;
        if (!c.category) { x.status = 'review'; x.ask = 'category'; x.reason = c.reason; x.guess = c.guess || ''; x.vague = !e.party || PG.test(e.party); }
      }
      return x;
    });

    if (past.entries.length) entries = entries.concat(past.entries).sort((a, b) => new Date(a.at) - new Date(b.at));

    // 취소된 결제. 내가 고른 짝은 가져온 과거 내역일 수도 있어 여기서 함께 처리
    entries.filter(e => (decisions[e.id] || {}).cancels && e.dir === 'in' && !e.hidden).forEach(c => {
      const p = entries.find(x => x.id === decisions[c.id].cancels && x.dir === 'out');
      if (!p || undo.has(p.id)) { Object.assign(c, { status: 'review', ask: 'income', category: '', reason: '연결했던 결제가 사라졌어요' }); return; }
      undo.set(p.id, c); internal.push({ ...c, why: '결제 취소' }); c.gone = true;
    });
    entries = entries.filter(e => !e.gone);
    entries.filter(e => undo.has(e.id)).forEach(e => { const c = undo.get(e.id); Object.assign(e, { hidden: true, status: 'ok', ask: '', by: '결제 취소', bill: false, move: false, group: '', src: (e.src || []).concat(c.id), undone: { id: c.id, at: c.at, party: tidy(c.party) } }); });

    // 체크카드의 카드대금은 후불교통 요금. 지난달 버스·지하철 내역이 이미 있으면(가져온 파일) 두 번 세지 않고, 없으면(알림만 받은 달) 교통비로 셈
    entries.filter(e => e.bill && e.hidden && e.amount <= 1e5).forEach(e => {
      const last = shiftYm(e.ym, -1), rode = sum(entries.filter(x => x.ym === last && x.dir === 'out' && !x.hidden && TRANSIT.test(x.party)));
      if (e.name === e.party) e.name = (e.party.match(/현대|하나|국민|KB/) || [''])[0] + '후불교통카드';
      if (rode) e.by = '이미 적힌 후불교통 요금'; else Object.assign(e, { hidden: false, category: '교통', by: '이름으로 추정', fixed: e.fixed != null ? e.fixed : true });
    });

    // 한 번에 보낸 돈을 용도별로 나누는 규칙 (예: 52만 원 = 할부 40만 + 기숙사 12만). 남는 금액은 원래 분류로
    entries = entries.flatMap(e => {
      if (!e.parts || e.hidden || e.dir !== 'out') return [e];
      let left = e.amount; const out = [];
      e.parts.forEach(p => { const a = Math.min(left, +p.amount || 0); if (a > 0) { left -= a; out.push({ ...e, amount: a, share: a, whole: e.amount, category: p.category, name: p.name || e.name, status: 'ok' }); } });
      if (left > 0) out.push({ ...e, amount: left, share: left, whole: e.amount });
      return out;
    });

    entries.forEach(e => { const f = (decisions[e.id] || {}).fixed; e.fixed = f != null ? f : e.fixed != null ? e.fixed : isFixed(e); });

    // 6) 받은 돈을 이어 둔 결제에 채움. 미리 걷은 돈도, 여러 결제에 걸친 돈도 됨(오래된 결제부터).
    //    받은 만큼 내 몫이 줄어듦. 다 채우고 남은 돈은 '송금·정산'에서 뺌
    const byId = {}; entries.forEach(e => { byId[e.id] = e; });
    entries.filter(e => e.settles).forEach(i => {
      const to = [].concat(i.settles).map(id => byId[id]).filter(p => p && p.dir === 'out').sort((a, b) => new Date(a.at) - new Date(b.at));
      if (!to.length) { i.status = 'review'; i.ask = 'income'; i.reason = '연결했던 결제가 사라졌어요'; delete i.settles; i.category = ''; return; }
      i.settles = to.map(p => p.id); i.left = i.amount; let left = i.amount;
      to.forEach(p => {
        const cut = Math.min(p.share, left); if (!cut) return;
        left -= cut; p.share -= cut; p.settled.push({ id: i.id, amount: cut, name: i.name });
      });
      i.left = left; // 아직 다른 결제에 이을 수 있는 돈
      if (left > 0) { i.share = left; i.offset = true; i.category = NET; }
    });
    const groups = bags.map(g => pool(g, entries)).filter(g => g.list.length);
    entries.filter(e => e.ask === 'income').forEach(i => { i.cancels = cancelCandidates(i, entries); i.candidates = settleCandidates(i, entries).filter(x => !i.cancels.some(y => y.id === x.id)); if (i.cancels.length && i.kind !== 'cancel') i.reason = '취소된 결제가 돌아온 돈인가요?'; });

    return { entries, groups, internal, moves, skipped, unread, gaps, review: entries.filter(e => e.status === 'review'), asks: past.asks };
  }

  /** 같은 계좌의 앞뒤 잔액이 안 맞으면 그 사이 알림이 빠진 것 */
  function findGaps(ev) {
    const last = {}, gaps = [];
    ev.filter(e => e.type === 'bank' && e.balance != null && e.amount).forEach(e => {
      const key = e.app + '|' + e.acct, p = last[key]; // 같은 은행에 계좌가 여럿이어도 섞이지 않게
      if (p) {
        const diff = e.balance - (p.balance + (e.dir === 'in' ? e.amount : -e.amount));
        if (diff) gaps.push({ app: e.app, from: p.at, to: e.at, diff });
      }
      last[key] = e;
    });
    return gaps;
  }

  // ───────── 분석 ─────────
  const spend = entries => entries.filter(e => e.dir === 'out' && !e.hidden && e.share > 0);
  /** 지출 + 돌려받은 돈(음수). 합계는 이걸로 계산 */
  const flow = entries => spend(entries).concat(entries.filter(e => e.offset && !e.hidden).map(e => ({ ...e, share: -e.share })));
  const sum = a => a.reduce((s, e) => s + e.share, 0);
  const median = a => { const s = [...a].sort((x, y) => x - y), n = s.length; return n ? (n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2) : 0; };

  function month(entries, ym, uptoDay) {
    const fits = e => e.ym === ym && (!uptoDay || +e.date.slice(8) <= uptoDay), list = spend(entries).filter(fits), all = flow(entries).filter(fits);
    const days = Array(daysIn(ym)).fill(0), cats = {};
    all.forEach(e => { days[+e.date.slice(8) - 1] += e.share; const c = e.category || '미분류'; cats[c] = (cats[c] || 0) + e.share; });
    return { ym, list, total: sum(all), days, cats: Object.entries(cats).map(([name, total]) => ({ name, total })).sort((a, b) => b.total - a.total) };
  }

  /** 매달 비슷한 금액으로 나가는 곳 (3번 이상). 고정비는 요금이 바뀌기도 하므로 최근 3번만 봄 */
  function recurring(entries, now) {
    const by = {};
    spend(entries).filter(e => !e.person && !e.vague).forEach(e => { (by[keyOf(e.name)] = by[keyOf(e.name)] || []).push(e); });
    return Object.values(by).map(all => {
      const l = all[all.length - 1].fixed ? all.slice(-3) : all; if (l.length < 3) return null;
      const gaps = l.slice(1).map((e, i) => (new Date(e.at) - new Date(l[i].at)) / DAY), mid = median(l.map(e => e.amount));
      if (!gaps.every(g => g >= 25 && g <= 36) || !l.every(e => Math.abs(e.amount - mid) <= mid * 0.1)) return null;
      const last = l[l.length - 1], next = +new Date(last.at) + 30.4 * DAY;
      if (now - next > 12 * DAY) return null; // 해지한 구독
      return { name: last.name, category: last.category, fixed: last.fixed, amount: last.amount, day: +last.date.slice(8), next: new Date(next).toISOString() };
    }).filter(Boolean).sort((a, b) => b.amount - a.amount);
  }

  /** 다 지나간 최근 석 달의 고정비 한 달 평균. 오래된 요금제가 섞이지 않게 석 달만 봄. 기록이 모자라면 0 */
  function fixedMonthly(entries, now) {
    const ym = kst(now).ym, fixed = entries.filter(e => e.fixed);
    if (!entries.length || kst(entries[0].at).ym >= shiftYm(ym, -3)) return 0;
    return [3, 2, 1].reduce((s, i) => s + month(fixed, shiftYm(ym, -i)).total, 0) / 3;
  }

  // ───────── 결제 직후 푸시 ─────────
  /** 방금 저장한 알림 id → { show: 알림 제목, sub: 둘째 줄, ask: 골라야 하는지 }. 띄울 게 없으면 show가 빈 글자 */
  function reply(book, id) {
    const mine = book.entries.filter(e => e.id === id), e = mine[0];
    if (!e) {
      const i = book.internal.find(x => x.id === id);
      const m = book.moves.find(x => x.id === id); // 합쳐진 줄의 보낸 쪽만 알림
      const p = book.entries.find(x => x.undone && x.undone.id === id); if (p) return { show: `${won(p.amount)} · 결제 취소`, sub: p.name };
      if (i) return { show: m && i.dir === 'out' ? `${won(i.amount)} · ${m.name}` : '', sub: '내 계좌끼리 옮긴 돈' }; // 카드 승인과 겹친 출금 등은 조용히
      return { show: book.unread.some(x => x.id === id) ? '읽지 못한 알림이에요' : '', ask: true };
    }
    const amt = (e.dir === 'in' ? '+' : '') + (e.amount ? won(e.whole || e.amount) : e.cur.code + ' ' + e.cur.amount), shop = mine.length > 1 ? e.party : e.name;
    if (e.hidden && e.move) return { show: `${amt} · ${e.name}`, sub: e.by };
    if (e.hidden) return { show: `${amt} · 지출 아님`, sub: `${shop} · ${e.by}` };
    if (e.status !== 'review') return { show: `${amt} · ${mine.length > 1 ? mine.map(x => `${x.category} ${won(x.amount)}`).join(', ') : e.category}`, sub: shop };
    return { show: `${amt} · ${shop}`, ask: true };
  }
  /** 어디로 오간 돈인지. 세부 내역을 찾으러 갈 앱 이름 */
  const via = e => { const p = e.pay || APPS[e.app].name; return KAKAO.test(p + e.party) ? '카카오페이' : bankOf(p) ? bankOf(p) : /^토스(?!뱅크)/.test(p) ? '토스' : /네이버페이/.test(p) ? '네이버페이' : p; };
  /** 한 번 답하면 다음부터 그대로 써도 되는 곳인지. 사람일 수도 있는 이름, 여러 가지를 파는 곳, 대행사는 그때그때 물음 */
  const learnable = e => !!e.party && !e.person && !mixed(e.party) && !PG.test(e.party) && !KAKAO.test(e.party) && !['manual', 'bs'].includes(e.app) && !/^(토스|토뱅)\s|^[가-힣*]{2,4}$/.test(e.party);

  /** 문장으로 읽는 분석. 숫자는 모두 여기서 직접 계산 */
  function insights(entries, now) {
    const t = kst(now), cur = month(entries, t.ym, t.day), prevYm = shiftYm(t.ym, -1), prev = month(entries, prevYm, t.day), out = [];
    cur.cats.filter(c => c.name !== '미분류' && c.name !== NET).map(c => ({ ...c, diff: c.total - ((prev.cats.find(p => p.name === c.name) || {}).total || 0) }))
      .filter(c => Math.abs(c.diff) >= 1e4).sort((a, b) => Math.abs(b.diff) - Math.abs(a.diff)).slice(0, 2)
      .forEach(c => out.push({ kind: c.diff > 0 ? 'up' : 'down', title: `${c.name} ${won(Math.abs(c.diff))} ${c.diff > 0 ? '늘었어요' : '줄었어요'}`, body: `지난달 같은 날까지 ${won(c.total - c.diff)}, 이번 달 ${won(c.total)}` }));
    const past = spend(entries).filter(e => e.ym < t.ym);
    cur.list.forEach(e => {
      const same = past.filter(p => p.category && p.category === e.category).map(p => p.share);
      const m = median(same);
      if (same.length >= 5 && e.share >= 3e4 && e.share >= m * 4) out.push({ kind: 'spike', id: e.id, title: `${e.name}, 평소보다 큰 지출`, body: `${won(e.share)}. ${e.category}는 보통 한 번에 ${won(m)} 정도예요` });
    });
    const small = {};
    cur.list.filter(e => e.share <= 1e4 && !e.vague && !e.person).forEach(e => { const k = keyOf(e.name); (small[k] = small[k] || []).push(e); });
    const freq = Object.values(small).sort((a, b) => b.length - a.length)[0];
    if (freq && freq.length >= 4) out.push({ kind: 'often', title: `${freq[0].name}에 ${freq.length}번 갔어요`, body: `한 번에 적은 금액이지만 모으면 ${won(sum(freq))}이에요` });
    return out.slice(0, 5);
  }

  root.Core = { CATEGORIES, APPS, PG, NET, parse, build, fromBanksalad, flow, classify, month, recurring, insights, spend, sum, median, kst, daysIn, shiftYm, keyOf, won, norm, idOf, mentions, mixed, fixedMonthly, reply, learnable, tidyOld, via, KAKAO };
})(typeof globalThis !== 'undefined' ? globalThis : this);
