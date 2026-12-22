/* 유리 조작 요소. https://github.com/hkseong/liquid-glass-guide 의 components/bundle.js 를 가져온 것 */
(() => {
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const EASE_OUT = 'cubic-bezier(.32,.72,0,1)';
function smoothHeight(el, change) {
  if (calm()) { change(); return; }
  el.getAnimations().forEach(a => a.cancel());
  const h0 = el.getBoundingClientRect().height; change(); const h1 = el.getBoundingClientRect().height;
  if (Math.abs(h0 - h1) < 1) return;
  el.style.overflow = 'hidden';
  el.animate([{ height: h0 + 'px' }, { height: h1 + 'px' }], { duration: 420, easing: EASE_OUT }).onfinish = () => el.style.overflow = '';
}
function slideShow(el, show, done) {
  if (calm()) { el.hidden = !show; done && done(); return; }
  el.getAnimations().forEach(a => a.cancel());
  if (show) el.hidden = false;
  const cs = getComputedStyle(el), h = el.getBoundingClientRect().height, mt = cs.marginTop, mb = cs.marginBottom;
  const full = { height: h + 'px', marginTop: mt, marginBottom: mb, opacity: 1 }, zero = { height: '0px', marginTop: '0px', marginBottom: '0px', opacity: 0 };
  el.style.overflow = 'hidden';
  el.animate(show ? [zero, full] : [full, zero], { duration: show ? 420 : 320, easing: EASE_OUT }).onfinish = () => { el.style.overflow = ''; if (!show) el.hidden = true; done && done(); };
}
function seg(el, items, current, onPick) {
  const sig = items.map(([k, lb]) => k + '\u0001' + lb).join('\u0002');
  if (el._sig === sig) { // 항목이 그대로면 다시 만들지 않고 선택 표시만 맞춤 → 움직이는 중인 유리 박스·글자가 깜빡이지 않음
    el.querySelectorAll(':scope > button').forEach(b => b.setAttribute('aria-pressed', b.dataset.k === String(current)));
  } else {
    const t = el.querySelector(':scope > .thumb'); // 손잡이는 살려 둬야 다음 선택 때 미끄러져 감
    el.innerHTML = items.map(([k, lb]) => `<button type="button" data-k="${k}" aria-pressed="${k === current}">${lb}</button>`).join('');
    if (t) el.prepend(t);
    el._sig = sig;
  }
  placeThumb(el, false);
  el.querySelectorAll(':scope > button').forEach(b => b.onclick = () => {
    if (b.getAttribute('aria-pressed') === 'true') return;
    el.querySelectorAll(':scope > button').forEach(x => x.setAttribute('aria-pressed', x === b)); // 선택 표시 즉시 갱신
    placeThumb(el, true);
    const k = b.dataset.k;
    clearTimeout(el._pickT); // 빠르게 연달아 누르면 마지막 것만 반영 (앞의 것이 늦게 적용돼 박스가 되돌아가는 일 방지)
    el._pickT = setTimeout(() => onPick(k), calm() ? 0 : 170); // 유리 박스가 거의 도착한 뒤에 화면을 다시 그려서 움직임이 끊기지 않게
  });
}

function placeThumb(el, anim) {
  let t = el.querySelector(':scope > .thumb');
  if (!t) { t = document.createElement('span'); t.className = 'thumb'; t.setAttribute('aria-hidden', 'true'); el.prepend(t); }
  const b = el.querySelector(':scope > button[aria-pressed="true"]');
  if (!b || !b.offsetWidth) { t.classList.remove('on'); t._to = null; return; }
  const to = { x: b.offsetLeft, w: b.offsetWidth, y: b.offsetTop, h: b.offsetHeight };
  refreshLens(el, t, to);
  const bs = el.querySelectorAll(':scope > button');
  t._lo = bs[0].offsetLeft; t._hiR = bs[bs.length - 1].offsetLeft + bs[bs.length - 1].offsetWidth;
  const same = t._to && t._to.x === to.x && t._to.w === to.w && t._to.y === to.y && t._to.h === to.h;
  const first = !t._to; t._to = to;
  Object.assign(t.style, { height: to.h + 'px', top: to.y + 'px' });
  t.classList.add('on');
  const e = eng(el);
  if (e.press && !anim) return; // 누르고 있는 동안엔 손가락이 정한 목표 유지 (크기 재측정이 되돌리지 않게)
  const dx = to.x - e.tx, dw = to.w - e.tw;
  e.tx = to.x; e.tw = to.w;
  if (t._W !== to.w) { t._W = to.w; t.style.width = to.w + 'px'; if (t._to) render(el, t, e); } // 너비는 목표가 바뀔 때 한 번만, 같은 프레임에 배율도 맞춤(한 프레임 튐 방지)
  if (first || !anim || calm()) {
    if (!e.run || first || calm()) { e.x = to.x; e.w = to.w; e.vx = e.vw = 0; render(el, t, e); }
    else { e.x += dx; e.w += dw; kick(el); } // 움직이는 중에 크기만 바뀐 경우(탭 바가 줄어드는 중 등): 같은 만큼 옮겨서 뒤처지지 않게 하고 계속
    return;
  }
  if (same && !e.run && !e.press) return;
  setActive(el, true); kick(el);
}

const ENG = new WeakMap();
const eng = el => { let e = ENG.get(el); if (!e) ENG.set(el, e = { x: 0, vx: 0, w: 0, vw: 0, L: 0, vL: 0, tx: 0, tw: 0, tL: 0, run: false, drag: false, press: false }); return e; };
function setActive(el, on) {
  if (on && !el.classList.contains('active')) el.querySelectorAll(':scope > button').forEach(b => { b.style.width = b.getBoundingClientRect().width / (el.getBoundingClientRect().width / el.offsetWidth || 1) + 'px'; b.style.setProperty('--o', b.offsetLeft + 'px'); }); // 굵기가 바뀌어도 칸 너비는 그대로
  if (!on) el.querySelectorAll(':scope > button').forEach(b => b.style.width = '');
  el.classList.toggle('active', on); // 떠 있는 동안: 바깥 글자는 보통 굵기, 렌즈 안에 든 글자만 굵게
  const t = el.querySelector(':scope > .thumb'); t && t.classList.toggle('moving', on);
}
function render(el, t, e) {
  const big = el.classList.contains('pagenav');
  const lo = t._lo || 0, hi = (t._hiR || 0) - e.w;
  const st = 1 + Math.min(Math.abs(e.vx) / 3400, big ? .14 : .16); // 빠를수록 가는 방향으로 늘어남
  let px = e.x, sq = 1;
  if (px > hi) { sq = Math.max(.84, 1 - (px - hi) / 90); px = hi; } // 끝에 부딪히면 찌그러짐
  if (px < lo) { sq = Math.max(.84, 1 - (lo - px) / 90); px = lo; }
  const L = Math.max(0, e.L), W = t._W || e.tw;
  // 요소 너비는 고정(W)하고 실제 너비 변화는 배율로만 표현 → 매 프레임 레이아웃 계산이 없어 부드러움
  const sx = (e.w / W) * (1 + (big ? .14 : .1) * L) * st * sq, sy = (1 + (big ? .1 : .16) * L) / Math.sqrt(st) * (1 + (1 - sq) * .6);
  const tx = px + e.w / 2 - W / 2;
  t.style.transform = `translate3d(${tx.toFixed(2)}px,0,0) scale(${sx.toFixed(4)},${sy.toFixed(4)})`;
  const half = W * sx / 2, cx = tx + W / 2; // 렌즈가 덮는 가로 범위
  el.style.setProperty('--l0', (cx - half).toFixed(1) + 'px'); el.style.setProperty('--l1', (cx + half).toFixed(1) + 'px');
  const xf = t._xf = lensXf(t, tx, W, sx, sy); t.querySelectorAll('.lensc').forEach(c => c.style.transform = xf);
}
function kick(el) {
  const e = eng(el); if (e.run) return; e.run = true;
  let last = performance.now();
  const step = now => {
    const t = el.querySelector(':scope > .thumb');
    if (!t || !t._to) { e.run = false; return; }
    const big = el.classList.contains('pagenav'), dt = Math.min(.034, (now - last) / 1000); last = now;
    const k = e.drag ? 700 : big ? 120 : 300, c = e.drag ? 48 : big ? 15 : 20, kL = big ? 110 : 420, cL = big ? 15 : 24; // 끄는 중엔 손가락을 바짝 따라옴, 놓으면 통통
    const n = Math.max(1, Math.ceil(dt * 240)), h = dt / n;
    for (let i = 0; i < n; i++) {
      e.vx += (-k * (e.x - e.tx) - c * e.vx) * h; e.x += e.vx * h;
      e.vw += (-k * (e.w - e.tw) - c * e.vw) * h; e.w += e.vw * h;
      e.vL += (-kL * (e.L - e.tL) - cL * e.vL) * h; e.L += e.vL * h;
    }
    render(el, t, e);
    const done = Math.abs(e.x - e.tx) < .2 && Math.abs(e.vx) < 3 && Math.abs(e.w - e.tw) < .2 && Math.abs(e.vw) < 3 && Math.abs(e.L - e.tL) < .004 && Math.abs(e.vL) < .03;
    if (done && !e.drag) {
      e.x = e.tx; e.w = e.tw; e.L = e.tL; e.vx = e.vw = e.vL = 0; render(el, t, e); e.run = false;
      if (!e.press && e.tL === 0) setActive(el, false);
      return;
    }
    requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

const LENS_C = [.58, .7, .82, .93];
function lensPieces(W, h) {
  const bw = Math.max(4, Math.min(Math.round(h * .5), Math.floor(W / 2) - 4)), n = LENS_C.length, out = [];
  let src = bw; // 안쪽 경계에서 원래 자리와 딱 맞물림
  for (let i = n - 1; i >= 0; i--) {
    const u0 = bw * i / n, u1 = bw * (i + 1) / n, c = LENS_C[i];
    out.push({ u0, u1, c, d: u1 - c * src }); src -= (u1 - u0) / c;
  }
  return { bw, out };
}
function refreshLens(el, t, to) {
  const bs = [...el.querySelectorAll(':scope > button')];
  const key = el.clientWidth + '|' + to.w + 'x' + to.h + '|' + bs.map(b => b.offsetLeft + ',' + b.offsetWidth + ',' + b.innerHTML).join('|');
  if (t._lensKey === key) { t._y = to.y; return; } // 그대로면 다시 만들지 않음
  t._lensKey = key;
  let w = t.querySelector(':scope > .lensw');
  if (!w) { w = document.createElement('span'); w.className = 'lensw'; t.append(w); }
  const c = document.createElement('span'); c.className = 'lensc';
  el.querySelectorAll(':scope > button').forEach(b => {
    const k = b.cloneNode(true); k.removeAttribute('id'); k.tabIndex = -1;
    Object.assign(k.style, { position: 'absolute', left: b.offsetLeft + 'px', top: b.offsetTop + 'px', width: b.offsetWidth + 'px', height: b.offsetHeight + 'px', margin: 0 });
    c.append(k);
  });
  c.style.width = el.clientWidth + 'px'; c.style.height = el.clientHeight + 'px';
  const W = to.w, { bw, out } = lensPieces(W, to.h);
  const piece = (left, width, inner) => `<span class="lp" style="left:${left}px;width:${width}px"><span class="lq" style="left:${-left}px;${inner}">${c.outerHTML}</span></span>`;
  let html = piece(bw, W - 2 * bw, '');
  out.forEach(({ u0, u1, c: k, d }) => {
    html += piece(u0, u1 - u0, `transform:translateX(${d}px) scaleX(${k})`); // 왼쪽 끝
    html += piece(W - u1, u1 - u0, `transform:translateX(${W - k * W - d}px) scaleX(${k})`); // 오른쪽 끝 (거울)
  });
  w.innerHTML = html; w.querySelectorAll('.lensc').forEach(k => { k.inert = true; if (t._xf) k.style.transform = t._xf; }); // 새로 만든 사본도 바로 제자리에
  t._y = to.y;
}
// 렌즈가 x에 있고 (sx, sy)로 늘어나 있을 때, 사본이 원래 글자 자리에서 렌즈 중심 기준으로 LENS_MAG배 확대돼 보이도록 역변환
function lensXf(t, px, w, sx, sy, m = 1) {
  const h = t._to ? t._to.h : 0, T = t._y || 0, cx = w / 2, cy = h / 2;
  const a = cx - m * (px + cx) / sx, ay = cy - m * (T + cy) / sy;
  return `translate(${a.toFixed(2)}px,${ay.toFixed(2)}px) scale(${(m / sx).toFixed(4)},${(m / sy).toFixed(4)})`;
}
// 누르면 바가 살짝 부풀고 렌즈가 떠오름. 손가락으로 끌면 렌즈가 따라오고, 놓으면 가까운 버튼에 안착
function bindTabBar(nav) {
  let st = null;
  const t = () => nav.querySelector(':scope > .thumb');
  nav.addEventListener('pointerdown', ev => {
    const th = t(); if (!th || !th._to || calm()) return;
    const e = eng(nav);
    st = { x0: ev.clientX, id: ev.pointerId, moved: false, base: e.x };
    const hit = [...nav.querySelectorAll(':scope > button')].find(b => { const r = b.getBoundingClientRect(); return ev.clientX >= r.left && ev.clientX <= r.right; });
    if (hit && hit.getAttribute('aria-pressed') !== 'true') { e.tx = st.base = hit.offsetLeft; e.tw = hit.offsetWidth; } // 다른 항목을 누르면 박스가 바로 그쪽으로 따라옴
    st.baseC = st.base + e.tw / 2;
    clearTimeout(e.fallT); e.press = true; e.tL = 1; nav.classList.add('press'); setActive(nav, true); kick(nav); // 꾹 누르면 렌즈가 떠오름
  });
  // 끄는 동안 박스 너비: 지금 지나는 두 항목의 너비 사이를 위치에 따라 부드럽게 오감 → 항목 위에 오면 그 항목 크기와 같아짐
  const widthAt = c => {
    const bs = [...nav.querySelectorAll(':scope > button')], m = bs.map(b => b.offsetLeft + b.offsetWidth / 2);
    if (c <= m[0]) return bs[0].offsetWidth;
    for (let i = 0; i < bs.length - 1; i++) if (c <= m[i + 1]) {
      const f = (c - m[i]) / (m[i + 1] - m[i]), k = f * f * (3 - 2 * f);
      return bs[i].offsetWidth + (bs[i + 1].offsetWidth - bs[i].offsetWidth) * k;
    }
    return bs[bs.length - 1].offsetWidth;
  };
  nav.addEventListener('pointermove', ev => {
    if (!st || ev.pointerId !== st.id) return;
    const dx = ev.clientX - st.x0;
    if (!st.moved && Math.abs(dx) < 10) return;
    const th = t(), e = eng(nav);
    if (!st.moved) { st.moved = true; e.drag = true; try { nav.setPointerCapture(ev.pointerId); } catch (_) {} }
    const c = st.baseC + dx, w = widthAt(c);
    const lo = th._lo, hi = th._hiR - w;
    e.tw = w;
    let x = c - w / 2; if (x < lo) x = lo - Math.sqrt(lo - x) * 2.2; if (x > hi) x = hi + Math.sqrt(x - hi) * 2.2; // 끝에선 고무줄처럼 버팀
    e.tx = x; kick(nav);
  });
  const end = ev => {
    if (!st) return;
    const th = t(), e = eng(nav);
    e.press = false;
    if (nav.classList.contains('pagenav')) { clearTimeout(e.fallT); e.fallT = setTimeout(() => { if (!e.press) { nav.classList.remove('press'); e.tL = 0; kick(nav); } }, 260); } // 탭 바: 짧게 눌러도 끝까지 부풀었다가 천천히 가라앉음 (두근 한 번)
    else { nav.classList.remove('press'); e.tL = 0; }
    if (th && th._to && (!ev || ev.type !== 'pointerup')) { e.drag = false; e.tx = th._to.x; e.tw = th._to.w; kick(nav); st = null; return; } // 스크롤 등으로 취소되면 원래 자리로
    const nr = nav.getBoundingClientRect(), onBar = ev && ev.clientY >= nr.top - 12 && ev.clientY <= nr.bottom + 12;
    if (!st.moved && !onBar && th && th._to) { e.tx = th._to.x; e.tw = th._to.w; kick(nav); st = null; return; } // 막대 밖에서 손을 떼면 고르지 않고 제자리로
    if (!st.moved && th && ev && ev.type === 'pointerup') { // 탭: 손가락 아래 버튼을 직접 고름 (브라우저 click이 엇나가 씹히는 일 방지)
      const hit = [...nav.querySelectorAll(':scope > button')].find(b => { const r = b.getBoundingClientRect(); return ev.clientX >= r.left && ev.clientX <= r.right; });
      if (hit) { nav._skipUntil = performance.now() + 600; if (hit.getAttribute('aria-pressed') !== 'true') hit.click(); }
    }
    if (st.moved && th) {
      e.drag = false;
      const bs = [...nav.querySelectorAll(':scope > button')], near = m => bs.reduce((a, b) => Math.abs(b.offsetLeft + b.offsetWidth / 2 - m) < Math.abs(a.offsetLeft + a.offsetWidth / 2 - m) ? b : a);
      const dx = ev && ev.clientX != null ? ev.clientX - st.x0 : 0, nr = nav.getBoundingClientRect();
      // 조금만 밀린 건 끌기가 아니라 탭: 손가락이 놓인 버튼을 고름. 많이 끌었으면 유리 박스가 놓인 자리 기준
      const pick = Math.abs(dx) < 24 && ev && ev.type === 'pointerup' ? near((ev.clientX - nr.left) / (nr.width / nav.offsetWidth)) : near(e.x + e.w / 2);
      nav._skipUntil = performance.now() + 600;
      if (pick.getAttribute('aria-pressed') === 'true') { e.tx = th._to.x; e.tw = th._to.w; } else pick.click(); // 손을 뗄 때 비로소 전환
    }
    kick(nav); st = null;
  };
  // 막대 밖에서 손을 떼도 놓침 없이 끝냄 (렌즈가 떠 있는 채로 멈추는 일 방지)
  addEventListener('pointerup', ev => { if (st && ev.pointerId === st.id) end(ev); });
  addEventListener('pointercancel', ev => { if (st && ev.pointerId === st.id) end(ev); });
  addEventListener('blur', () => { if (st) end(null); });
  nav.addEventListener('click', ev => { if (ev.isTrusted && performance.now() < (nav._skipUntil || 0)) { ev.stopPropagation(); ev.preventDefault(); } }, true);
}

const RO = new ResizeObserver(es => es.forEach(e => placeThumb(e.target, false)));
function segmented(el, items, current, onPick) {
  el.classList.add('seg'); el.setAttribute('role', 'group');
  seg(el, items, current, onPick);
  if (!el._bound) { el._bound = true; RO.observe(el); bindTabBar(el); document.fonts && document.fonts.ready.then(() => placeThumb(el, false)); }
  return el;
}
// items: [[key, '<svg…/><span>이름</span>'], …]
function tabBar(el, items, current, onPick) {
  el.classList.add('pagenav'); el.style.setProperty('--n', items.length);
  return segmented(el, items, current, onPick);
}
// 아래로 28px 이상 → 작게, 위로 56px 이상 또는 맨 위 → 크게. 끝에서 튕기는 움직임은 무시
function shrinkOnScroll(nav) {
  let lastY = 0, acc = 0, down = false;
  const onScroll = () => {
    const max = Math.max(0, document.documentElement.scrollHeight - innerHeight);
    const y = Math.min(Math.max(scrollY, 0), max), d = y - lastY; lastY = y;
    if (performance.now() < (nav._holdUntil || 0)) { acc = 0; return; }
    if (!d) return;
    if (Math.sign(d) !== Math.sign(acc)) acc = 0;
    acc += d;
    if (y <= 40) nav.classList.remove('mini'); else if (acc > 28) nav.classList.add('mini'); else if (acc < -56) nav.classList.remove('mini');
  };
  addEventListener('scroll', onScroll, { passive: true });
  nav.addEventListener('pointerdown', () => { down = true; });
  addEventListener('pointerup', () => { if (down) { down = false; setTimeout(() => nav.classList.remove('mini'), 0); } }); // 고른 뒤에 펼침
  addEventListener('pointercancel', () => { down = false; });
}
// 탭을 바꾸며 스크롤 위치를 되돌리기 직전에 호출
const holdShrink = (nav, ms = 400) => { nav.classList.remove('mini'); nav._holdUntil = performance.now() + ms; };
function toggle(btn, on, onChange) {
  btn.setAttribute('role', 'switch'); btn.setAttribute('aria-checked', !!on);
  btn.onclick = () => { const v = btn.getAttribute('aria-checked') !== 'true'; btn.setAttribute('aria-checked', v); onChange && onChange(v); }; // 요소를 다시 만들지 않아야 손잡이가 미끄러짐
}
function chips(el, items, current, onPick) {
  el.classList.add('chips');
  el.replaceChildren(...items.map(([k, lb]) => {
    const b = document.createElement('button'); b.type = 'button'; b.textContent = lb; b.setAttribute('aria-pressed', k === current);
    b.onclick = () => { [...el.children].forEach(x => x.setAttribute('aria-pressed', x === b)); onPick && onPick(k); };
    return b;
  }));
}
// 맨 위에서 44px 이상 당겨 0.5초 버티고 놓으면 onSync(). 6px만 되돌아가도 취소
function pullToSync({ onSync, canStart = () => true, ignore = '.chart, .seg, .chips, input, select, textarea' }) {
  const ptr = document.createElement('div'); ptr.className = 'ptr'; ptr.setAttribute('role', 'status');
  ptr.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle class="bg" cx="12" cy="12" r="9"/><circle class="fg" cx="12" cy="12" r="9"/></svg><span></span>';
  document.body.append(ptr);
  const TH = 44; let y0 = null, maxPull = 0, armed = false, ready = false, busy = false, timer, doneT;
  const show = (state, txt) => { ptr.dataset.state = state; ptr.querySelector('span').textContent = txt; };
  const reset = () => { clearTimeout(timer); armed = ready = false; y0 = null; if (!busy) { ptr.style.setProperty('--p', 0); show('', ''); } };
  addEventListener('touchstart', e => {
    y0 = null;
    if (busy || !canStart() || e.touches.length > 1 || scrollY > 0 || document.querySelector('dialog[open]') || e.target.closest(ignore)) return;
    y0 = e.touches[0].clientY; maxPull = 0; clearTimeout(doneT);
  }, { passive: true });
  addEventListener('touchmove', e => {
    if (y0 == null) return;
    const pull = e.touches[0].clientY - y0;
    if (pull < maxPull - 6) { reset(); return; }
    maxPull = Math.max(maxPull, pull);
    ptr.style.setProperty('--p', Math.max(0, Math.min(1, pull / TH)).toFixed(3));
    if (pull >= TH) { if (!armed) { armed = true; show('arm', '동기화'); timer = setTimeout(() => { ready = true; show('ready', '놓으면 동기화'); }, 500); } }
    else if (!armed) show(pull > 6 ? 'pull' : '', pull > 6 ? '동기화' : '');
  }, { passive: true });
  addEventListener('touchend', async () => {
    if (y0 == null) return;
    const go = ready; reset(); if (!go) return;
    busy = true; show('busy', '동기화 중…');
    let ok = false; try { ok = await onSync() !== false; } catch (e) { console.error(e); }
    busy = false; show(ok ? 'done' : 'fail', ok ? '동기화 완료' : '동기화 실패');
    doneT = setTimeout(() => { ptr.style.setProperty('--p', 0); show('', ''); }, 1400);
  });
  addEventListener('touchcancel', reset);
  return ptr;
}
window.LiquidGlass = { segmented, tabBar, shrinkOnScroll, holdShrink, toggle, chips, pullToSync, smoothHeight, slideShow };
})();
