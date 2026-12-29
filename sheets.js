/** 아래에서 올라오는 시트: 확인하기, 내역 고치기, 직접 입력, 설정, 가져오기. S의 commit/save로만 저장함 */
window.Sheets = (S, V) => {
  'use strict';
  const $ = id => document.getElementById(id), C = Core, won = C.won, { svg, tile } = Icons, { esc, dayName, today, find, bagOf } = V;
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
    const from = getComputedStyle(dlg).transform, end = () => { moving = null; dlg.classList.remove('closing', 'kb'); document.body.append($('toast')); dlg.close(); dlg.style.transform = ''; sheet.innerHTML = ''; };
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

  // 자판이 올라오면 그 위의 보이는 자리에 시트를 맞춤. 그래야 끝까지 내렸을 때 저장 버튼이 나옴
  const vv = window.visualViewport;
  function fit() {
    const kb = document.documentElement.clientHeight - vv.height - vv.offsetTop, up = dlg.open && kb > 120 && dlg.contains(document.activeElement), was = dlg.classList.contains('kb');
    dlg.classList.toggle('kb', up); if (!up) return; dlg.style.setProperty('--kb', kb + 'px'); dlg.style.setProperty('--vh', vv.height + 'px');
    if (!was) requestAnimationFrame(() => document.activeElement.scrollIntoView({ block: 'nearest' }));
  }
  if (vv) { vv.addEventListener('resize', fit); vv.addEventListener('scroll', fit); }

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

  /** 이 내역 무렵에 하고 있는 묶음. 끝낸 것은 뺌 */
  const openBags = e => S.book.groups.filter(g => !g.done && g.list.some(x => Math.abs(new Date(x.at) - new Date(e.at)) < 62 * 864e5));
  const putIn = e => openBags(e).slice(0, 1).map(g => `<button type="button" class="second" data-put="${g.id}" data-id="${e.id}">${esc(g.name)} 묶음에 넣기</button>`).join('');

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
    const sub = `${dayName(e.date)} ${e.time} · ${e.dir === 'in' || e.person ? C.via(e) + ' · ' : ''}${e.reason || (e.dir === 'in' || e.person ? '' : e.pay || C.APPS[e.app].name)}`.replace(/ · $/, '');
    if (e.ask === 'amount') return top(amountOf(e), e.name, sub) + `<button type="button" class="primary" data-entry="${e.id}">원화 금액 적기</button>`;
    if (e.ask === 'income') {
      const c = (e.candidates || []).map(x => ({ ...x, e: find(x.id) })).filter(x => x.e).slice(0, 3);
      const u = (e.cancels || []).map(x => find(x.id)).filter(Boolean);
      return top(amountOf(e), e.name, sub) + (u.length ? `<div class="lb">어느 결제가 취소됐나요?</div>${u.map(x => `<button type="button" class="cand" data-cancel="${e.id}" data-to="${x.id}"><span><b>${esc(x.name)}</b><small>${dayName(x.date)} ${x.time}</small></span><span class="am">${won(x.whole || x.amount)}</span></button>`).join('')}` : '') + (c.length ? `<div class="lb">이 결제의 정산인가요?</div>${c.map(x => `<button type="button" class="cand" data-settle="${e.id}" data-to="${x.id}"><span><b>${esc(x.e.name)}</b><small>${dayName(x.e.date)}${x.note ? ' · ' + x.note : ''}</small></span><span class="am">${won(x.e.amount)}<small>내 몫 ${won(x.e.share - e.amount)}</small></span></button>`).join('')}` : '') + `<div class="acts2">${putIn(e)}<button type="button" class="second" data-entry="${e.id}">결제 고르기·이름 적기</button><button type="button" class="second" data-early="${e.id}">정산인데 나중에 이을게요</button><button type="button" class="second" data-income="${e.id}">수입이에요</button><button type="button" class="second" data-hide="${e.id}">내 돈을 옮긴 거예요</button></div>`;
    }
    const ok = e.status !== 'review';
    return top(amountOf(e), e.name, sub) + cats(ok ? e.category : '', `id="${e.id}" data-quick`, e.guess) + `<div class="acts2">${putIn(e)}<button type="button" class="second" data-hide="${e.id}">지출 아님</button><button type="button" class="second" data-entry="${e.id}">자세히 적기</button></div>`;
  }
  // 가져온 내역은 상대별로 묶어서 한 번만 물음. 답은 규칙으로 저장돼 앞으로 오는 알림에도 적용
  function askGroup(g) {
    const by = new Map(); g.list.forEach(e => by.set(e.amount, (by.get(e.amount) || 0) + 1));
    const amts = [...by].sort((a, b) => b[1] - a[1] || b[0] - a[0]), k = esc(g.key), on = S.state.gamt && S.state.gamt.key === g.key ? S.state.gamt.amt : 0;
    return top((g.dir === 'in' ? '+' : '') + won(g.total), g.party, `${g.one ? `${dayName(g.list[0].date)} ${g.list[0].time} · 비상금 계좌` : `가져온 내역 ${g.n}건`} · ${g.reason}`)
      + (amts.length > 1 && amts.length <= 12 ? `<div class="lb">금액마다 다르면 금액부터 골라주세요</div><div class="chips wrap">${amts.map(([a, n]) => `<button type="button" data-gamt="${a}" data-g="${k}" aria-pressed="${a === on}">${won(a)}${n > 1 ? ` × ${n}` : ''}</button>`).join('')}</div>` : '')
      + (g.dir === 'in' ? '' : cats('', `g="${k}" data-gcat`)) + `<div class="acts2">${(g.dir === 'in' ? [['수입', '수입이에요'], [C.NET, '정산받은 돈이에요'], ['', '내 돈을 옮긴 거예요']] : [[C.NET, '정산해 준 돈이에요'], ['', '지출 아님']]).concat([['?', '기억이 안 나요']]).map(([v, n]) => `<button type="button" class="second" data-gcat="${v}" data-g="${k}">${n}</button>`).join('')}<button type="button" class="second" data-find="${esc(g.party)}">내역 보기</button></div>`;
  }
  function askRaw(u) { return top('읽지 못한 알림', '', `${C.APPS[u.app].name} · ${dayName(C.kst(u.at).date)}`) + `<div class="raw">${esc(rawOf(S.data.raws.find(r => r.id === u.id) || {}))}</div><div class="acts2"><button type="button" class="second" data-hide="${u.id}">거래가 아니에요</button><button type="button" class="second" data-act="add">직접 적기</button></div>`; }
  function gcat(d) {
    const g = S.book.asks.find(x => x.key === d.g); if (!g) return;
    const amt = S.state.gamt && S.state.gamt.key === g.key ? S.state.gamt.amt : 0, n = amt ? g.list.filter(e => e.amount === amt).length : g.n;
    // 기억 안 남: 나간 돈은 쓴 돈이니 '기타' 지출로, 들어온 돈은 수입도 정산도 아닌 것으로. 앞으로 오는 건 다시 물음
    const ans = d.gcat === '?' ? { until: new Date().toISOString(), ...(g.dir === 'in' ? { hide: true, why: '기억 안 남' } : { category: '기타' }) } : d.gcat ? { category: d.gcat } : { hide: true };
    S.state.gamt = null;
    if (g.one) { const v = d.gcat ? { category: d.gcat === '?' ? '기타' : d.gcat, hidden: false } : { hidden: true }; S.commit(g.list.map(e => dec(e.id, v)), '정리했어요'); return step(); } // 이름이 모두 'CMA 출금'이라 규칙으로 만들지 않고 그 건에만 적용
    S.commit([{ type: 'rule', id: '', value: { match: g.party, dir: g.dir, ...ans, ...(amt ? { min: amt, max: amt } : {}) } }], `${n}건을 정리했어요`); step();
  }
  /** 푸시를 눌러서 열었을 때: 그 결제만 바로 */
  function quick(id) {
    const m = S.book.moves.find(x => x.ids.includes(id)); if (m) return moved(m);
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
  const moved = m => open('계좌 이동', top(won(m.amount), m.name, `${dayName(m.date)} ${m.time}`) + '<p class="say2">내 계좌끼리 옮긴 돈이라 쓴 돈에 넣지 않았어요.</p><button type="button" class="primary" data-act="close">알겠어요</button>');
  function edit(id) {
    const e = find(id); if (!e) { const m = S.book.moves.find(x => x.id === id); return m && moved(m); } const keep = flow;
    const show = (t, b) => { open(t, b); flow = keep; };
    if (e.undone) { const k = C.kst(e.undone.at); return show('취소된 결제', top(won(e.whole || e.amount), e.name, `${dayName(e.date)} ${e.time}`) + `<p class="say2">${dayName(k.date)} ${k.time}에 ${e.undone.party ? `<b>${esc(e.undone.party)}</b> 이름으로 ` : ''}돌아와서 쓴 돈에 넣지 않았어요.</p><div class="err"></div><button type="button" class="primary" data-act="close">알겠어요</button><button type="button" class="second" data-uncancel="${e.undone.id}">취소가 아니에요</button>${rawBox(rawText(e))}`); }
    if (e.whole) return show('나눠 적은 결제', top(won(e.whole), e.party, `${dayName(e.date)} ${e.time} · 규칙대로 나눴어요`) + S.book.entries.filter(x => x.id === id).map(x => `<div class="it">${tile(x.category)}<span class="tx"><b>${esc(x.name)}</b><small>${esc(x.category)}</small></span><span class="am">${won(x.amount)}</span></div>`).join('') + `<div class="err"></div><button type="button" class="second" data-hide="${id}">지출에서 빼기</button>`);
    const canRule = e.party && !e.person && e.party !== '카카오페이' && e.app !== 'manual', pg = C.PG.test(e.party), mix = C.mixed(e.party);
    form = { id, cat: e.category, scope: pg || mix ? 'near' : 'all', time: false, canRule };
    const raw = rawBox(rawText(e)), when = `${dayName(e.date)} ${e.time}`;
    if (e.dir === 'in' && e.group) return show('받은 돈', top(amountOf(e), e.name, `${when} · ${C.via(e)}`) + bagNav(e) + raw);
    if (e.dir === 'in') return show('받은 돈', received(e, `${when} · ${C.via(e)}`) + raw);
    const got = e.settled.reduce((s, x) => s + x.amount, 0);
    show('내역', top(amountOf(e), '', [when, e.pay || C.APPS[e.app].name, e.months ? `${e.months}개월 할부` : '', e.move && e.hidden ? (e.by === '저축·투자' ? e.by : '계좌 이동') : e.hidden ? `지출 아님, ${e.by}` : e.by].filter(Boolean).join(' · '))
      + (!e.amount || e.cur ? field('fAmt', '원화 금액', `inputmode="numeric" value="${e.amount || ''}"`) : '') + field('fName', '이름', `value="${esc(e.name)}"`)
      + `<div class="lb">분류</div><div id="fCats">${cats(form.cat, 'fc')}</div>`
      + (e.group ? `<div class="row">${bagNav(e)}</div>` : e.amount ? `<div class="row">${got || e.done ? navTo(`data-link="${id}"`, got ? `${new Set(e.settled.map(s => s.id)).size}번 받은 돈 ${won(got)}` : '정산 완료', e.done ? '정산 완료' : '눌러서 고치거나 풀 수 있어요') : bagNav(e)}</div>` : '')
      + field('fNote', '메모', `value="${esc(e.note)}"`)
      + `<div class="group">${e.amount ? toggle('fFix', '고정비로 보기', e.fixed) : ''}${canRule ? toggle('fRule', `‘${esc(e.party)}’ 다음에도 이대로 적기`, e.status === 'review' && !mix) : ''}</div>`
      + (canRule ? `<div id="fScope" ${e.status === 'review' && !mix ? '' : 'hidden'}><div class="chips wrap">${[['near', `${won(e.amount)} 안팎만`], ['all', '금액 상관없이']].map(([k, n]) => `<button type="button" data-scope="${k}" aria-pressed="${form.scope === k}">${n}</button>`).join('')}<button type="button" data-time aria-pressed="false">${(e.hour + 22) % 24}~${(e.hour + 2) % 24}시만</button></div>${pg ? '<p class="sub">결제대행사 이름이라 다른 가게도 같은 이름으로 올 수 있어요.</p>' : mix ? '<p class="sub">이 조건에 맞으면 더 묻지 않아요. 늘 같은 걸 살 때만 켜주세요.</p>' : ''}</div>` : '')
      + `<div class="err"></div><button type="button" class="primary" data-act="saveEntry">저장</button>${e.hidden ? '<button type="button" class="second" data-act="undo">처음 상태로 되돌리기</button>' : e.group ? '' : `<button type="button" class="second" data-hide="${id}">지출에서 빼기</button>`}${raw}`);
  }
  // ───────── 받은 돈: 무엇이었는지, 정산이면 어느 결제였는지 ─────────
  const KINDS = [['settle', '정산받은 돈'], ['income', '수입·용돈'], ['move', '내 돈을 옮김']];
  function received(e, when) {
    const d = S.data.decisions[e.id] || {}, gap = x => Math.abs(new Date(x.at) - new Date(e.at)), on = linksOf(e), sure = (e.candidates || []).map(x => x.id);
    form = { id: e.id, to: new Set(on.filter(find)), kind: on.length || e.category === C.NET ? 'settle' : e.category === '수입' ? 'income' : d.hidden || (e.hidden && !/기억|확인 전/.test(e.by)) ? 'move' : '' };
    const l = S.book.entries.filter(x => x.dir === 'out' && (form.to.has(x.id) || (!x.hidden && !x.done && !x.group && !x.whole && x.amount >= 1000 && x.share > 0 && gap(x) < 31 * 864e5))).sort((a, b) => form.to.has(b.id) - form.to.has(a.id) || sure.includes(b.id) - sure.includes(a.id) || (b.amount >= e.amount) - (a.amount >= e.amount) || gap(a) - gap(b)).slice(0, 40);
    const row = x => `<button type="button" class="cand" data-topay="${x.id}" aria-pressed="${form.to.has(x.id)}"><span><b>${esc(x.name)}</b><small>${dayName(x.date)}${x.settled.length ? ` · 받은 돈 ${won(x.settled.reduce((s, k) => s + k.amount, 0))}` : ''}</small></span><span class="am">${won(x.amount)}</span></button>`;
    return top('+' + won(e.amount), '', when) + `<div class="row"><div class="lb">무엇이었나요?</div>${chips(KINDS, form.kind, 'inkind')}</div>` + field('fName', '이름', `value="${esc(e.name)}" placeholder="예: 세금 환급"`)
      + `<div id="fPays" ${form.kind === 'settle' ? '' : 'hidden'}><div class="lb">어느 결제였나요? <small>모르면 비워 두고 나중에 이어도 돼요</small></div>${l.slice(0, 6).map(row).join('') || '<p class="sub">앞뒤 한 달 안에 이을 결제가 없어요.</p>'}${l.length > 6 ? `<details class="rawbox"><summary>다른 결제 ${l.length - 6}건 보기</summary>${l.slice(6).map(row).join('')}</details>` : ''}${e.left > 0 && on.length ? toggle('fDone', `정산 완료 <small>남은 ${won(e.left)}은 더 묻지 않기</small>`, e.done) : ''}${on.length ? '' : `<div class="row">${bagNav(e)}</div>`}</div>`
      + field('fNote', '메모', `value="${esc(e.note)}"`) + '<div class="err"></div><button type="button" class="primary" data-act="saveIn">저장</button>';
  }
  function saveIn() {
    const e = find(form.id), name = $('fName').value.trim(), note = $('fNote').value.trim(), to = [...form.to]; if (!form.kind) return fail('무엇이었는지 골라주세요.');
    const value = { ...(name && name !== e.party ? { name } : {}), ...(note ? { note } : {}), ...(form.kind === 'income' ? { income: true } : form.kind === 'move' ? { hidden: true } : to.length ? { settles: to.length > 1 ? to : to[0] } : { category: C.NET }), ...(form.kind === 'settle' && ($('fDone') ? $('fDone').checked : e.done) ? { done: true } : {}) };
    S.commit([{ type: 'decide', id: e.id, value }], '저장했어요'); step();
  }

  // ───────── 묶어서 정산: 결제, 받은 돈, 돌려준 돈을 한 덩어리로. 기록 하나({ group, ids, done })로 저장해서 풀면 모두 원래대로 ─────────
  const bagNav = e => { const g = e.group && bagOf(e.group); return g ? navTo(`data-bag="${g.id}"`, `${esc(g.name)} 묶음`, `${g.list.length}건 · 내가 쓴 돈 ${won(g.net)}`) : navTo(`data-tobag="${e.id}"`, '묶어서 정산', '밥값부터 여행까지, 낸 돈과 받은 돈을 함께 골라요'); };
  const bagId = () => [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, '0')).join('');
  const SHOW = [['on', '담은 내역'], ['in', '받은 돈'], ['send', '보낸 돈'], ['pay', '결제']], LOST = /^(확인 전|기억 안 남|제외함)$/;
  const kindOf = x => x.dir === 'in' ? 'in' : x.category === C.NET || x.ask === 'send' || (x.hidden && x.kind === 'move') ? 'send' : 'pay';
  /** 하고 있는 묶음이 있으면 거기에 넣을지 먼저 물음 */
  function toBag(id) {
    const e = find(id), l = openBags(e), keep = flow; if (!l.length) return bag('', id);
    open('묶어서 정산', top(amountOf(e), e.name, `${dayName(e.date)} ${e.time}`) + l.map(g => `<button type="button" class="cand" data-put="${g.id}" data-id="${id}"><span><b>${esc(g.name)}에 넣기</b><small>${g.list.length}건 · 내가 쓴 돈 ${won(g.net)}</small></span></button>`).join('') + `<button type="button" class="second" data-newbag="${id}">새로 묶기</button>`); flow = keep;
  }
  function putBag(gid, id) { const v = S.data.decisions[gid]; if (v.ids.length >= 130) return S.toast('한 묶음에 130건까지 담을 수 있어요'); S.commit([{ type: 'decide', id: gid, value: { ...v, ids: [...new Set([...v.ids, id])] } }], `${v.group}에 넣었어요`); step(); }
  function bag(gid, seed) {
    const g = gid && bagOf(gid), base = g ? g.list : [find(seed)].filter(Boolean), keep = flow; if (!base.length) return;
    const t = base.map(x => +new Date(x.at)), a = Math.min(...t), b = Math.max(...t), away = x => { const T = +new Date(x.at); return T < a ? a - T : T > b ? T - b : 0; };
    const can = x => !x.group && !x.move && !x.whole && !x.bill && x.amount && (!x.hidden || LOST.test(x.by)) && (x.dir === 'out' || x.offset || x.settles || x.ask === 'income' || x.hidden) && +new Date(x.at) > a - 31 * 864e5 && +new Date(x.at) < b + 62 * 864e5;
    const l = S.book.entries.filter(x => base.includes(x) || can(x)).sort((x, y) => away(x) - away(y) || new Date(x.at) - new Date(y.at));
    form = { bag: gid || bagId(), old: g, l, on: new Set(g ? S.data.decisions[gid].ids : [seed]), show: g ? 'on' : base[0].dir === 'in' ? 'pay' : 'in' };
    open('묶어서 정산', field('fBag', '이름', `value="${esc(g ? g.name : base[0].dir === 'out' && kindOf(base[0]) === 'pay' ? base[0].name : '')}" maxlength="30" placeholder="예: 7월 여행" autocomplete="off"`) + `<div class="bagtop"><div class="got" id="bagSum"></div><div class="chips" id="bagShow">${SHOW.map(([k, n]) => `<button type="button" data-show="${k}">${n}</button>`).join('')}</div></div><div id="bagList"></div>`
      + `<div class="err"></div><div class="keep"><button type="button" class="primary" data-act="saveBag">저장</button></div>${g && g.done ? '<button type="button" class="second" data-act="reopenBag">정산 다시 열기</button>' : '<button type="button" class="second" data-act="doneBag">저장하고 정산 완료</button>'}${g ? '<button type="button" class="quiet" data-act="dropBag">묶음 풀기</button>' : ''}`);
    flow = keep; bagList();
  }
  function bagList() {
    const l = form.l.filter(x => form.show === 'on' ? form.on.has(x.id) : kindOf(x) === form.show), by = new Map(), sign = x => (x.dir === 'in' ? '+' : '−') + won(x.amount);
    l.forEach(x => { const k = kindOf(x), key = k === 'pay' ? x.id : k + x.amount; by.set(key, (by.get(key) || []).concat(x)); });
    const row = x => { const o = linksOf(x).filter(find); return `<button type="button" class="cand" data-put1="${x.id}"><span><b>${esc(x.name)}</b><small>${dayName(x.date)}${kindOf(x) === 'pay' ? (x.category ? ` · ${esc(x.category)}` : '') : ` · ${esc(C.via(x))}`}${o.length ? ` · ${esc(find(o[0]).name)}에 연결됨` : ''}</small></span><span class="am ${x.dir === 'in' ? 'in' : ''}">${sign(x)}</span></button>`; };
    const many = g => { const d = g.map(x => x.date).sort(), z = d[d.length - 1]; return `<button type="button" class="cand" data-putall="${g.map(x => x.id).join()}"><span><b>${won(g[0].amount)}씩 ${g.length}번</b><small>${V.dot(d[0])}${d[0] === z ? '' : ` ~ ${V.dot(z)}`}</small></span><span class="am ${g[0].dir === 'in' ? 'in' : ''}">${sign({ ...g[0], amount: g[0].amount * g.length })}</span></button><details class="rawbox"><summary>하나씩 고르기</summary>${g.map(row).join('')}</details>`; };
    const html = [...by.values()].map(g => g.length > 2 ? many(g) : g.map(row).join('')), n = form.show === 'on' ? 200 : 20;
    $('bagList').innerHTML = (html.slice(0, n).join('') || `<p class="sub mid">${form.show === 'on' ? '아직 담은 내역이 없어요.' : '이 무렵에는 고를 내역이 없어요.'}</p>`) + (html.length > n ? `<details class="rawbox"><summary>${html.length - n}개 더 보기</summary>${html.slice(n).join('')}</details>` : ''); bagSum();
  }
  function bagSum() {
    const l = form.l.filter(x => form.on.has(x.id)), add = a => a.reduce((s, x) => s + x, 0);
    // 묶지 않은 돈이 이미 채운 만큼은 나간 돈에서 뺌 (core.js의 pool과 같은 셈)
    const paid = add(l.filter(x => x.dir === 'out').map(x => x.amount - add(x.settled.filter(k => !form.on.has(k.id)).map(k => k.amount)))), got = add(l.filter(x => x.dir === 'in').map(x => x.amount)), net = paid - got;
    $('bagSum').innerHTML = `<span>나간 돈<b>${won(paid)}</b></span><span>받은 돈<b>${won(got)}</b></span><span>${net < 0 ? '남은 돈' : '내가 쓴 돈'}<b class="hit">${won(Math.abs(net))}</b></span>`;
    sheet.querySelectorAll('[data-show]').forEach(b => { b.setAttribute('aria-pressed', b.dataset.show === form.show); if (b.dataset.show === 'on') b.textContent = `담은 내역 ${l.length}`; });
    sheet.querySelectorAll('[data-put1]').forEach(b => b.setAttribute('aria-pressed', form.on.has(b.dataset.put1)));
    sheet.querySelectorAll('[data-putall]').forEach(b => b.setAttribute('aria-pressed', b.dataset.putall.split(',').every(k => form.on.has(k))));
  }
  /** done: true 정산 완료, false 다시 열기, 없으면 그대로 */
  function saveBag(done) {
    const name = $('fBag').value.trim(), ids = [...form.on], end = done == null ? !!(form.old && form.old.done) : done;
    if (!name) return fail('이름을 적어주세요.'); if (ids.length < 2) return fail('함께 정산할 내역을 두 건 이상 골라주세요.'); if (ids.length > 130) return fail('한 묶음에 130건까지 담을 수 있어요.');
    S.commit([{ type: 'decide', id: form.bag, value: { group: name, ids, ...(end ? { done: true } : {}) } }], done ? '정산을 끝냈어요' : done === false ? '정산을 다시 열었어요' : `${ids.length}건을 묶었어요`); step();
  }

  // ───────── 대신 낸 결제에 받은 돈 잇기 ─────────
  const linksOf = x => [].concat((S.data.decisions[x.id] || {}).settles || []);
  function link(id) {
    const e = find(id), T = +new Date(e.at), keep = flow, away = x => new Date(x.at) - T;
    // 다 쓴 돈과 정산을 끝낸 돈은 목록에서 뺌. 이 결제에 이어 둔 것은 언제나 보임
    const others = x => S.book.entries.reduce((s, o) => s + (o.id === id ? 0 : (o.settled || []).reduce((t, k) => t + (k.id === x.id ? k.amount : 0), 0)), 0);
    const near = x => away(x) > -31 * 864e5 && away(x) < 62 * 864e5 && (x.offset || x.settles || x.ask === 'income' || /^(확인 전|기억 안 남)$/.test(x.by));
    const l = S.book.entries.filter(x => x.dir === 'in' && !x.group && x.amount >= 100 && (linksOf(x).includes(id) || (near(x) && !x.done && x.amount > others(x)))).sort((a, b) => linksOf(b).includes(id) - linksOf(a).includes(id) || Math.abs(away(a)) - Math.abs(away(b)));
    form = { id, link: new Map(l.map(x => [x.id, x.amount - others(x)])), was: new Set(l.filter(x => linksOf(x).includes(id)).map(x => x.id)), on: new Set() }; form.was.forEach(k => form.on.add(k));
    const by = new Map(); l.forEach(x => by.set(x.amount, (by.get(x.amount) || []).concat(x)));
    const row = x => { const left = form.link.get(x.id), o = linksOf(x).filter(k => k !== id && find(k)); return `<button type="button" class="cand" data-pick="${x.id}" data-amt="${x.amount}" aria-pressed="false"><span><b>${esc(x.name)}</b><small>${dayName(x.date)} · ${esc(C.via(x))}${o.length ? ` · ${esc(find(o[0]).name)}에 연결됨` : ''}</small></span><span class="am">${won(x.amount)}${left < x.amount ? `<small>남은 돈 ${won(left)}</small>` : ''}</span></button>`; };
    const many = g => { const d = g.map(x => x.date).sort(); return `<button type="button" class="cand" data-same="${g[0].amount}" aria-pressed="false"><span><b>${won(g[0].amount)}씩 ${g.length}번</b><small>${V.dot(d[0])}${d[0] === d[g.length - 1] ? '' : ` ~ ${V.dot(d[g.length - 1])}`}</small></span><span class="am">${won(g[0].amount * g.length)}</span></button><details class="rawbox"><summary>한 명씩 고르기</summary>${g.map(row).join('')}</details>`; };
    open('받은 돈 연결', top(won(e.amount), e.name, `${dayName(e.date)} ${e.time}`) + `<div class="got" id="got"></div><div class="lb">받은 돈</div>`
      + ([...by.values()].map(g => g.length > 2 ? many(g) : g.map(row).join('')).join('') || '<p class="sub">앞 한 달, 뒤 두 달 안에 이을 수 있는 돈이 없어요.</p>')
      + `<div class="err"></div><button type="button" class="primary" data-act="saveLink">저장</button>${e.done ? '<button type="button" class="second" data-act="reopen">정산 다시 열기</button>' : '<button type="button" class="second" data-act="doneLink">저장하고 정산 완료</button><p class="sub">정산 완료를 누르면 고른 돈이 다른 결제의 목록에 더 나오지 않아요.</p>'}${l.some(x => form.was.has(x.id) && linksOf(x).length > 1) ? '<button type="button" class="quiet" data-act="unlinkAll">다른 결제에 이은 것까지 모두 풀기</button>' : ''}`);
    flow = keep; tally();
  }
  function tally() {
    const e = find(form.id), sum = [...form.on].reduce((s, k) => s + form.link.get(k), 0), need = e.amount;
    $('got').innerHTML = `<span>받은 돈<b>${won(sum)}</b></span><span>내 몫<b>${won(Math.max(0, need - sum))}</b></span><span>남는 돈<b>${sum > need ? won(sum - need) : '-'}</b></span>`;
    sheet.querySelectorAll('[data-pick]').forEach(b => b.setAttribute('aria-pressed', form.on.has(b.dataset.pick)));
    sheet.querySelectorAll('[data-same]').forEach(b => b.setAttribute('aria-pressed', [...sheet.querySelectorAll(`[data-amt="${b.dataset.same}"]`)].every(x => form.on.has(x.dataset.pick))));
  }
  /** done: true 정산 완료, false 다시 열기, 없으면 그대로. 고른 돈과 이 결제에 같이 적음 */
  function saveLink(done) {
    const mark = v => { const { done: was, ...rest } = v; return (done == null ? was : done) ? { ...rest, done: true } : rest; };
    const items = [...form.link.keys()].filter(k => form.on.has(k) !== form.was.has(k) || (done != null && form.on.has(k))).map(k => {
      const { settles, ...rest } = S.data.decisions[k] || {}, to = [].concat(settles || []).filter(x => x !== form.id && find(x)); if (form.on.has(k)) { to.push(form.id); delete rest.hidden; }
      if (!form.on.has(k) && !to.length) delete rest.done; // 푼 돈은 다시 고를 수 있게
      const value = form.on.has(k) ? mark({ ...rest, settles: to.length > 1 ? to : to[0] }) : { ...rest, ...(to.length ? { settles: to.length > 1 ? to : to[0] } : {}) }; return { type: 'decide', id: k, value: Object.keys(value).length ? value : null };
    });
    if (done != null) { const v = mark(S.data.decisions[form.id] || {}); items.push({ type: 'decide', id: form.id, value: Object.keys(v).length ? v : null }); }
    if (items.length > 50) return fail('한 번에 49건까지 이을 수 있어요.');
    if (items.length) S.commit(items, done ? '정산을 끝냈어요' : done === false ? '정산을 다시 열었어요' : form.on.size ? `받은 돈 ${form.on.size}건을 이었어요` : '연결을 풀었어요'); step();
  }
  /** 이 결제에 이은 돈을, 함께 이어 둔 다른 결제에서도 모두 풂. 정산 완료 표시도 지움 */
  function unlinkAll() {
    const ks = [...form.was], pays = [...new Set(ks.flatMap(k => linksOf(find(k))))], D = S.data.decisions, strip = k => { const { settles, done, ...rest } = D[k]; return { type: 'decide', id: k, value: Object.keys(rest).length ? rest : null }; };
    const items = ks.concat(pays.filter(k => D[k] && D[k].done)).map(strip); if (items.length > 50) return fail('한 번에 50건까지 풀 수 있어요.');
    S.commit(items, `${ks.length}건의 연결을 모두 풀었어요`); step();
  }
  function saveEntry() {
    const e = find(form.id); if (!form.cat || form.cat === '정산') return fail('분류를 골라주세요.');
    const name = $('fName').value.trim(), p = { category: form.cat, note: $('fNote').value.trim(), hidden: false }; p.name = name && name !== e.party ? name : '';
    if ($('fAmt')) { const a = digits($('fAmt').value); if (!a) return fail('원화 금액을 적어주세요.'); p.amount = a; }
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
    const k = today(); form = { cat: '', dir: 'out', id: S.newId() }; // 다시 눌러도 같은 id라 한 번만 저장됨
   
    open('직접 적기', `<div data-seg="dir"></div><div class="row amount"><label for="mAmt">금액</label><input id="mAmt" inputmode="numeric" placeholder="0" autocomplete="off"><span>원</span></div>${field('mName', '어디에서', 'placeholder="가게나 사람 이름" autocomplete="off"')}<div class="row two"><div><label for="mDate">날짜</label><input class="field" type="date" id="mDate" value="${k.date}" max="${k.date}"></div><div><label for="mTime">시각</label><input class="field" type="time" id="mTime" value="${k.time}"></div></div><div id="mCats"><div class="lb">분류</div>${cats('', 'fc')}</div><div class="err"></div><button type="button" class="primary" data-act="saveManual">저장</button>`);
  }
  function saveManual() {
    const amount = digits($('mAmt').value), party = $('mName').value.trim(), at = new Date(`${$('mDate').value}T${$('mTime').value || '12:00'}:00+09:00`);
    if (!amount) return fail('금액을 적어주세요.'); if (!party) return fail('어디에서 썼는지 적어주세요.'); if (isNaN(at)) return fail('날짜를 골라주세요.'); if (form.dir === 'out' && !form.cat) return fail('분류를 골라주세요.');
    S.save([{ type: 'manual', id: form.id, value: { dir: form.dir, amount, party, category: form.dir === 'out' ? form.cat : '', at: at.toISOString() } }]);
  }

  // ───────── 자산 직접 적기: 알림이 오지 않는 청약, 적금 등 ─────────
  function own(id) {
    const o = (S.data.assets || []).find(x => x.id === id) || { name: '', group: 'save', amount: '' }, cur = id ? Math.abs(S.worth.accounts.find(a => a.id === id).value).toLocaleString() : ''; form = { own: id, id: id || S.newId(), group: o.group };
    open(id ? o.name : '자산 직접 추가', field('oName', '이름', `placeholder="주택청약" value="${esc(o.name)}"`) + field('oAmt', '지금 잔액', `inputmode="numeric" placeholder="0" value="${cur}"`) + `<div class="row"><div class="lb">종류</div>${chips(['save', 'invest', 'bank', 'reserve', 'debt'].map(k => [k, Assets.GROUPS[k][0]]), o.group, 'kind')}</div>`
      + field('oFeed', '자동이체에 찍히는 글자 (선택)', `placeholder="예: 주택청약, 575700" value="${esc((o.feed || []).join(', '))}"`, '<p class="sub">은행 출금 알림에 이 글자가 있으면 지출로 세지 않고 여기 잔액에 더해요. 잔액을 고치면 그 뒤의 이체부터 다시 더해요.</p>') + `<div class="err"></div><button type="button" class="primary" data-act="saveOwn">저장</button>${id ? '<button type="button" class="second" data-act="dropOwn">지우기</button>' : ''}`);
  }
  function saveOwn() {
    const name = $('oName').value.trim(), v = $('oAmt').value.trim(); if (!name || !/\d/.test(v)) return fail('이름과 잔액을 적어주세요.');
    S.save([{ type: 'asset', id: form.id, value: { name, group: form.group, amount: digits(v), at: today().date, since: new Date().toISOString(), feed: $('oFeed').value.split(',').map(x => x.trim()).filter(x => x.length >= 2) } }]);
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
    fail('연결하고 있어요…'); try { await S.connect(u, p); close(); S.toast('연결했어요'); } catch (e) { fail(e.lost ? '서버에 닿지 못했어요. 주소와 배포 권한을 확인해 주세요.' : e.message); }
  }

  /** 분류 하나 자세히 */
  const category = name => { const c = V.category(name); open(c.title, c.body); };

  // ───────── 시트 안에서 누른 것. 처리했으면 true ─────────
  function click(b, d) {
    const one = (items, msg) => { S.commit(items, msg); step(); return true; };
    if (d.settle) return one([{ type: 'decide', id: d.settle, value: { settles: d.to } }], '정산으로 이었어요');
    if (d.cancel) return one([{ type: 'decide', id: d.cancel, value: { cancels: d.to } }], '취소된 결제로 뺐어요');
    if (d.uncancel) return one([{ type: 'decide', id: d.uncancel, value: { cancels: false } }], '다시 쓴 돈에 넣었어요');
    if (d.income) return one([{ type: 'decide', id: d.income, value: { income: true } }], '수입으로 적었어요');
    if (d.hide) return one([dec(d.hide, { hidden: true })], '지출에서 뺐어요');
    if (d.early) return one([{ type: 'decide', id: d.early, value: { category: C.NET } }], '쓴 돈에서 뺐어요. 나중에 결제에서 이을 수 있어요');
    if (d.link) { link(d.link); return true; }
    if (d.bag) { bag(d.bag); return true; }
    if (d.tobag) { toBag(d.tobag); return true; }
    if (d.newbag) { bag('', d.newbag); return true; }
    if (d.put) { putBag(d.put, d.id); return true; }
    if (d.show) { // 다른 목록은 처음부터 보이게
      form.show = d.show; bagList(); const s = $('sbody'), y = s.scrollTop + $('bagList').getBoundingClientRect().top - s.getBoundingClientRect().top - sheet.querySelector('.bagtop').offsetHeight; if (s.scrollTop > y) s.scrollTop = y; return true;
    }
    if (d.put1) { form.on.has(d.put1) ? form.on.delete(d.put1) : form.on.add(d.put1); bagSum(); return true; }
    if (d.putall) { const on = b.getAttribute('aria-pressed') !== 'true'; d.putall.split(',').forEach(k => on ? form.on.add(k) : form.on.delete(k)); bagSum(); return true; }
    if (d.pick) { form.on.has(d.pick) ? form.on.delete(d.pick) : form.on.add(d.pick); tally(); return true; }
    if (d.same) { const on = b.getAttribute('aria-pressed') !== 'true'; sheet.querySelectorAll(`[data-amt="${d.same}"]`).forEach(x => on ? form.on.add(x.dataset.pick) : form.on.delete(x.dataset.pick)); tally(); return true; }
    if (d.inkind) { form.kind = d.inkind; press('[data-inkind]', b); $('fPays').hidden = d.inkind !== 'settle'; return true; }
    if (d.topay) { const on = !form.to.has(d.topay); on ? form.to.add(d.topay) : form.to.delete(d.topay); b.setAttribute('aria-pressed', on); return true; }
    if (d.delrule) { S.save([{ type: 'rule', id: d.delrule, value: null }], '지웠어요', rules); return true; }
    if (d.quick) { quickSave(d.id, d.quick); return true; }
    if (d.gamt) { const same = S.state.gamt && S.state.gamt.key === d.g && S.state.gamt.amt === +d.gamt; S.state.gamt = same ? null : { key: d.g, amt: +d.gamt }; press('[data-gamt]', same ? null : b); return true; }
    if (d.gcat != null) { gcat(d); return true; }
    if (d.entry) { edit(d.entry); return true; }
    if (d.fc) { form.cat = d.fc; press('[data-fc]', b); return true; }
    if (d.kind) { form.group = d.kind; press('[data-kind]', b); return true; }
    if (d.scope) { form.scope = d.scope; press('[data-scope]', b); return true; }
    if ('time' in d) { form.time = !form.time; b.setAttribute('aria-pressed', form.time); return true; }
    return false;
  }
  sheet.addEventListener('input', ev => {
    const t = ev.target; if (t.id === 'fRule') $('fScope').hidden = !t.checked;
    if (t.inputMode === 'numeric' && t.type !== 'password') { const n = digits(t.value); t.value = n ? n.toLocaleString() : ''; if (t.id === 'mAmt') t.style.fontSize = t.value.length > 11 ? Math.max(20, Math.floor(44 * 11 / t.value.length)) + 'px' : ''; } // 쓰면서 세 자리마다 쉼표
  });
  sheet.addEventListener('change', async ev => {
    if (ev.target.id === 'fFile') readFile(ev.target.files[0]);
    if (ev.target.id === 'sPush') { const t = ev.target; t.disabled = true; fail(t.checked ? '켜고 있어요…' : ''); try { await S.push(t.checked); fail(''); S.toast(t.checked ? '결제 알림을 켰어요' : '결제 알림을 껐어요'); } catch (e) { t.checked = !t.checked; fail(e.message); } t.disabled = false; }
  });
  const setDir = k => { form.dir = k; $('mCats').hidden = k === 'in'; };
  const acts = { close, later, add, settings, rules, server, importer, runImport, askClear, clearOld, connect, saveEntry, saveIn, saveLink: () => saveLink(), doneLink: () => saveLink(true), reopen: () => saveLink(false), unlinkAll, saveBag: () => saveBag(), doneBag: () => saveBag(true), reopenBag: () => saveBag(false), dropBag: () => { S.commit([{ type: 'decide', id: form.bag, value: null }], '묶음을 풀었어요'); step(); }, saveManual, saveOwn, review: () => review(), dropOwn: () => S.save([{ type: 'asset', id: form.own, value: null }], '지웠어요'), undo: () => { S.commit([{ type: 'decide', id: form.id, value: null }], '되돌렸어요'); step(); } };
  return { open, close, click, acts, quick, edit, own, category, setDir, fail, isOpen: () => dlg.open && !moving };
};
