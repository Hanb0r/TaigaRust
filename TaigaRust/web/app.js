'use strict';

/* ============================================================
   State & constants
   ============================================================ */
const state = {
  page: 'library',
  settings: {},
  counts: {},
  bootstrap: null,
  library: [],
  libFilter: { status: 'ALL', q: '', sort: 'added', order: 'desc', genres: new Set(), genreMode: 'all' },
  discover: {
    tab: 'season', season: 'WINTER', year: new Date().getFullYear(), genres: new Set(), genreMode: 'all', sort: 'popularity', order: 'desc',
    page: 1, items: [], hasNext: false, query: '', reqId: 0, loadedOnce: false,
  },
  torrents: { feeds: [], releases: [], onlyMatched: false, loading: false, feedId: null },
  nowPlaying: null,
  syncRunning: false,
  genreJob: {},
  requestingGenres: false,
  enrich: null,
  activity: [],
};

const STATUS_LABEL = {
  ALL: 'Все', WATCHING: 'Смотрю', COMPLETED: 'Завершено', ON_HOLD: 'Отложено', DROPPED: 'Брошено', PLANNED: 'В планах',
};
const STATUS_LIST = ['ALL', 'WATCHING', 'COMPLETED', 'ON_HOLD', 'DROPPED', 'PLANNED'];
const STATUS_SHORT = { WATCHING: 'Смотрю', COMPLETED: 'Готово', ON_HOLD: 'Пауза', DROPPED: 'Брошено', PLANNED: 'В планах' };
const SEASON_LABEL = { WINTER: 'Зима', SPRING: 'Весна', SUMMER: 'Лето', FALL: 'Осень' };

/* ============================================================
   Icons (feather-like, inline)
   ============================================================ */
const ICONS = {
  library: '<path d="M4 19V6a2 2 0 0 1 2-2h12v14H6a2 2 0 0 0-2 2z"/><path d="M8 4v13"/>',
  compass: '<circle cx="12" cy="12" r="9"/><path d="M15.5 8.5l-2 5-5 2 2-5z"/>',
  download: '<path d="M12 4v11m0 0l-4-4m4 4l4-4M5 20h14"/>',
  settings: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>',
  check: '<path d="M4 12l5 5L20 7"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>',
  refresh: '<path d="M20 12a8 8 0 1 1-2.34-5.66L20 8"/><path d="M20 3v5h-5"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16v4z"/><path d="M13.5 6.5l4 4"/>',
  trash: '<path d="M4 7h16M9 7V5h6v2M6 7l1 13h10l1-13"/>',
  external: '<path d="M14 4h6v6M20 4l-9 9"/><path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',
  folder: '<path d="M3 7a1 1 0 0 1 1-1h5l2 2h9a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z"/>',
  alert: '<path d="M12 4l9 16H3z"/><path d="M12 10v4M12 17h.01"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>',
  sparkles: '<path d="M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8z"/><path d="M19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8z"/>',
  shield: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M9 12l2 2 4-4"/>',
  users: '<circle cx="9" cy="8" r="3"/><path d="M3 20c0-3 3-5 6-5s6 2 6 5"/><path d="M16 4a3 3 0 0 1 0 6M21 20c0-2-1.5-4-4-4.5"/>',
  database: '<ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v14c0 1.7 3.6 3 8 3s8-1.3 8-3V5"/><path d="M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3"/>',
  eye: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  monitor: '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  play: '<path d="M8 5v14l11-7z" fill="currentColor" stroke="none"/>',
  star: '<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1-5.4-2.9-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/>',
  tv: '<rect x="3" y="6" width="18" height="12" rx="2"/><path d="M8 2l4 4 4-4"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.7 3.8 5.7 3.8 9S14.5 18.3 12 21c-2.5-2.7-3.8-5.7-3.8-9S9.5 5.7 12 3z"/>',
  rss: '<path d="M5 19h.01"/><path d="M5 12a7 7 0 0 1 7 7M5 5a14 14 0 0 1 14 14"/>',
  upload: '<path d="M12 20V9m0 0l-4 4m4-4l4 4M5 4h14"/>',
  file: '<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4"/>',
};

function ico(name, size = 18) {
  const p = ICONS[name] || ICONS.info;
  return `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
}
function iconify(root = document) {
  root.querySelectorAll('[data-ico]').forEach((el) => { el.innerHTML = ico(el.dataset.ico, 18); });
}

/* ============================================================
   Utilities
   ============================================================ */
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

function displayTitle(a) {
  if (!a) return '';
  if (state.settings.title_language === 'english' && a.title_english) return a.title_english;
  return a.title || a.title_english || 'Без названия';
}
function scoreText(score) {
  const s = Number(score || 0);
  return s > 0 ? (s / 10).toFixed(1) : '';
}
function timeAgo(ts) {
  if (!ts) return '—';
  const t = Number(ts); const sec = t > 1e12 ? Math.floor(t / 1000) : t; // some APIs return ms
  const diff = Math.max(0, Math.floor(Date.now() / 1000 - sec));
  if (diff < 10) return 'только что';
  if (diff < 60) return `${diff} сек назад`;
  if (diff < 3600) return `${Math.floor(diff / 60)} мин назад`;
  if (diff < 86400) return `${Math.floor(diff / 3600)} ч назад`;
  return new Date(sec * 1000).toLocaleDateString('ru-RU');
}
function fmtDate(sec) {
  if (!sec) return '—';
  return new Date(sec * 1000).toLocaleString('ru-RU', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
}
function debounce(fn, ms) {
  let t; return (...args) => { clearTimeout(t); t = setTimeout(() => fn(...args), ms); };
}

async function api(path, method = 'GET', body) {
  const raw = body === undefined ? '' : typeof body === 'string' ? body : JSON.stringify(body);
  try {
    return await window.__TAURI__.core.invoke('request', { path, method, raw });
  } catch (error) {
    throw new Error(String(error));
  }
}

function toast(message, type = 'info', ms = 4200) {
  const box = $('#toasts');
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  const iconName = type === 'success' ? 'check' : type === 'error' ? 'alert' : type === 'warn' ? 'alert' : 'info';
  el.innerHTML = `<span class="t-ico">${ico(iconName, 17)}</span><div class="toast-body">${esc(message)}</div>`;
  box.appendChild(el);
  setTimeout(() => { el.classList.add('leaving'); setTimeout(() => el.remove(), 250); }, ms);
}

/* ============================================================
   Startup
   ============================================================ */
async function init() {
  iconify();
  const libraryPicker = $('#lib-genre');
  const discoverPicker = $('#disc-genre');
  const copy = libraryPicker.cloneNode(true);
  for (const el of copy.querySelectorAll('[id]')) el.id = 'disc-' + el.id;
  discoverPicker.replaceChildren(...copy.childNodes);
  setupGenrePicker(libraryPicker);
  setupGenrePicker(discoverPicker);
  setupYearSelect();
  try {
    const b = await api('/api/bootstrap');
    state.bootstrap = b;
    state.counts = b.counts || {};
    state.activity = b.activity || [];
    state.settings = b.settings || {};
    state.syncRunning = !!b.sync_running;
    $('#app-version').textContent = b.version || '3.1.0';
    applyTheme();
    applyTitleLanguage();
    syncPill();
    handleNowPlaying(b.now_playing);
    if (b.import_progress) state.enrich = b.import_progress;
  } catch (e) {
    toast(e.message, 'error', 8000);
  }
  connectEvents();
  await go('library');
}

const themes = {
  dark: 'Тёмная', light: 'Светлая', ocean: 'Океан',
  forest: 'Тайга', sakura: 'Сакура', sand: 'Песок',
  graphite: 'Графит',
};

function currentTheme() {
  return Object.hasOwn(themes, state.settings.theme) ? state.settings.theme : 'dark';
}

function themePicker() {
  return `<fieldset class="theme-picker">
    <legend>Тема оформления</legend>
    <div class="theme-options">
      ${Object.entries(themes).map(([id, label]) => `
        <label class="theme-choice">
          <input type="radio" name="theme" value="${id}" ${currentTheme() === id ? 'checked' : ''} onchange="selectTheme(this)">
          <span class="theme-sample theme-${id}" aria-hidden="true"><i></i><i></i><i></i></span>
          <span class="theme-label">${label}</span>
          <span class="theme-check" aria-hidden="true">${ico('check', 12)}</span>
        </label>`).join('')}
    </div>
  </fieldset>`;
}

async function selectTheme(input) {
  const picker = input.closest('fieldset');
  picker.disabled = true;
  try {
    const res = await api('/api/settings', 'PUT', { theme: input.value });
    state.settings.theme = res.settings.theme;
    applyTheme();
  } catch (e) {
    picker.querySelector(`input[value="${currentTheme()}"]`).checked = true;
    toast(e.message, 'error');
  } finally {
    picker.disabled = false;
  }
}

function applyTheme() {
  const theme = currentTheme();
  document.body.className = `theme-${theme}`;
  updateSortControls('lib', state.libFilter);
  updateSortControls('disc', state.discover);
}
function applyTitleLanguage() { /* displayTitle reads state.settings directly */ }
function syncPill() {
  const button = $('#lib-sync');
  button.disabled = state.syncRunning;
  button.setAttribute('aria-busy', String(state.syncRunning));
  $('#lib-sync-label').textContent = state.syncRunning ? 'Синхронизация…' : 'Синхронизировать';
  button.title = state.settings.shikimori_token
    ? 'Загрузить список из Shikimori и отправить локальные изменения'
    : 'Подключить Shikimori в настройках';
  const pill = $('#sync-pill'); const text = $('#sync-pill-text');
  pill.classList.remove('on', 'busy');
  if (state.syncRunning) { pill.classList.add('busy'); text.textContent = 'Синхронизация…'; return; }
  if (state.settings.shikimori_token) {
    pill.classList.add('on');
    text.textContent = `Shikimori: ${state.settings.shikimori_user || 'подключён'}`;
  } else {
    text.textContent = 'Shikimori не подключён';
  }
}

function connectEvents() {
  let revision;
  async function poll() {
    try {
      const r = await api('/api/events');
      if (!state.requestingGenres) {
        state.genreJob = r.genres || {};
        renderGenreJob();
      }
      if (revision !== undefined && revision !== r.revision) {
        refreshLibraryDebounced();
        if (state.page === 'torrents') { loadFeeds(); refreshReleasesDebounced(); }
      }
      revision = r.revision;
      handleNowPlaying(r.now);
    } catch { /* Retry on the next poll. */ }
    setTimeout(poll, 2500);
  }
  poll();
}

const refreshReleasesDebounced = debounce(() => { if (state.page === 'torrents') loadReleases(); }, 900);
const refreshLibraryDebounced = debounce(() => { if (state.page === 'library') loadLibrary(); refreshCounts(); }, 350);

function handleEvent(event, data) {
  switch (event) {
    case 'now_playing': handleNowPlaying(data); break;
    case 'library_changed': refreshLibraryDebounced(); break;
    case 'activity': refreshCounts(); break;
    case 'settings_changed': break;
    case 'sync_progress': syncPill(); break;
    case 'sync_done': {
      state.syncRunning = false; syncPill();
      if (data.ok) {
        const r = data.result || {};
        const parts = [];
        if (r.pull) parts.push(`получено ${r.pull.fetched}, новых ${r.pull.added}, обновлено ${r.pull.updated}`);
        if (r.push) parts.push(`отправлено ${r.push.pushed}` + (r.push.failed ? `, ошибок ${r.push.failed}` : ''));
        toast('Синхронизация завершена: ' + (parts.join('; ') || 'готово'), r.push && r.push.failed ? 'warn' : 'success', 6000);
      } else {
        toast('Синхронизация не удалась: ' + (data.error || 'неизвестная ошибка'), 'error', 7000);
      }
      if (state.page === 'library') loadLibrary();
      else refreshCounts();
      if (state.page === 'settings') renderSettings();
      break;
    }
    case 'enrich_progress': {
      state.enrich = data;
      const el = $('#enrich-progress');
      if (el) el.innerHTML = renderEnrichProgress(data);
      break;
    }
    case 'enrich_done': {
      state.enrich = null;
      const el = $('#enrich-progress'); if (el) el.innerHTML = '';
      if (data && data.total) toast(`Сопоставление с Shikimori: ${data.matched} из ${data.total}`, 'success');
      refreshCounts();
      break;
    }
    case 'job_error': toast(`Ошибка задачи ${data.job || ''}: ${data.message || ''}`, 'error', 7000); break;
    case 'releases_changed': refreshReleasesDebounced(); break;
    case 'feeds_changed': if (state.page === 'torrents') loadFeeds(); break;
    default: break;
  }
}

async function refreshCounts() {
  try {
    const res = await api('/api/library?status=ALL&sort=updated');
    state.counts = res.counts || state.counts;
    libraryGenres = res.genres || [];
    renderDiscoverGenres();
    if (state.page === 'library') renderStatusTabs();
  } catch (e) { /* ignore */ }
}

/* ============================================================
   Navigation
   ============================================================ */
async function go(page) {
  state.page = page;
  $$('.nav-item').forEach((b) => b.classList.toggle('active', b.dataset.page === page));
  $$('.page').forEach((p) => p.classList.add('hidden'));
  const section = $(`#page-${page}`);
  if (section) section.classList.remove('hidden');
  if (page === 'library') await loadLibrary();
  else if (page === 'discover' && state.discover.tab === 'season' && !state.discover.loadedOnce) await loadSeason(1);
  else if (page === 'torrents') { await Promise.all([loadFeeds(), loadReleases()]); }
  else if (page === 'settings') { await refreshBootstrap(); renderSettings(); }
}

async function refreshBootstrap() {
  try {
    const b = await api('/api/bootstrap');
    state.bootstrap = b; state.counts = b.counts || state.counts; state.activity = b.activity || [];
    state.settings = b.settings || state.settings;
    applyTheme(); syncPill();
  } catch (e) { /* ignore */ }
}

/* ============================================================
   Now playing banner
   ============================================================ */
function coverImg(src, alt, cls, fallbackCls) {
  const title = alt || '?';
  const letter = esc((title.trim()[0] || '?').toUpperCase());
  if (!src) return `<div class="${cls} cover-fallback ${fallbackCls || ''}">${letter}</div>`;
  return `<img class="${cls}" src="${esc(src)}" alt="${esc(title)}" loading="lazy" onerror="this.removeAttribute('src');this.classList.add('cover-fallback')">`;
}

function watchTime(seconds) {
  const pad = n => String(n).padStart(2, '0');
  return pad(Math.floor(seconds / 60)) + ':' + pad(seconds % 60);
}

function handleNowPlaying(np) {
  // Keep the cover and focused buttons in place when only the clock changes.
  const snapshot = JSON.stringify(np, (key, value) => key === 'elapsed_seconds' ? undefined : value);
  state.nowPlaying = np || null;
  if (state.nowSnapshot !== snapshot) {
    renderNowBanner();
    renderSidebarNow();
    state.nowSnapshot = snapshot;
  }
  const p = np?.playing;
  const timer = $('.np-timer');
  if (timer && p) {
    const elapsed = Math.min(p.elapsed_seconds, p.threshold_seconds);
    timer.textContent = watchTime(elapsed) + ' / ' + watchTime(p.threshold_seconds);
  }
}

function renderSidebarNow() {
  const box = $('#sidebar-now'); const title = $('#mini-now-title');
  const np = state.nowPlaying;
  if (np && np.playing) {
    box.classList.remove('hidden');
    const playing = np.playing;
    const name = playing.matched ? displayTitle(playing.matched) : (playing.parsed && playing.parsed.title) || playing.filename || 'Неизвестно';
    const ep = playing.parsed && playing.parsed.episode != null ? ` • эп. ${playing.parsed.episode}` : '';
    title.textContent = name + ep;
  } else {
    box.classList.add('hidden');
  }
}

function renderNowBanner() {
  const box = $('#now-playing') || $('#now-banner');
  const np = state.nowPlaying;
  if (!np || !np.playing || np.status === 'idle' || np.status === 'paused') { box.classList.add('hidden'); box.innerHTML = ''; return; }
  const p = np.playing; const matched = p.matched; const parsed = p.parsed || {};
  const ep = parsed.episode;
  const total = matched ? (matched.total_episodes || 0) : 0;
  const title = matched ? displayTitle(matched) : (parsed.title || p.filename || 'Неизвестный файл');
  const statusChip = p.status === 'matched' ? `<span class="np-chip">${ico('check', 12)} ${esc(p.message || 'Распознано')}</span>`
    : p.status === 'ambiguous' ? `<span class="np-chip warn">${esc(p.message || 'Неоднозначно')}</span>`
    : p.status === 'special' ? `<span class="np-chip muted">${esc(p.message || 'Спешл')}</span>`
    : `<span class="np-chip err">${esc(p.message || 'Не распознано')}</span>`;

  const epText = ep != null ? `Серия ${ep}${total ? ' из ' + total : ''}` : 'Серия не определена';
  const clock = ep > 0 && !parsed.is_special && !p.scrobbled && p.threshold_seconds
    ? '<span class="np-timer"></span>' : '';
  const seasonText = parsed.season ? ` • сезон ${parsed.season}` : (parsed.alt_season ? ` • сезон ${parsed.alt_season}` : '');

  let actions = '';
  if (matched) {
    actions += `<button class="btn btn-sm btn-primary" onclick="openAnime(${matched.id})">Открыть</button>`;
    if (ep > 0 && !parsed.is_special && !p.scrobbled && ep > (matched.progress || 0)) {
      actions += `<button class="btn btn-sm" onclick="resolveCandidate(${matched.id})">Отметить серию ${ep}</button>`;
    }
  }
  actions += `<button class="btn btn-sm btn-ghost" onclick="dismissNow()">Скрыть</button>`;

  let candidates = '';
  if (p.status === 'unknown' || p.status === 'ambiguous') {
    const list = (p.candidates || []).slice(0, 4);
    if (list.length) {
      candidates = `<div class="np-candidates">` + list.map((c) =>
        `<button class="btn btn-sm" onclick="resolveCandidate(${c.id})" title="Совпадение ${(c.score * 100).toFixed(0)}%">` +
        `${esc(c.title)}${ep != null ? ` <span class="muted">— эп. ${ep}</span>` : ''}</button>`).join('') + `</div>`;
    } else {
      candidates = `<div class="np-candidates"><button class="btn btn-sm" onclick="searchFromNow()">${ico('search', 14)} Найти в каталоге</button></div>`;
    }
  }

  box.classList.remove('hidden');
  box.innerHTML = `
    <div class="np-card">
      ${coverImg(matched ? matched.cover : '', title, 'np-cover')}
      <div class="np-info">
        <div class="np-eyebrow"><span class="np-eq"><i></i><i></i><i></i></span> Сейчас играет • ${p.scrobbled ? 'Серия ' + ep + ' засчитана' : epText}${seasonText} ${clock}</div>
        <div class="np-title">${esc(title)}</div>
        <div class="np-sub">${esc(p.filename || '')}</div>
        <div style="margin-top:6px">${statusChip} ${matched && total ? `<span class="muted small">прогресс: ${matched.progress || 0} / ${total}</span>` : ''}</div>
        ${candidates}
      </div>
      <div class="np-actions">${actions}</div>
    </div>`;
}

async function dismissNow() {
  try { await api('/api/detector/dismiss', 'POST', {}); handleNowPlaying({ status: 'idle', playing: null }); }
  catch (e) { toast(e.message, 'error'); }
}

async function resolveCandidate(animeId) {
  const p = state.nowPlaying && state.nowPlaying.playing;
  const ep = p?.parsed?.episode; if (!ep || p.parsed.is_special) return toast('Проверьте номер серии','warn');
  try {
    const res = await api('/api/detector/resolve', 'POST', { anime_id: animeId, episode: ep });
    toast(`Отмечено: ${displayTitle(res.item)} — серия ${ep}`, 'success');
    refreshCounts();
    if (state.page === 'library') loadLibrary();
  } catch (e) { toast(e.message, 'error'); }
}

function searchFromNow() {
  const p = state.nowPlaying && state.nowPlaying.playing;
  const q = (p && p.parsed && p.parsed.title) || '';
  go('discover').then(() => {
    setDiscoverTab('search');
    const input = $('#disc-search-input'); if (input) input.value = q;
    loadSearch(1);
  });
}

/* ============================================================
   Library
   ============================================================ */
function onLibSearch(value) {
  state.libFilter.q = value;
  debouncedLibSearch();
}
const debouncedLibSearch = debounce(() => loadLibrary(), 260);
function updateSortControls(prefix, filter) {
  const asc = filter.order === 'asc';
  const button = $('#' + prefix + '-order');
  $('#' + prefix + '-sort').value = filter.sort;
  button.textContent = asc ? '↑' : '↓';
  const hint = filter.sort === 'title' ? (asc ? 'А → Я' : 'Я → А')
    : ['updated', 'added', 'aired_on'].includes(filter.sort) ? (asc ? 'сначала старые' : 'сначала новые')
    : (asc ? 'сначала меньшие значения' : 'сначала большие значения');
  button.title = (asc ? 'По возрастанию' : 'По убыванию') + ' (' + hint + ')';
  button.setAttribute('aria-label', button.title + '. Изменить направление сортировки');
}

function changeSort(prefix, criterion) {
  const f = prefix === 'lib' ? state.libFilter : state.discover;
  if (criterion) {
    f.sort = criterion;
    f.order = criterion === 'title' ? 'asc' : 'desc';
  } else {
    f.order = f.order === 'asc' ? 'desc' : 'asc';
  }
  updateSortControls(prefix, f);
  if (prefix === 'lib') return loadLibrary();
  if (f.items.length) renderDiscover();
}
function setupGenrePicker(picker) {
  picker.addEventListener('toggle', () => {
    if (picker.open) {
      $('.genre-search', picker).focus({ preventScroll: true });
      if (picker.id === 'disc-genre') loadDiscoverGenres();
    } else {
      $('.genre-search', picker).value = '';
      filterGenreOptions(picker);
    }
  });
  document.addEventListener('click', (e) => {
    if (picker.open && !picker.contains(e.target)) picker.open = false;
  });
  picker.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && picker.open) {
      e.preventDefault();
      e.stopPropagation();
      closeGenres(picker);
    }
  });
}

function genreState(picker) {
  return picker.id === 'lib-genre' ? state.libFilter : state.discover;
}

function applyGenres(picker) {
  const f = genreState(picker);
  const names = [...f.genres];
  $('.genre-label', picker).textContent = names.length > 1 ? `Жанры · ${names.length}` : names[0] || 'Все жанры';
  $('summary', picker).title = names.join(', ') || 'Все жанры';
  picker.classList.toggle('selected', names.length > 0);
  if (f === state.libFilter) return loadLibrary();
  if (f.tab === 'season') return loadSeason(1);
  const query = $('#disc-search-input').value.trim();
  if (query.length >= 2 || f.query) loadSearch(1, query.length >= 2 ? query : f.query);
}

function onGenreChange(input) {
  const picker = input.closest('details');
  const selected = genreState(picker).genres;
  if (input.checked) selected.add(input.value);
  else selected.delete(input.value);
  applyGenres(picker);
}

function setGenreMode(mode, picker = $('#lib-genre')) {
  const f = genreState(picker);
  if (f.genreMode === mode) return;
  f.genreMode = mode;
  for (const button of $$('[data-mode]', picker)) {
    const active = button.dataset.mode === mode;
    button.classList.toggle('active', active);
    button.setAttribute('aria-pressed', String(active));
  }
  if (f.genres.size > 1) applyGenres(picker);
}

function closeGenres(picker = $('#lib-genre')) {
  picker.open = false;
  $('summary', picker).focus({ preventScroll: true });
}

function resetGenres(picker = $('#lib-genre')) {
  genreState(picker).genres.clear();
  for (const input of $$('.genre-options input', picker)) input.checked = false;
  $('.genre-search', picker).value = '';
  filterGenreOptions(picker);
  applyGenres(picker);
}
function setStatusFilter(status) { state.libFilter.status = status; loadLibrary(); }

function renderGenreJob() {
  const { running, result } = state.genreJob;
  const button = $('#refresh-all-genres');
  if (!button) return;
  button.disabled = state.requestingGenres || !!running;
  $('#genre-job-status').textContent = button.disabled ? 'Загрузка жанров…'
    : result?.error ? `Не удалось закончить загрузку. ${result.error}`
    : result?.processed ? `Получены жанры для ${result.matched} из ${result.processed} тайтлов`
    : result ? 'В библиотеке нет тайтлов для обновления' : '';
}

async function refreshAllGenres() {
  if (state.requestingGenres || state.genreJob.running) return;
  state.requestingGenres = true;
  renderGenreJob();
  try {
    await api('/api/library/enrich-genres', 'POST', { all: true });
    state.genreJob = { running: true };
  } catch (e) {
    toast(`Не удалось загрузить жанры: ${e.message}`, 'error', 7000);
  } finally {
    state.requestingGenres = false;
    renderGenreJob();
  }
}

function filterGenreOptions(picker) {
  const query = $('.genre-search', picker).value.trim().toLowerCase();
  const options = $$('.genre-options label', picker);
  let visible = 0;
  for (const label of options) {
    const show = label.textContent.toLowerCase().includes(query);
    label.classList.toggle('hidden', !show);
    if (show) visible++;
  }
  $('.genre-options', picker).scrollTop = 0;
  $('.genre-empty', picker).classList.toggle('hidden', visible > 0);
  $('.genre-empty', picker).textContent = options.length ? 'Жанр не найден' : 'Жанры ещё не загружены';
}

let libraryGenres = [];
let catalogGenres;
let loadingCatalog = false;

async function loadDiscoverGenres() {
  if (catalogGenres || loadingCatalog) return;
  loadingCatalog = true;
  try {
    catalogGenres = await api('/api/anime/genres');
    renderDiscoverGenres();
  } catch (e) {
    toast(e.message, 'error');
  } finally { loadingCatalog = false; }
}

function renderDiscoverGenres() {
  const names = new Map();
  for (const name of [...state.discover.genres, ...libraryGenres]) names.set(name.toLowerCase(), name);
  for (const genre of catalogGenres || []) {
    const ru = genre.russian?.trim(), en = genre.name?.trim();
    const name = ru || en;
    if (name && !names.has(ru?.toLowerCase()) && !names.has(en?.toLowerCase())) names.set(name.toLowerCase(), name);
  }
  renderGenreFilter($('#disc-genre'), [...names.values()].sort((a, b) => a.localeCompare(b, 'ru')));
}

function renderGenreFilter(picker, genres) {
  const selected = genreState(picker).genres;
  const names = [...new Set([...genres, ...selected])];
  const key = JSON.stringify(names);
  if (key === picker.dataset.optionsKey) return;
  picker.dataset.optionsKey = key;
  $('.genre-options', picker).innerHTML = names.map(name =>
    `<label class="check"><input type="checkbox" value="${esc(name)}" ${selected.has(name) ? 'checked' : ''}>${esc(name)}</label>`).join('');
  filterGenreOptions(picker);
}

function appendGenres(qs, f) {
  if (f.genres.size) {
    qs.set('genres', JSON.stringify([...f.genres]));
    qs.set('genre_mode', f.genreMode);
  }
}

let libraryRequest = 0;
async function loadLibrary() {
  const requestId = ++libraryRequest;
  const f = state.libFilter;
  const qs = new URLSearchParams({ status: f.status, q: f.q, sort: f.sort, order: f.order });
  appendGenres(qs, f);
  try {
    const res = await api('/api/library?' + qs.toString());
    if (requestId !== libraryRequest) return;
    state.library = res.items || [];
    state.counts = res.counts || state.counts;
    libraryGenres = res.genres || [];
    $('#genre-count').textContent = `Найдено ${state.library.length}`;
    renderGenreFilter($('#lib-genre'), libraryGenres);
    renderDiscoverGenres();
    renderStatusTabs();
    renderLibrary();
  } catch (e) {
    if (requestId !== libraryRequest) return;
    $('#lib-grid').innerHTML = `<div class="empty"><div class="big-ico">${ico('alert', 52)}</div><h3>Не удалось загрузить библиотеку</h3><p>${esc(e.message)}</p></div>`;
  }
}

function renderStatusTabs() {
  const total = STATUS_LIST.slice(1).reduce((sum, s) => sum + (state.counts[s] || 0), 0);
  $('#status-tabs').innerHTML = STATUS_LIST.map((s) => {
    const count = s === 'ALL' ? total : (state.counts[s] || 0);
    return `<button class="tab ${state.libFilter.status === s ? 'active' : ''}" onclick="setStatusFilter('${s}')">${STATUS_LABEL[s]}<span class="tab-count">${count}</span></button>`;
  }).join('');
  $('#lib-subtitle').textContent = total ? `В библиотеке ${total} тайтлов • ${state.settings.shikimori_token ? 'Shikimori подключён' : 'локальный список'}` : 'Добавьте первое аниме из каталога';
}

function renderLibrary() {
  const grid = $('#lib-grid');
  const items = state.library;
  if (!items.length) {
    const filtered = state.libFilter.status !== 'ALL' || state.libFilter.q || state.libFilter.genres.size;
    grid.innerHTML = `<div class="empty">
      <div class="big-ico">${ico(filtered ? 'search' : 'library', 52)}</div>
      <h3>${filtered ? 'Ничего не найдено' : 'Библиотека пока пуста'}</h3>
      <p>${filtered ? 'Попробуйте изменить фильтр или поисковый запрос' : 'Найдите аниме в каталоге Shikimori или импортируйте список из MyAnimeList / JSON'}</p>
      ${filtered ? '' : `<button class="btn btn-primary" style="margin-top:8px" onclick="go('discover')">${ico('compass', 16)} Открыть каталог</button>`}
    </div>`;
    return;
  }
  grid.innerHTML = items.map((a) => libraryCard(a)).join('');
}

function libraryCard(a) {
  const episode = a.next_episode;
  const watchTitle = a.has_next_episode
    ? 'Смотреть серию ' + episode
    : 'Серия ' + episode + ' не найдена в папках просмотра';
  const title = displayTitle(a);
  const total = a.total_episodes || 0;
  const progress = a.progress || 0;
  const pct = total > 0 ? Math.min(100, Math.round(progress / total * 100)) : (progress > 0 ? 8 : 0);
  const score = scoreText(a.score);
  const metaRight = [a.format, a.season_year].filter(Boolean).join(' • ') || STATUS_LABEL[a.list_status] || '';
  return `<div class="anime-card" onclick="openAnime(${a.id})" title="${esc(title)}">
    <div class="card-cover-wrap">
      ${coverImg(a.cover, title, 'card-cover')}
      <div class="cover-shade"></div>
      ${score ? `<div class="card-score">★ ${score}</div>` : ''}
      <div class="card-status ${String(a.list_status).toLowerCase()}">${esc(STATUS_SHORT[a.list_status] || a.list_status)}</div>
      <div class="card-hover" onclick="event.stopPropagation()">
        <button class="mini-btn" title="${esc(watchTitle)}" aria-label="${esc(watchTitle)}"
          ${a.has_next_episode ? '' : 'disabled'} onclick="event.stopPropagation();playNext(${a.id},${episode},this)">${ico('play', 16)}</button>
        <button class="mini-btn" title="+1 серия" onclick="event.stopPropagation();bump(${a.id},1)">${ico('plus', 16)}</button>
        <button class="mini-btn" title="−1 серия" onclick="event.stopPropagation();bump(${a.id},-1)">${ico('minus', 16)}</button>
        <button class="mini-btn" title="Редактировать" onclick="event.stopPropagation();openAnime(${a.id})">${ico('edit', 16)}</button>
        ${a.service_id ? `<button class="mini-btn" title="Открыть на Shikimori" onclick="event.stopPropagation();openShikimori(${a.service_id})">${ico('external', 16)}</button>` : ''}
      </div>
    </div>
    <div class="card-body">
      <div class="card-title">${esc(title)}</div>
      <div class="progress"><i style="width:${pct}%"></i></div>
      <div class="card-meta"><span>${progress} / ${total || '?'} эп.</span><span>${esc(metaRight)}</span></div>
    </div>
  </div>`;
}

async function playNext(animeId, episode, button) {
  button.disabled = true;
  try {
    await api(`/api/library/${animeId}/play`, 'POST', { episode });
  } catch (e) {
    toast(e.message, 'error');
  } finally {
    button.disabled = false;
  }
}

async function bump(animeId, delta) {
  try {
    await api(`/api/library/${animeId}/progress`, 'POST', { delta });
    await loadLibrary();
    refreshCounts();
  } catch (e) { toast(e.message, 'error'); }
}

function openShikimori(serviceId) {
  api('/api/system/open-url', 'POST', { url: `https://shikimori.io/animes/${serviceId}` }).catch((e) => toast(e.message, 'error'));
}

async function openAnime(animeId) {
  let item;
  try { item = (await api(`/api/library/${animeId}`)).item; }
  catch (e) { toast(e.message, 'error'); return; }
  const title = displayTitle(item);
  const alternatives = [item.title_english, item.title_native, ...(item.synonyms || [])].filter(Boolean).slice(0, 4);
  const relationChips = (item.relations || []).map((r) =>
    `<button class="rel-chip" onclick="openDiscoverDetails(${r.id})">${r.cover ? `<img src="${esc(r.cover)}" alt="">` : ''}<span>${esc(r.title)}</span><small>${esc(r.relation || '')}</small></button>`).join('');
  openModal(`
    <div class="modal-head">
      <div><h2>${esc(title)}</h2><p>${esc(alternatives.filter((x) => x !== title).slice(0, 2).join(' • '))}</p></div>
      <button class="modal-close" onclick="closeModal()">${ico('x', 20)}</button>
    </div>
    <div class="modal-body">
      <div class="detail-hero">
        ${coverImg(item.cover, title, 'detail-cover')}
        <div class="detail-meta">
          <div class="chips">
            <span class="pill violet">${esc(STATUS_LABEL[item.list_status] || item.list_status)}</span>
            ${item.format ? `<span class="pill">${esc(item.format)}</span>` : ''}
            ${item.season_year ? `<span class="pill">${esc(item.season_year)}${item.season ? ' • ' + esc(SEASON_LABEL[item.season] || item.season) : ''}</span>` : ''}
            ${item.airing_status ? `<span class="pill">${esc(item.airing_status)}</span>` : ''}
            ${(item.genres || []).slice(0, 5).map((g) => `<span class="pill">${esc(g)}</span>`).join('')}
          </div>
          <button id="watch-next" class="btn btn-primary" disabled>Поиск серии в папках просмотра…</button>
          <div class="form-grid" style="margin-top:4px">
            <div class="field"><label>Статус</label>
              <select id="ed-status" class="select">${['WATCHING', 'COMPLETED', 'ON_HOLD', 'DROPPED', 'PLANNED'].map((s) => `<option value="${s}" ${s === item.list_status ? 'selected' : ''}>${STATUS_LABEL[s]}</option>`).join('')}</select>
            </div>
            <div class="field"><label>Прогресс</label>
              <div class="stepper">
                <button class="btn btn-icon btn-sm" onclick="stepEditProgress(-1)">−</button>
                <input id="ed-progress" class="input" type="number" min="0" value="${item.progress || 0}">
                <button class="btn btn-icon btn-sm" onclick="stepEditProgress(1)">+</button>
                <span class="muted">/ <input id="ed-total" class="input" style="width:64px" type="number" min="0" value="${item.total_episodes || 0}"></span>
              </div>
            </div>
            <div class="field"><label>Оценка (0–100, на Shikimori округляется до 0–10)</label>
              <input id="ed-score" class="input" type="number" min="0" max="100" step="1" value="${Math.round(item.score || 0)}">
            </div>
            <div class="field"><label>Связь с Shikimori</label>
              <div class="btn-row">
                ${item.service_id ? `<button class="btn btn-sm" onclick="refreshAnime(${item.id})">${ico('refresh', 14)} Обновить данные</button><button class="btn btn-sm" onclick="openShikimori(${item.service_id})">${ico('external', 14)} Shikimori</button>` : `<span class="muted small" style="align-self:center">Не связан с Shikimori</span>`}
              </div>
            </div>
            <div class="field full"><label>Заметки</label>
              <textarea id="ed-notes" class="input" rows="2" placeholder="Личные заметки…">${esc(item.notes || '')}</textarea>
            </div>
          </div>
        </div>
      </div>
      ${relationChips ? `<div><div class="section-title">Связанные тайтлы</div><div class="rel-chips" style="margin-top:8px">${relationChips}</div></div>` : ''}
      <label class="check"><input type="checkbox" id="anime-russian-audio" checked> Искать торренты только с русской озвучкой</label>
    </div>
    <div class="modal-foot">
      <button class="btn btn-danger" onclick="deleteAnime(${item.id}, ${esc(JSON.stringify(title))})">${ico('trash', 15)} Удалить</button>
      <button class="btn" onclick="findTorrentsFor(${item.id})">${ico('rss', 15)} Найти торренты</button>
      <button class="btn" onclick="openExternal(this.dataset.url)" data-url="${esc('https://rutracker.org/forum/tracker.php?nm=' + encodeURIComponent(item.title || item.title_english || title))}">${ico('external', 15)} Поиск на RuTracker</button>
      <span class="grow"></span>
      <button class="btn btn-ghost" onclick="closeModal()">Отмена</button>
      <button class="btn btn-primary" onclick="saveAnime(${item.id})">${ico('check', 15)} Сохранить</button>
    </div>
  `);
  const watch = $('#watch-next');
  const fields = ['status', 'progress', 'total', 'score', 'notes'].map(key => $('#ed-' + key));
  const initial = fields.map(field => field.value);
  try {
    const { episode, available, active } = await api(`/api/library/${animeId}/next-file`);
    if (active) {
      watch.textContent = 'Просмотр уже запущен';
    } else if (!available) {
      watch.textContent = `Серия ${episode} не найдена в папках просмотра`;
    } else {
      watch.innerHTML = `${ico('play', 16)} Смотреть серию ${episode}`;
      watch.disabled = false;
      watch.onclick = async () => {
        if (fields.some((field, i) => field.value !== initial[i])) {
          toast('Сохраните изменения перед просмотром');
          return;
        }
        watch.disabled = true;
        try {
          await api(`/api/library/${animeId}/play`, 'POST', { episode });
          if (watch.isConnected && fields.every((field, i) => field.value === initial[i])) closeModal();
        } catch (e) {
          watch.disabled = false;
          toast(e.message, 'error');
        }
      };
    }
  } catch (e) {
    watch.textContent = 'Не удалось проверить папки просмотра';
    watch.title = e.message;
  }
}

function stepEditProgress(delta) {
  const input = $('#ed-progress'); const total = Number($('#ed-total').value || 0);
  let v = Math.max(0, Number(input.value || 0) + delta);
  if (total > 0) v = Math.min(v, total);
  input.value = v;
}

async function saveAnime(animeId) {
  try {
    const payload = {
      list_status: $('#ed-status').value,
      progress: Number($('#ed-progress').value || 0),
      total_episodes: Number($('#ed-total').value || 0),
      score: Number($('#ed-score').value || 0),
      notes: $('#ed-notes').value,
    };
    if (payload.list_status === 'COMPLETED' && payload.total_episodes > 0) payload.progress = payload.total_episodes;
    await api(`/api/library/${animeId}`, 'PUT', payload);
    closeModal(); toast('Сохранено', 'success', 2200);
    refreshCounts();
    if (state.page === 'library') loadLibrary();
  } catch (e) { toast(e.message, 'error'); }
}

async function refreshAnime(animeId) {
  try {
    const res = await api(`/api/library/${animeId}/refresh`, 'POST', {});
    toast(`Данные обновлены: ${displayTitle(res.item)}`, 'success');
    closeModal(); if (state.page === 'library') loadLibrary();
  } catch (e) { toast(e.message, 'error', 6000); }
}

async function deleteAnime(animeId, title) {
  if (!confirm(`Удалить «${title}» из библиотеки? На Shikimori запись останется и вернётся при загрузке списка.`)) return;
  try {
    await api(`/api/library/${animeId}`, 'DELETE');
    closeModal(); toast('Удалено из библиотеки', 'info');
    refreshCounts();
    if (state.page === 'library') loadLibrary();
  } catch (e) { toast(e.message, 'error'); }
}

async function findTorrentsFor(animeId) {
  const russianAudio = $('#anime-russian-audio').checked;
  closeModal();
  toast(state.settings.rutracker_configured
    ? 'Ищу релизы на AniLiberty, RuTor, RuTracker и Nyaa…'
    : 'Ищу релизы на AniLiberty, RuTor и Nyaa…', 'info', 2500);
  try {
    const res = await api(`/api/library/${animeId}/torrents`, 'POST', { russian_audio: russianAudio });
    const r = res.result || {};
    state.torrents.feedId = res.feed_id;
    $('#rel-russian-audio').checked = russianAudio;
    const warnings = r.warnings || [];
    toast(warnings.length
      ? `Найдено релизов: ${r.entries || 0}. Не все источники ответили.`
      : `Найдено релизов: ${r.entries || 0}`, warnings.length ? 'warn' : 'success');
    await go('torrents');
  } catch (e) { toast(e.message, 'error', 7000); }
}

/* ============================================================
   Discover (season charts + search)
   ============================================================ */
function setupYearSelect() {
  const sel = $('#year-select');
  const now = new Date().getFullYear() + 1;
  let html = '';
  for (let y = now; y >= 1990; y--) html += `<option value="${y}">${y}</option>`;
  sel.innerHTML = html;
  const month = new Date().getMonth() + 1;
  state.discover.season = month <= 2 ? 'WINTER' : month <= 5 ? 'SPRING' : month <= 8 ? 'SUMMER' : 'FALL';
  sel.value = String(new Date().getFullYear());
  $('#season-select').value = state.discover.season;
}

function setDiscoverTab(tab) {
  const d = state.discover;
  if (tab === d.tab) return;
  d.tab = tab;
  $('#disc-genre-count').textContent = '';
  ++d.reqId;
  d.items = [];
  d.loadedOnce = false;
  $('#disc-tab-season').classList.toggle('active', tab === 'season');
  $('#disc-tab-search').classList.toggle('active', tab === 'search');
  $('#discover-season-controls').classList.toggle('hidden', tab !== 'season');
  $('#discover-search-controls').classList.toggle('hidden', tab !== 'search');
  $('#disc-refresh').classList.toggle('hidden', tab !== 'season');
  $('#disc-find').classList.toggle('hidden', tab !== 'search');
  if (tab === 'season') loadSeason(1);
  else if (d.query) loadSearch(1, d.query);
  else { $('#disc-grid').innerHTML = emptyDiscover('Введите название', 'Например: Frieren, Apothecary, One Piece'); $('#disc-more').innerHTML = ''; }
}

function emptyDiscover(title, text) {
  return `<div class="empty"><div class="big-ico">${ico('compass', 52)}</div><h3>${esc(title)}</h3><p>${esc(text)}</p></div>`;
}

function discoverSkeleton() {
  return Array.from({ length: 10 }).map(() => `<div class="skeleton"></div>`).join('');
}

async function loadSeason(page = 1) {
  const d = state.discover;
  if (page === 1) {
    d.items = [];
    d.season = $('#season-select').value; d.year = Number($('#year-select').value);
  }
  const reqId = ++d.reqId;
  if (page === 1) { $('#disc-genre-count').textContent = ''; $('#disc-grid').innerHTML = discoverSkeleton(); $('#disc-more').innerHTML = ''; }
  const qs = new URLSearchParams({ season: d.season, year: d.year, page });
  appendGenres(qs, d);
  try {
    const res = await api('/api/anime/season?' + qs.toString());
    if (reqId !== d.reqId) return;
    d.loadedOnce = true; d.page = page; d.hasNext = res.has_next;
    d.items = page === 1 ? res.items : d.items.concat(res.items);
    renderDiscover();
  } catch (e) {
    if (reqId !== d.reqId) return;
    $('#disc-grid').innerHTML = `<div class="empty"><div class="big-ico">${ico('alert', 52)}</div><h3>Не удалось загрузить сезон</h3><p>${esc(e.message)}</p><button class="btn" style="margin-top:8px" onclick="loadSeason(1)">${ico('refresh', 15)} Повторить</button></div>`;
    $('#disc-more').innerHTML = '';
  }
}

async function loadSearch(page = 1, query = '') {
  const d = state.discover;
  const q = page === 1 ? query || $('#disc-search-input').value.trim() : d.query;
  if (q.length < 2) { toast('Введите хотя бы 2 символа', 'warn'); return; }
  d.query = q;
  if (page === 1) d.items = [];
  const reqId = ++d.reqId;
  if (page === 1) { $('#disc-genre-count').textContent = ''; $('#disc-grid').innerHTML = discoverSkeleton(); $('#disc-more').innerHTML = ''; }
  try {
    const qs = new URLSearchParams({ q, page });
    appendGenres(qs, d);
    const res = await api('/api/anime/search?' + qs.toString());
    if (reqId !== d.reqId) return;
    d.page = page; d.hasNext = res.has_next;
    d.items = page === 1 ? res.items : d.items.concat(res.items);
    if (page === 1 && !res.has_next && !res.items.length) toast(`По запросу «${q}» ничего не найдено`, 'info');
    renderDiscover();
  } catch (e) {
    if (reqId !== d.reqId) return;
    $('#disc-grid').innerHTML = `<div class="empty"><div class="big-ico">${ico('alert', 52)}</div><h3>Ошибка поиска</h3><p>${esc(e.message)}</p></div>`;
    $('#disc-more').innerHTML = '';
  }
}

function sortedDiscoverItems({ items, sort, order }) {
  // Keep the API's popularity order intact when merging subsequent pages.
  const rows = items.slice();
  if (sort === 'popularity') return order === 'asc' ? rows.reverse() : rows;
  if (sort === 'title') {
    rows.sort((a, b) => {
      const left = displayTitle(a).trim().toLowerCase();
      const right = displayTitle(b).trim().toLowerCase();
      return left < right ? -1 : left > right ? 1 : 0;
    });
  } else if (sort === 'aired_on') {
    rows.sort((a, b) => (a.aired_on || '').localeCompare(b.aired_on || ''));
  } else {
    const key = sort === 'episodes' ? 'total_episodes' : 'average_score';
    rows.sort((a, b) => (Number(a[key]) || 0) - (Number(b[key]) || 0));
  }
  return order === 'desc' ? rows.reverse() : rows;
}

function renderDiscover() {
  const d = state.discover;
  const grid = $('#disc-grid');
  $('#disc-genre-count').textContent = `Найдено ${d.items.length}`;
  if (d.items.length) grid.innerHTML = sortedDiscoverItems(d).map(discoverCard).join('');
  else grid.innerHTML = d.hasNext
    ? emptyDiscover('На загруженных страницах совпадений нет', 'Нажмите «Показать ещё», чтобы продолжить поиск')
    : emptyDiscover('Ничего не найдено', 'Попробуйте другой сезон, жанр или запрос');
  $('#disc-more').innerHTML = d.hasNext
    ? `<button class="btn" onclick="${d.tab === 'season' ? `loadSeason(${d.page + 1})` : `loadSearch(${d.page + 1})`}">Показать ещё</button>` : '';
}

function discoverCard(a) {
  const title = displayTitle(a);
  const score = a.average_score ? String(a.average_score) : '';
  const fab = a.in_library
    ? `<button class="add-fab in" title="Уже в библиотеке" onclick="event.stopPropagation();openAnime(${a.local_id})">${ico('check', 18)}</button>`
    : `<button class="add-fab" title="Добавить в библиотеку" onclick="event.stopPropagation();addFromService(${a.service_id})">${ico('plus', 18)}</button>`;
  return `<div class="anime-card" onclick="openDiscoverDetails(${a.service_id})" title="${esc(title)}">
    <div class="card-cover-wrap">
      ${coverImg(a.cover, title, 'card-cover')}
      <div class="cover-shade"></div>
      ${score ? `<div class="card-score">★ ${esc(score)}</div>` : ''}
      ${a.in_library ? `<div class="in-lib-chip">В списке</div>` : ''}
      ${fab}
    </div>
    <div class="card-body">
      <div class="card-title">${esc(title)}</div>
      <div class="card-meta"><span>${esc(a.format || '')}</span><span>${esc([a.season_year || '', a.total_episodes ? a.total_episodes + ' эп.' : ''].filter(Boolean).join(' • '))}</span></div>
    </div>
  </div>`;
}

async function addFromService(serviceId, status) {
  try {
    const res = await api('/api/library/from-service', 'POST', { service_id: serviceId, list_status: status || state.settings.start_status || 'PLANNED' });
    const item = res.item;
    if (!res.existing) toast(`Добавлено: ${displayTitle(item)} — ${STATUS_LABEL[item.list_status]}`, 'success');
    const d = state.discover;
    d.items.forEach((x) => { if (x.service_id === serviceId) { x.in_library = true; x.local_id = item.id; } });
    if (state.page === 'discover') renderDiscover();
    refreshCounts();
    return item;
  } catch (e) { toast(e.message, 'error'); return null; }
}

async function openDiscoverDetails(serviceId) {
  openModal(`<div class="modal-head"><div><h2>Загрузка…</h2></div><button class="modal-close" onclick="closeModal()">${ico('x', 20)}</button></div>
    <div class="modal-body"><div class="skeleton" style="aspect-ratio:auto;height:260px"></div></div>`);
  let m;
  try { m = await api(`/api/anime/details/${serviceId}`); }
  catch (e) { openModal(`<div class="modal-head"><h2>Не удалось загрузить</h2><button class="modal-close" onclick="closeModal()">${ico('x', 20)}</button></div><div class="modal-body"><p>${esc(e.message)}</p></div>`); return; }
  const title = displayTitle(m);
  const alt = [m.title_english, m.title_native, ...(m.synonyms || [])].filter(Boolean).filter((x) => x !== title).slice(0, 3).join(' • ');
  const chips = [
    m.format && `<span class="pill violet">${esc(m.format)}</span>`,
    m.average_score && `<span class="pill warn">★ ${m.average_score}</span>`,
    m.season_year && `<span class="pill">${esc(m.season_year)}${m.season ? ' • ' + esc(SEASON_LABEL[m.season] || m.season) : ''}</span>`,
    `<span class="pill">${m.total_episodes ? esc(m.total_episodes) + ' эп.' : '? эп.'}${m.duration ? ' • ' + m.duration + ' мин' : ''}</span>`,
    ...(m.genres || []).map((g) => `<span class="pill">${esc(g)}</span>`),
  ].filter(Boolean).join('');
  const relations = (m.relations || []).map((r) =>
    `<button class="rel-chip" onclick="openDiscoverDetails(${r.id})">${r.cover ? `<img src="${esc(r.cover)}" alt="">` : ''}<span>${esc(r.title)}</span><small>${esc(r.relation || '')}</small></button>`).join('');
  const recs = (m.recommendations || []).slice(0, 8).map((r) =>
    `<div class="rec-card" onclick="openDiscoverDetails(${r.id})" title="${esc(r.title)}"><img src="${esc(r.cover)}" alt="" loading="lazy"><span>${esc(r.title)}</span></div>`).join('');
  const addBlock = m.in_library
    ? `<div class="note ok"><b>Уже в библиотеке:</b> ${esc(STATUS_LABEL[m.local_status] || m.local_status)} • ${m.local_progress || 0} эп.</div>
       <button class="btn btn-primary" onclick="closeModal();openAnime(${m.local_id})">${ico('library', 16)} Открыть в библиотеке</button>`
    : `<div class="field"><label>Добавить со статусом</label>
          <select id="disc-add-status" class="select" style="width:auto">${['WATCHING', 'COMPLETED', 'ON_HOLD', 'DROPPED', 'PLANNED'].map((s) => `<option value="${s}" ${s === (state.settings.start_status || 'PLANNED') ? 'selected' : ''}>${STATUS_LABEL[s]}</option>`).join('')}</select>
       </div>
       <button class="btn btn-primary" onclick="addFromDetails(${m.service_id})">${ico('plus', 16)} Добавить в библиотеку</button>`;

  openModal(`
    <div class="modal-head">
      <div><h2>${esc(title)}</h2><p>${esc(alt)}</p></div>
      <button class="modal-close" onclick="closeModal()">${ico('x', 20)}</button>
    </div>
    <div class="modal-body">
      <div class="detail-hero">
        ${coverImg(m.cover, title, 'detail-cover')}
        <div class="detail-meta">
          <div class="chips">${chips}</div>
          <div class="detail-desc">${esc(m.description || 'Описание отсутствует.')}</div>
          <div class="btn-row" style="margin-top:auto">${addBlock}
            <button class="btn btn-ghost" onclick="openShikimori(${m.service_id})">${ico('external', 15)} Shikimori</button>
          </div>
        </div>
      </div>
      ${relations ? `<div><div class="section-title">Связанные тайтлы</div><div class="rel-chips" style="margin-top:8px">${relations}</div></div>` : ''}
      ${recs ? `<div><div class="section-title">Рекомендации</div><div class="rec-grid" style="margin-top:8px">${recs}</div></div>` : ''}
    </div>
  `);
}

async function addFromDetails(serviceId) {
  const status = $('#disc-add-status') ? $('#disc-add-status').value : undefined;
  const item = await addFromService(serviceId, status);
  if (item) { closeModal(); }
}

/* ============================================================
   Torrents
   ============================================================ */
async function loadFeeds() {
  try {
    const res = await api('/api/feeds');
    state.torrents.feeds = res.items || [];
    renderFeeds();
  } catch (e) { $('#feeds-list').innerHTML = `<div class="feed-error">${esc(e.message)}</div>`; }
}

function renderFeeds() {
  const box = $('#feeds-list');
  const feeds = state.torrents.feeds;
  if (!feeds.length) {
    box.innerHTML = `<div class="note">Лент пока нет. Добавьте Nyaa RSS или любую свою ленту — например, <span class="mono">https://nyaa.si/?page=rss&amp;c=1_0&amp;f=0</span></div>`;
    return;
  }
  const animeNames = {};
  state.library.forEach((a) => { animeNames[a.id] = a.title; });
  box.innerHTML = feeds.map((f) => {
    const filters = f.filters || {};
    const bits = [];
    if (filters.include && filters.include.length) bits.push('вкл: ' + filters.include.join(', '));
    if (filters.exclude && filters.exclude.length) bits.push('искл: ' + filters.exclude.join(', '));
    if (filters.min_seeders) bits.push('сиды ≥ ' + filters.min_seeders);
    if (filters.exclude_batch) bits.push('без батчей');
    if (filters.russian_audio) bits.push('русская озвучка');
    return `<div class="feed-card">
      <div class="feed-top">
        <span class="feed-name" title="${esc(f.name)}">${esc(f.name)}</span>
        <span class="pill ${f.enabled ? 'ok' : ''}">${f.enabled ? 'вкл' : 'выкл'}</span>
      </div>
      <div class="feed-url mono" title="${esc(f.url)}">${esc(f.url)}</div>
      <div class="feed-meta">
        <span>${f.last_fetch ? 'обновлено ' + esc(timeAgo(f.last_fetch)) : 'ещё не обновлялась'}</span>
        ${bits.length ? `<span class="pill violet">${esc(bits.join(' • '))}</span>` : ''}
        ${f.anime_id ? `<span class="pill">для тайтла</span>` : ''}
      </div>
      ${f.last_error ? `<div class="feed-error">⚠ ${esc(f.last_error)}</div>` : ''}
      <div class="feed-actions">
        <button class="btn btn-sm" onclick="fetchFeed(${f.id})">${ico('refresh', 13)} Обновить</button>
        <button class="btn btn-sm btn-ghost" onclick="openFeedModal(${f.id})">${ico('edit', 13)} Изменить</button>
        <span class="grow"></span>
        <button class="btn btn-sm btn-danger" onclick="deleteFeed(${f.id})">${ico('trash', 13)}</button>
      </div>
    </div>`;
  }).join('');
}

function openFeedModal(feedId) {
  const feed = feedId ? state.torrents.feeds.find((f) => f.id === feedId) : null;
  const filters = (feed && feed.filters) || {};
  openModal(`
    <div class="modal-head">
      <div><h2>${feed ? 'Изменить ленту' : 'Новая RSS-лента'}</h2><p>Любая RSS-лента с релизами: Nyaa, AniDex, SubsPlease или своя</p></div>
      <button class="modal-close" onclick="closeModal()">${ico('x', 20)}</button>
    </div>
    <div class="modal-body">
      <div class="field"><label>Название</label><input id="feed-name" class="input" value="${esc(feed ? feed.name : '')}" placeholder="Например: Nyaa — Frieren"></div>
      <div class="field"><label>URL RSS</label><input id="feed-url" class="input mono" value="${esc(feed ? feed.url : 'https://nyaa.si/?page=rss&c=1_0&f=0')}" placeholder="https://nyaa.si/?page=rss&c=1_0&f=0"></div>
      <div class="form-grid">
        <div class="field"><label>Обязательные слова (через запятую)</label><input id="feed-include" class="input" value="${esc((filters.include || []).join(', '))}" placeholder="1080p, HEVC"></div>
        <div class="field"><label>Исключить слова</label><input id="feed-exclude" class="input" value="${esc((filters.exclude || []).join(', '))}" placeholder="RAW, DVD"></div>
        <div class="field"><label>Минимум сидов</label><input id="feed-seeders" class="input" type="number" min="0" value="${Number(filters.min_seeders || 0)}"></div>
        <div class="field" style="justify-content:flex-end"><label class="check" style="text-transform:none;letter-spacing:0;font-size:13px"><input type="checkbox" id="feed-nobatch" ${filters.exclude_batch ? 'checked' : ''}> Исключать батчи (01–12)</label></div>
      </div>
      <label class="check"><input type="checkbox" id="feed-russian-audio" ${filters.russian_audio ? 'checked' : ''}> Только русская озвучка</label>
      ${feed ? `<label class="check"><input type="checkbox" id="feed-enabled" ${feed.enabled ? 'checked' : ''}> Лента включена</label>` : ''}
      <div class="note">Для конкретного аниме проще открыть его карточку → «Найти торренты»: лента с поисковым запросом создастся автоматически.</div>
    </div>
    <div class="modal-foot">
      <button class="btn btn-ghost" onclick="closeModal()">Отмена</button>
      <button class="btn btn-primary" onclick="saveFeed(${feed ? feed.id : 'null'})">${ico('check', 15)} Сохранить</button>
    </div>
  `, true);
}

async function saveFeed(feedId) {
  const splitList = (v) => String(v || '').split(',').map((s) => s.trim()).filter(Boolean);
  const payload = {
    name: ($('#feed-name').value || '').trim() || 'Лента',
    url: ($('#feed-url').value || '').trim(),
    filters: {
      include: splitList($('#feed-include').value),
      exclude: splitList($('#feed-exclude').value),
      min_seeders: Number($('#feed-seeders').value || 0),
      exclude_batch: $('#feed-nobatch').checked,
      russian_audio: $('#feed-russian-audio').checked,
    },
  };
  try {
    if (feedId) {
      payload.enabled = $('#feed-enabled') ? $('#feed-enabled').checked : true;
      await api(`/api/feeds/${feedId}`, 'PUT', payload);
      toast('Лента обновлена', 'success', 2200);
    } else {
      await api('/api/feeds', 'POST', payload);
      toast('Лента добавлена', 'success', 2200);
    }
    closeModal();
    await Promise.all([loadFeeds(), loadReleases()]);
  } catch (e) { toast(e.message, 'error', 6000); }
}

async function fetchFeed(feedId) {
  try {
    const res = await api(`/api/feeds/${feedId}/fetch`, 'POST', {});
    const r = res.result || {};
    toast(`Лента обновлена: записей ${r.entries || 0}, новых ${r.new || 0}`, r.new ? 'success' : 'info', 3200);
    await Promise.all([loadFeeds(), loadReleases()]);
  } catch (e) { toast(e.message, 'error', 7000); await loadFeeds(); }
}

async function fetchAllFeeds() {
  toast('Обновляю все ленты…', 'info', 2500);
  try {
    const res = await api('/api/feeds/fetch-all', 'POST', {});
    const results = res.results || [];
    const fresh = results.reduce((s, r) => s + (r.new || 0), 0);
    const errors = res.errors || [];
    if (errors.length) toast(`Обновлено лент: ${results.length}, ошибок: ${errors.length}. Новых релизов: ${fresh}`, 'warn', 6000);
    else toast(`Готово: новых релизов ${fresh}`, 'success');
    await Promise.all([loadFeeds(), loadReleases()]);
  } catch (e) { toast(e.message, 'error', 6000); }
}

async function deleteFeed(feedId) {
  const feed = state.torrents.feeds.find((f) => f.id === feedId);
  if (!confirm(`Удалить ленту «${feed ? feed.name : feedId}» и её релизы?`)) return;
  try {
    await api(`/api/feeds/${feedId}`, 'DELETE');
    if (state.torrents.feedId === feedId) state.torrents.feedId = null;
    toast('Лента удалена', 'info', 2200);
    await Promise.all([loadFeeds(), loadReleases()]);
  } catch (e) { toast(e.message, 'error'); }
}

let releasesRequest = 0;
async function loadReleases() {
  const requestId = ++releasesRequest;
  const t = state.torrents;
  $('#rel-clear-feed').classList.toggle('hidden', t.feedId === null);
  try {
    const query = new URLSearchParams({
      only_matched: String(t.onlyMatched),
      russian_audio: String($('#rel-russian-audio').checked),
    });
    if (t.feedId !== null) query.set('feed_id', t.feedId);
    const res = await api('/api/releases?' + query);
    if (requestId !== releasesRequest) return;
    t.releases = res.items || [];
    renderReleases();
  } catch (e) {
    if (requestId === releasesRequest) $('#releases-table').innerHTML = `<div class="rel-empty">${esc(e.message)}</div>`;
  }
}

function renderReleases() {
  const box = $('#releases-table');
  const items = state.torrents.releases;
  $('#rel-count').textContent = items.length ? `Показано ${items.length} релизов` : '';
  if (!items.length) {
    box.innerHTML = `<div class="rel-empty">${$('#rel-russian-audio').checked
      ? 'В выбранных лентах нет релизов с пометкой о русской озвучке.'
      : 'Релизов нет. Нажмите «Обновить ленты» или добавьте RSS-ленту.'}</div>`;
    return;
  }
  const rows = items.map((r) => {
    const seederText = r.seeders >= 0 ? String(r.seeders) : '—';
    const seederClass = r.seeders >= 10 ? 'ok' : r.seeders >= 0 ? 'warn' : '';
    const badges = [
      r.source ? `<span class="pill">${esc(r.source)}</span>` : '',
      r.downloaded ? `<span class="pill ok">скачано</span>` : '',
      r.has_local ? `<span class="pill violet">уже есть локально</span>` : '',
      r.is_special ? `<span class="pill">спешл</span>` : '',
    ].filter(Boolean).join(' ');
    return `<div class="rel-row">
      <div class="rel-title"><div class="rel-title-text" title="${esc(r.title)}">${esc(r.title)}</div><div style="margin-top:3px">${badges}</div></div>
      <div class="rel-anime" title="${esc(r.anime_title || '')}">${r.anime_title ? esc(displayTitle({ title: r.anime_title, title_english: '' })) : '<span class="muted">—</span>'}</div>
      <div>${r.episode != null ? (r.is_special ? 'SP' : 'эп. ' + r.episode) : '<span class="muted">—</span>'}</div>
      <div class="rel-size"><span class="pill">${esc(r.size || '—')}</span></div>
      <div><span class="pill ${seederClass}">↑ ${seederText}</span></div>
      <div class="rel-actions">
        ${r.page_url ? `<button class="btn btn-sm ${r.torrent_url ? 'btn-icon' : ''}" title="Открыть страницу раздачи" onclick="openExternal(this.dataset.url)" data-url="${esc(r.page_url)}">${ico('external', 14)}${r.torrent_url ? '' : ' Открыть'}</button>` : ''}
        ${r.torrent_url ? `<button class="btn btn-sm btn-primary" onclick="downloadRelease(${r.id})">${ico('download', 13)} Скачать</button>` : ''}
      </div>
    </div>`;
  }).join('');
  box.innerHTML = `<div class="rel-row head"><div>Релиз</div><div>Аниме</div><div>Серия</div><div class="rel-size">Размер</div><div>Сиды</div><div style="text-align:right">Действия</div></div>` + rows;
}

function openExternal(url) {
  api('/api/system/open-url', 'POST', { url }).catch((e) => toast(e.message, 'error'));
}

async function downloadRelease(releaseId) {
  try {
    const res = await api(`/api/releases/${releaseId}/download`, 'POST', {});
    if (res.magnet) toast('Magnet opened in torrent client', 'success', 6000);
    else toast(`.torrent сохранён: ${res.path}${res.opened ? ' (открыт в торрент-клиенте)' : ''}`, 'success', 6000);
    loadReleases();
  } catch (e) { toast(e.message, 'error', 7000); }
}

/* ============================================================
   Settings
   ============================================================ */
function renderEnrichProgress(p) {
  if (!p || !p.total) return '';
  const done = p.done || 0; const pct = Math.round(done / p.total * 100);
  return `<div class="set-col">
    <div class="kv"><span>Сопоставление с Shikimori${p.title ? ': ' + esc(p.title) : ''}</span><span>${done} / ${p.total}</span></div>
    <div class="progress"><i style="width:${pct}%"></i></div>
  </div>`;
}

async function copyShikimoriValue(value) {
  try {
    await navigator.clipboard.writeText(value);
  } catch {
    const field = document.createElement('textarea');
    field.value = value;
    field.readOnly = true;
    field.style.cssText = 'position:fixed;top:0;opacity:0';
    const previous = document.activeElement;
    document.body.appendChild(field);
    try {
      field.select();
      if (!document.execCommand('copy')) throw new Error('Copy failed');
    } catch {
      toast('Не удалось скопировать. Выделите текст и нажмите Ctrl+C');
      return;
    } finally {
      field.remove();
      previous?.focus({ preventScroll: true });
    }
  }
  toast('Скопировано в буфер обмена');
}

function renderSettings() {
  const s = state.settings; const b = state.bootstrap || {};
  const players = b.players || [];
  const lastSync = b.last_sync;
  const syncInfo = lastSync
    ? (lastSync.ok ? `Последняя синхронизация: ${timeAgo(lastSync.ts)}` : `Последняя синхронизация: ошибка — ${lastSync.error || ''}`)
    : (s.shikimori_last_sync ? `Последняя синхронизация: ${esc(fmtDate(s.shikimori_last_sync))}` : 'Синхронизация ещё не выполнялась');

  const accountHtml = s.shikimori_token ? `
    <div class="set-row">
      <div style="display:flex;gap:12px;align-items:center">
        <div class="avatar-circle">${esc((s.shikimori_user || 'S').slice(0, 1).toUpperCase())}</div>
        <div class="lbl"><b>${esc(s.shikimori_user || 'Shikimori пользователь')}</b><small>${syncInfo}</small></div>
      </div>
      <span class="pill ok">подключён</span>
    </div>
    <div class="btn-row">
      <button class="btn btn-primary" ${state.syncRunning ? 'disabled' : ''} onclick="runSync('full')">${ico('refresh', 15)} Полная синхронизация</button>
      <button class="btn" ${state.syncRunning ? 'disabled' : ''} onclick="runSync('pull')">${ico('download', 15)} Загрузить из Shikimori</button>
      <button class="btn" ${state.syncRunning ? 'disabled' : ''} onclick="runSync('push')">${ico('upload', 15)} Отправить в Shikimori</button>
      <button class="btn btn-ghost" onclick="logoutShikimori()">Выйти</button>
    </div>
    <div id="sync-status" class="note">${state.syncRunning ? 'Синхронизация выполняется…' : 'Полная синхронизация загружает список из Shikimori, затем отправляет локальные изменения. Черновики (изменённые локально) не перезаписываются сервером.'}</div>
  ` : `
    <div class="note"><b>Как войти:</b><br>
      1. Создайте приложение на<br>
      <code class="mono">https://shikimori.io/oauth/applications</code>
      <button type="button" class="btn btn-sm oauth-copy" aria-label="Копировать URL приложения" onclick="copyShikimoriValue(this.previousElementSibling.textContent)">Копировать</button><br>
      Укажите Redirect URI<br>
      <code class="mono">urn:ietf:wg:oauth:2.0:oob</code>
      <button type="button" class="btn btn-sm oauth-copy" aria-label="Копировать Redirect URI" onclick="copyShikimoriValue(this.previousElementSibling.textContent)">Копировать</button><br>
      2. Введите ниже <b>Client ID</b> и <b>Client Secret</b>.<br>
      3. Нажмите «Открыть Shikimori» — разрешите доступ приложению.<br>
      4. Скопируйте выданный <b>код</b> и вставьте его в поле «Код авторизации».</div>
    <div class="field"><label>Client ID</label>
      <input id="shikimori-client-id-input" class="input mono" value="${esc(s.shikimori_client_id || '')}" placeholder="Client ID приложения Shikimori" autocomplete="off">
    </div>
    <div class="field"><label>Client Secret</label>
      <input id="shikimori-client-secret-input" class="input mono" type="password" placeholder="Client Secret приложения Shikimori" autocomplete="off">
    </div>
    <div class="btn-row">
      <button class="btn" onclick="openShikimoriAuth()">${ico('external', 15)} Открыть Shikimori</button>
      <button class="btn btn-ghost" onclick="openExternal('https://shikimori.io/oauth/applications')">${ico('globe', 15)} Создать приложение</button>
    </div>
    <div class="field"><label>Код авторизации</label>
      <div style="display:flex;gap:8px">
        <input id="shikimori-token-input" class="input grow mono" placeholder="Вставьте код авторизации…" autocomplete="off">
        <button class="btn btn-primary" onclick="loginShikimori()">Войти</button>
      </div>
    </div>
  `;
  const html = `
    <div class="set-card">
      <h3><span class="ico">${ico('users', 16)}</span> Аккаунт Shikimori</h3>
      <div class="set-desc">Полная синхронизация списка: прогресс, статусы, оценки и заметки</div>
      <div id="sync-root">${accountHtml}</div>
      ${toggleRow('auto_push_shikimori', 'Автоотправка прогресса', 'После отметки серии отправлять изменения этого тайтла в Shikimori в фоновом режиме', s.auto_push_shikimori ?? true)}
      <div class="note">Полная синхронизация выполняется вручную. Удаление действует только на этом компьютере.</div>
    </div>

    <div class="set-card">
      <h3><span class="ico">${ico('monitor', 16)}</span> Интерфейс</h3>
      ${themePicker()}
      <div class="set-row"><div class="lbl"><b>Язык названий</b><small>Ромадзи или английское название</small></div>
        <div class="ctl"><select class="select" onchange="saveSettingFromEl(this,'title_language','text',true)">
          <option value="romaji" ${s.title_language !== 'english' ? 'selected' : ''}>Русский</option>
          <option value="english" ${s.title_language === 'english' ? 'selected' : ''}>Ромадзи</option>
        </select></div>
      </div>
      <div class="set-row"><div class="lbl"><b>Статус при добавлении</b><small>Какой статус ставится новым тайтлам</small></div>
        <div class="ctl"><select class="select" onchange="saveSettingFromEl(this,'start_status','text',true)">
          ${['PLANNED', 'WATCHING', 'COMPLETED', 'ON_HOLD', 'DROPPED'].map((st) => `<option value="${st}" ${s.start_status === st ? 'selected' : ''}>${STATUS_LABEL[st]}</option>`).join('')}
        </select></div>
      </div>
    </div>

    <div class="set-card">
      <h3><span class="ico">${ico('eye', 16)}</span> Детектор просмотра</h3>
      <div class="set-desc">Автоматически определяет, что вы смотрите, и обновляет прогресс</div>
      ${toggleRow('detect_enabled', 'Включить детектор', 'Опрос медиаплееров и браузеров в фоне', s.detect_enabled)}
      ${toggleRow('auto_scrobble', 'Авто-скробблинг', 'Отмечать распознанную серию после 10 минут просмотра', s.auto_scrobble)}
      ${toggleRow('auto_add_detected', 'Добавлять новые тайтлы', 'Если файла нет в библиотеке — найти на Shikimori и добавить', s.auto_add_detected)}
      <div class="set-col">
        <div class="kv"><span>Запущенные плееры</span><span id="players-refresh"><button class="btn btn-sm btn-ghost" onclick="refreshPlayers()">${ico('refresh', 13)} Обновить</button></span></div>
        <div id="players-list" class="chips">${players.length ? players.map((p) => `<span class="pill violet">${esc(p.name)}${p.title ? ' • ' + esc(p.title.slice(0, 36)) : ''}</span>`).join('') : '<span class="muted small">Не запущено ни одного поддерживаемого плеера</span>'}</div>
        <small class="muted">Поддерживаются: VLC, mpv, MPC-HC/BE, PotPlayer, Kodi, SMPlayer, Zoom Player; браузеры — на официальных стримингах.</small>
      </div>
      <div class="set-col">
        <div class="kv"><span>Папки наблюдения (по одной в строке)</span></div>
        <textarea id="watch-folders" class="input mono" rows="2" placeholder="D:\\Anime">${esc((s.watch_folders || []).join('\n'))}</textarea>
        <div class="btn-row">
          <button class="btn btn-sm" onclick="saveWatchFolders()">Сохранить папки</button>
          <div class="btn-row" id="watch-folder-actions"></div>
        </div>
      </div>
      <div class="set-col">
        <div class="kv"><span>Проверка распознавания</span></div>
        <div style="display:flex;gap:8px">
          <input id="parser-test-input" class="input grow mono" placeholder="[SubsPlease] Sousou no Frieren - 12 (1080p).mkv" onkeydown="if(event.key==='Enter') testParser()">
          <button class="btn" onclick="testParser()">Проверить</button>
        </div>
        <div id="parser-test-result"></div>
      </div>
    </div>

    <div class="set-card">
      <h3><span class="ico">${ico('rss', 16)}</span> Торренты</h3>
      <div class="set-desc">Куда сохранять .torrent и как часто обновлять ленты</div>
      <div class="field"><label>Папка для .torrent</label>
        <div style="display:flex;gap:8px">
          <input id="torrent-dir" class="input grow mono" value="${esc(s.torrent_dir || '')}">
          <button class="btn" onclick="saveTorrentDir()">Сохранить</button>
          <button class="btn btn-ghost" onclick="openFolder($('#torrent-dir').value)">${ico('folder', 15)}</button>
        </div>
      </div>
      ${toggleRow('torrent_auto_open', 'Открывать торрент-клиентом', 'Автоматически открывать скачанный .torrent (только проверенные домены)', s.torrent_auto_open)}
      <div class="set-row"><div class="lbl"><b>Интервал обновления лент</b><small>В минутах, не менее 5</small></div>
        <div class="ctl"><input class="input" style="width:80px" type="number" min="5" max="720" value="${Number(s.torrent_refresh_minutes || 20)}" onchange="saveSettingFromEl(this,'torrent_refresh_minutes','number')"></div>
      </div>
      <div class="field">
        <label for="rutracker-torznab">RuTracker через Jackett ${s.rutracker_configured ? '· настроен' : ''}</label>
        <div class="note">Добавьте RuTracker в локальный Jackett. Вставьте адрес из Copy Torznab Feed и API Key из Jackett.</div>
        <input id="rutracker-torznab" class="input mono" autocomplete="off" placeholder="Локальный адрес Torznab">
        <input id="rutracker-api-key" class="input mono" type="password" autocomplete="off" placeholder="API Key Jackett">
        <div class="btn-row">
          <button class="btn" onclick="saveRuTracker(false)">Сохранить</button>
          ${s.rutracker_configured ? '<button class="btn btn-ghost" onclick="saveRuTracker(true)">Отключить RuTracker</button>' : ''}
        </div>
      </div>
    </div>

    <div class="set-card">
      <h3><span class="ico">${ico('database', 16)}</span> Данные и резервные копии</h3>
      <div class="set-desc">Экспорт в формате MyAnimeList XML и JSON, импорт списков</div>
      <div class="btn-row">
        <button class="btn" onclick="saveExport('xml')">${ico('download', 15)} Экспорт MAL XML</button>
        <button class="btn" onclick="saveExport('json')">${ico('download', 15)} Экспорт JSON</button>
      </div>
      <div class="btn-row">
        <label class="btn" style="position:relative;overflow:hidden">${ico('upload', 15)} Импорт MAL XML
          <input type="file" accept=".xml,.txt" style="position:absolute;inset:0;opacity:0;cursor:pointer" onchange="importFile(this, 'mal')">
        </label>
        <label class="btn" style="position:relative;overflow:hidden">${ico('upload', 15)} Импорт JSON
          <input type="file" accept=".json,.txt" style="position:absolute;inset:0;opacity:0;cursor:pointer" onchange="importFile(this, 'json')">
        </label>
      </div>
      <div id="enrich-progress">${state.enrich ? renderEnrichProgress(state.enrich) : ''}</div>
      <div class="btn-row"><button id="refresh-all-genres" class="btn" onclick="refreshAllGenres()">Обновить все жанры</button></div>
      <div id="genre-job-status" class="muted small" role="status"></div>
      <div class="kv"><span>Папка данных</span><span class="mono" style="word-break:break-all;text-align:right">${esc(b.data_dir || '')}</span></div>
      <div class="btn-row"><button class="btn btn-ghost btn-sm" onclick="openFolder(state.bootstrap.data_dir)">${ico('folder', 14)} Открыть папку данных</button></div>
      <div class="note">Экспорт сохраняется на рабочем столе или в папке данных. Библиотека и настройки хранятся в library.json.</div>
    </div>

    <div class="set-card wide">
      <h3><span class="ico">${ico('shield', 16)}</span> О программе</h3><div class="set-desc">TaigaRust ${esc(b.version)} • Tauri 2 • WebView2 • Shikimori</div><div class="section-title">Журнал событий</div>
      <div class="fix-list" style="max-height:180px;overflow-y:auto">
        ${(state.activity || []).slice(0, 12).map((a) => `<div class="kv"><span class="mono">${esc(fmtDate(a.ts))}</span><span style="text-align:right">${esc(a.message)}</span></div>`).join('') || '<span class="muted small">Событий пока нет</span>'}
      </div>
    </div>
  `;
  const root = $('#settings-root');
  if (!root) return;
  root.innerHTML = html;
  renderWatchFolderActions();
  iconify(root);
  renderGenreJob();
}

function toggleRow(key, title, subtitle, checked) {
  return `<div class="set-row">
    <div class="lbl"><b>${esc(title)}</b><small>${esc(subtitle)}</small></div>
    <label class="switch"><input type="checkbox" data-key="${key}" data-type="bool" ${checked ? 'checked' : ''} onchange="saveSettingFromEl(this,'${key}','bool')"><i></i></label>
  </div>`;
}

async function saveSettingFromEl(el, key, type, apply = false) {
  let value;
  if (type === 'bool') value = el.checked;
  else if (type === 'number') value = Number(el.value || 0);
  else value = el.value;
  try {
    const res = await api('/api/settings', 'PUT', { [key]: value });
    state.settings = res.settings || state.settings;
    if (apply) applyTheme();
  } catch (e) { toast(e.message, 'error'); }
}

function renderWatchFolderActions() {
  const actions = $('#watch-folder-actions');
  if (!actions) return;
  const folders = (state.settings.watch_folders || []).map(path => path.trim()).filter(Boolean);
  actions.replaceChildren();
  if (!folders.length) {
    actions.innerHTML = '<span title="Сначала укажите папку просмотра"><button class="btn btn-sm" disabled>Открыть папку</button></span>';
    return;
  }
  folders.forEach((path, index) => {
    const button = document.createElement('button');
    button.className = 'btn btn-sm';
    button.textContent = folders.length > 1 ? `Открыть папку ${index + 1}` : 'Открыть папку';
    button.title = path;
    button.onclick = () => openFolder(path);
    actions.append(button);
  });
}

async function saveWatchFolders() {
  const lines = $('#watch-folders').value.split('\n').map((s) => s.trim()).filter(Boolean);
  try {
    await api('/api/settings', 'PUT', { watch_folders: lines });
    state.settings.watch_folders = lines;
    renderWatchFolderActions();
    toast('Папки наблюдения сохранены', 'success', 2200);
  } catch (e) { toast(e.message, 'error'); }
}

async function saveRuTracker(disconnect) {
  const payload = disconnect ? { disconnect: true } : {
    url: $('#rutracker-torznab').value.trim(),
    key: $('#rutracker-api-key').value.trim(),
  };
  try {
    const res = await api('/api/rutracker', 'PUT', payload);
    state.settings.rutracker_configured = res.configured;
    renderSettings();
    toast(res.configured ? 'Настройки RuTracker сохранены' : 'RuTracker отключён', 'success');
  } catch (e) { toast(e.message, 'error'); }
}

async function saveTorrentDir() {
  try {
    const res = await api('/api/settings', 'PUT', { torrent_dir: $('#torrent-dir').value.trim() });
    state.settings = res.settings;
    toast('Папка сохранена', 'success', 2200);
  } catch (e) { toast(e.message, 'error'); }
}

function openFolder(path) {
  api('/api/system/open-folder', 'POST', { path }).catch((e) => toast(e.message, 'error'));
}

async function openShikimoriAuth() {
  const cid = ($('#shikimori-client-id-input')?.value || '').trim() ; if (!cid) return toast('Введите Client ID','warn');
  const url = `https://shikimori.io/oauth/authorize?client_id=${encodeURIComponent(cid)}&redirect_uri=urn%3Aietf%3Awg%3Aoauth%3A2.0%3Aoob&response_type=code&scope=user_rates`;
  openExternal(url);
}

async function loginShikimori() {
  const input = $('#shikimori-token-input');
  const value = (input.value || '').trim();
  const clientId = ($('#shikimori-client-id-input')?.value || '').trim();
  const clientSecret = ($('#shikimori-client-secret-input')?.value || '').trim();
  if (!value) { toast('Вставьте код авторизации', 'warn'); return; }
  toast('Проверяю код авторизации…', 'info', 2000);
  try {
    const res = await api('/api/sync/shikimori/login', 'POST', { code: value, client_id: clientId, client_secret: clientSecret });
    state.settings.shikimori_token = 'set';
    state.settings.shikimori_user = res.user;
    state.settings.shikimori_client_id = clientId;
    toast(`Добро пожаловать, ${res.user}!`, 'success');
    syncPill();
    await refreshBootstrap();
    renderSettings();
  } catch (e) { toast(e.message, 'error', 7000); }
}

async function logoutShikimori() {
  try {
    await api('/api/sync/shikimori/logout', 'POST', {});
    state.settings.shikimori_token = '';
    state.settings.shikimori_user = '';
    syncPill();
    toast('Аккаунт Shikimori отключён', 'info');
    await refreshBootstrap(); renderSettings();
  } catch (e) { toast(e.message, 'error'); }
}

async function runSync(mode) {
  if (state.syncRunning) return;
  if (!state.settings.shikimori_token) {
    await go('settings');
    $('#shikimori-client-id-input')?.focus();
    return;
  }
  state.syncRunning = true;
  syncPill();
  if (state.page === 'settings') renderSettings();
  try {
    const {result} = await api('/api/sync/shikimori', 'POST', {mode});
    await refreshBootstrap();
    handleEvent('sync_done', {ok: true, result});
    state.discover.loadedOnce = false;
  } catch (e) { handleEvent('sync_done', {ok:false, error:e.message}); }
}

async function refreshPlayers() {
  try { const res = await api('/api/players'); const box = $('#players-list');
    box.innerHTML = res.items.length ? res.items.map((p) => `<span class="pill violet">${esc(p.name)}${p.title ? ' • ' + esc(p.title.slice(0, 36)) : ''}</span>`).join('') : '<span class="muted small">Не запущено ни одного поддерживаемого плеера</span>';
  } catch (e) { toast(e.message, 'error'); }
}

async function testParser() {
  const input = $('#parser-test-input'); const box = $('#parser-test-result');
  const filename = (input.value || '').trim();
  if (!filename) { toast('Введите имя файла', 'warn'); return; }
  box.innerHTML = '<div class="test-result">Проверяю…</div>';
  try {
    const r = await api('/api/detector/test', 'POST', { filename });
    const p = r.parsed || {};
    const cands = (r.candidates || []).slice(0, 4).map((c) => `<span class="pill violet">${esc(c.title)} — ${Math.round(c.score * 100)}%</span>`).join(' ');
    let verdict;
    if (p.is_special || p.episode === 0) verdict = `<span class="bad">Спешл/OVA (эп. ${p.episode ?? '—'}) — прогресс не изменится</span>`;
    else if (p.episode == null) verdict = `<span class="bad">Серия не определена — скробблинга не будет</span>`;
    else if (r.ambiguous) verdict = `<span class="bad">Неоднозначное совпадение — потребуется подтверждение</span>`;
    else if (!r.best) verdict = `<span class="bad">В библиотеке не найдено</span>`;
    else if (r.would_scrobble) verdict = `<span class="ok">✓ Будет отмечено: ${esc(r.best.title)} — серия ${p.episode} (прогресс ${r.best.progress}/${r.best.total_episodes || '?'})</span>`;
    else verdict = `<span class="ok">✓ Распознано: ${esc(r.best.title)} — серия ${p.episode} (серия уже отмечена)</span>`;
    box.innerHTML = `<div class="test-result">
      <div><span class="muted">Название:</span> ${esc(p.title || '—')}</div>
      <div><span class="muted">Серия:</span> ${p.episode ?? '—'} • <span class="muted">Сезон:</span> ${p.season ?? p.alt_season ?? '—'} • <span class="muted">Спешл:</span> ${p.is_special ? 'да' : 'нет'} • <span class="muted">Качество:</span> ${esc(p.resolution || '—')} • <span class="muted">Группа:</span> ${esc(p.group || '—')}</div>
      <div><span class="muted">Совпадение:</span> ${r.best ? Math.round(r.score * 100) + '%' : '—'}</div>
      <div>${cands ? '<span class="muted">Кандидаты:</span> ' + cands : ''}</div>
      <div>${verdict}</div>
    </div>`;
  } catch (e) { box.innerHTML = `<div class="test-result"><span class="bad">${esc(e.message)}</span></div>`; }
}

async function saveExport(format) {
  try {
    const res = await api('/api/export/save', 'POST', { format });
    toast(`Экспорт сохранён: ${res.path}`, 'success', 6500);
  } catch (e) { toast(e.message, 'error', 6000); }
}

async function importFile(input, kind) {
  const file = input.files && input.files[0];
  if (!file) return;
  try {
    const text = await file.text();
    const data = await api('/api/import/' + kind, 'POST', text);
    toast(`Импорт завершён: добавлено ${data.imported || 0}, обновлено ${data.updated || 0}` + (data.enrichment_total ? `. Сопоставляю ${data.enrichment_total} тайтлов с Shikimori в фоне…` : ''), 'success', 6500);
    await refreshCounts();
    if (state.page === 'settings') renderSettings();
  } catch (e) { toast(e.message, 'error', 7000); }
  input.value = '';
}

/* ============================================================
   Modal helpers
   ============================================================ */
function openModal(html, narrow = false) {
  const root = $('#modal-root'); const box = $('#modal-box');
  box.className = 'modal' + (narrow ? ' narrow' : '');
  box.innerHTML = html;
  root.classList.remove('hidden');
  iconify(box);
}
function closeModal() {
  $('#modal-root').classList.add('hidden');
  $('#modal-box').innerHTML = '';
}
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeModal(); });

/* boot */
window.addEventListener('DOMContentLoaded', init);


