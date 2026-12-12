import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js';
import { getFirestore, collection, doc, getDoc, getDocs, onSnapshot, query, where, writeBatch, setDoc, deleteDoc } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js';
import { getAuth, signInWithEmailAndPassword, signOut, onAuthStateChanged, sendPasswordResetEmail } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js';
import { firebaseConfig, ADMIN_EMAIL } from './config.js';

const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const won = n => Number(n || 0).toLocaleString('ko-KR') + '원';
const pad = n => String(n).padStart(2, '0');
const kd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const pd = k => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
const WD = '일월화수목금토';
const fmtD = k => { const d = pd(k); return `${d.getMonth() + 1}월 ${d.getDate()}일 (${WD[d.getDay()]})`; };
const newId = () => { const a = 'abcdefghjkmnpqrstuvwxyz23456789'; return [...crypto.getRandomValues(new Uint8Array(12))].map(b => a[b % a.length]).join(''); };

const SVC = [['care', '케어', 'Nail Care', 10000, 0], ['one', '젤 원컬러', 'One Color Gel', 25000, 1], ['mag', '자석젤', 'Magnetic Gel', 30000, 1], ['grad', '그라데이션 · 프렌치', 'Gradation / French', 40000, 1]];
const OPT = [['cubic', '큐빅 · 파츠', 'Cubic / Parts · 개당', 3000, 'cnt', '3,000원~'], ['wrap', '랩핑', 'Wrapping · 개당', 5000, 'cnt'], ['ext', '연장', 'Extension · 개당', 10000, 'cnt'], ['other', '타샵 제거', 'Other Shop Removal', 15000, 'tog'], ['self', '자샵 제거', 'Self Shop Removal', 10000, 'tog']];
const LOC = [['ns-room', '논산 · 장소 대여', 'Nonsan / Rented Space', 8000], ['ns-home', '논산 · 집', 'Nonsan / Home', 4000], ['dj', '대전', 'Daejeon', 15000]];
const TIMES = ['10:00', '11:00', '12:00', '13:00', '14:00', '15:00', '16:00', '17:00', '18:00', '19:00', '20:00'];
const name = (arr, id) => (arr.find(x => x[0] === id) || [])[1] || '';

const S = { svc: null, loc: null, date: null, time: null, q: {}, photos: [] };
let db = null, auth = null, ready = false, busy = false, admin = false;
let slots = new Set(), closed = new Set(), mine = new Map(), all = [], bl = new Map(), admTab = 'up', admSubs = [];

const today = new Date(); today.setHours(0, 0, 0, 0);
const tKey = kd(today);
const maxD = new Date(today); maxD.setFullYear(maxD.getFullYear() + 1);
const mKey = kd(maxD);
const view = { y: today.getFullYear(), m: today.getMonth() };

/* ---------- local "my bookings" ---------- */
const MY = 'jw-nail-my';
const myIds = () => { try { return JSON.parse(localStorage.getItem(MY) || '[]'); } catch { return []; } };
const addMy = id => { try { const l = myIds(); if (!l.includes(id)) localStorage.setItem(MY, JSON.stringify([...l, id].slice(-30))); } catch { } };

/* ---------- menu ---------- */
const row = (k, e, p, tag) => `<div class="row"><div>${k}<span class="en">${e}</span>${tag ? `<span class="tag">${tag}</span>` : ''}</div><span class="p">${p}</span></div>`;
$('menuList').innerHTML =
  `<div class="grp"><h3>기본 시술</h3>${SVC.map(s => row(s[1], s[2], won(s[3]))).join('')}</div>` +
  `<div class="grp"><h3>추가 메뉴</h3>${OPT.map(o => row(o[1], o[2], o[5] || won(o[3]), o[0] === 'self' ? '젤 시술 시 무료' : '')).join('')}</div>` +
  `<div class="grp"><h3>출장비</h3>${LOC.map(l => row(l[1], l[2], won(l[3]))).join('')}</div>`;

/* ---------- pickers ---------- */
$('svc').innerHTML = SVC.map(s => `<button class="pick" data-svc="${s[0]}" aria-pressed="false"><span class="dot"></span><span class="lb">${s[1]}<span class="en">${s[2]}</span></span><span class="p">${won(s[3])}</span></button>`).join('');
$('loc').innerHTML = LOC.map(l => `<button class="pick" data-loc="${l[0]}" aria-pressed="false"><span class="dot"></span><span class="lb">${l[1]}<span class="en">${l[2]}</span></span><span class="p">+${won(l[3])}</span></button>`).join('');
$('opts').innerHTML = OPT.map(o => o[4] === 'cnt'
  ? `<div class="cnt"><span class="lb">${o[1]}<span class="en">${o[2]} ${o[5] || won(o[3])}</span></span><span class="ctl"><button data-dec="${o[0]}" aria-label="${o[1]} 하나 빼기">−</button><output id="q-${o[0]}">0</output><button data-inc="${o[0]}" aria-label="${o[1]} 하나 더하기">+</button></span></div>`
  : `<button class="pick sq" data-tog="${o[0]}" aria-pressed="false"><span class="dot"></span><span class="lb">${o[1]}<span class="en">${o[2]}</span></span><span class="p" id="p-${o[0]}">+${won(o[3])}</span></button>`).join('');

function calc(st = S) {
  const items = []; let sum = 0; const isGel = st.svc && SVC.find(s => s[0] === st.svc)?.[4];
  if (st.svc) { const s = SVC.find(x => x[0] === st.svc); items.push([s[1], s[3]]); sum += s[3]; }
  for (const o of OPT) {
    const n = (st.q || {})[o[0]] || 0; if (!n) continue;
    let p = o[4] === 'cnt' ? o[3] * n : o[3]; if (o[0] === 'self' && isGel) p = 0;
    items.push([o[4] === 'cnt' ? `${o[1]} ×${n}` : o[1], p]); sum += p;
  }
  if (st.loc) { const l = LOC.find(x => x[0] === st.loc); items.push([`출장비 · ${l[1]}`, l[3]]); sum += l[3]; }
  return { items, sum };
}

/* ---------- calendar ---------- */
const slotId = (d, t) => `${d}_${t.replace(':', '')}`;
const taken = (d, t) => slots.has(slotId(d, t));
const fullDay = d => TIMES.every(t => taken(d, t));
function drawCal() {
  const { y, m } = view; const first = new Date(y, m, 1); const n = new Date(y, m + 1, 0).getDate();
  $('calT').textContent = `${y}년 ${m + 1}월`;
  $('prev').disabled = y === today.getFullYear() && m === today.getMonth();
  $('next').disabled = y === maxD.getFullYear() && m === maxD.getMonth();
  let h = [...WD].map(w => `<span class="wd">${w}</span>`).join('') + '<span></span>'.repeat(first.getDay());
  for (let d = 1; d <= n; d++) {
    const k = kd(new Date(y, m, d)); const dw = new Date(y, m, d).getDay();
    const off = closed.has(k), full = !off && fullDay(k);
    const dis = k <= tKey || k > mKey || off || full;
    const mk = off ? '휴무' : full ? '마감' : '';
    h += `<button data-date="${k}" aria-pressed="${S.date === k}" ${dis ? 'disabled' : ''} class="${dw === 0 ? 'sun' : ''}" aria-label="${m + 1}월 ${d}일${mk ? ' ' + mk : ''}">${d}${mk ? `<span class="mk">${mk}</span>` : ''}</button>`;
  }
  $('cal').innerHTML = h;
  $('calNote').textContent = S.date ? `선택: ${fmtD(S.date)}` : '';
}
function drawTimes() {
  if (!S.date) { $('times').innerHTML = '<p class="muted" style="grid-column:1/-1;margin:0">날짜를 먼저 골라주세요.</p>'; return; }
  $('times').innerHTML = TIMES.map(t => `<button data-time="${t}" aria-pressed="${S.time === t}" ${taken(S.date, t) ? `disabled aria-label="${t} 마감"` : ''}>${t}</button>`).join('');
}
$('prev').onclick = () => { view.m--; if (view.m < 0) { view.m = 11; view.y--; } drawCal(); };
$('next').onclick = () => { view.m++; if (view.m > 11) { view.m = 0; view.y++; } drawCal(); };

/* ---------- photos (compressed, kept in Firestore) ---------- */
async function shrink(file) {
  const img = await createImageBitmap(file);
  let max = 1280, q = .82, out = '';
  for (let i = 0; i < 6; i++) {
    const sc = Math.min(1, max / Math.max(img.width, img.height));
    const c = document.createElement('canvas'); c.width = Math.round(img.width * sc); c.height = Math.round(img.height * sc);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    out = c.toDataURL('image/jpeg', q);
    if (out.length < 600000) return out;
    max *= .8; q -= .08;
  }
  throw new Error('사진이 너무 커요. 다른 사진을 골라주세요.');
}
function drawPhotos() {
  $('phCnt').textContent = `최대 3장 · ${S.photos.length}/3`;
  $('photos').innerHTML = S.photos.map((p, i) => `<div class="ph"><img src="${p}" alt="참고 사진 ${i + 1}"><button data-rmph="${i}" aria-label="사진 ${i + 1} 지우기">✕</button></div>`).join('') +
    (S.photos.length < 3 ? `<label class="ph add">사진 추가<input type="file" accept="image/*" id="phIn" multiple></label>` : '');
}
document.addEventListener('change', async e => {
  if (e.target.id !== 'phIn') return;
  const err = $('phErr'); err.hidden = true;
  for (const f of [...e.target.files].slice(0, 3 - S.photos.length)) {
    if (!f.type.startsWith('image/')) { err.textContent = '사진 파일만 올릴 수 있어요.'; err.hidden = false; continue; }
    try { S.photos.push(await shrink(f)); } catch (x) { err.textContent = x.message || '사진을 읽지 못했어요.'; err.hidden = false; }
  }
  drawPhotos();
});

/* ---------- summary bar ---------- */
function sync() {
  for (const b of document.querySelectorAll('[data-svc]')) b.setAttribute('aria-pressed', b.dataset.svc === S.svc);
  for (const b of document.querySelectorAll('[data-loc]')) b.setAttribute('aria-pressed', b.dataset.loc === S.loc);
  for (const b of document.querySelectorAll('[data-tog]')) b.setAttribute('aria-pressed', !!S.q[b.dataset.tog]);
  for (const o of OPT) if (o[4] === 'cnt') $('q-' + o[0]).textContent = S.q[o[0]] || 0;
  const g = S.svc && SVC.find(s => s[0] === S.svc)[4];
  $('p-self').textContent = g ? '무료' : '+' + won(10000);
  const { items, sum } = calc();
  $('sumAmt').textContent = won(sum);
  const miss = !S.svc ? '시술을 골라주세요' : !S.loc ? '방문 장소를 골라주세요' : !S.date ? '날짜를 골라주세요' : !S.time ? '시간을 골라주세요' : '';
  $('sumTxt').textContent = miss || items.map(i => i[0]).join(' · ') + ` · ${fmtD(S.date)} ${S.time}`;
  $('go').disabled = !!miss || !ready || busy;
  $('go').textContent = busy ? '예약 중…' : '예약하기';
}

/* ---------- dialog ---------- */
let dlgRet = null;
function dlg(title, body, acts) {
  dlgRet = document.activeElement;
  $('dlgT').textContent = title; $('dlgBody').innerHTML = body;
  $('dlgActs').innerHTML = acts.map((a, i) => `<button class="btn ${a.cls || ''}" data-dlg="${i}">${a.t}</button>`).join('');
  $('dlgActs').onclick = e => { const b = e.target.closest('[data-dlg]'); if (!b) return; const a = acts[+b.dataset.dlg]; if (!a.keep) closeDlg(); a.fn && a.fn(); };
  $('dlg').classList.add('on'); $('dlgActs').querySelector('button')?.focus();
}
function closeDlg() { $('dlg').classList.remove('on'); dlgRet?.focus?.(); }
$('dlg').addEventListener('click', e => { if (e.target.id === 'dlg') closeDlg(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && $('dlg').classList.contains('on')) closeDlg(); });
const sumRows = b => calc(b).items.map(i => `<div class="row"><span>${esc(i[0])}</span><span>${i[1] ? won(i[1]) : '무료'}</span></div>`).join('') + `<div class="row tot"><span>합계</span><span>${won(calc(b).sum)}</span></div>`;
const oops = (t = '잠시 뒤 다시 시도해 주세요.') => dlg('처리하지 못했어요', `<p>${t}</p>`, [{ t: '확인', cls: 'main' }]);

/* ---------- submit ---------- */
function validate() {
  const nm = $('nm'), ph = $('ph');
  const nOk = nm.value.trim().length > 0, pOk = /^01\d-?\d{3,4}-?\d{4}$/.test(ph.value.trim());
  nm.setAttribute('aria-invalid', !nOk); ph.setAttribute('aria-invalid', !pOk);
  if (nOk && pOk) return true;
  dlg('정보를 확인해 주세요', `<p>${!nOk ? '이름을 적어주세요. ' : ''}${!pOk ? '연락처를 010-0000-0000 형식으로 적어주세요.' : ''}</p>`, [{ t: '확인', cls: 'main', fn: () => (nOk ? ph : nm).focus() }]);
  return false;
}
$('go').onclick = () => {
  if (!validate()) return;
  dlg('이대로 예약할까요?', `<div class="row"><span>일시</span><span>${fmtD(S.date)} ${S.time}</span></div>${sumRows(S)}${S.q.cubic ? '<p class="muted">큐빅 · 파츠는 종류에 따라 금액이 달라질 수 있어요.</p>' : ''}`,
    [{ t: '다시 고르기' }, { t: '예약하기', cls: 'main', fn: submit }]);
};
async function submit() {
  busy = true; sync();
  const bid = newId(), sid = slotId(S.date, S.time);
  const nm = $('nm').value.trim(), ph = $('ph').value.trim();
  const item = { svc: S.svc, loc: S.loc, q: { ...S.q }, date: S.date, time: S.time, slot: sid, name: nm, phone: ph, phoneKey: ph.replace(/\D/g, ''), design: $('ds').value.trim(), photoCount: S.photos.length, total: calc().sum, status: 'booked', at: Date.now() };
  try {
    const b = writeBatch(db);
    b.set(doc(db, 'bookings', bid), item);
    b.set(doc(db, 'slots', sid), { bid, date: S.date });
    await b.commit();
  } catch (e) {
    busy = false; sync();
    if (taken(S.date, S.time) || e?.code === 'permission-denied') {
      // 이미 찼는지 다시 확인
      const s = await getDoc(doc(db, 'slots', sid)).catch(() => null);
      if (s?.exists()) { S.time = null; drawTimes(); return dlg('예약하지 못했어요', '<p>방금 다른 분이 이 시간을 예약했어요. 다른 시간을 골라주세요.</p>', [{ t: '확인', cls: 'main' }]); }
      return dlg('예약하지 못했어요', '<p>이 번호로는 지금 예약할 수 없어요. 궁금한 점은 가게에 직접 문의해 주세요.</p>', [{ t: '확인', cls: 'main' }]);
    }
    return oops('인터넷 연결을 확인하고 다시 시도해 주세요.');
  }
  let photoFail = 0;
  for (let i = 0; i < S.photos.length; i++) {
    try { await setDoc(doc(db, 'photos', `${bid}_${i}`), { bid, data: S.photos[i] }); } catch { photoFail++; }
  }
  addMy(bid); mine.set(bid, item); drawMine();
  const d = S.date, t = S.time;
  Object.assign(S, { svc: null, loc: null, date: null, time: null, q: {}, photos: [] }); $('ds').value = '';
  busy = false; drawCal(); drawTimes(); drawPhotos(); sync();
  dlg('예약했어요', `<p>${fmtD(d)} ${t}에 만나요.</p><div class="note">예약번호 <b>${bid}</b><br>다른 기기에서 확인하거나 취소할 때 필요해요. 캡처해 두세요.</div>${photoFail ? `<p class="err">사진 ${photoFail}장은 올리지 못했어요. 가게에 따로 보내주세요.</p>` : ''}`,
    [{ t: '번호 복사', keep: true, fn: () => navigator.clipboard?.writeText(bid).catch(() => { }) }, { t: '내 예약 보기', cls: 'main', fn: () => location.hash = 'mine' }]);
}

/* ---------- cancel ---------- */
function cancel(bid, it, byAdmin) {
  dlg('예약을 취소할까요?', `<p>${fmtD(it.date)} ${esc(it.time)} · ${esc(name(SVC, it.svc))}${byAdmin ? ` · ${esc(it.name)}님` : ''}</p><p class="muted">취소하면 되돌릴 수 없어요.</p>`,
    [{ t: '그대로 두기' }, {
      t: '취소하기', cls: 'main', fn: async () => {
        try {
          const b = writeBatch(db);
          b.update(doc(db, 'bookings', bid), { status: 'cancelled', cancelledAt: Date.now(), by: byAdmin ? 'admin' : 'me' });
          b.delete(doc(db, 'slots', it.slot || slotId(it.date, it.time)));
          await b.commit();
          if (mine.has(bid)) mine.set(bid, { ...mine.get(bid), status: 'cancelled', by: byAdmin ? 'admin' : 'me' });
          drawMine();
        } catch { oops(); }
      }
    }]);
}

/* ---------- my bookings ---------- */
const detail = it => {
  const ex = OPT.filter(o => (it.q || {})[o[0]]).map(o => o[4] === 'cnt' ? `${o[1]} ×${it.q[o[0]]}` : o[1]);
  return `${esc(name(SVC, it.svc))}${ex.length ? ' · ' + esc(ex.join(', ')) : ''} · ${esc(name(LOC, it.loc))}`;
};
const isPast = it => it.date < tKey;
const chip = it => it.status === 'cancelled' ? `<span class="chip">${it.by === 'admin' ? '가게에서 취소' : '취소됨'}</span>` : isPast(it) ? '<span class="chip">지난 예약</span>' : '<span class="chip ok">예약 확정</span>';
async function loadMine() {
  if (!db) return;
  await Promise.all(myIds().map(async id => { try { const s = await getDoc(doc(db, 'bookings', id)); if (s.exists()) mine.set(id, s.data()); } catch { } }));
  drawMine();
}
function drawMine() {
  const el = $('mineList');
  const items = [...mine].map(([bid, it]) => ({ bid, ...it })).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
  if (!items.length) { el.innerHTML = '<p class="empty">이 기기에서 한 예약이 없어요.</p>'; return; }
  const up = items.filter(i => i.status !== 'cancelled' && !isPast(i)), rest = items.filter(i => !up.includes(i)).reverse();
  const card = (it, can) => `<div class="bk"><div class="bk-h"><strong>${fmtD(it.date)} ${esc(it.time)}</strong>${chip(it)}</div><p>${detail(it)}</p><p class="muted">${won(it.total)} · 예약번호 ${esc(it.bid)}</p>${can ? `<div class="acts"><button class="btn sm danger" data-cancel="${esc(it.bid)}">예약 취소</button></div>` : ''}</div>`;
  el.innerHTML = (up.length ? up.map(i => card(i, true)).join('') : '<p class="empty">다가오는 예약이 없어요.</p>') + (rest.length ? `<p class="day">지난 · 취소된 예약</p>${rest.map(i => card(i, false)).join('')}` : '');
}
$('findBtn').onclick = async () => {
  const id = $('findIn').value.trim().toLowerCase();
  if (!/^[a-z0-9]{12}$/.test(id)) return dlg('예약번호를 확인해 주세요', '<p>예약번호는 영문과 숫자 12자리예요.</p>', [{ t: '확인', cls: 'main' }]);
  try {
    const s = await getDoc(doc(db, 'bookings', id));
    if (!s.exists()) return dlg('예약을 찾지 못했어요', '<p>번호를 다시 확인해 주세요.</p>', [{ t: '확인', cls: 'main' }]);
    mine.set(id, s.data()); addMy(id); $('findIn').value = ''; drawMine();
  } catch { oops(); }
};

/* ---------- admin ---------- */
function drawAdmin() {
  if (!admin) return;
  const up = all.filter(i => i.status !== 'cancelled' && !isPast(i)).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
  const wk = new Date(today); wk.setDate(wk.getDate() + 7); const wkK = kd(wk);
  $('stat').innerHTML = `<div><b>${up.filter(i => i.date <= wkK).length}</b>7일 안 예약</div><div><b>${up.length}</b>다가오는 예약</div><div><b>${bl.size}</b>블랙리스트</div>`;
  for (const b of document.querySelectorAll('[data-at]')) b.setAttribute('aria-pressed', b.dataset.at === admTab);
  const body = $('admBody');
  const card = i => {
    const isBl = bl.has(i.phoneKey);
    return `<div class="bk"><div class="bk-h"><strong>${esc(i.time)} · ${esc(i.name)}</strong>${chip(i)}</div>
    <p>${esc(i.phone)}${isBl ? ' · <span class="tag">블랙리스트</span>' : ''}</p><p>${detail(i)} · <b>${won(i.total)}</b></p>
    ${i.design ? `<p class="muted">${esc(i.design)}</p>` : ''}
    <div class="acts">${i.photoCount ? `<button class="btn sm" data-photos="${esc(i.bid)}">사진 ${Number(i.photoCount)}장 보기</button>` : ''}
    ${i.status !== 'cancelled' && !isPast(i) ? `<button class="btn sm danger" data-acancel="${esc(i.bid)}">예약 취소</button>` : ''}
    <button class="btn sm" data-bl="${esc(i.phoneKey)}" data-blname="${esc(i.name)}">${isBl ? '블랙리스트 해제' : '블랙리스트 추가'}</button></div></div>`;
  };
  const grouped = list => { let last = '', h = ''; for (const i of list) { if (i.date !== last) { h += `<p class="day">${fmtD(i.date)}</p>`; last = i.date; } h += card(i); } return h; };
  if (admTab === 'up') body.innerHTML = up.length ? grouped(up) : '<p class="empty">다가오는 예약이 없어요.</p>';
  else if (admTab === 'all') { const l = [...all].sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time)); body.innerHTML = l.length ? grouped(l) : '<p class="empty">예약 기록이 없어요.</p>'; }
  else if (admTab === 'bl') body.innerHTML = bl.size ? [...bl].map(([k, v]) => `<div class="bk"><div class="bk-h"><strong>${esc(v.name || '이름 없음')} · ${esc(k)}</strong><button class="btn sm" data-bl="${esc(k)}">해제</button></div></div>`).join('') : '<p class="empty">블랙리스트에 등록된 번호가 없어요. 예약 목록에서 추가할 수 있어요.</p>';
  else {
    const list = [...closed].filter(k => k >= tKey).sort();
    body.innerHTML = `<div class="inl"><input class="t" type="date" id="offIn" min="${tKey}" max="${mKey}" aria-label="휴무일 날짜"><button class="btn" id="offAdd">휴무 추가</button></div><p class="muted">휴무일은 달력에서 예약할 수 없게 막혀요.</p>` +
      (list.length ? list.map(k => `<div class="bk"><div class="bk-h"><strong>${fmtD(k)}</strong><button class="btn sm" data-off="${k}">해제</button></div></div>`).join('') : '<p class="empty">지정한 휴무일이 없어요.</p>');
  }
}
$('admTabs').onclick = e => { const b = e.target.closest('[data-at]'); if (b) { admTab = b.dataset.at; drawAdmin(); } };
$('admBody').addEventListener('click', async e => {
  const b = e.target.closest('button'); if (!b) return;
  try {
    if (b.dataset.acancel) { const it = all.find(x => x.bid === b.dataset.acancel); cancel(it.bid, it, true); }
    else if (b.dataset.photos) {
      const s = await getDocs(query(collection(db, 'photos'), where('bid', '==', b.dataset.photos)));
      const imgs = s.docs.map(d => d.data().data).filter(u => /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(u));
      dlg('참고 사진', imgs.length ? imgs.map(u => `<img src="${u}" alt="참고 사진" style="width:100%;border-radius:10px;margin-bottom:8px">`).join('') : '<p class="empty">사진이 없어요.</p>', [{ t: '닫기', cls: 'main' }]);
    }
    else if (b.dataset.bl) {
      const k = b.dataset.bl;
      if (bl.has(k)) await deleteDoc(doc(db, 'bl', k));
      else dlg('블랙리스트에 추가할까요?', `<p>${esc(b.dataset.blname)}님(${esc(k)})은 앞으로 이 번호로 새 예약을 할 수 없어요. 이미 잡힌 예약은 따로 취소해 주세요.</p>`, [{ t: '그만두기' }, { t: '추가하기', cls: 'main', fn: () => setDoc(doc(db, 'bl', k), { name: b.dataset.blname || '', at: Date.now() }).catch(() => oops()) }]);
    }
    else if (b.id === 'offAdd') { const v = $('offIn').value; if (v && v > tKey && v <= mKey) await setDoc(doc(db, 'closed', v), { date: v }); }
    else if (b.dataset.off) await deleteDoc(doc(db, 'closed', b.dataset.off));
  } catch { oops(); }
});

function startAdmin() {
  admin = true; $('admin').hidden = false; $('adminTab').hidden = false;
  admSubs.push(onSnapshot(collection(db, 'bookings'), s => { all = s.docs.map(d => ({ bid: d.id, ...d.data() })); drawAdmin(); }, () => oops('예약 목록을 불러오지 못했어요. firestore.rules 의 관리자 이메일을 확인해 주세요.')));
  admSubs.push(onSnapshot(collection(db, 'bl'), s => { bl = new Map(s.docs.map(d => [d.id, d.data()])); drawAdmin(); }, () => { }));
  drawAdmin(); onScroll();
}
function stopAdmin() {
  admin = false; admSubs.forEach(f => f()); admSubs = []; all = []; bl = new Map();
  $('admin').hidden = true; $('adminTab').hidden = true; $('admBody').innerHTML = ''; onScroll();
}
function login(err = '') {
  dlg('예약 관리', `<label class="f" for="pwIn">관리 비밀번호</label><input class="t" type="password" id="pwIn" autocomplete="current-password">${err ? `<p class="err">${err}</p>` : ''}<p><button class="adm-link" id="pwReset" style="padding:8px 0">비밀번호를 잊었어요</button></p>`,
    [{ t: '닫기' }, {
      t: '들어가기', cls: 'main', fn: async () => {
        const v = $('pwIn').value; if (!v) return login('비밀번호를 입력해 주세요.');
        try { await signInWithEmailAndPassword(auth, ADMIN_EMAIL, v); location.hash = 'admin'; }
        catch (e) { login(e?.code === 'auth/too-many-requests' ? '여러 번 틀려서 잠시 막혔어요. 조금 뒤 다시 해주세요.' : '비밀번호가 맞지 않아요.'); }
      }
    }]);
  $('pwIn').focus();
  $('pwIn').onkeydown = e => { if (e.key === 'Enter') $('dlgActs').querySelectorAll('button')[1].click(); };
  $('pwReset').onclick = async () => { try { await sendPasswordResetEmail(auth, ADMIN_EMAIL); login('관리자 이메일로 비밀번호 재설정 메일을 보냈어요.'); } catch { login('메일을 보내지 못했어요.'); } };
}
$('admLink').onclick = () => { if (admin) location.hash = 'admin'; else if (auth) login(); };
$('lock').onclick = () => signOut(auth);

/* ---------- clicks ---------- */
document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b || b.closest('#admin') || b.closest('#dlg')) return; const d = b.dataset;
  if (d.svc) S.svc = d.svc;
  else if (d.loc) S.loc = d.loc;
  else if (d.tog) S.q[d.tog] = S.q[d.tog] ? 0 : 1;
  else if (d.inc) S.q[d.inc] = Math.min(10, (S.q[d.inc] || 0) + 1);
  else if (d.dec) S.q[d.dec] = Math.max(0, (S.q[d.dec] || 0) - 1);
  else if (d.date) { S.date = d.date; S.time = null; drawCal(); drawTimes(); }
  else if (d.time) { S.time = d.time; drawTimes(); }
  else if (d.rmph) { S.photos.splice(+d.rmph, 1); drawPhotos(); }
  else if (d.cancel) { cancel(d.cancel, mine.get(d.cancel), false); return; }
  else return;
  sync();
});

/* ---------- tabs highlight ---------- */
const tabs = [...document.querySelectorAll('#tabs a')];
function onScroll() { let cur = -1; tabs.forEach((a, i) => { if (a.hidden) return; const s = document.querySelector(a.getAttribute('href')); if (s && s.getBoundingClientRect().top < 140) cur = i; }); tabs.forEach((a, i) => a.classList.toggle('on', i === cur)); }
addEventListener('scroll', onScroll, { passive: true });

/* ---------- gate ---------- */
function gate(m) { $('gate').hidden = !m; $('gate').innerHTML = m || ''; }

/* ---------- start ---------- */
drawCal(); drawTimes(); drawPhotos(); drawMine(); sync(); onScroll();

if (firebaseConfig.apiKey.startsWith('여기')) {
  gate('<b>아직 연결 전이에요</b>config.js 에 Firebase 설정값을 넣으면 예약을 받을 수 있어요.');
} else {
  const app = initializeApp(firebaseConfig);
  db = getFirestore(app); auth = getAuth(app);
  const timer = setTimeout(() => { if (!ready) gate('<b>예약 정보를 불러오지 못했어요</b>인터넷 연결을 확인해 주세요. 연결되면 자동으로 이어져요.'); }, 10000);
  onSnapshot(query(collection(db, 'slots'), where('date', '>=', tKey)), s => {
    slots = new Set(s.docs.map(d => d.id));
    if (!ready) { ready = true; clearTimeout(timer); gate(''); }
    drawCal(); drawTimes(); sync();
  }, () => gate('<b>예약 정보를 불러오지 못했어요</b>잠시 뒤 새로고침해 주세요.'));
  onSnapshot(collection(db, 'closed'), s => { closed = new Set(s.docs.map(d => d.id)); drawCal(); drawAdmin(); }, () => { });
  onAuthStateChanged(auth, u => { if (u && u.email === ADMIN_EMAIL) startAdmin(); else stopAdmin(); });
  loadMine();
}
