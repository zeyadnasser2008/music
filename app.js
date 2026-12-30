'use strict';

/* ============================================================
   تصميم Zeyadnasser — راديو ومزيكا
   ============================================================ */

const $ = (id) => document.getElementById(id);
const audio = $('audio');
const APP = 'Zeyadnasser';

/* ---------------- helpers ---------------- */
function esc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
function toast(text, ms) {
  const el = $('toast');
  el.textContent = text;
  el.classList.add('show');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => el.classList.remove('show'), ms || 3400);
}
function fmtTime(s) {
  if (!s || !isFinite(s)) return '';
  s = Math.round(s);
  const m = Math.floor(s / 60), r = s % 60;
  return m + ':' + String(r).padStart(2, '0');
}
async function jget(url, ms) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), ms || 9000);
  try {
    const res = await fetch(url, { signal: ctl.signal, headers: { Accept: 'application/json' } });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    return await res.json();
  } finally { clearTimeout(t); }
}
function setMsg(view, text) {
  const el = $(view + '-msg');
  if (!el) return;
  if (text) { el.textContent = text; el.hidden = false; } else { el.hidden = true; el.textContent = ''; }
}

/* ---------------- favorites ---------------- */
const LS_FAV = 'zn_music_favs_v1';
let favs = { radio: [], music: [] };
try {
  const raw = localStorage.getItem(LS_FAV);
  if (raw) {
    const p = JSON.parse(raw);
    if (p && Array.isArray(p.radio)) favs.radio = p.radio;
    if (p && Array.isArray(p.music)) favs.music = p.music;
  }
} catch (e) {}
function saveFavs() { try { localStorage.setItem(LS_FAV, JSON.stringify(favs)); } catch (e) {} }
function isFav(kind, id) { return favs[kind].some((x) => x.id === id); }
function toggleFav(kind, item) {
  const i = favs[kind].findIndex((x) => x.id === item.id);
  if (i >= 0) { favs[kind].splice(i, 1); toast('اتشالت من المفضلة'); }
  else {
    favs[kind].push(kind === 'radio'
      ? { id: item.id, name: item.name, url: item.url, sub: item.sub, favicon: item.favicon }
      : { id: item.id, title: item.title, artist: item.artist, art: item.art, duration: item.duration, url: item.url });
    toast('اتضافت للمفضلة ❤️');
  }
  saveFavs();
  document.querySelectorAll('.fav-btn').forEach((b) => {
    if (b.dataset.id === String(item.id) && b.dataset.kind === kind) {
      const on = isFav(kind, item.id);
      b.classList.toggle('on', on);
      b.textContent = on ? '♥' : '♡';
    }
  });
  updatePlayerFav();
  if ($('view-fav').classList.contains('is-active')) renderFavs();
}

/* ---------------- player ---------------- */
let current = null;   // { kind, item, list }
let isPlaying = false;
let pendingSub = null;

function setPlaying(v) {
  isPlaying = v;
  $('p-toggle').textContent = v ? '❚❚' : '▶';
  $('p-toggle').setAttribute('aria-label', v ? 'إيقاف مؤقت' : 'تشغيل');
  document.querySelectorAll('.card').forEach((c) => {
    const on = !!current && c.dataset.id === String(current.item.id) && v;
    c.classList.toggle('playing', on);
    const pb = c.querySelector('.play-btn');
    if (pb) pb.textContent = on ? '❚❚' : '▶';
  });
}
function updatePlayerFav() {
  const b = $('p-fav');
  if (!current) { b.classList.remove('on'); b.textContent = '♡'; return; }
  const on = isFav(current.kind, current.item.id);
  b.classList.toggle('on', on);
  b.textContent = on ? '♥' : '♡';
}
function mediaSessionFor(kind, item) {
  if (!('mediaSession' in navigator) || typeof MediaMetadata === 'undefined') return;
  try {
    const art = (kind === 'radio' ? item.favicon : item.art) || 'icon-512.png';
    navigator.mediaSession.metadata = new MediaMetadata({
      title: kind === 'radio' ? item.name : item.title,
      artist: kind === 'radio' ? (item.sub || 'راديو') : (item.artist || ''),
      album: 'تصميم Zeyadnasser',
      artwork: [{ src: art, sizes: '512x512', type: 'image/png' }]
    });
    navigator.mediaSession.setActionHandler('play', () => audio.play().catch(() => {}));
    navigator.mediaSession.setActionHandler('pause', () => audio.pause());
    navigator.mediaSession.setActionHandler('nexttrack', () => step(1));
    navigator.mediaSession.setActionHandler('previoustrack', () => step(-1));
  } catch (e) {}
}
function play(kind, item, list) {
  if (!item) return;
  current = { kind: kind, item: item, list: list || [] };
  $('p-title').textContent = kind === 'radio' ? item.name : item.title;
  const subText = kind === 'radio' ? (item.sub || 'بث مباشر') : (item.artist || '');
  $('p-sub').textContent = 'بنحمّل…';
  pendingSub = subText;
  const art = $('p-art');
  const src = kind === 'radio' ? item.favicon : item.art;
  if (src) { art.src = src; art.hidden = false; art.onerror = () => { art.hidden = true; }; }
  else { art.hidden = true; art.removeAttribute('src'); }
  $('p-progress').hidden = kind === 'radio';
  $('p-bar').style.width = '0%';
  $('player').hidden = false;
  updatePlayerFav();
  mediaSessionFor(kind, item);
  audio.src = item.url;
  audio.play().then(() => setPlaying(true)).catch(() => {
    setPlaying(false);
    toast('مش قادر يشغّل ده دلوقتي… جرّب حاجة تانية');
  });
}
function step(dir) {
  if (!current || !current.list || current.list.length < 2) return;
  const i = current.list.findIndex((x) => x.id === current.item.id);
  const n = current.list[(i + dir + current.list.length) % current.list.length];
  if (n) play(current.kind, n, current.list);
}

audio.addEventListener('playing', () => {
  if (pendingSub !== null) { $('p-sub').textContent = pendingSub; pendingSub = null; }
  setPlaying(true);
});
audio.addEventListener('pause', () => setPlaying(false));
audio.addEventListener('error', () => {
  if (!current) return;
  if (pendingSub !== null) { $('p-sub').textContent = pendingSub; pendingSub = null; }
  setPlaying(false);
  toast(current.kind === 'radio' ? 'الإذاعة دي مش شغالة دلوقتي… جرّب غيرها' : 'التراك ده مش راضي يشتغل… جرّب غيره');
});
audio.addEventListener('timeupdate', () => {
  if (!current || current.kind !== 'music') return;
  const d = audio.duration;
  if (!d || !isFinite(d)) return;
  $('p-bar').style.width = Math.min(100, (audio.currentTime / d) * 100) + '%';
});
$('p-toggle').addEventListener('click', () => {
  if (!current) return;
  if (audio.paused) audio.play().catch(() => toast('مش قادر يشغّل ده دلوقتي… جرّب حاجة تانية'));
  else audio.pause();
});
$('p-next').addEventListener('click', () => step(1));
$('p-fav').addEventListener('click', () => { if (current) toggleFav(current.kind, current.item); });
$('p-progress').addEventListener('click', (ev) => {
  if (!current || current.kind !== 'music') return;
  const d = audio.duration;
  if (!d || !isFinite(d)) return;
  const r = ev.currentTarget.getBoundingClientRect();
  const p = Math.min(1, Math.max(0, (r.right - ev.clientX) / r.width));
  audio.currentTime = p * d;
});

/* ---------------- cards ---------------- */
function cardHTML(item, i, kind, fromFav) {
  const on = isFav(kind, item.id);
  const playing = !!current && current.item.id === item.id && isPlaying;
  const img = kind === 'radio' ? item.favicon : item.art;
  const title = kind === 'radio' ? item.name : item.title;
  const sub = kind === 'radio' ? (item.sub || '') : [item.artist, fmtTime(item.duration)].filter(Boolean).join(' · ');
  const art = img
    ? '<img class="art" src="' + esc(img) + '" alt="" loading="lazy" onerror="this.remove()">'
    : '<div class="art art-ph">' + (kind === 'radio' ? '📻' : '🎵') + '</div>';
  return '<div class="card' + (playing ? ' playing' : '') + '" data-kind="' + kind + '" data-id="' + esc(item.id) + '" data-i="' + i + '"' + (fromFav ? ' data-src="fav"' : '') + '>' +
    art +
    '<div class="info"><div class="t">' + esc(title) + '</div><div class="s">' + esc(sub) + '</div></div>' +
    '<button class="fav-btn' + (on ? ' on' : '') + '" data-kind="' + kind + '" data-id="' + esc(item.id) + '" aria-label="المفضلة">' + (on ? '♥' : '♡') + '</button>' +
    '<button class="play-btn" aria-label="تشغيل">' + (playing ? '❚❚' : '▶') + '</button>' +
    '</div>';
}

document.addEventListener('click', (ev) => {
  const card = ev.target.closest('.card');
  if (!card) return;
  const kind = card.dataset.kind || 'radio';
  const fromFav = card.dataset.src === 'fav';
  const list = fromFav ? favs[kind] : (kind === 'radio' ? radioList : musicList);
  const item = list[Number(card.dataset.i)];
  if (!item) return;
  if (ev.target.closest('.fav-btn')) { toggleFav(kind, item); return; }
  play(kind, item, list);
});

/* ============================================================
   راديو — Radio Browser
   ============================================================ */
const RB_HOSTS = [
  'https://de1.api.radio-browser.info',
  'https://all.api.radio-browser.info',
  'https://nl1.api.radio-browser.info',
  'https://at1.api.radio-browser.info'
];
let rbHost = null;
async function rbGet(path, ms) {
  const order = rbHost ? [rbHost].concat(RB_HOSTS.filter((h) => h !== rbHost)) : RB_HOSTS.slice();
  let err;
  for (const h of order) {
    try { const d = await jget(h + path, ms || 9000); rbHost = h; return d; }
    catch (e) { err = e; }
  }
  throw err || new Error('radio api');
}

function cleanUrl(u) {
  if (!u) return null;
  const s = String(u).trim();
  if (!/^https:\/\//i.test(s)) return null;   // HTTP streams are blocked on an HTTPS page
  try {
    const url = new URL(s);
    const h = url.hostname.toLowerCase();
    if (/(^|\.)zeno\.fm$/.test(h) || /(^|\.)radiojar\.com$/.test(h)) url.search = ''; // expiring tokens
    return url.toString();
  } catch (e) { return null; }
}
function normStation(st) {
  const url = cleanUrl(st.url_resolved || st.url);
  if (!url) return null;
  const name = String(st.name || '').replace(/\s+/g, ' ').trim() || 'إذاعة';
  const bits = [st.countrycode || st.country || '', st.bitrate ? st.bitrate + 'k' : '', st.codec || ''];
  const favicon = st.favicon && /^https:\/\//i.test(st.favicon) ? st.favicon : '';
  return {
    id: st.stationuuid, name: name, url: url, favicon: favicon,
    sub: bits.filter(Boolean).join(' · '),
    tags: ((st.tags || '') + ' ' + name).toLowerCase()
  };
}
const RELIGIOUS = /مصطفى إسماعيل|عبدالباسط|الطبلاوي|الشعراوي|quran|qur'?an|islam|islamic|ruqya|ruqyah|sunnah|hadith|tafsir|قرآن|قران|اسلام|إسلام|دين|ديني|شيخ|مشاري|الدوسري|الحصري|المنشاوي/i;
function popOnly(s) { return !RELIGIOUS.test(s.tags); }

const SHAABI_PICKS = [
  { name: 'نجوم إف إم', url: 'https://stream-159.zeno.fm/qb1zvsykm98uv', sub: 'مصر · بوب عربي' },
  { name: 'نجوم كايرو', url: 'https://stream.zeno.fm/z803g250uchvv', sub: 'مصر · بوب عربي' },
  { name: 'راديو 9090', url: 'https://9090streaming.mobtada.com/9090FMEGYPT', sub: 'مصر · شعبي وبوب' },
  { name: 'راديو هيتس 88.2', url: 'https://radiohits882.radioca.st/;', sub: 'مصر · شعبي وبوب' },
  { name: 'ميكس إف إم 87.8', url: 'https://stream-29.zeno.fm/na3vpvn10qruv', sub: 'مصر · بوب عربي' },
  { name: 'عرب ميكس دراما', url: 'https://stream.zeno.fm/egynebf171zuv.acc', sub: 'مصر · مهرجانات وبوب' },
  { name: 'عرب ميكس 256', url: 'https://stream.zeno.fm/wvqgc9kb1d0uv', sub: 'مصر · مهرجانات وبوب' },
  { name: 'راديو عمرو دياب', url: 'https://stream-40.zeno.fm/xa4yhh4k838uv', sub: 'مصر · عمرو دياب' },
  { name: 'دياب إف إم', url: 'https://stream-34.zeno.fm/rf64mx02qa0uv', sub: 'مصر · عمرو دياب' },
  { name: 'إليسا إف إم', url: 'https://stream.zeno.fm/v7n499m8ckhvv', sub: 'مصر · بوب عربي' },
  { name: 'جوّايا راديو', url: 'https://radio.gowayaband.com/live.mp3', sub: 'مصر · موسيقى عربية' }
];
function pickStations() {
  return SHAABI_PICKS.map((p, i) => ({
    id: 'pick-' + i, name: p.name, url: p.url, favicon: '', sub: p.sub, tags: p.name.toLowerCase()
  }));
}

const GENRES = [
  { key: 'all', label: 'الكل', path: '/json/stations/search?hidebroken=true&order=clickcount&reverse=true&limit=200&countrycode=EG' },
  { key: 'quran', label: 'قرآن', path: '/json/stations/search?hidebroken=true&order=clickcount&reverse=true&limit=200&tagList=quran', alt: '/json/stations/search?hidebroken=true&order=clickcount&reverse=true&limit=200&tagList=islamic' },
  { key: 'arabic', label: 'عربي', path: '/json/stations/search?hidebroken=true&order=clickcount&reverse=true&limit=200&language=arabic' },
  { key: 'shaabi', label: 'شعبي', path: '/json/stations/search?hidebroken=true&order=clickcount&reverse=true&limit=200&countrycode=EG', filter: popOnly },
  { key: 'rock', label: 'روك', path: '/json/stations/search?hidebroken=true&order=clickcount&reverse=true&limit=200&tagList=rock' },
  { key: 'calm', label: 'هادئ', path: '/json/stations/search?hidebroken=true&order=clickcount&reverse=true&limit=200&tagList=chillout' }
];

let radioList = [];
let radioGenreList = [];
let activeGenre = 'all';
const genreCache = {};

function renderRadio() {
  const el = $('radio-list');
  if (!radioList.length) { el.innerHTML = ''; setMsg('radio', 'مفيش إذاعات هنا دلوقتي.'); return; }
  setMsg('radio', '');
  el.innerHTML = radioList.map((s, i) => cardHTML(s, i, 'radio', false)).join('');
}
function renderChips() {
  $('radio-chips').innerHTML = GENRES.map((g) =>
    '<button class="chip' + (g.key === activeGenre ? ' on' : '') + '" data-genre="' + g.key + '">' + esc(g.label) + '</button>'
  ).join('');
}
$('radio-chips').addEventListener('click', (ev) => {
  const b = ev.target.closest('.chip');
  if (!b) return;
  activeGenre = b.dataset.genre;
  $('radio-search').value = '';
  renderChips();
  loadGenre(activeGenre);
});

function dedupe(list) {
  const seen = new Set(), out = [];
  for (const s of list) {
    const k = (s.name + '|' + s.url).toLowerCase();
    if (seen.has(k)) continue;
    seen.add(k); out.push(s);
  }
  return out;
}
async function loadGenre(key) {
  const g = GENRES.find((x) => x.key === key) || GENRES[0];
  setMsg('radio', 'بنحمّل الإذاعات…');
  $('radio-list').innerHTML = '';
  try {
    let data = genreCache[key];
    if (!data) {
      data = await rbGet(g.path);
      if (g.alt && (!Array.isArray(data) || data.length < 8)) data = await rbGet(g.alt);
      genreCache[key] = data;
    }
    let list = (Array.isArray(data) ? data : []).map(normStation).filter(Boolean);
    if (g.filter) list = list.filter(g.filter);
    if (g.key === 'shaabi') {
      const picks = pickStations();
      const pickUrls = {};
      picks.forEach((st) => { pickUrls[st.url] = true; });
      list = picks.concat(list.filter((st) => !pickUrls[st.url]));
    }
    radioGenreList = dedupe(list);
    radioList = radioGenreList.slice();
    renderRadio();
    if (!radioList.length) setMsg('radio', 'مفيش إذاعات في القسم ده دلوقتي. جرّب قسم تاني.');
  } catch (e) {
    setMsg('radio', 'الإذاعات مش راضية تفتح. اتأكد من النت وجرّب تاني.');
  }
}

let radioSearchTimer = null;
$('radio-search').addEventListener('input', () => {
  const q = $('radio-search').value.trim();
  clearTimeout(radioSearchTimer);
  radioSearchTimer = setTimeout(async () => {
    if (!q) { radioList = radioGenreList.slice(); renderRadio(); return; }
    setMsg('radio', 'بندوّر…');
    $('radio-list').innerHTML = '';
    try {
      const data = await rbGet('/json/stations/search?hidebroken=true&order=clickcount&reverse=true&limit=80&name=' + encodeURIComponent(q));
      radioList = dedupe((Array.isArray(data) ? data : []).map(normStation).filter(Boolean));
      renderRadio();
      if (!radioList.length) setMsg('radio', 'مفيش نتايج للكلمة دي.');
    } catch (e) {
      setMsg('radio', 'البحث مش راضي يشتغل. جرّب تاني.');
    }
  }, 420);
});

/* ============================================================
   مزيكا — Openverse (مزيكا مرخّصة Creative Commons)
   ============================================================ */
const OV_API = 'https://api.openverse.org/v1/audio/';
const MUSIC_KINDS = [
  { key: 'arabic', label: 'عربي', q: 'arabic' },
  { key: 'calm', label: 'هادئ', q: 'chill' },
  { key: 'piano', label: 'بيانو', q: 'piano' },
  { key: 'guitar', label: 'جيتار', q: 'guitar' },
  { key: 'electronic', label: 'إلكتروني', q: 'electronic' }
];
let musicKind = 'arabic';

function normTrack(x) {
  return {
    id: x.id,
    title: String(x.title || 'بدون اسم').trim(),
    artist: String(x.creator || '').trim(),
    art: x.thumbnail || '',
    duration: x.duration ? Math.round(x.duration / 1000) : 0,
    url: x.url || ''
  };
}
async function ovSearch(q, pageSize) {
  const url = OV_API + '?q=' + encodeURIComponent(q) + '&source=jamendo&page_size=' + (pageSize || 20);
  const j = await jget(url, 12000);
  return (j.results || []).map(normTrack).filter((t) => t.id && t.url);
}

let musicList = [];
let musicKindList = [];
let musicLoaded = false;

function renderMusic() {
  const el = $('music-list');
  if (!musicList.length) { el.innerHTML = ''; setMsg('music', 'مفيش تراكات هنا دلوقتي.'); return; }
  setMsg('music', '');
  el.innerHTML = musicList.map((t, i) => cardHTML(t, i, 'music', false)).join('');
}
function renderMusicChips() {
  $('music-chips').innerHTML = MUSIC_KINDS.map((g) =>
    '<button class="chip' + (g.key === musicKind ? ' on' : '') + '" data-mkind="' + g.key + '">' + esc(g.label) + '</button>'
  ).join('');
}
$('music-chips').addEventListener('click', (ev) => {
  const b = ev.target.closest('.chip');
  if (!b) return;
  musicKind = b.dataset.mkind;
  $('music-search').value = '';
  renderMusicChips();
  loadMusicKind();
});
async function loadMusicKind() {
  const g = MUSIC_KINDS.find((x) => x.key === musicKind) || MUSIC_KINDS[0];
  setMsg('music', 'بنحمّل التركات…');
  $('music-list').innerHTML = '';
  try {
    musicKindList = await ovSearch(g.q, 20);
    musicList = musicKindList.slice();
    musicLoaded = true;
    renderMusic();
    if (!musicList.length) setMsg('music', 'مفيش تراكات في القسم ده دلوقتي.');
  } catch (e) {
    setMsg('music', 'المزيكا مش راضية تفتح دلوقتي. جرّب تاني بعد شوية.');
  }
}
let musicSearchTimer = null;
$('music-search').addEventListener('input', () => {
  const q = $('music-search').value.trim();
  clearTimeout(musicSearchTimer);
  musicSearchTimer = setTimeout(async () => {
    if (!q) { musicList = musicKindList.slice(); renderMusic(); return; }
    setMsg('music', 'بندوّر…');
    $('music-list').innerHTML = '';
    try {
      musicList = await ovSearch(q, 20);
      renderMusic();
      if (!musicList.length) setMsg('music', 'مفيش نتايج للكلمة دي.');
    } catch (e) {
      setMsg('music', 'البحث مش راضي يشتغل. جرّب تاني.');
    }
  }, 500);
});

/* ---------------- favorites view ---------------- */
function renderFavs() {
  const body = $('fav-body');
  const r = favs.radio, m = favs.music;
  if (!r.length && !m.length) { body.innerHTML = ''; $('fav-msg').hidden = false; return; }
  $('fav-msg').hidden = true;
  let html = '';
  if (r.length) {
    html += '<div class="sect-title">إذاعات</div><div class="list">' +
      r.map((s, i) => cardHTML(s, i, 'radio', true)).join('') + '</div>';
  }
  if (m.length) {
    html += '<div class="sect-title">تراكات</div><div class="list">' +
      m.map((t, i) => cardHTML(t, i, 'music', true)).join('') + '</div>';
  }
  body.innerHTML = html;
}

/* ---------------- tabs ---------------- */
document.querySelectorAll('.tab').forEach((b) => {
  b.addEventListener('click', () => {
    const v = b.dataset.view;
    document.querySelectorAll('.tab').forEach((x) => x.classList.toggle('is-active', x === b));
    document.querySelectorAll('.view').forEach((s) => s.classList.toggle('is-active', s.id === 'view-' + v));
    if (v === 'music' && !musicLoaded) loadMusicKind();
    if (v === 'fav') renderFavs();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });
});

/* ---------------- boot ---------------- */
renderChips();
renderMusicChips();
loadGenre('all');

if ('serviceWorker' in navigator && location.protocol === 'https:') {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  });
}
