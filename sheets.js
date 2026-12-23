/** 아래에서 올라오는 시트: 확인하기, 내역 고치기, 직접 입력, 설정, 가져오기. S의 commit/save로만 저장함 */
window.Sheets = (S, V) => {
  'use strict';
  const $ = id => document.getElementById(id), C = Core, won = C.won, { svg, tile } = Icons, { esc, dayName, today, find } = V;
  const dlg = $('dlg'), sheet = $('sheet'), calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  let form = {}, moving = null;

  // ───────── 열고 닫기 ─────────
  const fail = m => { const e = sheet.querySelector('.err'); if (e) { e.textContent = m; if (m) e.scrollIntoView({ block: 'nearest' }); } else if (m) S.toast(m); };
  function open(title, body, o = {}) {
    if (moving) { moving.onfinish = null; moving.cancel(); moving = null; dlg.classList.remove('closing'); }
    sheet.innerHTML = `<div class="grab" id="grab"><span></span></div><div class="shead"><h2>${esc(title)}</h2>${o.side || ''}<button type="button" class="x" data-act="close" aria-label="닫기">${svg('close')}</button></div><div class="sbody" id="sbody">${body}</div>`;
    if (!dlg.open) { dlg.showModal(); if (!calm()) dlg.animate([{ transform: 'translateY(100%)' }, { transform: 'none' }], { duration: 460, easing: 'cubic-bezier(.2,.9,.25,1)' }); }
    else if (!calm()) $('sbody').animate([{ opacity: 0, transform: o.next ? 'translateX(28px)' : 'translateY(6px)' }, { opacity: 1, transform: 'none' }], { duration: 260, easing: 'cubic-bezier(.2,.8,.2,1)' });
    S.segs(sheet);
  }
  function close() {
    if (!dlg.open || moving) return; flow = null;
    const from = getComputedStyle(dlg).transform, end = () => { moving = null; dlg.classList.remove('closing'); document.body.append($('toast')); dlg.close(); dlg.style.transform = ''; sheet.innerHTML = ''; };
    if (calm()) return end();
    dlg.classList.add('closing'); moving = dlg.animate([{ transform: from === 'none' ? 'translateY(0)' : from }, { transform: 'translateY(105%)' }], { duration: 260, easing: 'cubic-bezier(.4,0,.8,.6)', fill: 'forwards' });
    const mine = moving, done = () => { if (moving === mine) { end(); mine.cancel(); } }; mine.onfinish = done; setTimeout(done, 400); // 화면이 가려져 애니메이션이 멈춰도 닫힘
  }
  // 손잡이와 제목 줄을 끌어 내리면 닫힘. 본문은 스크롤만 해서 서로 다투지 않음
  let drag = null;
  dlg.addEventListener('pointerdown', ev => { if (ev.target.closest('button,input') || !ev.target.closest('.grab,.shead') || innerWidth >= 700) return; drag = { y: ev.clientY, t: ev.timeStamp, d: 0, v: 0 }; try { dlg.setPointerCapture(ev.pointerId); } catch (e) {} });
  dlg.addEventListener('pointermove', ev => { if (!drag) return; const d = ev.clientY - drag.y, dt = Math.max(1, ev.timeStamp - drag.t); drag.v = .7 * (d - drag.d) / dt + .3 * drag.v; drag.d = d; drag.t = ev.timeStamp; dlg.style.transform = `translateY(${d > 0 ? d : -Math.sqrt(-d)}px)`; });
  const drop = ev => {
    if (!drag) return; const { d, v } = drag, from = dlg.style.transform; drag = null;
    if (ev.type === 'pointerup' && (d > dlg.offsetHeight * .3 || (v > .5 && d > 20))) return close();
    dlg.style.transform = ''; if (from && !calm()) dlg.animate([{ transform: from }, { transform: 'none' }], { duration: 420, easing: 'cubic-bezier(.3,1.3,.45,1)' });
  };
  dlg.addEventListener('pointerup', drop); dlg.addEventListener('pointercancel', drop);
  dlg.addEventListener('cancel', ev => { ev.preventDefault(); close(); });
  dlg.addEventListener('click', ev => { if (ev.target === dlg) { const r = dlg.getBoundingClientRect(); if (ev.clientY < r.top || ev.clientY > r.bottom || ev.clientX < r.left || ev.clientX > r.right) close(); } });

  // ───────── 공통 조각 ─────────
  const cats = (cur, attr, first) => `<div class="cats">${[...C.CATEGORIES].sort((a, b) => (b.name === first) - (a.name === first)).map(c => `<button type="button" data-${attr}="${c.name}" aria-pressed="${c.name === cur}">${tile(c.name)}<span>${c.name}</span></button>`).join('')}</div>`;
  const field = (id, label, attrs, more) => `<div class="row"><label for="${id}">${label}</label><input class="field" id="${id}" ${attrs}>${more || ''}</div>`;
  const toggle = (id, label, on) => `<label class="sw"><span>${label}</span><input type="checkbox" switch id="${id}" ${on ? 'checked' : ''}></label>`;
  const chips = (l, cur, attr) => `<div class="chips wrap">${l.map(([k, n]) => `<button type="button" data-${attr}="${esc(k)}" aria-pressed="${k === cur}">${n}</button>`).join('')}</div>`;
  const top = (amount, name, sub) => `<div class="sheetsum"><b>${amount}</b>${name ? `<strong>${esc(name)}</strong>` : ''}<span>${esc(sub)}</span></div>`;
  const amountOf = e => (e.dir === 'in' ? '+' : '') + (e.amount ? won(e.amount) : esc(e.cur.code + ' ' + e.cur.amount));
  const rawOf = r => [r.title, r.subtitle, r.body].filter(Boolean).join('\n');
  const rawText = e => e.src.map(id => S.data.raws.find(r => r.id === id)).filter(r => r && r.app !== 'manual').map(r => `[${C.APPS[r.app].name}]\n${rawOf(r)}`).join('\n\n');
  const rawBox = t => t ? `<details class="rawbox"><summary>받은 알림 보기</summary><div class="raw">${esc(t)}</div></details>` : '';
  const navTo = (attr, title, sub) => `<button type="button" class="nav" ${attr}><span><b>${title}</b>${sub ? `<small>${sub}</small>` : ''}</span>${svg('next')}</button>`;
  const digits = v => +String(v).replace(/[^\d]/g, '');
  const press = (sel, el) => sheet.querySelectorAll(sel).forEach(b => b.setAttribute('aria-pressed', b === el));
  const dec = (id, patch) => ({ type: 'decide', id, value: { ...(S.data.decisions[id] || {}), ...patch } });

  // ───────── 확인하기: 한 번에 하나씩 ─────────
  let flow = null; // { skip, n, all }
  function pending() {
    const skip = flow ? flow.skip : new Set();
    return [...[...S.book.review].reverse().map(e => ({ id: e.id, e })), ...S.book.asks.map(g => ({ id: 'g' + g.key, g })), ...S.book.unread.map(u => ({ id: u.id, u }))].filter(x => !skip.has(x.id));
  }
  function review(cont) {
    if (!cont || !flow) flow = { skip: new Set(), n: 0, all: pending().length };
    const l = pending(); if (!l.length) { const k = flow.skip.size; close(); if (cont === 'later') S.toast(`${k}건은 다음에 물어볼게요`); return; } // 답하고 끝났으면 '되돌리기'를 덮지 않음
    const x = l[0], keep = flow; keep.now = x.id; if (!cont) keep.n = 0;
    const side = keep.all > 1 ? `<span class="count">${Math.min(keep.n + 1, keep.all)} / ${keep.all}</span>` : '';
    open('확인하기', (x.e ? askEntry(x.e) : x.g ? askGroup(x.g) : askRaw(x.u)) + (l.length > 1 || keep.all > 1 ? '<button type="button" class="quiet" data-act="later">나중에 할게요</button>' : ''), { side, next: cont }); flow = keep;
  }
  const step = how => { if (flow) { flow.n++; review(how || true); } else close(); };
  const later = () => { flow.skip.add(flow.now); step('later'); };
  function askEntry(e) {
    const sub = `${dayName(e.date)} ${e.time} · ${e.reason || e.pay || C.APPS[e.app].name}`;
    if (e.ask === 'amount') return top(amountOf(e), e.name, sub) + `<button type="button" class="primary" data-entry="${e.id}">원화 금액 적기</button>`;
    if (e.ask === 'income') {
      const c = (e.candidates || []).map(x => ({ ...x, e: find(x.id) })).filter(x => x.e).slice(0, 3);
      return top(amountOf(e), e.name, sub) + (c.length ? `<div class="lb">이 결제의 정산인가요?</div>${c.map(x => `<button type="button" class="cand" data-settle="${e.id}" data-to="${x.id}"><span><b>${esc(x.e.name)}</b><small>${dayName(x.e.date)}${x.note ? ' · ' + x.note : ''}</small></span><span class="am">${won(x.e.amount)}<small>${x.e.split ? '받을 돈 ' + won(x.e.owes) : '내 몫 ' + won(x.e.share - e.amount)}</small></span></button>`).join('')}` : '') + `<div class="acts2"><button type="button" class="second" data-entry="${e.id}">다른 결제 찾기</button><button type="button" class="second" data-early="${e.id}">미리 걷은 돈이에요</button><button type="button" class="second" data-income="${e.id}">수입이에요</button><button type="button" class="second" data-hide="${e.id}">내 돈을 옮긴 거예요</button></div>`;
    }
    const ok = e.status !== 'review';
    return top(amountOf(e), e.name, sub) + cats(ok ? e.category : '', `id="${e.id}" data-quick`, e.guess) + `<div class="acts2"><button type="button" class="second" data-hide="${e.id}">지출 아님</button><button type="button" class="second" data-entry="${e.id}">자세히 적기</button></div>`;
  }
  // 가져온 내역은 상대별로 묶어서 한 번만 물음. 답은 규칙으로 저장돼 앞으로 오는 알림에도 적용
  function askGroup(g) {
    const by = new Map(); g.list.forEach(e => by.set(e.amount, (by.get(e.amount) || 0) + 1));
    const amts = [...by].sort((a, b) => b[1] - a[1] || b[0] - a[0]), k = esc(g.key), on = S.state.gamt && S.state.gamt.key === g.key ? S.state.gamt.amt : 0;
    return top((g.dir === 'in' ? '+' : '') + won(g.total), g.party, `${g.list[0].pay === Assets.RESERVE ? '비상금 계좌' : '가져온 내역'} ${g.n}건 · ${g.reason}`)
      + (amts.length > 1 && amts.length <= 12 ? `<div class="lb">금액마다 다르면 금액부터 골라주세요</div><div class="chips wrap">${amts.map(([a, n]) => `<button type="button" data-gamt="${a}" data-g="${k}" aria-pressed="${a === on}">${won(a)}${n > 1 ? ` × ${n}` : ''}</button>`).join('')}</div>` : '')
      + (g.dir === 'in' ? '' : cats('', `g="${k}" data-gcat`)) + `<div class="acts2">${(g.dir === 'in' ? [['수입', '수입이에요'], [C.NET, '정산받은 돈이에요'], ['', '내 돈을 옮긴 거예요']] : [[C.NET, '정산해 준 돈이에요'], ['', '지출 아님']]).concat([['?', '기억이 안 나요']]).map(([v, n]) => `<button type="button" class="second" data-gcat="${v}" data-g="${k}">${n}</button>`).join('')}<button type="button" class="second" data-find="${esc(g.party)}">내역 보기</button></div>`;
  }
  function askRaw(u) { return top('읽지 못한 알림', '', `${C.APPS[u.app].name} · ${dayName(C.kst(u.at).date)}`) + `<div class="raw">${esc(rawOf(S.data.raws.find(r => r.id === u.id) || {}))}</div><div class="acts2"><button type="button" class="second" data-hide="${u.id}">거래가 아니에요</button><button type="button" class="second" data-act="add">직접 적기</button></div>`; }
  function gcat(d) {
    const g = S.book.asks.find(x => x.key === d.g); if (!g) return;
    const amt = S.state.gamt && S.state.gamt.key === g.key ? S.state.gamt.amt : 0, n = amt ? g.list.filter(e => e.amount === amt).length : g.n;
    // 기억 안 남: 나간 돈은 쓴 돈이니 '기타' 지출로, 들어온 돈은 수입도 정산도 아닌 것으로. 앞으로 오는 건 다시 물음
    const ans = d.gcat === '?' ? { until: new Date().toISOString(), ...(g.dir === 'in' ? { hide: true, why: '기억 안 남' } : { category: '기타' }) } : d.gcat ? { category: d.gcat } : { hide: true };
    S.state.gamt = null; S.commit([{ type: 'rule', id: '', value: { match: g.party, dir: g.dir, ...ans, ...(amt ? { min: amt, max: amt } : {}) } }], `${n}건을 정리했어요`); step();
  }
  /** 푸시를 눌러서 열었을 때: 그 결제만 바로 */
  function quick(id) {
    const x = S.book.internal.find(i => i.id === id), e = find(id) || (x && S.book.entries.find(o => (o.src || []).includes(id))); // 카드 승인과 겹친 출금은 그 결제를 보여줌
    if (!e && x) { const k = C.kst(x.at); return open('지출 아님', top(won(x.amount), x.party, `${dayName(k.date)} ${k.time}`) + `<p class="say2"><b>${esc(x.why)}</b>로 보고 쓴 돈에 넣지 않았어요. 따로 고를 것은 없어요.</p><button type="button" class="primary" data-act="close">알겠어요</button>`); }
    if (!e) return S.book.unread.some(u => u.id === id) ? review() : S.toast('그 기록을 찾지 못했어요');
    if (e.hidden || e.whole || (e.dir === 'in' && e.status !== 'review')) return edit(e.id);
    open(e.status === 'review' ? '무엇이었나요?' : '이렇게 적었어요', askEntry(e));
  }
  function quickSave(id, category) {
    const e = find(id); if (!e) return; const items = [dec(id, { category, hidden: false })], learn = e.status === 'review' && C.learnable(e);
    if (learn) items.push({ type: 'rule', id: '', value: { match: e.party, category } });
    S.commit(items, learn ? `다음부터 ${V.josa(category, '으로', '로')} 적을게요` : `${V.josa(category, '으로', '로')} 적었어요`); step();
  }

  // ───────── 내역 하나 ─────────
  function edit(id) {
    const e = find(id); if (!e) return; const keep = flow;
    const show = (t, b) => { open(t, b); flow = keep; };
    if (e.whole) return show('나눠 적은 결제', top(won(e.whole), e.party, `${dayName(e.date)} ${e.time} · 규칙대로 나눴어요`) + S.book.entries.filter(x => x.id === id).map(x => `<div class="it">${tile(x.category)}<span class="tx"><b>${esc(x.name)}</b><small>${esc(x.category)}</small></span><span class="am">${won(x.amount)}</span></div>`).join('') + `<div class="err"></div><button type="button" class="second" data-hide="${id}">지출에서 빼기</button>`);
    const canRule = e.party && !e.person && e.party !== '카카오페이' && e.app !== 'manual', pg = C.PG.test(e.party), mix = C.mixed(e.party);
    form = { id, cat: e.category, scope: pg || mix ? 'near' : 'all', time: false, canRule };
    const raw = rawBox(rawText(e)), when = `${dayName(e.date)} ${e.time}`;
    if (e.dir === 'in') {
      const gap = x => Math.abs(new Date(x.at) - new Date(e.at)), l = S.book.entries.filter(x => x.dir === 'out' && !x.hidden && (x.share > 0 || x.owes > 0) && gap(x) < 31 * 864e5).sort((a, b) => gap(a) - gap(b)).slice(0, 25);
      return show('받은 돈', top('+' + won(e.amount), e.name, when) + (e.settles ? `<p class="say2"><b>${esc(e.settles.map(k => (find(k) || {}).name).join(', '))}</b> 결제의 정산으로 이어 뒀어요.${e.share < e.amount ? ` 채우고 남은 ${won(e.share)}은 송금·정산에서 빼고 있어요.` : ''}</p><button type="button" class="second" data-act="undo">연결 풀기</button>` : `<div class="acts2">${e.status === 'review' ? `<button type="button" class="second" data-income="${id}">수입이에요</button>` : ''}<button type="button" class="second" data-hide="${id}">내 돈을 옮긴 거예요</button></div><div class="lb">어느 결제의 정산인가요?</div>${l.map(x => `<button type="button" class="cand" data-settle="${id}" data-to="${x.id}"><span><b>${esc(x.name)}</b><small>${dayName(x.date)}</small></span><span class="am">${won(x.share)}</span></button>`).join('') || '<p class="sub">한 달 안에 쓴 결제가 없어요.</p>'}`) + `<div class="err"></div>${raw}`);
    }
    const got = e.settled.reduce((s, x) => s + x.amount, 0);
    show('내역', top(amountOf(e), '', [when, e.pay || C.APPS[e.app].name, e.months ? `${e.months}개월 할부` : '', e.hidden ? `지출 아님, ${e.by}` : e.by].filter(Boolean).join(' · '))
      + (!e.amount || e.cur ? field('fAmt', '원화 금액', `inputmode="numeric" value="${e.amount || ''}"`) : '') + field('fName', '이름', `value="${esc(e.name)}"`)
      + `<div class="lb">분류</div><div id="fCats">${cats(form.cat, 'fc')}</div>`
      + (e.amount ? field('fShare', '내 몫', `inputmode="numeric" value="${e.share.toLocaleString()}"`, `<div class="people">${chips([[1, '전부 내 돈']], e.share === e.amount ? 1 : 0, 'split').replace(' wrap', '')}<input class="field" id="fPeople" inputmode="numeric" maxlength="3" placeholder="16" aria-label="나눈 사람 수"><span class="sub">명이 똑같이 나눔</span></div>`)
        + navTo(`data-link="${id}"`, got ? `${new Set(e.settled.map(s => s.id)).size}번 받은 돈 ${won(got)}` : '받은 돈 연결하기', e.owes > 0 ? `아직 받을 돈 ${won(e.owes)}` : got ? '눌러서 고치거나 풀 수 있어요' : '대신 냈다면 미리 걷은 돈, 나중에 받은 돈을 이어요') : '')
      + field('fNote', '메모', `value="${esc(e.note)}"`)
      + `<div class="group">${e.amount ? toggle('fFix', '고정비로 보기', e.fixed) : ''}${canRule ? toggle('fRule', `‘${esc(e.party)}’ 다음에도 이대로 적기`, e.status === 'review' && !mix) : ''}</div>`
      + (canRule ? `<div id="fScope" ${e.status === 'review' && !mix ? '' : 'hidden'}><div class="chips wrap">${[['near', `${won(e.amount)} 안팎만`], ['all', '금액 상관없이']].map(([k, n]) => `<button type="button" data-scope="${k}" aria-pressed="${form.scope === k}">${n}</button>`).join('')}<button type="button" data-time aria-pressed="false">${(e.hour + 22) % 24}~${(e.hour + 2) % 24}시만</button></div>${pg ? '<p class="sub">결제대행사 이름이라 다른 가게도 같은 이름으로 올 수 있어요.</p>' : mix ? '<p class="sub">이 조건에 맞으면 더 묻지 않아요. 늘 같은 걸 살 때만 켜주세요.</p>' : ''}</div>` : '')
      + `<div class="err"></div><button type="button" class="primary" data-act="saveEntry">저장</button>${e.hidden ? '<button type="button" class="second" data-act="undo">처음 상태로 되돌리기</button>' : `<button type="button" class="second" data-hide="${id}">지출에서 빼기</button>`}${raw}`);
  }
  // ───────── 대신 낸 결제에 받은 돈 잇기 ─────────
  const linksOf = x => [].concat((S.data.decisions[x.id] || {}).settles || []);
  function link(id) {
    const e = find(id), T = +new Date(e.at), keep = flow, away = x => new Date(x.at) - T;
    const l = S.book.entries.filter(x => x.dir === 'in' && (linksOf(x).includes(id) || ((x.offset || x.settles || x.ask === 'income' || x.by === '확인 전') && away(x) > -31 * 864e5 && away(x) < 62 * 864e5)));
    const used = x => S.book.entries.reduce((s, o) => s + (o.id === id ? 0 : (o.settled || []).reduce((t, k) => t + (k.id === x.id ? k.amount : 0), 0)), 0);
    const by = new Map(); l.forEach(x => by.set(x.amount, (by.get(x.amount) || 0) + 1));
    form = { id, link: new Map(l.map(x => [x.id, x.amount - used(x)])), was: new Set(l.filter(x => linksOf(x).includes(id)).map(x => x.id)), on: new Set() }; form.was.forEach(k => form.on.add(k));
    open('받은 돈 연결', top(won(e.amount), e.name, `${dayName(e.date)} ${e.time}`) + `<div class="got" id="got"></div>`
      + ([...by].some(([, n]) => n > 2) ? `<div class="lb">같은 금액은 한꺼번에</div><div class="chips wrap">${[...by].filter(([, n]) => n > 2).sort((a, b) => b[1] - a[1]).map(([a, n]) => `<button type="button" data-same="${a}" aria-pressed="false">${won(a)} × ${n}</button>`).join('')}</div>` : '')
      + `<div class="lb">받은 돈</div>${l.map(x => { const left = form.link.get(x.id), others = linksOf(x).filter(k => k !== id && find(k)); return `<button type="button" class="cand" data-pick="${x.id}" data-amt="${x.amount}" aria-pressed="false"><span><b>${esc(x.name)}</b><small>${dayName(x.date)}${others.length ? ` · ${esc(find(others[0]).name)}에 연결됨` : ''}</small></span><span class="am">${won(x.amount)}${others.length ? `<small>남은 돈 ${won(left)}</small>` : ''}</span></button>`; }).join('') || '<p class="sub">앞 한 달, 뒤 두 달 안에 받은 돈이 없어요.</p>'}<div class="err"></div><button type="button" class="primary" data-act="saveLink">저장</button>`);
    flow = keep; tally();
  }
  function tally() {
    const e = find(form.id), sum = [...form.on].reduce((s, k) => s + form.link.get(k), 0), need = e.split ? e.amount - e.share : e.amount, used = Math.min(sum, need);
    $('got').innerHTML = `<span>받은 돈<b>${won(sum)}</b></span><span>내 몫<b>${won(e.split ? e.share : e.amount - used)}</b></span>${sum > need ? `<span>남는 돈<b>${won(sum - need)}</b></span>` : `<span>받을 돈<b>${e.split ? won(need - used) : '-'}</b></span>`}`;
    sheet.querySelectorAll('[data-pick]').forEach(b => b.setAttribute('aria-pressed', form.on.has(b.dataset.pick)));
    sheet.querySelectorAll('[data-same]').forEach(b => b.setAttribute('aria-pressed', [...sheet.querySelectorAll(`[data-amt="${b.dataset.same}"]`)].every(x => form.on.has(x.dataset.pick))));
  }
  function saveLink() {
    const items = [...form.link.keys()].filter(k => form.on.has(k) !== form.was.has(k)).map(k => {
      const { settles, ...rest } = S.data.decisions[k] || {}, to = [].concat(settles || []).filter(x => x !== form.id && find(x)); if (form.on.has(k)) to.push(form.id);
      const value = { ...rest, ...(to.length ? { settles: to.length > 1 ? to : to[0] } : {}) }; return { type: 'decide', id: k, value: Object.keys(value).length ? value : null };
    });
    if (items.length) S.commit(items, form.on.size ? `받은 돈 ${form.on.size}건을 이었어요` : '연결을 풀었어요'); step();
  }
  function saveEntry() {
    const e = find(form.id); if (!form.cat || form.cat === '정산') return fail('분류를 골라주세요.');
    const name = $('fName').value.trim(), p = { category: form.cat, note: $('fNote').value.trim(), hidden: false }; p.name = name && name !== e.party ? name : '';
    if ($('fAmt')) { const a = digits($('fAmt').value); if (!a) return fail('원화 금액을 적어주세요.'); p.amount = a; }
    if ($('fShare') && !$('fShare').disabled && digits($('fShare').value) !== e.share) { const s = digits($('fShare').value); if (s > e.amount) return fail('내 몫이 결제 금액보다 커요.'); p.share = s; }
    const fixed = $('fFix') && $('fFix').checked !== !!e.fixed ? $('fFix').checked : null; if (fixed != null) p.fixed = fixed;
    const items = [dec(e.id, p)];
    if (form.canRule && $('fRule').checked) {
      const v = { match: e.party, category: form.cat, name: p.name, ...(fixed != null ? { fixed } : {}) };
      if (form.scope === 'near') { v.min = Math.floor(e.amount * 0.7); v.max = Math.ceil(e.amount * 1.3); }
      if (form.time) { v.from = (e.hour + 22) % 24; v.to = (e.hour + 2) % 24; }
      // 같은 조건의 옛 규칙은 새 규칙으로 바꿈
      const old = S.data.rules.find(r => C.keyOf(r.match) === C.keyOf(v.match) && r.min == v.min && r.max == v.max && r.from == v.from && r.to == v.to);
      items.push({ type: 'rule', id: old ? old.id : '', value: v });
    }
    S.commit(items, '저장했어요'); step();
  }
  function add() {
    const k = today(); form = { cat: '', dir: 'out' };
    open('직접 적기', `<div data-seg="dir"></div><div class="row amount"><label for="mAmt">금액</label><input id="mAmt" inputmode="numeric" placeholder="0" autocomplete="off"><span>원</span></div>${field('mName', '어디에서', 'placeholder="가게나 사람 이름" autocomplete="off"')}<div class="row two"><div><label for="mDate">날짜</label><input class="field" type="date" id="mDate" value="${k.date}" max="${k.date}"></div><div><label for="mTime">시각</label><input class="field" type="time" id="mTime" value="${k.time}"></div></div><div id="mCats"><div class="lb">분류</div>${cats('', 'fc')}</div><div class="err"></div><button type="button" class="primary" data-act="saveManual">저장</button>`);
  }
  function saveManual() {
    const amount = digits($('mAmt').value), party = $('mName').value.trim(), at = new Date(`${$('mDate').value}T${$('mTime').value || '12:00'}:00+09:00`);
    if (!amount) return fail('금액을 적어주세요.'); if (!party) return fail('어디에서 썼는지 적어주세요.'); if (isNaN(at)) return fail('날짜를 골라주세요.'); if (form.dir === 'out' && !form.cat) return fail('분류를 골라주세요.');
    S.save([{ type: 'manual', value: { dir: form.dir, amount, party, category: form.dir === 'out' ? form.cat : '', at: at.toISOString() } }]);
  }

  // ───────── 자산 직접 적기: 알림이 오지 않는 청약, 적금 등 ─────────
  function own(id) {
    const o = (S.data.assets || []).find(x => x.id === id) || { name: '', group: 'save', amount: '' }, cur = id ? Math.abs(S.worth.accounts.find(a => a.id === id).value).toLocaleString() : ''; form = { own: id, group: o.group };
    open(id ? o.name : '자산 직접 추가', field('oName', '이름', `placeholder="주택청약" value="${esc(o.name)}"`) + field('oAmt', '지금 잔액', `inputmode="numeric" placeholder="0" value="${cur}"`) + `<div class="row"><div class="lb">종류</div>${chips(['save', 'invest', 'bank', 'reserve', 'debt'].map(k => [k, Assets.GROUPS[k][0]]), o.group, 'kind')}</div>`
      + field('oFeed', '자동이체에 찍히는 글자 (선택)', `placeholder="예: 주택청약, 575700" value="${esc((o.feed || []).join(', '))}"`, '<p class="sub">은행 출금 알림에 이 글자가 있으면 지출로 세지 않고 여기 잔액에 더해요. 잔액을 고치면 그 뒤의 이체부터 다시 더해요.</p>') + `<div class="err"></div><button type="button" class="primary" data-act="saveOwn">저장</button>${id ? '<button type="button" class="second" data-act="dropOwn">지우기</button>' : ''}`);
  }
  function saveOwn() {
    const name = $('oName').value.trim(), v = $('oAmt').value.trim(); if (!name || !/\d/.test(v)) return fail('이름과 잔액을 적어주세요.');
    S.save([{ type: 'asset', id: form.own, value: { name, group: form.group, amount: digits(v), at: today().date, since: new Date().toISOString(), feed: $('oFeed').value.split(',').map(x => x.trim()).filter(x => x.length >= 2) } }]);
  }

  // ───────── 과거 내역 가져오기 ─────────
  let picked;
  function importer() {
    const old = S.data.old || [];
    open('과거 내역 가져오기', `<p class="say2">뱅크샐러드 → 설정 → 데이터 내보내기로 받은 엑셀을 골라주세요. 날짜, 금액, 내용, 결제수단만 저장하고 신용점수 같은 개인정보는 읽지 않아요.</p>${field('fFile', '엑셀 파일', 'type="file" accept=".xlsx"')}<div id="fSum"></div><div class="err"></div><button type="button" class="primary" data-act="runImport" id="fGo" disabled>가져오기</button>
      ${old.length ? `<p class="sub">지금 ${old.length.toLocaleString()}건을 가져와 뒀어요. 같은 파일을 다시 골라도 겹치지 않아요.</p><button type="button" class="second" data-act="askClear">가져온 내역 모두 지우기</button>` : ''}`);
  }
  async function readFile(f) {
    picked = null; $('fGo').disabled = true; $('fSum').innerHTML = ''; fail(''); if (!f) return;
    try {
      const rows = (await readXlsx(await f.arrayBuffer()))['가계부 내역']; if (!rows) throw new Error('‘가계부 내역’ 시트가 없어요. 뱅크샐러드에서 받은 파일인지 확인해 주세요.');
      const r = C.fromBanksalad(rows), have = new Set((S.data.old || []).map(x => x.id)), fresh = r.rows.filter(x => !have.has(x.id)), days = r.rows.map(x => C.kst(x.at).date).sort();
      if (!r.rows.length) throw new Error('파일에 거래가 없어요.');
      $('fSum').innerHTML = `<div class="note"><b>${days[0]} ~ ${days[days.length - 1]}</b><span>${r.rows.length.toLocaleString()}건 중 새로 넣을 내역 ${fresh.length.toLocaleString()}건${r.bad ? ` · 외화 등 읽지 못한 ${r.bad}건 제외` : ''}</span></div>`;
      picked = fresh; $('fGo').disabled = !fresh.length;
    } catch (e) { fail(e.message); }
  }
  async function runImport() {
    if (!picked || !picked.length) return; const rows = picked, n = rows.length; $('fGo').disabled = true; fail('저장하는 중이에요…');
    try { await S.importRows(rows); picked = null; close(); S.toast(`${n.toLocaleString()}건을 가져왔어요`); } catch (e) { fail(e.message); if ($('fGo')) $('fGo').disabled = false; }
  }
  const askClear = () => open('가져온 내역을 지울까요?', `<p class="say2">파일로 가져온 ${S.data.old.length.toLocaleString()}건이 구글 시트에서 지워져요. 알림으로 받은 내역과 분류 규칙은 그대로 있어요.</p><div class="err"></div><button type="button" class="primary" data-act="clearOld">지우기</button><button type="button" class="second" data-act="importer">취소</button>`);
  async function clearOld() { try { await S.importClear(); close(); S.toast('가져온 내역을 지웠어요'); } catch (e) { fail(e.message); } }

  // ───────── 설정 ─────────
  const nav = (act, title, sub) => navTo(`data-act="${act}"`, title, sub);
  function settings() {
    const last = S.data.raws.filter(r => r.app !== 'manual').slice(-1)[0], can = 'pushManager' in window && 'Notification' in window;
    open('설정', `${S.demo ? '<p class="say2">지금은 지어낸 예시를 보여드리고 있어요. 서버를 연결하면 내 가계부가 열려요.</p>' : ''}<div class="group">${S.demo ? '' : can ? toggle('sPush', '결제 알림 받기', S.pushed()) : ''}${nav('server', '서버 연결', S.demo ? '아직 연결하지 않았어요' : last ? `마지막 알림 ${dayName(C.kst(last.at).date)} ${C.kst(last.at).time}` : '아직 받은 알림이 없어요')}${nav('rules', '기억한 분류', `${S.data.rules.length}개`)}${nav('importer', '과거 내역 가져오기', S.data.old && S.data.old.length ? `${S.data.old.length.toLocaleString()}건 가져옴` : '뱅크샐러드 엑셀')}</div><div class="err"></div>${S.demo || can ? '' : '<p class="sub">결제 알림은 아이폰 홈 화면에 추가한 앱에서 켤 수 있어요.</p>'}`);
  }
  function rules() {
    const say = r => [r.match + (r.starts ? '…' : ''), r.dir === 'in' ? '받은 돈' : '', r.hide ? '지출 아님' : r.category, r.max != null ? (r.min === r.max ? won(r.min) : `${won(r.min)}~${won(r.max)}`) : '', r.split ? r.split.map(p => `${p.name} ${won(p.amount)}`).join(' + ') : '', r.from != null ? `${r.from}~${r.to}시` : ''].filter(Boolean).join(' · ');
    open('기억한 분류', (S.data.rules.length ? '<p class="say2">한 번 알려준 곳은 이대로 적어요. 지우면 다음부터 다시 물어봐요.</p>' : '<p class="say2">아직 없어요. 확인하기에서 분류를 고르면 여기에 쌓여요.</p>') + [...S.data.rules].reverse().map(r => `<div class="it">${tile(r.hide ? '정산' : r.category)}<span class="tx"><b>${esc(r.name || r.match)}</b><small>${esc(say(r))}</small></span><button type="button" class="link" data-delrule="${esc(r.id)}">지우기</button></div>`).join('') + '<div class="err"></div>');
  }
  const server = () => open('서버 연결', `<p class="say2">구글 Apps Script 주소와 PIN을 넣으면 내 가계부가 열려요. 이 기기에만 저장돼요.</p>${field('sApi', 'Apps Script 주소', `type="url" placeholder="https://script.google.com/macros/s/…/exec" value="${esc(S.api)}"`)}${field('sPin', 'PIN', 'type="password" inputmode="numeric" autocomplete="current-password"')}<div class="err"></div><button type="button" class="primary" data-act="connect">연결</button>${S.demo ? '' : '<button type="button" class="second" data-act="disconnect">이 기기에서 연결 끊기</button>'}`);
  async function connect() {
    const u = $('sApi').value.trim(), p = $('sPin').value.trim(); if (!/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(u)) return fail('https://script.google.com/…/exec 형식의 주소를 넣어주세요.'); if (!p) return fail('PIN을 적어주세요.');
    fail('연결하고 있어요…'); try { await S.connect(u, p); close(); S.toast('연결했어요'); } catch (e) { fail(/^(Failed to fetch|Load failed)$/.test(e.message) ? '서버에 닿지 못했어요. 주소와 배포 권한을 확인해 주세요.' : e.message); }
  }

  /** 분류 하나 자세히 */
  const category = name => { const c = V.category(name); open(c.title, c.body); };

  // ───────── 시트 안에서 누른 것. 처리했으면 true ─────────
  function click(b, d) {
    const one = (items, msg) => { S.commit(items, msg); step(); return true; };
    if (d.settle) return one([{ type: 'decide', id: d.settle, value: { settles: d.to } }], '정산으로 이었어요');
    if (d.income) return one([{ type: 'decide', id: d.income, value: { income: true } }], '수입으로 적었어요');
    if (d.hide) return one([dec(d.hide, { hidden: true })], '지출에서 뺐어요');
    if (d.early) return one([{ type: 'decide', id: d.early, value: { category: C.NET } }], '쓴 돈에서 뺐어요. 나중에 결제에서 이을 수 있어요');
    if (d.link) { link(d.link); return true; }
    if (d.pick) { form.on.has(d.pick) ? form.on.delete(d.pick) : form.on.add(d.pick); tally(); return true; }
    if (d.same) { const on = b.getAttribute('aria-pressed') !== 'true'; sheet.querySelectorAll(`[data-amt="${d.same}"]`).forEach(x => on ? form.on.add(x.dataset.pick) : form.on.delete(x.dataset.pick)); tally(); return true; }
    if (d.delrule) { S.save([{ type: 'rule', id: d.delrule, value: null }], '지웠어요', rules); return true; }
    if (d.quick) { quickSave(d.id, d.quick); return true; }
    if (d.gamt) { const same = S.state.gamt && S.state.gamt.key === d.g && S.state.gamt.amt === +d.gamt; S.state.gamt = same ? null : { key: d.g, amt: +d.gamt }; press('[data-gamt]', same ? null : b); return true; }
    if (d.gcat != null) { gcat(d); return true; }
    if (d.entry) { edit(d.entry); return true; }
    if (d.fc) { form.cat = d.fc; press('[data-fc]', b); return true; }
    if (d.kind) { form.group = d.kind; press('[data-kind]', b); return true; }
    if (d.scope) { form.scope = d.scope; press('[data-scope]', b); return true; }
    if ('time' in d) { form.time = !form.time; b.setAttribute('aria-pressed', form.time); return true; }
    if (d.split) { $('fShare').value = Math.round(find(form.id).amount / d.split).toLocaleString(); press('[data-split]', b); $('fPeople').value = ''; return true; }
    return false;
  }
  sheet.addEventListener('input', ev => {
    const t = ev.target; if (t.id === 'fRule') $('fScope').hidden = !t.checked;
    if (t.id === 'fPeople') { const n = digits(t.value); if (n > 0) { $('fShare').value = Math.round(find(form.id).amount / n).toLocaleString(); press('[data-split]', null); } }
    if (t.inputMode === 'numeric' && t.type !== 'password') { const n = digits(t.value); t.value = n ? n.toLocaleString() : ''; } // 쓰면서 세 자리마다 쉼표
  });
  sheet.addEventListener('change', async ev => {
    if (ev.target.id === 'fFile') readFile(ev.target.files[0]);
    if (ev.target.id === 'sPush') { const t = ev.target; t.disabled = true; fail(t.checked ? '켜고 있어요…' : ''); try { await S.push(t.checked); fail(''); S.toast(t.checked ? '결제 알림을 켰어요' : '결제 알림을 껐어요'); } catch (e) { t.checked = !t.checked; fail(e.message); } t.disabled = false; }
  });
  const setDir = k => { form.dir = k; $('mCats').hidden = k === 'in'; };
  const acts = { close, later, add, settings, rules, server, importer, runImport, askClear, clearOld, connect, saveEntry, saveLink, saveManual, saveOwn, review: () => review(), dropOwn: () => S.save([{ type: 'asset', id: form.own, value: null }], '지웠어요'), undo: () => { S.commit([{ type: 'decide', id: form.id, value: null }], '되돌렸어요'); step(); } };
  return { open, close, click, acts, quick, edit, own, category, setDir, fail, isOpen: () => dlg.open && !moving };
};
