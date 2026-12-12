import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js';
import { getFirestore, collection, doc, getDoc, getDocs, onSnapshot, query, where, writeBatch, setDoc, updateDoc, deleteDoc } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js';
import { getAuth, signInWithEmailAndPassword, signOut, onAuthStateChanged, sendPasswordResetEmail, GoogleAuthProvider, signInWithPopup, signInWithRedirect, createUserWithEmailAndPassword } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js';
import * as CFG from './config.js?v=48';
const { firebaseConfig, ADMIN_EMAIL, DEPOSIT } = CFG;
if (CFG.HERO === 'minimal' || CFG.HERO === 'frame') document.getElementById('home').dataset.hero = CFG.HERO;

const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const won = n => Number(n || 0).toLocaleString('ko-KR') + '원';
const pad = n => String(n).padStart(2, '0');
const kd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const pd = k => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
const WD = '일월화수목금토';
const fmtD = k => { const d = pd(k); return `${d.getMonth() + 1}월 ${d.getDate()}일 (${WD[d.getDay()]})`; };
const newId = () => { const a = 'abcdefghjkmnpqrstuvwxyz23456789'; return [...crypto.getRandomValues(new Uint8Array(12))].map(b => a[b % a.length]).join(''); };

// [id, 분류, 이름, 설명, 가격, 젤 시술 여부, 시술시간]
const SVC = [
  ['h-care', '손관리', '기본케어', '길이·모양·큐티클 정리 + 영양제', 15000, 0, '30분', 30],
  ['h-one', '손관리', '손젤 기본', '손케어 + 젤 1컬러', 25000, 1, '1시간', 60],
  ['h-mag', '손관리', '자석젤', '', 30000, 1, '1시간', 60],
  ['h-grad', '손관리', '그라데이션 · 프렌치', '', 40000, 1, '2시간 정도', 120],
  ['f-care', '발관리', '기본케어', '길이·모양·큐티클 정리 + 영양제', 25000, 0, '30분', 30],
  ['f-one', '발관리', '발젤 기본', '발케어 + 젤 1컬러', 35000, 1, '1시간', 60],
  ['f-mag', '발관리', '자석젤', '', 40000, 1, '1시간', 60],
  ['f-grad', '발관리', '그라데이션 · 프렌치', '', 50000, 1, '2시간 정도', 120]
];
const CATS = { 손관리: '손', 발관리: '발', 네일: '손', 페디: '발' };
const REMOVE_MIN = 30; // 제거 시간
const svcName = id => { const s = SVC.find(x => x[0] === id); return s ? `[${CATS[s[1]]}] ${s[2]}` : ''; };
const svcList = it => (Array.isArray(it.svc) ? it.svc : [it.svc]).map(svcName).filter(Boolean).join(' + ');
const OPT = [
  ['self', '자샵 제거 (제거만)', '30분', 10000, 'tog'],
  ['selfg', '자샵 제거 (손젤과 함께)', '30분', 0, 'tog', '무료'],
  ['other', '타샵 제거', '30분 · 연장·파츠 많으면 추가', 15000, 'tog'],
  ['art', '디자인 아트', '사진 보고 금액을 알려드려요', null, 'tog', '금액 문의'],
  ['cubic', '큐빅 · 파츠', '종류·개수별', 3000, 'tog', '3,000원~'],
  ['wrap', '랩핑', '찢어진 손톱 보수 · 1개', 5000, 'cnt'],
  ['ext', '연장', '길이 연장 · 1개', 10000, 'cnt']
];
const LOC = [['ns-room', '논산 · 장소 대여', 'Nonsan / Rented Space', 8000], ['ns-home', '논산 · 집', 'Nonsan / Home', 4000], ['dj', '대전', 'Daejeon', 15000], ['etc', '기타', '직접 적기', null]];
const TIMES = ['10:00', '11:00', '12:00', '13:00', '14:00', '15:00', '16:00', '17:00', '18:00'];
const name = (arr, id) => (arr.find(x => x[0] === id) || [])[1] || '';

const S = { sv: { 손관리: null, 발관리: null }, svTab: '손관리', loc: null, date: null, time: null, q: {}, photos: [] };
let db = null, auth = null, ready = false, busy = false, admin = false;
let slots = new Set(), closed = new Set(), mine = new Map(), all = [], bl = new Map(), admTab = 'cal', admSubs = [];

const today = new Date(); today.setHours(0, 0, 0, 0);
const tKey = kd(today);
const maxD = new Date(today); maxD.setFullYear(maxD.getFullYear() + 1);
const mKey = kd(maxD);
const view = { y: today.getFullYear(), m: today.getMonth() };

/* ---------- local "my bookings" ---------- */
const MY = 'jw-nail-my';
const myIds = () => { try { return JSON.parse(localStorage.getItem(MY) || '[]'); } catch { return []; } };
const addMy = id => { try { const l = myIds(); if (!l.includes(id)) localStorage.setItem(MY, JSON.stringify([...l, id].slice(-30))); } catch { } };

/* ---------- menu (가격표) ---------- */
const li = (n, v, sub = '', em = '') => `<li><span class="n">${n}${sub ? `<small>${sub}</small>` : ''}${em ? `<em>${em}</em>` : ''}</span><span class="ld"></span><span class="v">${String(v).replace(/(\d)(~?)$/, '$1원$2')}</span></li>`;
const num = n => Number(n).toLocaleString('ko-KR');
const mc = (n, p, d = '', t = '') => `<div class="mc"><b class="mc-n">${n}</b>${d ? `<span class="mc-d">${d}</span>` : ''}<span class="mc-f"><span class="mc-p">${p}</span><span class="mc-t">${t}</span></span></div>`;
const svcBlock = cat => `<div class="mcs">${SVC.filter(s => s[1] === cat).map(s => mc(s[2], won(s[4]), '', s[6].replace(' 정도', ''))).join('')}</div>`;
const MENU = {
  nail: () => svcBlock('손관리'),
  pedi: () => svcBlock('발관리'),
  rem: () => `<div class="mcs">${mc('자샵 제거', '10,000원', '', '30분')}${mc('자샵 제거 (손젤과 함께)', '무료', '', '30분')}${mc('타샵 제거', '15,000원', '', '30분')}</div><p class="foot">연장·파츠가 많으면 추가 요금이 있을 수 있어요.</p>`,
  add: () => `<div class="mcs">${mc('디자인 아트', '금액 문의', '', '')}${mc('큐빅 · 파츠', '3,000원~', '', '')}${mc('랩핑', '5,000원', '', '1개')}${mc('연장', '10,000원', '', '1개')}</div>`,
};
function drawMenu(k) {
  for (const x of $('menuTabs').children) x.setAttribute('aria-selected', x.dataset.mt === k);
  $('menuBody').innerHTML = MENU[k]();
}
$('menuTabs').onclick = e => { const b = e.target.closest('[data-mt]'); if (b) drawMenu(b.dataset.mt); };
drawMenu('nail');
$('infoVisit').innerHTML = LOC.map(l => `${l[0] === 'etc' ? '그 밖의 지역' : l[1]} ${l[3] == null ? '문의' : won(l[3])}`).join('<br>');

/* ---------- pickers ---------- */
function drawSvc() {
  for (const x of $('svcTabs').children) x.setAttribute('aria-selected', x.dataset.st === S.svTab);
  $('svc').innerHTML = SVC.filter(s => s[1] === S.svTab).map(s => `<button class="sv" data-svc="${s[0]}" aria-pressed="${S.sv[s[1]] === s[0]}"><span class="box">${S.sv[s[1]] === s[0] ? '✓' : ''}</span><span class="sv-b"><span class="sv-r"><span class="nm">${s[2]}</span><span class="pr">${won(s[4])}</span></span><span class="sv-r"><span class="ds">${s[3]}</span><span class="tm2">${s[6]}</span></span></span></button>`).join('');
}
$('svcTabs').onclick = e => { const b = e.target.closest('[data-st]'); if (b) { S.svTab = b.dataset.st; drawSvc(); } };
drawSvc();
$('loc').innerHTML = LOC.map(l => `<button class="pick" data-loc="${l[0]}" aria-pressed="false"><span class="dot"></span><span class="lb">${l[1]}${l[0] === 'etc' ? `<span class="en">${l[2]}</span>` : ''}</span><span class="p">${l[3] == null ? '별도 문의' : '+' + won(l[3])}</span></button>`).join('');
const REM = ['self', 'selfg', 'other'];
const optHtml = o => o[4] === 'cnt'
  ? `<div class="cnt"><span class="lb">${o[1]}<span class="en">${o[2]} ${o[5] || won(o[3])}</span></span><span class="ctl"><button data-dec="${o[0]}" aria-label="${o[1]} 하나 빼기">−</button><output id="q-${o[0]}">0</output><button data-inc="${o[0]}" aria-label="${o[1]} 하나 더하기">+</button></span></div>`
  : `<button class="pick sq" data-tog="${o[0]}" aria-pressed="false"><span class="dot"></span><span class="lb">${o[1]}<span class="en">${o[2]}</span></span><span class="p" id="p-${o[0]}">${o[5] && !/\d/.test(o[5]) ? o[5] : '+' + (o[5] || won(o[3]))}</span></button>`;
$('opts').innerHTML = OPT.filter(o => REM.includes(o[0])).map(optHtml).join('');
$('opts2').innerHTML = OPT.filter(o => !REM.includes(o[0])).map(optHtml).join('');

function calc(st = S) {
  const items = []; let sum = 0;
  const ids = st.sv ? Object.values(st.sv).filter(Boolean) : (Array.isArray(st.svc) ? st.svc : [st.svc]).filter(Boolean);
  const chosen = ids.map(id => SVC.find(x => x[0] === id)).filter(Boolean);
  const isGel = chosen.some(s => s[5]);
  for (const s of chosen) { items.push([`[${CATS[s[1]]}] ${s[2]}`, s[4]]); sum += s[4]; }
  for (const o of OPT) {
    const n = (st.q || {})[o[0]] || 0; if (!n) continue;
    let p = o[4] === 'cnt' ? o[3] * n : o[3];
    items.push([o[4] === 'cnt' ? `${o[1]} ×${n}` : o[1], p]); sum += p;
  }
  if (st.loc) { const l = LOC.find(x => x[0] === st.loc); items.push([`출장비 · ${l[1]}${st.loc === 'etc' && st.locEtc ? ` (${st.locEtc})` : ''}`, l[3]]); sum += l[3] || 0; }
  return { items, sum };
}

/* ---------- calendar ---------- */
const slotId = (d, t) => `${d}_${t.replace(':', '')}`;
const taken = (d, t) => slots.has(slotId(d, t));
const fullDay = d => TIMES.every(t => taken(d, t));
// 고른 시술 시간(분) → 막을 1시간 칸 수
const mins = (st = S) => Object.values(st.sv).filter(Boolean).reduce((m, id) => m + (SVC.find(s => s[0] === id)?.[7] || 0), 0) + ((st.q.self || st.q.selfg || st.q.other) ? REMOVE_MIN : 0);
const needSlots = () => Math.max(1, Math.ceil(mins() / 60));
const slotsFor = (d, t, n = needSlots()) => { const i = TIMES.indexOf(t); if (i < 0 || i + n > TIMES.length) return null; return TIMES.slice(i, i + n).map(x => slotId(d, x)); };
const canStart = (d, t) => { const l = slotsFor(d, t); return !!l && l.every(id => !slots.has(id)); };
let timeReset = false, dateEdit = false, timeEdit = false;
const fold = id => { $(id).classList.remove('done'); };
let stepNo = 1;
const steps = () => [...document.querySelectorAll('#book .step')];
const hasSvc = () => Object.values(S.sv).some(Boolean) || S.q.self || S.q.selfg || S.q.other;
const NST = () => steps().length;
const stepOk = n => n === 1 ? !!S.date : n === 2 ? !!S.time : n === 4 ? !!hasSvc() : n === 6 ? !!S.loc && (S.loc !== 'etc' || !!$('locEtc').value.trim()) : true;
function showStep(scroll) {
  steps().forEach((el, i) => { el.hidden = i !== stepNo - 1; });
  $('wzN').textContent = `${stepNo} / ${NST()}`;
  [...$('wzBar').children].forEach((el, i) => el.classList.toggle('on', i < stepNo));
  $('back').hidden = stepNo === 1;
  if (scroll) $('book').scrollIntoView({ block: 'start' });
}
const durTxt = m => m >= 60 ? `${Math.floor(m / 60)}시간${m % 60 ? ` ${m % 60}분` : ''}` : `${m}분`;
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
  $('calNote').textContent = '';
  fold('stDate', !!S.date && !dateEdit, S.date ? `<span>${fmtD(S.date)}</span><button data-edit="date">변경</button>` : '');
}
function drawTimes() {
  fold('stTime', false, '');
  if (!S.date) { $('times').innerHTML = '<p class="muted" style="grid-column:1/-1;margin:0">날짜를 먼저 골라주세요.</p>'; return; }
  if (S.time && !canStart(S.date, S.time)) { S.time = null; timeReset = true; }
  $('times').innerHTML = TIMES.map(t => `<button data-time="${t}" aria-pressed="${S.time === t}" ${canStart(S.date, t) ? '' : `disabled aria-label="${t} 예약 불가"`}>${t}</button>`).join('') +
    (timeReset ? `<p class="err" style="grid-column:1/-1;margin:4px 0 0">시술이 길어져서 그 시간은 안 돼요. 다시 골라주세요.</p>` : '') + `<p class="muted" style="grid-column:1/-1;margin:6px 0 0">${mins() ? `약 ${durTxt(mins())} · ` : ''}상태에 따라 더 걸릴 수 있어요.</p>`;
  fold('stTime', !!S.time && !timeEdit, S.time ? `<span>${S.time}${mins() ? ` · 약 ${durTxt(mins())}` : ''}</span><button data-edit="time">변경</button>` : '');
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
  drawSvc(); drawTimes();
  for (const b of document.querySelectorAll('[data-loc]')) b.setAttribute('aria-pressed', b.dataset.loc === S.loc);
  for (const b of document.querySelectorAll('[data-tog]')) b.setAttribute('aria-pressed', !!S.q[b.dataset.tog]);
  for (const o of OPT) if (o[4] === 'cnt') $('q-' + o[0]).textContent = S.q[o[0]] || 0;
  const g = Object.values(S.sv).some(id => id && SVC.find(s => s[0] === id)[5]);
  const { items, sum } = calc();
  $('sumAmt').textContent = won(sum) + approx();
  $('sumLbl').hidden = !sum;
  const miss = !S.date ? '날짜를 골라주세요' : !S.time ? (timeReset ? '시간을 다시 골라주세요' : '시간을 골라주세요') : !Object.values(S.sv).some(Boolean) && !S.q.self && !S.q.selfg && !S.q.other ? '시술 메뉴나 제거를 골라주세요' : !S.loc ? '방문 장소를 골라주세요' : '';
  $('sumTxt').textContent = miss || items.map(i => i[0]).join(' · ') + ` · ${fmtD(S.date)} ${S.time}`;
  if (stepNo > 1 && !S.date) { stepNo = 1; showStep(); } else if (stepNo > 2 && !S.time) { stepNo = 2; showStep(); }
  if (stepNo < NST()) {
    const ask = ['', '날짜를 골라주세요', '시간을 골라주세요', '시술을 골라주세요', '시술 메뉴나 제거를 골라주세요', '추가할 게 있으면 골라주세요', '방문 장소를 골라주세요'][stepNo];
    const picked = [S.date ? fmtD(S.date) + (S.time ? ' ' + S.time : '') : '', ...items.map(i => i[0])].filter(Boolean).join(' · ');
    $('sumTxt').textContent = !stepOk(stepNo) || (stepNo === 3 && !hasSvc()) ? (stepNo === 2 && timeReset ? '시간을 다시 골라주세요' : ask) : picked;
  }
  $('go').disabled = stepNo < NST() ? !stepOk(stepNo) : !!miss || !ready || busy;
  $('go').textContent = stepNo < NST() ? '다음' : busy ? '예약 중…' : '예약하기';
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
const approx = (st = S) => (st.q?.cubic || st.loc === 'etc') ? '~' : '';
const sumRows = b => calc(b).items.map(i => `<div class="row"><span>${esc(i[0])}</span><span>${i[1] == null ? (i[0] === '디자인 아트' ? '금액 문의' : '별도 문의') : i[1] ? won(i[1]) + (i[0].startsWith('큐빅') ? '~' : '') : '무료'}</span></div>`).join('') + `<div class="row tot"><span>예상 금액</span><span>${won(calc(b).sum)}${approx(b)}</span></div>`;
const oops = (t = '잠시 뒤 다시 시도해 주세요.') => dlg('처리하지 못했어요', `<p>${t}</p>`, [{ t: '확인', cls: 'main' }]);

/* ---------- 예약금 결제창 ---------- */
const dep = () => Math.max(0, Number(DEPOSIT?.amount) || 0);
const EST_NOTE = '최종 금액은 손톱 상태와 디자인을 보고 시술 날 정해져요.';
const DEP_POLICY = '예약금은 시술 금액에서 빼드려요. 전날·당일 변경·취소 시엔 돌려드리지 않아요.';
const okLink = u => typeof u === 'string' && /^https:\/\//.test(u);
function payBox(it, bid) {
  const total = (it.total || 0) + (it.extra || 0), d = Math.min(dep(), total);
  const acct = DEPOSIT?.account ? `${esc(DEPOSIT.bank)} ${esc(DEPOSIT.account)}${DEPOSIT.holder ? ` (예금주 ${esc(DEPOSIT.holder)})` : ''}` : '';
  return `<div class="pay">
    <div class="row"><span>예상 금액</span><span>${won(total)}</span></div>
    <div class="row pay-d"><span>예약금</span><span>${won(d)}</span></div>
    <div class="row"><span>현장에서 낼 예상 금액</span><span>${won(total - d)}</span></div>
    <p class="muted" style="margin:6px 0 0">${EST_NOTE}</p>
    <div class="pay-acc">${acct ? `<span class="muted">입금 계좌</span><strong>${acct}</strong>
      <div class="acts">${okLink(DEPOSIT.cardLink) ? `<a class="btn sm main" href="${esc(DEPOSIT.cardLink)}" target="_blank" rel="noopener">카드로 결제하기</a>` : ''}<button class="btn sm" data-copy="${esc(DEPOSIT.account)}">계좌번호 복사</button>${okLink(DEPOSIT.tossLink) ? `<a class="btn sm" href="${esc(DEPOSIT.tossLink)}" target="_blank" rel="noopener">토스로 보내기</a>` : ''}${okLink(DEPOSIT.kakaoLink) ? `<a class="btn sm" href="${esc(DEPOSIT.kakaoLink)}" target="_blank" rel="noopener">카카오페이로 보내기</a>` : ''}</div>`
      : '<strong>입금 계좌는 가게에서 따로 알려드려요.</strong>'}
    <p class="muted" style="margin-bottom:6px">${DEP_POLICY}</p>
    <p class="muted">입금자명은 <b>예약자 이름(${esc(it.name)})</b>으로 해주세요. 확인되면 확정해 드릴게요.${bid ? ` 예약번호 ${esc(bid)}` : ''}</p></div>
  </div>`;
}
document.addEventListener('click', e => { const b = e.target.closest('[data-copy]'); if (b) navigator.clipboard?.writeText(b.dataset.copy).then(() => { b.textContent = '복사했어요'; }).catch(() => { }); });

/* ---------- submit ---------- */
function validate() {
  const nm = $('nm'), ph = $('ph');
  const nOk = nm.value.trim().length > 0, pOk = /^01\d-?\d{3,4}-?\d{4}$/.test(ph.value.trim());
  nm.setAttribute('aria-invalid', !nOk); ph.setAttribute('aria-invalid', !pOk);
  const lOk = S.loc !== 'etc' || $('locEtc').value.trim().length > 0;
  $('locEtc').setAttribute('aria-invalid', !lOk);
  if (nOk && pOk && lOk) return true;
  dlg('정보를 확인해 주세요', `<p>${!lOk ? '방문 장소를 적어주세요. ' : ''}${!nOk ? '이름을 적어주세요. ' : ''}${!pOk ? '연락처를 010-0000-0000 형식으로 적어주세요.' : ''}</p>`, [{ t: '확인', cls: 'main', fn: () => (!lOk ? $('locEtc') : nOk ? ph : nm).focus() }]);
  return false;
}
$('back').onclick = () => { if (stepNo > 1) { stepNo--; showStep(true); sync(); } };
$('go').onclick = () => {
  if (stepNo < NST()) { if (stepOk(stepNo)) { stepNo++; showStep(true); sync(); } return; }
  if (!validate()) return;
  dlg('이대로 예약할까요?', `<div class="row"><span>일시</span><span>${fmtD(S.date)} ${S.time}</span></div><div class="row"><span>예상 시술시간</span><span>약 ${durTxt(mins())}</span></div><p class="muted">손톱 상태나 디자인에 따라 더 걸릴 수 있어요.</p>${sumRows(S)}<p class="muted">${EST_NOTE}</p>${dep() ? `<div class="row pay-d"><span>예약금 (입금 후 확정)</span><span>${won(Math.min(dep(), calc().sum))}</span></div><p class="muted">${DEP_POLICY}</p>` : ''}${S.q.cubic ? '<p class="muted">큐빅·파츠는 종류·개수에 따라 달라요.</p>' : ''}`,
    [{ t: '다시 고르기' }, { t: '예약하기', cls: 'main', fn: submit }]);
};
async function submit() {
  const d = S.date, t = S.time;
  busy = true; sync();
  const bid = newId(), sid = slotId(S.date, S.time), sl = slotsFor(S.date, S.time);
  const nm = $('nm').value.trim(), ph = $('ph').value.trim();
  const item = { ...(me ? { uid: me.uid } : {}), svc: Object.values(S.sv).filter(Boolean), loc: S.loc, locEtc: S.loc === 'etc' ? $('locEtc').value.trim().slice(0, 60) : '', q: { ...S.q }, date: S.date, time: S.time, slot: sid, slots: sl, mins: mins(), name: nm, phone: ph, phoneKey: ph.replace(/\D/g, ''), design: $('ds').value.trim(), photoCount: S.photos.length, total: calc().sum, deposit: Math.min(dep(), calc().sum), status: 'pending', at: Date.now() };
  try {
    const b = writeBatch(db);
    b.set(doc(db, 'bookings', bid), item);
    for (const x of sl) b.set(doc(db, 'slots', x), { bid, date: S.date });
    await b.commit();
  } catch (e) {
    busy = false; sync();
    if (sl.some(x => slots.has(x)) || e?.code === 'permission-denied') {
      // 이미 찼는지 다시 확인
      const ss = await Promise.all(sl.map(x => getDoc(doc(db, 'slots', x)).catch(() => null)));
      if (ss.some(s => s?.exists())) { S.time = null; drawTimes(); return dlg('예약하지 못했어요', '<p>방금 다른 분이 이 시간을 예약했어요. 다른 시간을 골라주세요.</p>', [{ t: '확인', cls: 'main' }]); }
      return dlg('예약하지 못했어요', '<p>이 번호로는 예약이 어려워요.</p>', [{ t: '확인', cls: 'main' }]);
    }
    return oops('인터넷 연결을 확인하고 다시 시도해 주세요.');
  }
  let photoFail = 0;
  for (let i = 0; i < S.photos.length; i++) {
    try { await setDoc(doc(db, 'photos', `${bid}_${i}`), { bid, data: S.photos[i] }); } catch { photoFail++; }
  }
  addMy(bid); mine.set(bid, item); watchMine(bid); drawMine();
  Object.assign(S, { sv: { 손관리: null, 발관리: null }, loc: null, date: null, time: null, q: {}, photos: [] }); $('ds').value = ''; stepNo = 1; showStep();
  busy = false; drawCal(); drawTimes(); drawPhotos(); sync();
  dlg(dep() ? '예약금을 입금해 주세요' : '예약을 신청했어요', `<p>${fmtD(d)} ${t} 자리를 잡아뒀어요.${dep() ? '' : ' 가게에서 확인하면 확정돼요.'}</p>${dep() ? payBox(item) : ''}<div class="note">${dep() ? '입금이 확인되면' : '가게에서 확인하면'} <b>내 예약</b>에 예약번호가 나와요.</div>${photoFail ? `<p class="err">사진 ${photoFail}장은 올리지 못했어요. 가게에 따로 보내주세요.</p>` : ''}`,
    [{ t: '닫기' }, { t: '내 예약 보기', cls: 'main', fn: () => location.hash = 'mine' }]);
}

/* ---------- cancel ---------- */
function cancel(bid, it, byAdmin) {
  const tm = new Date(today); tm.setDate(tm.getDate() + 1);
  const paid = it.status === 'booked' && (it.deposit || 0) > 0;
  const refundable = !byAdmin && paid && it.date > kd(tm);   // 전날·당일이 아니면 환불
  const lost = !byAdmin && paid && !refundable;
  const form = refundable ? `<div class="note" style="margin-top:12px">예약금 <b>${won(it.deposit)}</b>을 돌려드릴게요. 환불받을 계좌를 적어주세요.</div>
    <label class="f" for="rfBank">은행</label><input class="t" id="rfBank" maxlength="20" placeholder="예: 카카오뱅크">
    <label class="f" for="rfAcc">계좌번호</label><input class="t" id="rfAcc" inputmode="numeric" maxlength="30" placeholder="숫자만 적어도 돼요">
    <label class="f" for="rfName">예금주</label><input class="t" id="rfName" maxlength="20" value="${esc(it.name || '')}">
    <p class="err" id="rfErr" hidden></p>` : '';
  const run = async () => {
    let rf = null;
    if (refundable) {
      rf = { bank: $('rfBank').value.trim(), account: $('rfAcc').value.replace(/[^\d-]/g, ''), holder: $('rfName').value.trim(), at: Date.now() };
      if (!rf.bank || rf.account.replace(/\D/g, '').length < 6 || !rf.holder) { $('rfErr').textContent = '은행, 계좌번호, 예금주를 모두 적어주세요.'; $('rfErr').hidden = false; return; }
    }
    closeDlg();
    try {
      const b = writeBatch(db);
      b.update(doc(db, 'bookings', bid), { status: 'cancelled', cancelledAt: Date.now(), by: byAdmin ? 'admin' : 'me' });
      for (const x of (it.slots || [it.slot || slotId(it.date, it.time)])) b.delete(doc(db, 'slots', x));
      if (rf) b.set(doc(db, 'refund', bid), rf);
      await b.commit();
      if (mine.has(bid)) mine.set(bid, { ...mine.get(bid), status: 'cancelled', by: byAdmin ? 'admin' : 'me' });
      drawMine();
      if (rf) dlg('취소했어요', `<p>예약금 ${won(it.deposit)}은 확인 후 적어주신 계좌로 보내드릴게요.</p>`, [{ t: '확인', cls: 'main' }]);
    } catch { oops(); }
  };
  dlg('예약을 취소할까요?', `<p>${fmtD(it.date)} ${esc(it.time)} · ${esc(svcList(it))}${byAdmin ? ` · ${esc(it.name)}님` : ''}</p>
    ${lost ? `<p class="err">전날이나 당일 취소라 예약금 ${won(it.deposit)}은 돌려드리지 않아요.</p>` : ''}${form}
    <p class="muted">취소하면 되돌릴 수 없어요.</p>`,
    [{ t: '그대로 두기' }, { t: '취소하기', cls: 'main', keep: true, fn: run }]);
}

/* ---------- my bookings ---------- */
const detail = it => {
  const ex = OPT.filter(o => (it.q || {})[o[0]]).map(o => o[4] === 'cnt' ? `${o[1]} ×${it.q[o[0]]}` : o[1]);
  return `${esc(svcList(it))}${ex.length ? ' · ' + esc(ex.join(', ')) : ''} · ${esc(name(LOC, it.loc))}${it.locEtc ? ` (${esc(it.locEtc)})` : ''}`;
};
const isPast = it => it.date < tKey;
const chip = it => it.status === 'cancelled' ? `<span class="chip">${it.by === 'admin' ? '가게에서 취소' : '취소됨'}${it.refundedAt ? ' · 환불 완료' : ''}</span>` : isPast(it) ? '<span class="chip">지난 예약</span>' : it.status === 'pending' ? '<span class="chip wait">입금 대기</span>' : '<span class="chip ok">예약 확정</span>';
const extraBox = (it, can) => it.extra == null ? ((it.q || {}).art && it.status !== 'cancelled' ? `<div class="xq"><b>디자인 아트 금액</b><span>사진을 보고 가게에서 금액을 알려드릴게요.</span></div>` : '')
  : `<div class="xq ${it.extraOk ? 'ok' : ''}"><b>추가 금액 +${won(it.extra)}</b>${it.extraNote ? `<span>${esc(it.extraNote)}</span>` : ''}<span>예상 금액 ${won((it.total || 0) + it.extra)}</span>${it.extraOk ? '<span class="xq-s">확인 완료</span>' : can ? `<span class="acts"><button class="btn sm main" data-xok="${esc(it.bid)}">이 금액으로 할게요</button><button class="btn sm" data-xask="${esc(it.bid)}">문의하기</button></span>` : ''}</div>`;
const watched = new Set();
function drawMineBadge() {
  let on = false; try { on = localStorage.getItem('jw-mine-new') === '1'; } catch { }
  if (page === 'mine') { on = false; try { localStorage.removeItem('jw-mine-new'); } catch { } }
  $('mineBadge').hidden = !on;
}
function watchMine(id) {
  if (watched.has(id) || watched.size >= 30) return; watched.add(id);
  onSnapshot(doc(db, 'bookings', id), s => {
    if (!s.exists()) return;
    const prev = mine.get(id), d = s.data();
    if (prev && prev.status === 'pending' && d.status === 'booked') {
      notify('입금이 확인됐어요', `${fmtD(d.date)} ${d.time} 예약이 확정됐어요.`, 'mine');
      try { localStorage.setItem('jw-mine-new', '1'); } catch { }
    }
    if (prev && prev.extra == null && d.extra != null) { notify('추가 금액을 알려드렸어요', `${fmtD(d.date)} 예약 · +${won(d.extra)}`, 'mine'); try { localStorage.setItem('jw-mine-new', '1'); } catch { } }
    mine.set(id, d); drawMine(); drawMineBadge();
  }, () => { });
}
async function loadMine() {
  if (!db) return;
  for (const id of myIds()) watchMine(id);
  drawMine();
}
function fillQBid() {
  const l = [...mine].filter(([, it]) => it.status !== 'cancelled' && !isPast(it)).sort((a, b) => byTime(a[1], b[1]));
  const cur = $('qBid').value;
  $('qBid').innerHTML = '<option value="">예약과 상관없는 문의</option>' + l.map(([bid, it]) => `<option value="${esc(bid)}">${fmtD(it.date)} ${esc(it.time)} · ${esc(svcList(it) || '제거')}</option>`).join('');
  $('qBid').value = l.some(([b]) => b === cur) ? cur : '';
  $('qBidWrap').hidden = !l.length;
}
function drawMine() {
  fillQBid();
  const el = $('mineList');
  const items = [...mine].map(([bid, it]) => ({ bid, ...it })).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
  if (!items.length) { el.innerHTML = '<p class="empty">이 기기에서 한 예약이 없어요.</p>'; return; }
  const up = items.filter(i => i.status !== 'cancelled' && !isPast(i)), rest = items.filter(i => !up.includes(i)).reverse();
  const card = (it, can) => `<div class="bk"><div class="bk-h"><strong>${fmtD(it.date)} ${esc(it.time)}</strong>${chip(it)}</div><p>${detail(it)}</p><p class="muted">예상 ${won((it.total || 0) + (it.extra || 0))}${it.status === 'booked' ? ` · 예약번호 <b>${esc(it.bid)}</b>` : it.status === 'pending' ? ' · 예약번호는 입금 확인 후에 나와요' : ''}</p>${extraBox(it, can)}${can && it.status === 'pending' && dep() ? payBox(it) : ''}${can ? `<div class="acts"><button class="btn sm danger" data-cancel="${esc(it.bid)}">예약 취소</button></div>` : ''}</div>`;
  el.innerHTML = (up.length ? up.map(i => card(i, true)).join('') : '<p class="empty">다가오는 예약이 없어요.</p>') + (rest.length ? `<p class="day">지난 · 취소된 예약</p>${rest.map(i => card(i, false)).join('')}` : '');
}
$('findBtn').onclick = async () => {
  const id = $('findIn').value.trim().toLowerCase();
  if (!/^[a-z0-9]{12}$/.test(id)) return dlg('예약번호를 확인해 주세요', '<p>예약번호는 영문과 숫자 12자리예요.</p>', [{ t: '확인', cls: 'main' }]);
  try {
    const s = await getDoc(doc(db, 'bookings', id));
    if (!s.exists()) return dlg('예약을 찾지 못했어요', '<p>번호를 다시 확인해 주세요.</p>', [{ t: '확인', cls: 'main' }]);
    mine.set(id, s.data()); addMy(id); watchMine(id); $('findIn').value = ''; drawMine();
  } catch { oops(); }
};

/* ---------- 알림 ---------- */
let swReg = null;
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').then(r => { swReg = r; }).catch(() => { });
/* ---------- 앱으로 설치 ---------- */
let instEvt = null;
const isStandalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
function showInst() { const on = !isStandalone(); $('instCard').hidden = !on; $('instLink').hidden = !on; }
addEventListener('beforeinstallprompt', e => { e.preventDefault(); instEvt = e; showInst(); });
addEventListener('appinstalled', () => { instEvt = null; showInst(); });
async function doInstall() {
  if (instEvt) { instEvt.prompt(); try { await instEvt.userChoice; } catch { } instEvt = null; return; }
  if (isIOS) return dlg('홈 화면에 추가하기', '<p>사파리에서 열고, 아래쪽 <b>공유 버튼</b>(네모에 위쪽 화살표)을 누른 뒤 <b>홈 화면에 추가</b>를 눌러주세요.</p><p class="muted">카카오톡 등 다른 앱 안에서 열었다면 먼저 사파리로 열어주세요.</p>', [{ t: '확인', cls: 'main' }]);
  dlg('앱으로 설치하기', '<p>브라우저 오른쪽 위 <b>메뉴(⋮)</b>에서 <b>앱 설치</b> 또는 <b>홈 화면에 추가</b>를 눌러주세요.</p><p class="muted">카카오톡 등 다른 앱 안에서 열었다면 먼저 크롬이나 삼성 인터넷으로 열어주세요.</p>', [{ t: '확인', cls: 'main' }]);
}
$('instBtn').onclick = doInstall; $('instLink').onclick = doInstall;
showInst();
const canNotify = () => 'Notification' in window;
function syncNotifyBtns() {
  for (const b of document.querySelectorAll('#qNotify,[data-notify]')) {
    const st = canNotify() ? Notification.permission : 'unsupported';
    b.textContent = st === 'granted' ? '알림 켜짐' : st === 'denied' ? '알림 차단됨' : st === 'unsupported' ? '지원 안 됨' : '알림 켜기';
    b.disabled = st !== 'default';
  }
}
async function askNotify() {
  if (!canNotify()) return dlg('알림을 쓸 수 없어요', '<p>이 브라우저는 알림을 지원하지 않아요. 아이폰은 사파리에서 <b>공유 → 홈 화면에 추가</b>로 앱처럼 연 다음 켤 수 있어요.</p>', [{ t: '확인', cls: 'main' }]);
  try { await Notification.requestPermission(); } catch { }
  syncNotifyBtns();
}
function notify(title, body, tab) {
  document.title = '(새 알림) Jw nail 예약';
  if (!canNotify() || Notification.permission !== 'granted') return;
  const opt = { body, tag: 'jw-' + Date.now(), data: { hash: tab || '' } };
  try { if (swReg) swReg.showNotification(title, opt); else new Notification(title, opt); } catch { }
}
addEventListener('focus', () => { document.title = 'Jw nail 예약'; });

/* ---------- 문의 (손님) ---------- */
const MYQ = 'jw-nail-q', SEENQ = 'jw-nail-q-seen';
const lsGet = (k, d) => { try { return JSON.parse(localStorage.getItem(k) || d); } catch { return JSON.parse(d); } };
const lsSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { } };
const myQ = new Map(); const watchedQ = new Set(); let inq = [], inqCt = new Map();
function watchQ(id) {
  if (watchedQ.has(id) || watchedQ.size >= 30 || !db) return; watchedQ.add(id);
  let first = true;
  onSnapshot(doc(db, 'inquiries', id), s => {
    if (!s.exists()) return;
    const prev = myQ.get(id), d = s.data(); myQ.set(id, d);
    if (!first && d.reply && (!prev || prev.replyAt !== d.replyAt)) notify('문의에 답변이 왔어요', String(d.reply).slice(0, 80), 'ask');
    first = false; drawAsk();
  }, () => { });
}
function markSeen() { const seen = lsGet(SEENQ, '{}'); for (const [id, q] of myQ) if (q.replyAt) seen[id] = q.replyAt; lsSet(SEENQ, seen); drawAskBadge(); }
function drawAskBadge() { const seen = lsGet(SEENQ, '{}'); $('askBadge').hidden = ![...myQ].some(([id, q]) => q.replyAt && seen[id] !== q.replyAt); }
function drawAsk() {
  const l = [...myQ].sort((a, b) => (b[1].at || 0) - (a[1].at || 0));
  $('askList').innerHTML = l.length ? l.map(([id, q]) => `<div class="qa"><div class="bk-h"><strong>${new Date(q.at).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</strong><span><span class="chip">${q.pub ? '공개' : '비공개'}</span> <span class="chip ${q.reply ? 'ok' : 'wait'}">${q.reply ? '답변 완료' : '답변 대기'}</span></span></div>
    <p class="q">${esc(q.text)}</p>${q.reply ? `<p class="a"><b>Jw nail 답변</b>${esc(q.reply)}</p>` : '<p class="muted" style="margin:8px 0 0">확인하고 답변드릴게요.</p>'}</div>`).join('') : '<p class="empty">이 기기에서 보낸 문의가 없어요.</p>';
  if (page === 'ask') markSeen(); else drawAskBadge();
}
const maskName = n => { n = String(n || ''); return n.length <= 1 ? n + '*' : n.length === 2 ? n[0] + '*' : n[0] + '*'.repeat(n.length - 2) + n[n.length - 1]; };
let pubQ = [], pubOpen = '';
function drawPub() {
  const l = [...pubQ].sort((a, b) => (b.at || 0) - (a.at || 0));
  $('pubList').innerHTML = l.length ? l.map(q => `<button class="pq" data-pq="${esc(q.qid)}" aria-expanded="${pubOpen === q.qid}"><span class="pq-h"><span class="chip ${q.reply ? 'ok' : 'wait'}">${q.reply ? '답변 완료' : '답변 대기'}</span><span class="pq-t">${esc(q.text.slice(0, 40))}${q.text.length > 40 ? '…' : ''}</span></span><span class="muted">${esc(maskName(q.name))} · ${new Date(q.at).toLocaleDateString('ko-KR', { month: 'numeric', day: 'numeric' })}</span></button>
    ${pubOpen === q.qid ? `<div class="pq-body"><p class="q">${esc(q.text)}</p>${q.reply ? `<p class="a"><b>Jw nail 답변</b>${esc(q.reply)}</p>` : '<p class="muted">아직 답변 전이에요.</p>'}</div>` : ''}`).join('') : '<p class="empty">아직 공개 문의가 없어요.</p>';
}
$('pubList').onclick = e => { const b = e.target.closest('[data-pq]'); if (b) { pubOpen = pubOpen === b.dataset.pq ? '' : b.dataset.pq; drawPub(); } };
function watchPub() { onSnapshot(query(collection(db, 'inquiries'), where('pub', '==', true)), s => { pubQ = s.docs.map(d => ({ qid: d.id, ...d.data() })); drawPub(); }, () => { $('pubList').innerHTML = '<p class="empty">공개 문의를 불러오지 못했어요.</p>'; }); }
$('qNotify').onclick = askNotify;
$('qSend').onclick = async () => {
  const nm = $('qNm').value.trim(), ct = $('qCt').value.trim(), tx = $('qTx').value.trim(), bidv = $('qBid').value;
  if (!nm || !tx) return dlg('내용을 확인해 주세요', `<p>${!nm && !tx ? '이름과 문의 내용을' : !nm ? '이름을' : '문의 내용을'} 적어주세요.</p>`, [{ t: '확인', cls: 'main' }]);
  if (!db) return oops('아직 연결 전이에요.');
  const id = newId(); $('qSend').disabled = true;
  try {
    const pub = document.querySelector('input[name=qPub]:checked')?.value === 'pub';
    const bt = writeBatch(db);
    bt.set(doc(db, 'inquiries', id), { ...(me ? { uid: me.uid } : {}), name: nm, bid: /^[a-z0-9]{12}$/.test(bidv) ? bidv : '', text: tx, at: Date.now(), status: 'open', pub });
    if (ct) bt.set(doc(db, 'inqContact', id), { contact: ct });
    await bt.commit();
    lsSet(MYQ, [...lsGet(MYQ, '[]'), id].slice(-30)); watchQ(id);
    $('qTx').value = ''; $('qBid').value = '';

    dlg('문의를 보냈어요', '<p>답변은 아래 <b>내 문의</b>에 올라와요.</p>', [{ t: '확인', cls: 'main' }]);
  } catch { oops(); }
  $('qSend').disabled = false;
};

/* ---------- admin ---------- */
let refunds = new Map(), memos = new Map();
const toNum = v => Number(String(v || '').replace(/\D/g, '')) || 0;
let admLast = '', admDay = tKey, admQ = '', admF = 'all';
const offSel = new Set(), offWd = new Set();
const admView = { y: today.getFullYear(), m: today.getMonth() };
const fmtPh = k => /^\d{11}$/.test(k || '') ? `${k.slice(0, 3)}-${k.slice(3, 7)}-${k.slice(7)}` : (k || '');
const active = i => i.status === 'pending' || i.status === 'booked';
const byTime = (a, b) => (a.date + a.time).localeCompare(b.date + b.time);
const mm = i => i.mins || 60;
function admCard(i, showDate) {
  const isBl = bl.has(i.phoneKey);
  return `<div class="bk" id="bk-${esc(i.bid)}"><div class="bk-h"><strong>${showDate ? fmtD(i.date) + ' ' : ''}${esc(i.time)} · ${esc(i.name)}</strong>${chip(i)}</div>
    <p><a class="tel" href="tel:${esc(i.phoneKey)}">${esc(fmtPh(i.phoneKey) || i.phone)}</a> <button class="lnk" data-copy="${esc(i.phoneKey)}">번호 복사</button>${isBl ? ' · <span class="tag">블랙리스트</span>' : ''}</p>
    <p>${detail(i)}</p><p class="muted">약 ${durTxt(mm(i))} · 예상 <b style="color:var(--ink)">${won((i.total || 0) + (i.extra || 0))}</b>${i.deposit ? ` (예약금 ${won(i.deposit)})` : ''}</p>
    ${i.design ? `<p class="memo">${esc(i.design)}</p>` : ''}
    ${i.extra != null ? `<div class="xq ${i.extraOk ? 'ok' : ''}"><b>추가 금액 +${won(i.extra)} · ${i.extraOk ? '손님 확인 완료' : '손님 확인 전'}</b>${i.extraNote ? `<span>${esc(i.extraNote)}</span>` : ''}</div>` : (i.q || {}).art && active(i) ? '<div class="xq"><b>디자인 아트 금액 문의</b><span>사진을 보고 추가 금액을 알려주세요.</span></div>' : ''}
    ${(m => m ? `<div class="amemo"><b>관리자 메모</b>${m.disc || m.paid ? `<span>${m.disc ? `할인 ${won(m.disc)}` : ''}${m.disc && m.paid ? ' · ' : ''}${m.paid ? `받은 금액 ${won(m.paid)}` : ''}</span>` : ''}${m.note ? `<span class="amemo-n">${esc(m.note)}</span>` : ''}</div>` : '')(memos.get(i.bid))}
    ${(rf => rf ? `<div class="refund"><b>${i.refundedAt ? '환불 완료' : '환불 필요 · ' + won(i.deposit)}</b><span>${esc(rf.bank)} ${esc(rf.account)} (${esc(rf.holder)})</span>${i.refundedAt ? '' : `<span class="acts"><button class="btn sm" data-copy="${esc(rf.account)}">계좌번호 복사</button><button class="btn sm main" data-refunded="${esc(i.bid)}">환불 완료</button></span>`}</div>`
      : i.status === 'cancelled' && i.by === 'admin' && i.paidAt && !i.refundedAt ? `<div class="refund"><b>환불 필요 · ${won(i.deposit)}</b><span>가게에서 취소한 예약이라 손님께 환불 계좌를 따로 받아주세요.</span><span class="acts"><button class="btn sm main" data-refunded="${esc(i.bid)}">환불 완료</button></span></div>` : '')(refunds.get(i.bid))}
    <div class="acts">${i.status === 'pending' && !isPast(i) ? `<button class="btn sm main" data-paid="${esc(i.bid)}">${i.deposit ? `입금 확인 (${won(i.deposit)})` : '예약 확정'}</button>` : ''}
    ${i.photoCount ? `<button class="btn sm" data-photos="${esc(i.bid)}">사진 ${Number(i.photoCount)}장</button>` : ''}
    ${active(i) && !isPast(i) ? `<button class="btn sm danger" data-acancel="${esc(i.bid)}">예약 취소</button>` : ''}
    ${active(i) ? `<button class="btn sm${(i.q || {}).art && i.extra == null ? ' main' : ''}" data-xset="${esc(i.bid)}">${i.extra != null ? '추가 금액 수정' : '추가 금액 알려주기'}</button>` : ''}
    <button class="btn sm" data-memo="${esc(i.bid)}">${memos.has(i.bid) ? '메모 수정' : '메모'}</button>
    <button class="btn sm" data-bl="${esc(i.phoneKey)}" data-blname="${esc(i.name)}">${isBl ? '블랙리스트 해제' : '블랙리스트'}</button></div></div>`;
}
const grouped = list => { let last = '', h = ''; for (const i of list) { if (i.date !== last) { h += `<p class="day">${i.date === tKey ? '오늘 · ' : ''}${fmtD(i.date)}</p>`; last = i.date; } h += admCard(i); } return h; };

function admTools() {
  const t = $('admTools');
  if (admTab === 'cal') t.innerHTML = `<div class="cal-h"><button id="admPrev" aria-label="이전 달">‹</button><strong id="admCalT"></strong><button id="admNext" aria-label="다음 달">›</button></div>`;
  else if (admTab === 'all') t.innerHTML = `<input class="t" id="admQ" placeholder="이름이나 전화번호로 찾기" value="${esc(admQ)}" aria-label="예약 검색">
    <div class="adm-tabs sm" id="admF">${[['all', '전체'], ['pending', '입금 대기'], ['booked', '예약 확정'], ['cancelled', '취소'], ['past', '지난 예약']].map(([k, v]) => `<button data-af="${k}" aria-pressed="${admF === k}">${v}</button>`).join('')}</div>`;
  else if (admTab === 'bl') t.innerHTML = `<details class="bl-add"><summary>번호로 직접 추가</summary>
    <label class="f" for="blPh">전화번호</label><input class="t" id="blPh" inputmode="tel" placeholder="010-0000-0000">
    <label class="f" for="blNm">이름 (선택)</label><input class="t" id="blNm" maxlength="20">
    <label class="f" for="blWhy">사유 (선택)</label><input class="t" id="blWhy" maxlength="100" placeholder="예: 연락 없이 노쇼">
    <button class="btn main" id="blAdd" style="margin-top:12px;width:100%">블랙리스트에 추가</button></details>`;
  else if (admTab === 'ask') t.innerHTML = `<div class="notify-row" style="margin:0 0 12px"><span>새 예약·문의가 오면 알림 받기</span><button class="btn sm" data-notify="1">알림 켜기</button></div>`;
  else if (admTab === 'off') t.innerHTML = `<div class="off-wd"><h3>요일로 한 번에</h3>
    <div class="adm-tabs sm" id="offWd">${[...WD].map((w, i) => `<button data-wd="${i}" aria-pressed="${offWd.has(i)}">${w}</button>`).join('')}</div>
    <div class="inl"><select class="t" id="offMon" aria-label="기간"><option value="1">앞으로 1개월</option><option value="3" selected>앞으로 3개월</option><option value="6">앞으로 6개월</option><option value="12">앞으로 1년</option></select><button class="btn main" id="offWdAdd">휴무로 지정</button></div></div>
    <h3 class="off-h">달력에서 골라서</h3><p class="muted" style="margin:0 0 8px">날짜를 여러 개 고른 뒤 아래 버튼을 눌러요.</p>
    <div class="cal-h"><button id="admPrev" aria-label="이전 달">‹</button><strong id="admCalT"></strong><button id="admNext" aria-label="다음 달">›</button></div>`;
  else t.innerHTML = '';
}

function admCal() {
  const { y, m } = admView; const first = new Date(y, m, 1); const n = new Date(y, m + 1, 0).getDate();
  $('admCalT').textContent = `${y}년 ${m + 1}월`;
  const act = all.filter(active);
  let h = '<div class="acal">' + [...WD].map(w => `<span class="wd">${w}</span>`).join('') + '<span></span>'.repeat(first.getDay());
  for (let d = 1; d <= n; d++) {
    const k = kd(new Date(y, m, d)); const c = act.filter(i => i.date === k); const pend = c.some(i => i.status === 'pending');
    h += `<button data-aday="${k}" aria-pressed="${admDay === k}" class="${k === tKey ? 'today' : ''}${closed.has(k) ? ' off' : ''}"><span>${d}</span>${c.length ? `<i class="${pend ? 'p' : ''}">${c.length}</i>` : closed.has(k) ? '<i class="o">휴무</i>' : ''}</button>`;
  }
  h += '</div><p class="legend"><span><i class="dot"></i>예약 확정</span><span><i class="dot p"></i>입금 대기 있음</span></p>';
  // 하루 시간표
  const day = act.filter(i => i.date === admDay).sort(byTime);
  const cover = new Map(); for (const i of day) for (const x of (i.slots || [i.slot])) cover.set(x, i);
  h += `<h3 class="tl-h">${fmtD(admDay)}${closed.has(admDay) ? ' · 휴무' : ''} <span>예약 ${day.length}건</span></h3><div class="tl">`;
  for (const t of TIMES) {
    const i = cover.get(slotId(admDay, t));
    if (!i) h += `<div class="tl-r"><span class="tl-t">${t}</span><span class="tl-e">비어 있음</span></div>`;
    else if (i.time === t) h += `<div class="tl-r"><span class="tl-t">${t}</span><button class="tl-b ${i.status}" data-open="${esc(i.bid)}"><b>${esc(i.name)}</b> · ${esc(svcList(i) || '제거')}<small>약 ${durTxt(mm(i))} · ${i.status === 'pending' ? '입금 대기' : '예약 확정'}</small></button></div>`;
    else h += `<div class="tl-r"><span class="tl-t">${t}</span><span class="tl-c">↳ ${esc(i.name)}님 시술 이어짐</span></div>`;
  }
  h += '</div>' + (day.length ? `<div id="admDayCards">${day.map(i => admCard(i)).join('')}</div>` : '');
  return h;
}

const admQCard = q => `<div class="qa"><div class="bk-h"><strong>${esc(q.name)} <span class="chip">${q.pub ? '공개' : '비공개'}</span></strong><span class="chip ${q.status === 'open' ? 'wait' : 'ok'}">${q.status === 'open' ? '답변 대기' : '답변 완료'}</span></div>
      <p class="muted">${(c => /^[\d-]+$/.test(c) ? `<a class="tel" href="tel:${esc(c.replace(/\D/g, ''))}">${esc(c)}</a>` : esc(c))(q.contact || inqCt.get(q.qid) || '연락처 안 남김')}${q.bid ? (b => b ? ` · 예약: ${fmtD(b.date)} ${esc(b.time)} ${esc(b.name)}님` : ' · 예약 관련')(all.find(x => x.bid === q.bid)) : ''} · ${new Date(q.at).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</p>
      <p class="q">${esc(q.text)}</p>
      <textarea data-rep="${esc(q.qid)}" maxlength="1000" placeholder="답변을 적어주세요">${esc(q.reply || '')}</textarea>
      <div class="acts"><button class="btn sm main" data-reply="${esc(q.qid)}">${q.reply ? '답변 수정' : '답변 보내기'}</button><button class="btn sm" data-qpub="${esc(q.qid)}">${q.pub ? '비공개로 바꾸기' : '공개로 바꾸기'}</button><button class="btn sm danger" data-qdel="${esc(q.qid)}">삭제</button></div></div>`;
// 다시 그릴 때 쓰던 답변이 지워지지 않게
function keepTyping(box, fn) {
  const typed = {}; let foc = null;
  for (const t of box.querySelectorAll('textarea[data-rep]')) { typed[t.dataset.rep] = t.value; if (t === document.activeElement) foc = t.dataset.rep; }
  fn();
  for (const t of box.querySelectorAll('textarea[data-rep]')) if (t.dataset.rep in typed) { t.value = typed[t.dataset.rep]; if (foc === t.dataset.rep) t.focus(); }
}
function drawAskAdm() {
  const box = $('askAdm'); box.hidden = !admin; if (!admin) { box.innerHTML = ''; return; }
  const l = [...inq].sort((a, b) => (b.status === 'open') - (a.status === 'open') || (b.at || 0) - (a.at || 0));
  keepTyping(box, () => { box.innerHTML = `<h3>문의 답변 <small>관리자만 보여요 · 답변 대기 ${inq.filter(q => q.status === 'open').length}건</small></h3>` + (l.length ? l.map(admQCard).join('') : '<p class="empty">아직 들어온 문의가 없어요.</p>'); });
}
async function qAct(b) {
  const d = b.dataset;
  if (d.qpub) { const q = inq.find(x => x.qid === d.qpub); await updateDoc(doc(db, 'inquiries', q.qid), { pub: !q.pub }); }
  else if (d.reply) { const ta = b.closest('.qa').querySelector('textarea[data-rep]'); const v = ta.value.trim(); if (!v) { ta.focus(); return true; } b.disabled = true; await updateDoc(doc(db, 'inquiries', d.reply), { reply: v, replyAt: Date.now(), status: 'answered' }); }
  else if (d.qdel) { const id = d.qdel; dlg('문의를 삭제할까요?', '<p>삭제하면 되돌릴 수 없어요.</p>', [{ t: '그만두기' }, { t: '삭제하기', cls: 'main', fn: () => Promise.all([deleteDoc(doc(db, 'inquiries', id)), deleteDoc(doc(db, 'inqContact', id)).catch(() => { })]).catch(() => oops()) }]); }
  else return false;
  return true;
}
$('askAdm').addEventListener('click', async e => { const b = e.target.closest('button'); if (!b) return; try { await qAct(b); } catch { oops('답변을 저장하지 못했어요. 관리자로 로그인했는지 확인해 주세요.'); } });

function drawAdmin() {
  drawAskAdm();
  if (!admin) return;
  const up = all.filter(i => active(i) && !isPast(i)).sort(byTime);
  const wk = new Date(today); wk.setDate(wk.getDate() + 7); const wkK = kd(wk);
  const pend = up.filter(i => i.status === 'pending').length, qOpen = inq.filter(q => q.status === 'open').length;
  $('stat').innerHTML = `<div><b>${up.filter(i => i.date === tKey).length}</b>오늘</div><div><b>${up.filter(i => i.date <= wkK).length}</b>7일 안</div><div class="${pend ? 'hot' : ''}"><b>${pend}</b>입금 대기</div>${refunds.size ? `<div class="hot"><b>${refunds.size}</b>환불 대기</div>` : ''}<div class="${qOpen ? 'hot' : ''}"><b>${qOpen}</b>문의 대기</div>`;
  $('admBadge').hidden = !(pend || qOpen);
  for (const b of $('admTabs').querySelectorAll('[data-at]')) b.setAttribute('aria-pressed', b.dataset.at === admTab);
  if (admLast !== admTab) { admTools(); admLast = admTab; }
  const L = $('admList');
  if (admTab === 'cal') L.innerHTML = admCal();
  else if (admTab === 'up') L.innerHTML = up.length ? (pend ? `<p class="hint">입금 대기 ${pend}건이 있어요. 입금을 확인하면 <b>입금 확인</b>을 눌러주세요.</p>` : '') + grouped(up) : '<p class="empty">다가오는 예약이 없어요.</p>';
  else if (admTab === 'all') {
    const q = admQ.trim(), qd = q.replace(/\D/g, '');
    const l = all.filter(i => (!q || (i.name || '').includes(q) || (qd && (i.phoneKey || '').includes(qd)))
      && (admF === 'all' || (admF === 'past' ? isPast(i) && i.status !== 'cancelled' : admF === 'cancelled' ? i.status === 'cancelled' : i.status === admF && !isPast(i))))
      .sort((a, b) => byTime(b, a));
    for (const b of $('admTools').querySelectorAll('[data-af]')) b.setAttribute('aria-pressed', b.dataset.af === admF);
    const ms = l.map(i => memos.get(i.bid)).filter(Boolean), sumD = ms.reduce((a, m) => a + (m.disc || 0), 0), sumP = ms.reduce((a, m) => a + (m.paid || 0), 0);
    L.innerHTML = `<p class="muted">${l.length}건${q && (sumD || sumP) ? ` · 받은 금액 합계 <b style="color:var(--ink)">${won(sumP)}</b>${sumD ? ` · 할인 합계 ${won(sumD)}` : ''}` : ''}</p>` + (l.length ? grouped(l) : '<p class="empty">조건에 맞는 예약이 없어요.</p>');
  }
  else if (admTab === 'bl') {
    const rows = [...bl].sort((a, b) => (b[1].at || 0) - (a[1].at || 0)).map(([k, v]) => {
      const h = all.filter(i => i.phoneKey === k), c = h.filter(i => i.status === 'cancelled').length;
      return `<div class="bk"><div class="bk-h"><strong>${esc(v.name || '이름 없음')}</strong><span class="muted">${v.at ? new Date(v.at).toLocaleDateString('ko-KR') + ' 등록' : ''}</span></div>
        <p><a class="tel" href="tel:${esc(k)}">${esc(fmtPh(k))}</a></p>${v.why ? `<p class="memo">${esc(v.why)}</p>` : ''}
        <p class="muted">예약 ${h.length}회 · 취소 ${c}회</p>
        <div class="acts">${h.length ? `<button class="btn sm" data-blhist="${esc(k)}">예약 기록 보기</button>` : ''}<button class="btn sm" data-bl="${esc(k)}">해제</button></div></div>`;
    });
    L.innerHTML = `<p class="muted">${bl.size}명 · 블랙리스트 번호로는 새 예약이 저장되지 않아요.</p>` + (rows.join('') || '<p class="empty">등록된 번호가 없어요. 예약 카드의 <b>블랙리스트</b> 버튼이나 위의 직접 추가로 등록할 수 있어요.</p>');
  }
  else if (admTab === 'ask') {
    const l = [...inq].sort((a, b) => (a.status === 'open') - (b.status === 'open') || 0).sort((a, b) => (b.status === 'open') - (a.status === 'open') || (b.at || 0) - (a.at || 0));
    syncNotifyBtns();
    keepTyping(L, () => { L.innerHTML = `<p class="muted">답변 대기 ${inq.filter(q => q.status === 'open').length}건 · 전체 ${inq.length}건</p>` + (l.length ? l.map(admQCard).join('') : '<p class="empty">아직 들어온 문의가 없어요.</p>'); });
  }
  else {
    const { y, m } = admView; const first = new Date(y, m, 1); const n = new Date(y, m + 1, 0).getDate();
    $('admCalT').textContent = `${y}년 ${m + 1}월`;
    for (const b of $('admTools').querySelectorAll('[data-wd]')) b.setAttribute('aria-pressed', offWd.has(+b.dataset.wd));
    const act = all.filter(active);
    let h = '<div class="acal">' + [...WD].map(w => `<span class="wd">${w}</span>`).join('') + '<span></span>'.repeat(first.getDay());
    for (let d = 1; d <= n; d++) {
      const k = kd(new Date(y, m, d)); const past = k <= tKey; const c = act.filter(i => i.date === k).length;
      h += `<button data-osel="${k}" aria-pressed="${offSel.has(k)}" ${past ? 'disabled' : ''} class="${closed.has(k) ? 'off' : ''}"><span>${d}</span>${closed.has(k) ? '<i class="o">휴무</i>' : c ? `<i>${c}</i>` : ''}</button>`;
    }
    const sel = [...offSel].sort(), addN = sel.filter(k => !closed.has(k)).length, delN = sel.filter(k => closed.has(k)).length;
    h += `</div><div class="off-acts"><button class="btn main" id="offSelAdd" ${addN ? '' : 'disabled'}>휴무로 지정${addN ? ` (${addN}일)` : ''}</button><button class="btn" id="offSelDel" ${delN ? '' : 'disabled'}>휴무 해제${delN ? ` (${delN}일)` : ''}</button>${sel.length ? '<button class="lnk" id="offSelClear">선택 비우기</button>' : ''}</div>`;
    const list = [...closed].filter(k => k > tKey).sort();
    h += `<h3 class="off-h">지정된 휴무일 <span class="muted">${list.length}일</span></h3>` + (list.length ? `<div class="off-list">${list.map(k => `<span>${fmtD(k)}<button data-off="${k}" aria-label="${fmtD(k)} 휴무 해제">✕</button></span>`).join('')}</div>` : '<p class="empty">지정한 휴무일이 없어요.</p>');
    h += '<p class="muted">휴무일엔 예약이 막혀요. 이미 잡힌 예약은 따로 확인해 주세요.</p>';
    L.innerHTML = h;
  }
}
$('admTabs').onclick = e => { const b = e.target.closest('[data-at]'); if (b) { admTab = b.dataset.at; drawAdmin(); } };
$('admBody').addEventListener('input', e => { if (e.target.id === 'admQ') { admQ = e.target.value; drawAdmin(); } });
$('admBody').addEventListener('click', async e => {
  const b = e.target.closest('button'); if (!b) return;
  try {
    if (b.id === 'admPrev' || b.id === 'admNext') { admView.m += b.id === 'admPrev' ? -1 : 1; if (admView.m < 0) { admView.m = 11; admView.y--; } if (admView.m > 11) { admView.m = 0; admView.y++; } drawAdmin(); }
    else if (b.dataset.aday) { admDay = b.dataset.aday; drawAdmin(); }
    else if (b.dataset.open) { $('bk-' + b.dataset.open)?.scrollIntoView({ block: 'center' }); }
    else if (b.dataset.af) { admF = b.dataset.af; drawAdmin(); }
    else if (b.dataset.blhist) { admTab = 'all'; admQ = b.dataset.blhist; admF = 'all'; drawAdmin(); }
    else if (b.dataset.refunded) dlg('환불을 보냈나요?', '<p>환불 완료로 표시하고, 보관하던 계좌 정보는 지워요.</p>', [{ t: '아직이요' }, { t: '보냈어요', cls: 'main', fn: async () => { try { await updateDoc(doc(db, 'bookings', b.dataset.refunded), { refundedAt: Date.now() }); await deleteDoc(doc(db, 'refund', b.dataset.refunded)).catch(() => { }); } catch { oops(); } } }]);
    else if (b.dataset.xset) {
      const id = b.dataset.xset, it = all.find(x => x.bid === id) || {};
      dlg(`${it.name || ''}님 추가 금액`, `<p class="muted">예상 금액 ${won(it.total)} · 손님 내 예약에 바로 보여요.</p>
        <label class="f" for="xAmt">추가 금액</label><input class="t" id="xAmt" inputmode="numeric" placeholder="예: 5000" value="${it.extra ?? ''}">
        <label class="f" for="xNote">한마디 (선택)</label><input class="t" id="xNote" maxlength="100" placeholder="예: 꽃 아트 2개 기준이에요" value="${esc(it.extraNote || '')}">`,
        [{ t: '닫기' }, { t: '보내기', cls: 'main', fn: async () => {
          const amt = toNum($('xAmt').value), note = $('xNote').value.trim().slice(0, 100);
          try { await updateDoc(doc(db, 'bookings', id), { extra: amt, extraNote: note, extraAt: Date.now(), extraOk: false }); } catch { oops(); }
        } }]);
    }
    else if (b.dataset.memo) {
      const id = b.dataset.memo, it = all.find(x => x.bid === id) || {}, m = memos.get(id) || {};
      dlg(`${it.name || ''}님 메모`, `<p class="muted">${it.date ? fmtD(it.date) + ' ' + esc(it.time) + ' · ' : ''}예상 금액 ${won((it.total || 0) + (it.extra || 0))}${it.deposit && it.paidAt ? ` (예약금 ${won(it.deposit)} 받음)` : ''}</p>
        <p class="muted">손님에게는 보이지 않아요.</p>
        <label class="f" for="mDisc">할인 금액</label><input class="t" id="mDisc" inputmode="numeric" placeholder="예: 3000" value="${m.disc || ''}">
        <label class="f" for="mPaid">실제로 받은 금액 (예약금 포함)</label><input class="t" id="mPaid" inputmode="numeric" placeholder="예: ${num(Math.max(0, (it.total || 0) + (it.extra || 0) - (m.disc || 0)))}" value="${m.paid || ''}">
        <label class="f" for="mNote">메모</label><textarea id="mNote" maxlength="500" placeholder="예: 생일이라 3천원 할인, 현금으로 받음">${esc(m.note || '')}</textarea>`,
        [{ t: '닫기' }, { t: '저장', cls: 'main', fn: async () => {
          const disc = toNum($('mDisc').value), paid = toNum($('mPaid').value), note = $('mNote').value.trim().slice(0, 500);
          try {
            if (!disc && !paid && !note) await deleteDoc(doc(db, 'memo', id));
            else await setDoc(doc(db, 'memo', id), { disc, paid, note, at: Date.now() });
          } catch { oops('메모를 저장하지 못했어요. firestore.rules에 memo 규칙이 있는지 확인해 주세요.'); }
        } }]);
    }
    else if (b.dataset.paid) await updateDoc(doc(db, 'bookings', b.dataset.paid), { status: 'booked', paidAt: Date.now() });
    else if (b.dataset.acancel) { const it = all.find(x => x.bid === b.dataset.acancel); cancel(it.bid, it, true); }
    else if (b.dataset.photos) {
      const s = await getDocs(query(collection(db, 'photos'), where('bid', '==', b.dataset.photos)));
      const imgs = s.docs.map(d => d.data().data).filter(u => /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(u));
      dlg('참고 사진', imgs.length ? imgs.map(u => `<img src="${u}" alt="참고 사진" style="width:100%;border-radius:10px;margin-bottom:8px">`).join('') : '<p class="empty">사진이 없어요.</p>', [{ t: '닫기', cls: 'main' }]);
    }
    else if (b.dataset.bl) {
      const k = b.dataset.bl;
      if (bl.has(k)) dlg('블랙리스트에서 뺄까요?', `<p>${esc(fmtPh(k))} 번호로 다시 예약할 수 있게 돼요.</p>`, [{ t: '그만두기' }, { t: '해제하기', cls: 'main', fn: () => deleteDoc(doc(db, 'bl', k)).catch(() => oops()) }]);
      else dlg('블랙리스트에 추가할까요?', `<p>${esc(b.dataset.blname)}님(${esc(fmtPh(k))})은 앞으로 이 번호로 새 예약을 할 수 없어요. 이미 잡힌 예약은 따로 취소해 주세요.</p><label class="f" for="blWhyD">사유 (선택)</label><input class="t" id="blWhyD" maxlength="100" placeholder="예: 연락 없이 노쇼">`,
        [{ t: '그만두기' }, { t: '추가하기', cls: 'main', fn: () => setDoc(doc(db, 'bl', k), { name: b.dataset.blname || '', why: $('blWhyD').value.trim(), at: Date.now() }).catch(() => oops()) }]);
    }
    else if (b.id === 'blAdd') {
      const k = $('blPh').value.replace(/\D/g, '');
      if (!/^01\d{8,9}$/.test(k)) return dlg('번호를 확인해 주세요', '<p>010-0000-0000 형식으로 적어주세요.</p>', [{ t: '확인', cls: 'main' }]);
      await setDoc(doc(db, 'bl', k), { name: $('blNm').value.trim(), why: $('blWhy').value.trim(), at: Date.now() });
      $('blPh').value = $('blNm').value = $('blWhy').value = '';
    }
    else if (b.dataset.notify) { await askNotify(); }
    else if (await qAct(b)) { }
    else if (b.dataset.wd) { const w = +b.dataset.wd; offWd.has(w) ? offWd.delete(w) : offWd.add(w); drawAdmin(); }
    else if (b.dataset.osel) { const k = b.dataset.osel; offSel.has(k) ? offSel.delete(k) : offSel.add(k); drawAdmin(); }
    else if (b.id === 'offSelClear') { offSel.clear(); drawAdmin(); }
    else if (b.id === 'offSelAdd' || b.id === 'offSelDel') {
      const add = b.id === 'offSelAdd'; const ks = [...offSel].filter(k => add ? !closed.has(k) : closed.has(k));
      const bt = writeBatch(db); for (const k of ks) add ? bt.set(doc(db, 'closed', k), { date: k }) : bt.delete(doc(db, 'closed', k));
      await bt.commit(); offSel.clear(); drawAdmin();
    }
    else if (b.id === 'offWdAdd') {
      if (!offWd.size) return dlg('요일을 골라주세요', '<p>휴무로 지정할 요일을 먼저 눌러주세요.</p>', [{ t: '확인', cls: 'main' }]);
      const end = new Date(today); end.setMonth(end.getMonth() + Number($('offMon').value)); if (end > maxD) end.setTime(maxD.getTime());
      const ks = []; for (const d = new Date(today); d <= end; d.setDate(d.getDate() + 1)) { const k = kd(d); if (k > tKey && offWd.has(d.getDay()) && !closed.has(k)) ks.push(k); }
      const booked = ks.filter(k => all.some(i => active(i) && i.date === k)).length;
      dlg(`휴무일 ${ks.length}일을 지정할까요?`, `<p>${[...offWd].sort().map(i => WD[i] + '요일').join(', ')} · ${$('offMon').selectedOptions[0].text}</p>${booked ? `<p class="err">이 중 ${booked}일에는 이미 예약이 있어요. 예약은 그대로 남아요.</p>` : ''}`,
        [{ t: '그만두기' }, { t: '지정하기', cls: 'main', fn: async () => { try { const bt = writeBatch(db); for (const k of ks) bt.set(doc(db, 'closed', k), { date: k }); await bt.commit(); offWd.clear(); drawAdmin(); } catch { oops(); } } }]);
    }
    else if (b.dataset.off) await deleteDoc(doc(db, 'closed', b.dataset.off));
  } catch { oops(); }
});

function startAdmin() {
  admin = true; $('adminTab').hidden = false;
  admSubs.push(onSnapshot(collection(db, 'bookings'), s => { all = s.docs.map(d => ({ bid: d.id, ...d.data() })); drawAdmin(); }, () => oops('예약 목록을 불러오지 못했어요. firestore.rules 의 관리자 이메일을 확인해 주세요.')));
  admSubs.push(onSnapshot(collection(db, 'bl'), s => { bl = new Map(s.docs.map(d => [d.id, d.data()])); drawAdmin(); }, () => { }));
  let firstQ = true, firstB = true;
  admSubs.push(onSnapshot(collection(db, 'memo'), s => { memos = new Map(s.docs.map(d => [d.id, d.data()])); drawAdmin(); }, () => { }));
  admSubs.push(onSnapshot(collection(db, 'refund'), s => { refunds = new Map(s.docs.map(d => [d.id, d.data()])); drawAdmin(); }, () => { }));
  admSubs.push(onSnapshot(collection(db, 'inqContact'), s => { inqCt = new Map(s.docs.map(d => [d.id, d.data().contact])); drawAdmin(); }, () => { }));
  admSubs.push(onSnapshot(collection(db, 'inquiries'), s => {
    inq = s.docs.map(d => ({ qid: d.id, ...d.data() }));
    if (!firstQ) for (const c of s.docChanges()) if (c.type === 'added' && !c.doc.metadata.hasPendingWrites) notify('새 문의가 왔어요', `${c.doc.data().name}님: ${String(c.doc.data().text).slice(0, 60)}`, 'admin');
    firstQ = false; drawAdmin();
  }, () => { }));
  admSubs.push(onSnapshot(collection(db, 'bookings'), s => {
    if (!firstB) for (const c of s.docChanges()) if (c.type === 'added' && !c.doc.metadata.hasPendingWrites) { const b = c.doc.data(); notify('새 예약이 들어왔어요', `${b.name}님 · ${fmtD(b.date)} ${b.time}`, 'admin'); }
    firstB = false;
  }, () => { }));
  drawAdmin(); onScroll();
}
function stopAdmin() {
  admin = false; admSubs.forEach(f => f()); admSubs = []; all = []; bl = new Map();
  drawAskAdm(); $('adminTab').hidden = true; $('admTools').innerHTML = $('admList').innerHTML = ''; admLast = ''; inq = []; $('admBadge').hidden = true; if (authReady && location.hash === '#admin') location.hash = 'menu'; onScroll();
}
function login(err = '') {
  dlg('예약 관리', `<label class="f" for="pwIn">관리 비밀번호</label><input class="t" type="password" id="pwIn" autocomplete="current-password">${err ? `<p class="err">${err}</p>` : ''}<p><button class="adm-link" id="pwReset" style="padding:8px 0">비밀번호를 잊었어요</button></p>`,
    [{ t: '닫기' }, {
      t: '들어가기', cls: 'main', fn: async () => {
        const v = $('pwIn').value; if (!v) return login('비밀번호를 입력해 주세요.');
        try { await signInWithEmailAndPassword(auth, ADMIN_EMAIL, v); openAdmin(); }
        catch (e) {
          const c = e?.code || '';
          login(c === 'auth/too-many-requests' ? '여러 번 틀려서 잠시 막혔어요. 조금 뒤 다시 해주세요.'
            : c === 'auth/operation-not-allowed' ? 'Firebase에서 이메일/비밀번호 로그인이 꺼져 있어요. (오류: ' + c + ')'
            : c === 'auth/user-not-found' || c === 'auth/invalid-credential' || c === 'auth/wrong-password' || c === 'auth/invalid-login-credentials' ? '비밀번호가 맞지 않거나, 관리자 계정이 아직 만들어지지 않았어요.'
            : c === 'auth/network-request-failed' ? '인터넷 연결을 확인해 주세요.'
            : '로그인하지 못했어요. (오류: ' + esc(c || '알 수 없음') + ')');
        }
      }
    }]);
  $('pwIn').focus();
  $('pwIn').onkeydown = e => { if (e.key === 'Enter') $('dlgActs').querySelectorAll('button')[1].click(); };
  $('pwReset').onclick = async () => { try { await sendPasswordResetEmail(auth, ADMIN_EMAIL); login('관리자 이메일로 비밀번호 재설정 메일을 보냈어요.'); } catch { login('메일을 보내지 못했어요.'); } };
}
let authReady = false, admOpen = false;
const openAdmin = () => { admOpen = true; if (location.hash === '#admin') onScroll(); else location.hash = 'admin'; };
$('admLink').onclick = () => { if (admin) openAdmin(); else if (auth) login(); };
$('adminTab').querySelector('a').onclick = e => { e.preventDefault(); openAdmin(); };
// 처음 열 때 주소에 #admin이 남아 있으면 지워서 일반 화면으로 시작해요
if (location.hash === '#admin') history.replaceState(null, '', location.pathname + location.search);
$('lock').onclick = () => signOut(auth);

/* ---------- clicks ---------- */
document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b || b.closest('#admin') || b.closest('#dlg')) return; const d = b.dataset;
  if (d.svc) { const s = SVC.find(x => x[0] === d.svc); S.sv[s[1]] = S.sv[s[1]] === d.svc ? null : d.svc; }
  else if (d.loc) { S.loc = d.loc; $('locEtcWrap').hidden = S.loc !== 'etc'; if (S.loc === 'etc') $('locEtc').focus(); }
  else if (d.tog) { S.q[d.tog] = S.q[d.tog] ? 0 : 1; if (S.q[d.tog]) { if (d.tog === 'self') S.q.selfg = 0; if (d.tog === 'selfg') S.q.self = 0; } }
  else if (d.inc) S.q[d.inc] = Math.min(d.inc === 'cubic' ? 99 : 10, (S.q[d.inc] || 0) + 1);
  else if (d.dec) S.q[d.dec] = Math.max(0, (S.q[d.dec] || 0) - 1);
  else if (d.date) { S.date = d.date; S.time = null; dateEdit = timeEdit = false; drawCal(); drawTimes(); }
  else if (d.edit) { if (d.edit === 'date') dateEdit = true; else timeEdit = true; drawCal(); drawTimes(); return; }
  else if (d.time) { S.time = d.time; timeReset = false; timeEdit = false; drawTimes(); }
  else if (d.rmph) { S.photos.splice(+d.rmph, 1); drawPhotos(); }
  else if (d.cancel) { cancel(d.cancel, mine.get(d.cancel), false); return; }
  else if (d.xok) { updateDoc(doc(db, 'bookings', d.xok), { extraOk: true }).catch(() => oops()); return; }
  else if (d.xask) { location.hash = 'ask'; setTimeout(() => { $('qBid').value = d.xask; $('qTx').focus(); }, 50); return; }
  else return;
  sync();
});

$('locEtc').addEventListener('input', () => { S.locEtc = $('locEtc').value.trim(); sync(); });

/* ---------- 손님 계정 연결 (구글) ---------- */
let me = null, accSubs = [];
function drawAccount() {
  const html = me && !admin
    ? `<div class="acc on"><span><b>${esc(me.email || me.displayName || '연결된 계정')}</b>으로 연결됨<small>다른 기기에서도 같은 계정으로 보면 돼요.</small></span><button class="lnk" data-acc="out">연결 해제</button></div>`
    : `<div class="acc"><span><b>계정 연결</b><small>폰을 바꿔도 예약이 남아요.</small></span><span class="acc-b"><button class="btn sm" data-acc="google">구글로 연결</button><button class="btn sm" data-acc="email">이메일로 연결</button></span></div>`;
  for (const id of ['accMine', 'accAsk']) if ($(id)) $(id).innerHTML = admin ? '' : html;
}
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-acc]'); if (!b || !auth) return;
  if (b.dataset.acc === 'out') return dlg('계정 연결을 해제할까요?', '<p>이 기기에서만 풀려요. 다시 연결하면 그대로 보여요.</p>', [{ t: '그만두기' }, { t: '해제하기', cls: 'main', fn: () => signOut(auth) }]);
  if (b.dataset.acc === 'email') return emailAcc();
  const pv = new GoogleAuthProvider(); pv.setCustomParameters({ prompt: 'select_account' });
  try { await signInWithPopup(auth, pv); }
  catch (x) {
    const c = x?.code || '';
    if (c === 'auth/popup-blocked' || c === 'auth/operation-not-supported-in-this-environment') return signInWithRedirect(auth, pv);
    if (c === 'auth/popup-closed-by-user' || c === 'auth/cancelled-popup-request') return;
    dlg('계정을 연결하지 못했어요', `<p>${c === 'auth/unauthorized-domain' ? '가게 설정이 아직 끝나지 않았어요. 가게에 알려주세요.' : c === 'auth/operation-not-allowed' ? '구글 연결이 아직 켜져 있지 않아요. 가게에 알려주세요.' : '잠시 뒤 다시 시도해 주세요.'} <span class="muted">(${esc(c || '알 수 없음')})</span></p><p class="muted">카카오톡 안에서 열었다면 오른쪽 위 메뉴에서 <b>다른 브라우저로 열기</b>를 한 뒤 연결해 주세요.</p>`, [{ t: '확인', cls: 'main' }]);
  }
});
function emailAcc(err = '', em = '') {
  dlg('이메일로 연결', `<p class="muted" style="margin-top:0">네이버 메일도 돼요. 처음이면 <b>새로 만들기</b>를 눌러주세요.</p>
    <label class="f" for="accEm">이메일</label><input class="t" id="accEm" type="email" autocomplete="email" value="${esc(em)}" placeholder="예: name@naver.com">
    <label class="f" for="accPw">비밀번호 <span>(6자 이상)</span></label><input class="t" id="accPw" type="password" autocomplete="current-password">
    ${err ? `<p class="err">${err}</p>` : ''}<p><button class="lnk" id="accReset" style="padding:8px 0">비밀번호를 잊었어요</button></p>`,
    [{ t: '새로 만들기', fn: () => accDo(true) }, { t: '로그인', cls: 'main', fn: () => accDo(false) }]);
  $('accEm').focus();
  $('accReset').onclick = async () => { const v = $('accEm').value.trim(); if (!v) return emailAcc('이메일을 먼저 적어주세요.'); try { await sendPasswordResetEmail(auth, v); emailAcc('비밀번호 재설정 메일을 보냈어요. 메일함을 확인해 주세요.', v); } catch { emailAcc('메일을 보내지 못했어요. 이메일을 확인해 주세요.', v); } };
}
async function accDo(create) {
  const em = $('accEm').value.trim(), pw = $('accPw').value;
  if (!em || pw.length < 6) return emailAcc(!em ? '이메일을 적어주세요.' : '비밀번호는 6자 이상이에요.', em);
  if (em.toLowerCase() === String(ADMIN_EMAIL).toLowerCase()) return emailAcc('이 이메일은 쓸 수 없어요.', '');
  try { create ? await createUserWithEmailAndPassword(auth, em, pw) : await signInWithEmailAndPassword(auth, em, pw); }
  catch (x) {
    const c = x?.code || '';
    emailAcc(c === 'auth/email-already-in-use' ? '이미 만든 계정이에요. 로그인을 눌러주세요.'
      : c === 'auth/invalid-email' ? '이메일 형식을 확인해 주세요.'
      : c === 'auth/weak-password' ? '비밀번호를 더 길게 해주세요.'
      : c === 'auth/too-many-requests' ? '여러 번 틀려서 잠시 막혔어요. 조금 뒤 다시 해주세요.'
      : c.includes('credential') || c === 'auth/wrong-password' || c === 'auth/user-not-found' ? '이메일이나 비밀번호가 맞지 않아요. 처음이면 새로 만들기를 눌러주세요.'
      : '연결하지 못했어요. (' + esc(c || '알 수 없음') + ')', em);
  }
}
async function onAccount(u) {
  accSubs.forEach(f => f()); accSubs = [];
  me = u && u.email !== ADMIN_EMAIL ? u : null;
  drawAccount();
  if (!me) return;
  // 이 기기에서 한 예약·문의를 계정에 붙이기
  for (const id of myIds()) { try { const s = await getDoc(doc(db, 'bookings', id)); if (s.exists() && !s.data().uid) await updateDoc(doc(db, 'bookings', id), { uid: me.uid }); } catch { } }
  for (const id of lsGet(MYQ, '[]')) { try { const s = await getDoc(doc(db, 'inquiries', id)); if (s.exists() && !s.data().uid) await updateDoc(doc(db, 'inquiries', id), { uid: me.uid }); } catch { } }
  // 계정에 있는 예약·문의 불러오기
  accSubs.push(onSnapshot(query(collection(db, 'bookings'), where('uid', '==', me.uid)), s => { for (const d of s.docs) { addMy(d.id); if (!mine.has(d.id)) mine.set(d.id, d.data()); watchMine(d.id); } drawMine(); }, () => { }));
  accSubs.push(onSnapshot(query(collection(db, 'inquiries'), where('uid', '==', me.uid)), s => { for (const d of s.docs) { lsSet(MYQ, [...new Set([...lsGet(MYQ, '[]'), d.id])].slice(-30)); watchQ(d.id); } }, () => { }));
}

/* ---------- tabs highlight ---------- */
const tabs = [...document.querySelectorAll('#tabs a')];
const PAGES = ['menu', 'book', 'mine', 'ask', 'admin', 'info'];
let page = '';
function onScroll() {
  let p = location.hash.slice(1);
  // 예약 관리는 맨 아래 '예약 관리'나 관리자 띠를 눌렀을 때만 열려요
  if (p === 'admin' && (!admin || !admOpen)) p = 'menu';
  if (!PAGES.includes(p)) p = 'menu';
  for (const id of PAGES) $(id).hidden = id !== p;
  tabs.forEach(a => a.classList.toggle('on', a.getAttribute('href') === '#' + p));
  $('bar').hidden = p !== 'book';
  document.body.dataset.page = p;
  document.body.classList.toggle('has-bar', p === 'book');
  if (p !== 'admin') admOpen = false;
  if (page && page !== p) $('tabs').scrollIntoView({ block: 'start' });
  if (p === 'ask') markSeen();
  drawMineBadge();
  page = p;
}
addEventListener('hashchange', onScroll);

/* ---------- gate ---------- */
function gate(m) { $('gate').hidden = !m; $('gate').innerHTML = m || ''; }

/* ---------- start ---------- */
showStep(); drawCal(); drawTimes(); drawPhotos(); drawMine(); sync(); onScroll(); drawAccount();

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
  onAuthStateChanged(auth, u => { if (u && u.email === ADMIN_EMAIL) startAdmin(); else stopAdmin(); authReady = true; onScroll(); onAccount(u); });
  loadMine(); watchPub();
  for (const id of lsGet(MYQ, '[]')) watchQ(id);
  syncNotifyBtns();
}
