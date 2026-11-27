const $ = id => document.getElementById(id);
const L = localStorage;
const K = {items:'echo_items',pin:'echo_pin',salt:'echo_salt',draft:'echo_draft',cnt:'echo_since_export',fails:'echo_fails',until:'echo_until'};
const MONTHS = ['January','February','March','April','May','June','July','August','September','October','November','December'];
const MS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];

let items = [];
try { items = JSON.parse(L.getItem(K.items)) || []; } catch (e) { items = []; }
const persist = () => L.setItem(K.items, JSON.stringify(items));

const p2 = n => String(n).padStart(2, '0');
const todayStr = () => { const d = new Date(); return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()); };
const norm = s => (s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const parts = d => { const [y, m, dd] = d.split('-').map(Number); return {y, m, d: dd}; };
const hue = y => Math.round((y * 137.508) % 360);
const col = (y, m) => `hsl(${hue(y)},80%,${Math.round(40 + (m - 1) * 35 / 11)}%)`;
const validDate = d => /^\d{4}-\d{2}-\d{2}$/.test(d || '');

const t0 = parts(todayStr());
const open = new Set([String(t0.y), t0.y + '-' + t0.m]);
const openFor = date => { const p = parts(date); open.add(String(p.y)); open.add(p.y + '-' + p.m); };

/* ---------- rendering ---------- */
function entry(i, flat) {
  const p = parts(i.date);
  const c = col(p.y, p.m);
  const day = flat ? `${MS[p.m - 1]} ${p.d}<small>${p.y}</small>` : p.d;
  return `<div class="en" data-id="${i.id}" style="--c:${c}"><div class="day">${day}</div><div class="bd">` +
    (i.title ? `<div class="et">${esc(i.title)}</div>` : '') +
    `<div class="ex">${esc(i.text)}</div></div></div>`;
}

function render() {
  const searching = $('hs').classList.contains('on');
  const q = norm($('q').value.trim());
  $('compose').style.display = searching ? 'none' : 'block';
  const sorted = [...items].sort((a, b) => b.date.localeCompare(a.date) || b.created - a.created);
  let h = '';
  if (searching) {
    const r = q ? sorted.filter(i => norm(i.title + ' ' + i.text).includes(q)) : [];
    h = r.map(i => entry(i, true)).join('');
    $('empty').textContent = q && !r.length ? 'No matches.' : '';
  } else {
    const g = new Map();
    sorted.forEach(i => {
      const {y, m} = parts(i.date);
      if (!g.has(y)) g.set(y, new Map());
      const mm = g.get(y);
      if (!mm.has(m)) mm.set(m, []);
      mm.get(m).push(i);
    });
    g.forEach((mm, y) => {
      let cnt = 0; mm.forEach(a => cnt += a.length);
      const yo = open.has(String(y));
      h += `<div><button class="hd y" data-k="${y}"><i class="dot" style="background:${col(y, 6)}"></i><b>${y}</b><span>${cnt}</span><em>${yo ? '▾' : '▸'}</em></button>`;
      if (yo) {
        mm.forEach((a, m) => {
          const k = y + '-' + m;
          const mo = open.has(k);
          h += `<button class="hd m" data-k="${k}"><i class="dot" style="background:${col(y, m)}"></i><b>${MONTHS[m - 1]}</b><span>${a.length}</span><em>${mo ? '▾' : '▸'}</em></button>`;
          if (mo) h += a.map(i => entry(i, false)).join('');
        });
      }
      h += '</div>';
    });
    $('empty').textContent = items.length ? '' : 'No entries yet. Write the first one above.';
  }
  $('list').innerHTML = h;
  updateBanner();
}

$('list').onclick = e => {
  const hd = e.target.closest('.hd');
  if (hd) {
    const k = hd.dataset.k;
    open.has(k) ? open.delete(k) : open.add(k);
    render();
    return;
  }
  const en = e.target.closest('.en');
  if (en) openEdit(en.dataset.id);
};

/* ---------- compose + draft ---------- */
function saveDraft() {
  L.setItem(K.draft, JSON.stringify({d: $('c-date').value, t: $('c-title').value, x: $('c-text').value}));
}
function loadDraft() {
  let dr = null;
  try { dr = JSON.parse(L.getItem(K.draft)); } catch (e) {}
  $('c-date').value = (dr && validDate(dr.d)) ? dr.d : todayStr();
  $('c-title').value = dr ? (dr.t || '') : '';
  $('c-text').value = dr ? (dr.x || '') : '';
}
['c-date', 'c-title', 'c-text'].forEach(id => $(id).addEventListener('input', saveDraft));

$('c-save').onclick = () => {
  const text = $('c-text').value.trim();
  if (!text) { $('c-text').focus(); return; }
  const date = validDate($('c-date').value) ? $('c-date').value : todayStr();
  items.push({id: Date.now() + '' + Math.random().toString(36).slice(2, 6), date, title: $('c-title').value.trim(), text, created: Date.now()});
  persist();
  L.setItem(K.cnt, (+L.getItem(K.cnt) || 0) + 1);
  L.removeItem(K.draft);
  openFor(date);
  loadDraft();
  render();
};

/* ---------- edit ---------- */
let editId = null;
function openEdit(id) {
  const i = items.find(x => x.id === id);
  if (!i) return;
  editId = id;
  $('e-date').value = i.date;
  $('e-title').value = i.title || '';
  $('e-text').value = i.text;
  $('ed').classList.add('on');
}
const closeEdit = () => { $('ed').classList.remove('on'); editId = null; };
$('ecancel').onclick = closeEdit;
$('ed').onclick = e => { if (e.target === $('ed')) closeEdit(); };
$('es').onclick = () => {
  const text = $('e-text').value.trim();
  if (!text) { $('e-text').focus(); return; }
  const i = items.find(x => x.id === editId);
  if (i) {
    i.date = validDate($('e-date').value) ? $('e-date').value : i.date;
    i.title = $('e-title').value.trim();
    i.text = text;
    openFor(i.date);
    persist();
  }
  closeEdit();
  render();
};
$('edel').onclick = () => {
  if (!confirm('Delete this entry?')) return;
  items = items.filter(x => x.id !== editId);
  persist();
  closeEdit();
  render();
};

/* ---------- search ---------- */
$('bs').onclick = () => {
  $('hn').classList.add('off');
  $('hs').classList.add('on');
  $('menu').classList.remove('on');
  render();
  $('q').focus();
};
function closeSearch() {
  $('q').value = '';
  $('hs').classList.remove('on');
  $('hn').classList.remove('off');
  render();
}
$('bx').onclick = closeSearch;
$('q').oninput = render;

/* ---------- menu, backup ---------- */
$('bm').onclick = e => { e.stopPropagation(); $('menu').classList.toggle('on'); };
document.addEventListener('click', e => { if (!e.target.closest('#menu')) $('menu').classList.remove('on'); });

function updateBanner() {
  const n = +L.getItem(K.cnt) || 0;
  const b = $('banner');
  if (n >= 3) { b.style.display = 'block'; b.textContent = n + ' new entries since your last backup. Time to export!'; }
  else b.style.display = 'none';
}

$('m-exp').onclick = async () => {
  $('menu').classList.remove('on');
  const name = 'echo-' + todayStr() + '.json';
  const file = new File([JSON.stringify(items, null, 2)], name, {type: 'application/json'});
  try {
    if (navigator.canShare && navigator.canShare({files: [file]})) {
      await navigator.share({files: [file], title: 'Gaben Echo backup'});
    } else {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(file);
      a.download = name;
      a.click();
    }
    L.setItem(K.cnt, 0);
    updateBanner();
  } catch (e) { /* cancelled */ }
};

$('m-imp').onclick = () => { $('menu').classList.remove('on'); $('file').click(); };
$('file').onchange = async e => {
  const f = e.target.files[0];
  if (!f) return;
  try {
    const data = JSON.parse(await f.text());
    if (!Array.isArray(data)) throw 0;
    const ids = new Set(items.map(i => i.id));
    let added = 0;
    data.forEach(i => {
      if (i && i.id && i.text && validDate(i.date) && !ids.has(i.id)) {
        items.push({id: String(i.id), date: i.date, title: i.title || '', text: String(i.text), created: +i.created || Date.now()});
        added++;
      }
    });
    persist();
    render();
    alert(added + ' entries imported.');
  } catch (err) { alert('Invalid file.'); }
  e.target.value = '';
};

/* ---------- PIN lock ---------- */
let mode = 'unlock', buf = '', first = '', changing = false, busy = false, tick = null;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const lockoutLeft = () => Math.max(0, Math.ceil((+L.getItem(K.until) - Date.now()) / 1000));

async function hashPin(pin, salt) {
  const data = new TextEncoder().encode(salt + ':' + pin);
  if (window.crypto && crypto.subtle) {
    const b = await crypto.subtle.digest('SHA-256', data);
    return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
  }
  let h = 5381;
  for (const c of salt + ':' + pin) h = ((h << 5) + h + c.charCodeAt(0)) >>> 0;
  return 'f' + h;
}
const newSalt = () => [...crypto.getRandomValues(new Uint8Array(12))].map(x => x.toString(16).padStart(2, '0')).join('');

function setMsg() {
  const w = lockoutLeft();
  if (mode === 'unlock' && w > 0) {
    $('lmsg').textContent = 'Too many attempts. Wait ' + w + 's';
    if (!tick) tick = setInterval(() => { if (lockoutLeft() <= 0) { clearInterval(tick); tick = null; } setMsg(); }, 1000);
    return;
  }
  $('lmsg').textContent = {unlock: 'Enter 4-digit PIN', setup1: 'Create a 4-digit PIN', setup2: 'Confirm your PIN'}[mode];
}
function drawDots() {
  [...$('dots').children].forEach((d, i) => d.classList.toggle('f', i < buf.length));
}
function shake() {
  $('dots').classList.add('shake');
  setTimeout(() => $('dots').classList.remove('shake'), 400);
}
function showLock(m) {
  mode = m; buf = ''; first = ''; busy = false;
  $('lock').classList.add('show');
  document.body.classList.add('locked');
  $('lcancel').style.display = changing ? 'block' : 'none';
  setMsg(); drawDots();
}
function lockNow() {
  closeEdit();
  $('menu').classList.remove('on');
  if ($('hs').classList.contains('on')) closeSearch();
  changing = false;
  showLock('unlock');
}
function unlock() {
  $('lock').classList.remove('show');
  document.body.classList.remove('locked');
  changing = false;
  buf = '';
  render();
  setTimeout(() => $('c-text').focus(), 150);
}

async function press(d) {
  if (busy) return;
  if (mode === 'unlock' && lockoutLeft() > 0) return;
  if (buf.length >= 4) return;
  buf += d;
  drawDots();
  if (buf.length < 4) return;
  busy = true;
  await sleep(150);
  const pin = buf;
  if (mode === 'unlock') {
    if (await hashPin(pin, L.getItem(K.salt)) === L.getItem(K.pin)) {
      L.setItem(K.fails, 0);
      unlock();
    } else {
      let f = (+L.getItem(K.fails) || 0) + 1;
      if (f >= 5) { L.setItem(K.until, Date.now() + 30000); f = 0; }
      L.setItem(K.fails, f);
      shake(); buf = ''; drawDots(); setMsg();
      if (lockoutLeft() <= 0) $('lmsg').textContent = 'Wrong PIN, try again';
    }
  } else if (mode === 'setup1') {
    first = pin; mode = 'setup2'; buf = ''; drawDots(); setMsg();
  } else {
    if (pin === first) {
      const salt = newSalt();
      L.setItem(K.salt, salt);
      L.setItem(K.pin, await hashPin(pin, salt));
      unlock();
    } else {
      shake(); buf = ''; first = ''; mode = 'setup1'; drawDots();
      $('lmsg').textContent = "PINs didn't match. Start again";
    }
  }
  busy = false;
}

(function buildPad() {
  const pad = $('pad');
  const mk = (txt, fn, cls) => { const b = document.createElement('button'); b.textContent = txt; if (cls) b.className = cls; b.onclick = fn; pad.appendChild(b); };
  for (let n = 1; n <= 9; n++) mk(n, () => press(String(n)));
  mk('', () => {}, 'sp');
  mk('0', () => press('0'));
  mk('⌫', () => { if (!busy) { buf = buf.slice(0, -1); drawDots(); } });
})();

$('m-pin').onclick = () => { $('menu').classList.remove('on'); changing = true; showLock('setup1'); };
$('m-lock').onclick = lockNow;
$('lcancel').onclick = () => { if (changing) unlock(); };

let hiddenAt = 0;
document.addEventListener('visibilitychange', () => {
  if (document.hidden) hiddenAt = Date.now();
  else if (L.getItem(K.pin) && !document.body.classList.contains('locked') && Date.now() - hiddenAt > 90000) lockNow();
});

/* ---------- start ---------- */
loadDraft();
if (navigator.storage && navigator.storage.persist) navigator.storage.persist();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
showLock(L.getItem(K.pin) ? 'unlock' : 'setup1');
