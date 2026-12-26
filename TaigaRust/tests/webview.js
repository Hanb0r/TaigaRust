(async () => {
  const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
  const until = async (label, condition) => {
    for (let i=0; i<75; ++i) {
      if (condition()) return;
      await wait(60);
    }
    throw new Error(label + ' — ' + document.body.innerText.slice(-280));
  };
  await until('bootstrap', () => state.bootstrap && state.page === 'library');
  const status = await api('/api/status');
  if (status.version !== '3.3.0' || status.version !== state.bootstrap.version ||
      document.querySelector('#app-version').textContent !== status.version) {
    throw Error('Version mismatch between status, bootstrap and sidebar');
  }
  if (document.title !== 'TaigaRust' || document.querySelector('.brand-name').textContent !== 'TaigaRust') {
    throw Error('Expected TaigaRust window title and sidebar');
  }
  if (state.libFilter.sort !== 'added' || document.querySelector('#lib-sort').value !== 'added') throw Error('Default library sort');
  if (state.libFilter.genres.size || document.querySelector('#genre-label').textContent !== 'Все жанры') throw Error('Default genre filter');
  await go('statistics');
  const totalWatched = () => document.querySelector('.stat-totals strong')?.textContent;
  if (totalWatched() !== '0' || !document.querySelector('#statistics-root .empty')) throw Error('Empty statistics');
  const row = {service_id:52991,title:'Фрирен',title_english:'Frieren',score:80,progress:3,format:'TV',total_episodes:28,list_status:'WATCHING'};
  await api('/api/import/json','POST',JSON.stringify([{...row, format:''}]));
  await until('unknown format', () => totalWatched() === '0' &&
    document.querySelector('.stat-formats small')?.textContent.includes('Не включено'));
  await api('/api/import/json','POST',JSON.stringify([row]));
  await until('statistics after import', () => totalWatched() === '3' && !document.querySelector('.stat-formats small'));
  if (document.querySelectorAll('.stat-months b').length !== 12 ||
      [...document.querySelectorAll('.stat-months b')].some(b => b.textContent !== '0') ||
      document.querySelector('[data-format="tv"] b')?.textContent !== '3') throw Error('Import statistics');
  await go('library');
  await loadLibrary();
  const actions = [...document.querySelectorAll('#lib-grid .anime-card .mini-btn')];
  if (actions.length !== 5 || actions.some(b => b.offsetHeight !== 32 || b.offsetTop !== actions[0].offsetTop))
    throw Error('Library action row');
  if (!actions[0].disabled || actions[0].title !== 'Серия 4 не найдена в папках просмотра')
    throw Error('Missing episode');
  const template = document.createElement('template');
  template.innerHTML = libraryCard({...state.library[0], has_next_episode:true});
  const play = template.content.querySelector('.mini-btn');
  if (play.disabled || play.title !== 'Смотреть серию 4') throw Error('Available episode');
  const playback = {status:'playing', playing:{
    matched:state.library[0], parsed:{episode:4}, status:'matched',
    elapsed_seconds:1199, threshold_seconds:1200, scrobbled:false
  }};
  handleNowPlaying(playback);
  if (document.querySelector('.np-timer')?.textContent !== '19:59 / 20:00') throw Error('Playback threshold banner');
  playback.playing = {...playback.playing, elapsed_seconds:1200, scrobbled:true};
  handleNowPlaying(playback);
  if (document.querySelector('.np-timer') || !document.querySelector('.np-eyebrow')?.textContent.includes('Серия 4 засчитана'))
    throw Error('Playback completion banner');
  handleNowPlaying(null);
  document.querySelector('.anime-card').click();
  await until('open card', () => document.querySelector('#ed-progress'));
  document.querySelector('#ed-progress').value = '4';
  await saveAnime(state.library[0].id);
  const items = (await api('/api/library?status=WATCHING&q='+encodeURIComponent(row.title))).items;
  if (items[0]?.progress !== 4) throw Error('update');
  document.querySelector('[data-page=settings]').click();
  await until('settings',()=>document.querySelector('.theme-picker'));
  if (!document.querySelector('#page-settings').textContent.includes('после 20 минут воспроизведения'))
    throw Error('Playback threshold setting');
  const settingsPage = document.querySelector('#page-settings');
  if (![...settingsPage.querySelectorAll('.set-desc')].some(el => el.textContent.startsWith(`TaigaRust ${status.version} •`)))
    throw Error('About version differs from status');
  const settingsGrid = document.querySelector('#settings-root');
  const cards = [...settingsGrid.querySelectorAll('.settings-card')];
  if (cards.length !== 7) throw Error('Expected all Settings sections');
  const wideColumns = [
    ['#sync-root'], ['#refresh-all-genres'], ['#watch-folders', '#app-language'],
    ['#torrent-dir'], ['#updates', '.fix-list']
  ];
  const sixColumns = [
    ['#sync-root'], ['#refresh-all-genres'], ['#app-language'], ['#watch-folders'],
    ['#torrent-dir'], ['#updates', '.fix-list']
  ];
  const dataPath = settingsGrid.querySelector('.settings-data .kv .mono');
  const originalPath = dataPath.textContent;
  // Exercise the Settings container at widths independent of the test window and display DPI.
  try {
    dataPath.textContent = String.raw`C:\Users\Sample\AppData\Roaming\TaigaRust`;
    const pathRange = document.createRange();
    pathRange.selectNodeContents(dataPath);
    for (const [width, columns, maxCardWidth, expectedSpan] of [
      [650, 1, 576], [750, 2, 504], [988, 2, 504], [1600, 3, 480],
      [1728, 4, 420, 1728], [2111, 4, 480, 2026.56],
      [2112, 5, 563, 2112], [2200, 5, 563, 2112], [2300, 5, 563, 2208],
      [2687, 5, 563, 2368], [2688, 6, 549, 2688], [2900, 6, 549, 2784],
      [3050, 6, 549, 2880], [4700, 6, 549, 2880], [6000, 6, 549, 2880]
    ]) {
      settingsPage.style.width = width + 'px';
      const gridBounds = settingsGrid.getBoundingClientRect();
      const heading = settingsPage.querySelector('h1').getBoundingClientRect();
      const positions = cards.map(card => card.getBoundingClientRect());
      const inset = gridBounds.left - settingsPage.getBoundingClientRect().left;
      const starts = [...new Set(positions.map(rect => rect.left))].sort((a, b) => a - b);
      const gap = parseFloat(getComputedStyle(settingsGrid).columnGap);
      const wide = columns >= 5;
      const layout = columns === 6 ? sixColumns : wideColumns;
      const weights = columns === 6 ? [1, 1.18, 1, 1.04, 1.32, 1.1]
        : wide ? [1, .94, 1.04, 1.34, 1.1] : Array(columns).fill(1);
      const unit = (gridBounds.width - gap * (columns - 1)) / weights.reduce((a, b) => a + b);
      let left = gridBounds.left;
      for (const [i, weight] of weights.entries()) {
        const bounds = wide
          ? layout[i].map(selector => settingsGrid.querySelector(selector).closest('.settings-card').getBoundingClientRect())
          : positions.filter(rect => rect.left === starts[i]);
        let top = gridBounds.top;
        for (const rect of bounds) {
          if (Math.abs(rect.left - left) > 1 || Math.abs(rect.width - unit * weight) > 1 ||
              rect.width > maxCardWidth + 1 || (wide && Math.abs(rect.top - top) > 1))
            throw Error('Settings column ' + (i + 1) + ' at workspace width ' + width);
          top = rect.bottom + 16;
        }
        left += unit * weight + gap;
      }
      if (starts.length !== columns || gap < 16 || gap > 192 ||
          (expectedSpan && Math.abs(gridBounds.width - expectedSpan) > 1) ||
          (wide && (gap !== 24 || pathRange.getClientRects().length !== 1)) ||
          Math.abs(inset * 2 + gridBounds.width - width) > 1 ||
          Math.abs(heading.left - gridBounds.left) > 1 ||
          settingsGrid.scrollWidth > settingsGrid.clientWidth + 1) {
        throw Error('Settings layout at workspace width ' + width);
      }
    }
  } finally {
    dataPath.textContent = originalPath;
    settingsPage.style.removeProperty('width');
  }
  const allThemes=Object.keys(themes);
  const originalTorrentApi = api;
  const folderEndpoint = '/api/settings/torrent-download-folder/';
  const initialFolder = state.settings.torrent_download_dir;
  const torrentFileFolder = state.settings.torrent_dir;
  const customFolder = 'D:\\Аниме и сериалы\\' + 'LongFolderName'.repeat(12);
  const folderNode = id => document.getElementById('torrent-download-' + id);
  if (!initialFolder || folderNode('path').textContent !== initialFolder) throw Error('Default torrent download folder');
  let cancelFolder = true, opened = 0;
  api = async (path, method, body) => {
    if (path === folderEndpoint + 'choose' && method === 'POST')
      return cancelFolder ? {cancelled:true} : {settings:{torrent_download_dir:customFolder}};
    if (path === folderEndpoint + 'open' && method === 'POST' && body === undefined) {
      opened++;
      throw Error(localMessage('Папка загрузок не найдена или недоступна'));
    }
    return originalTorrentApi(path, method, body);
  };
  try {
    await chooseTorrentDownloadFolder(folderNode('choose'));
    if (folderNode('path').textContent !== initialFolder) throw Error('Cancelled folder selection');
    cancelFolder = false;
    folderNode('choose').click();
    await until('choose torrent folder', () => folderNode('path').textContent === customFolder);
    if (state.settings.torrent_dir !== torrentFileFolder || folderNode('open').disabled)
      throw Error('Torrent file folder changed or Open disabled');
    folderNode('open').click();
    await until('missing torrent folder', () => opened === 1 &&
      document.getElementById('toasts').textContent.includes('Папка загрузок не найдена или недоступна'));
  } finally {
    api = originalTorrentApi;
  }
  if ((await api('/api/bootstrap')).settings.torrent_download_dir !== initialFolder)
    throw Error('Unexpected change to persisted download folder');
  let folderRejected = false;
  try { await api('/api/settings', 'PUT', {torrent_download_dir:'.'}); } catch { folderRejected = true; }
  if (!folderRejected) throw Error('Accepted an unvalidated download folder through settings');
  state.settings.torrent_download_dir = initialFolder;
  renderSettings();
  const autoCheck = () => document.querySelector('input[data-key="auto_check_updates"]');
  if (!autoCheck()?.checked || state.settings.auto_check_updates !== true) throw Error('Default update preference');
  for (const value of [false, true]) {
    autoCheck().click();
    await until('save update preference', () => state.settings.auto_check_updates === value);
    if ((await api('/api/bootstrap')).settings.auto_check_updates !== value) throw Error('Update preference not persisted');
  }
  let rejected = false;
  try { await api('/api/settings', 'PUT', {auto_check_updates:'false'}); } catch { rejected = true; }
  if (!rejected) throw Error('Invalid update preference accepted');

  const idle = await api('/api/update/status');
  if (idle.state !== 'idle' || idle.can_install || idle.current_version !== status.version)
    throw Error('Updater must stay idle in the isolated UI profile');
  // Keep the real event poll and UI handlers. Mock every updater action and external link.
  await go('library');
  const originalApi = api;
  const release = {
    state:'available', current_version:status.version, latest_version:'3.10.0',
    html_url:'https://github.com/Hanb0r/TaigaRust/releases/tag/v3.10.0',
    published_at:'2026-01-02T10:00:00Z', body:'<b id="unsafe-notes">Notes</b> & fixes',
    downloaded:0, total:1000, can_install:true, error:''
  };
  let revision = idle.revision + 1, snapshot = {...release, revision}, checkResult, finishDownload;
  const publish = changes => snapshot = {...release, ...changes, revision:++revision};
  const downloads = [], installs = [], links = [];
  api = async (path, method, body) => {
    if (path === '/api/bootstrap' || path === '/api/events')
      return {...await originalApi(path, method, body), update:snapshot};
    if (path === '/api/system/open-url') { links.push(body.url); return {ok:true}; }
    if (!path.startsWith('/api/update/')) return originalApi(path, method, body);
    if (path === '/api/update/status') return snapshot;
    if (method !== 'POST') throw Error('Invalid update method');
    if (path === '/api/update/check') return publish(checkResult);
    if (path === '/api/update/download') {
      downloads.push(body);
      publish({state:'downloading', downloaded:420});
      return new Promise(resolve => {
        finishDownload = () => resolve(publish({state:'ready', downloaded:release.total}));
      });
    }
    if (path === '/api/update/install') {
      installs.push(body);
      return publish({state:'installing', downloaded:release.total});
    }
    throw Error('Unexpected updater request ' + path);
  };
  try {
    const el = id => document.getElementById('update-' + id);
    const label = id => el(id).textContent.trim();
    await until('update notification', () => el('open'));
    if (state.page !== 'library' || downloads.length || installs.length) throw Error('Unexpected automatic update');
    el('open').click();
    await until('open updates', () => state.page === 'settings' && document.activeElement.id === 'updates');
    if (!document.querySelector('#updates h3').textContent.includes('Обновления') ||
        label('check') !== 'Проверить обновления' || label('download') !== 'Скачать и установить' ||
        !label('status').includes('Доступна версия') || !label('current').includes(status.version) ||
        !label('latest').includes(release.latest_version) || !label('date').includes('2026') ||
        label('notes') !== release.body || document.querySelector('#unsafe-notes'))
      throw Error('Russian update labels, versions, date or plain-text notes');

    if (allThemes.length !== 9) throw Error('Expected nine themes');
    for (const id of allThemes) {
      document.querySelector('input[name=theme][value='+id+']').click();
      await until('switch '+id,()=>document.body.classList.contains('theme-'+id)&&!document.querySelector('.theme-picker').disabled);
      await wait(180);
      if ((await api('/api/bootstrap')).settings.theme !== id) throw Error('Saved theme ' + id);
      const slider = document.getElementById('glass-opacity');
      const toggle = document.querySelector('[data-key=frosted_glass]');
      const panel = document.querySelector('.set-card');
      const alpha = el => {
        const color = getComputedStyle(el).backgroundColor;
        return Number(color.match(/(?:\/ |, )([01]?\.\d+)\)$/)?.[1] ?? 1);
      };
      for (const value of [20, 50, 100, 75]) {
        slider.value = value;
        slider.dispatchEvent(new Event('input'));
        if (slider.disabled || Math.abs(alpha(panel) - value / 100) > .01 ||
            !getComputedStyle(panel).backdropFilter.includes('blur') ||
            (document.body.classList.contains('native-backdrop') && alpha(document.body) === 1))
          throw Error('Glass preview ' + id + ' ' + value);
      }
      for (const enabled of [false, true]) {
        toggle.click();
        await until('glass toggle ' + id, () => !toggle.disabled);
        if (toggle.checked !== enabled || slider.disabled === enabled ||
            (getComputedStyle(panel).backdropFilter !== 'none') !== enabled ||
            (!enabled && (alpha(panel) !== 1 || alpha(document.body) !== 1)))
          throw Error('Glass switch ' + id);
        const folder = document.getElementById('torrent-download-folder');
        if (folderNode('path').textContent !== initialFolder || folder.scrollWidth > folder.clientWidth + 1 ||
            (getComputedStyle(folder.closest('.set-card')).backdropFilter !== 'none') !== enabled)
          throw Error('Torrent folder layout or glass in theme ' + id);
      }
      const choices = [...document.querySelectorAll('.theme-choice')];
      if (choices.length !== 9 || new Set(choices.map(c => c.offsetTop)).size !== 3 ||
          new Set(choices.map(c => c.offsetLeft)).size !== 3) throw Error('Theme grid ' + id);
      const card = document.getElementById('updates');
      if (!card.offsetWidth || card.scrollWidth > card.clientWidth + 1 ||
          !el('download').offsetWidth || el('download').disabled || el('check').disabled)
        throw Error('Update layout or controls in theme ' + id);
      await go('statistics');
      const stats = document.querySelector('#statistics-root');
      if (totalWatched() !== '4' || stats.querySelectorAll('.stat-months b').length !== 12 ||
          stats.querySelector('.stat-months > div:last-child b')?.textContent !== '1' ||
          !stats.innerText.includes('Жанр не указан') || stats.scrollWidth > stats.clientWidth + 1)
        throw Error('Statistics layout or data in theme ' + id);
      await go('settings');
    }

    const changeLanguage = async value => {
      const input = document.getElementById('app-language');
      input.value = value;
      input.dispatchEvent(new Event('change'));
      await until('language ' + value, () => document.documentElement.lang === value);
    };
    await changeLanguage('en');
    if (folderNode('choose').textContent.trim() !== 'Choose folder' ||
        folderNode('open').textContent.trim() !== 'Open folder') throw Error('English torrent folder controls');
    if (!document.querySelector('#updates h3').textContent.includes('Updates') ||
        label('check') !== 'Check for updates' || label('download') !== 'Download and install' ||
        !label('status').includes('Version 3.10.0 is available')) throw Error('English update labels');
    await go('statistics');
    if (!document.querySelector('#statistics-root').innerText.includes('Episodes watched by month') ||
        document.querySelector('.stat-formats')?.innerText.includes('TV episodes') !== true)
      throw Error('English statistics');
    await go('settings');
    const check = async (response, text) => {
      checkResult = response;
      el('check').click();
      await until('update check ' + text, () => el('status').dataset.state === response.state &&
        label('status').toLowerCase().includes(text.toLowerCase()) && !el('check').disabled);
    };
    await check({state:'up_to_date', latest_version:status.version, can_install:false}, 'Up to date');
    if (!el('download').disabled) throw Error('Offered current version');
    await check({state:'error', error:'rate_limit', can_install:false}, 'rate limit');
    if (!el('download').disabled) throw Error('Offered download after failed check');
    await check({state:'available', error:'no_digest', can_install:false}, 'SHA-256');
    if (!el('download').disabled) throw Error('Offered unverified update');
    el('github').click();
    await until('manual update link', () => links[0] === release.html_url);
    await check({state:'available'}, 'Version 3.10.0 is available');

    el('download').click();
    await until('download progress', () => el('progress')?.offsetWidth &&
      el('progress').getAttribute('aria-valuenow') === '42');
    if (!el('check').disabled || !el('download').disabled || installs.length || el('confirm'))
      throw Error('Update actions during download');
    finishDownload();
    await until('restart confirmation', () => el('confirm'));
    if (label('confirm') !== 'Install and restart' || installs.length) throw Error('Install needs confirmation');
    el('cancel').click();
    await until('cancel install', () => !el('confirm')?.offsetWidth && !el('download').disabled);
    if (installs.length) throw Error('Canceled update installed');
    await changeLanguage('ru');
    el('download').click();
    await until('reopen restart confirmation', () => el('confirm')?.offsetWidth);
    if (label('confirm') !== 'Установить и перезапустить') throw Error('Russian restart confirmation');
    el('confirm').click();
    await until('confirmed install', () => installs.length > 0);
    if (downloads.length !== 1 || Object.keys(downloads[0] || {}).length || installs.length !== 1 ||
        installs[0].confirmed !== true || installs[0].version !== release.latest_version)
      throw Error('Expected one download and one version-specific confirmation');
  } finally {
    api = originalApi;
  }
  const test = await api('/api/detector/test','POST',{filename:'Frieren - 05.mkv'});
  if(test.parsed.episode!==5) throw Error('parser');
  const feed = await api('/api/feeds','POST',{name:'Test RSS',url:'https://example.invalid/rss',filters:{}});
  await go('torrents');
  await until('feeds',()=>document.querySelector('#feeds-list').innerText.includes('Test RSS'));
  await api('/api/feeds/'+feed.id,'DELETE');
  // Exercise the real controls and page merging without contacting Shikimori.
  const d = state.discover;
  d.loadedOnce = true;
  await go('discover');
  setDiscoverTab('search');
  const panel = document.querySelector('#disc-advanced');
  panel.open = true;
  const form = document.querySelector('#disc-form');
  const fields = form.elements;
  const base = { kinds: [], library: 'ALL' };
  const low = { service_id: 1, title: 'Low', format: 'TV', total_episodes: 12, average_score: '7.5', aired_on: '2020-01-01', members: 11 };
  const high = { service_id: 2, title: 'High', format: 'OVA', total_episodes: 24, average_score: 8.25, aired_on: '2022-01-01', members: 22 };
  const unknown = { service_id: 3, title: 'Unknown', average_score: '0.0', total_episodes: 0 };
  const checkFilter = (item, values, expected) => {
    if (matchesAdvanced(item, {...base, ...values}) !== expected) throw Error('Filter ' + JSON.stringify(values));
  };
  checkFilter(unknown, {}, true);
  checkFilter(unknown, {maxScore:9}, false);
  checkFilter(unknown, {maxEpisodes:24}, false);
  checkFilter({...low, format:'MOVIE', total_episodes:1, average_score:8}, {kinds:['movie'], minScore:8, library:'NONE', maxEpisodes:1}, true);
  checkFilter(low, {minScore:7.51}, false);
  checkFilter({...low,average_score:'10.0'}, {minScore:10,maxScore:10}, true);
  checkFilter({...low,average_score:'9.99'}, {minScore:10}, false);
  checkFilter(high, {maxScore:8.24}, false);
  checkFilter(low, {minEpisodes:13}, false);
  checkFilter(high, {maxEpisodes:23}, false);
  checkFilter(low, {kinds:['movie','ova']}, false);
  for (const local_status of STATUS_LIST.slice(1)) {
    const linked = {...low, in_library:true, local_status, local_progress:11};
    checkFilter(linked, {library:local_status}, true);
    checkFilter(linked, {library:'NONE'}, false);
    checkFilter(linked, {exclude:true}, local_status !== 'COMPLETED');
    checkFilter({...linked,local_progress:12}, {exclude:true}, false);
  }
  checkFilter({...unknown,in_library:true,local_progress:3}, {exclude:true}, true);
  for (const sort of ['score','episodes','aired_on','popularity']) {
    for (const order of ['asc','desc']) {
      const result = sortedDiscoverItems({items:[unknown, high, low], advanced:base, sort, order});
      if (result[0] !== (order === 'asc' ? low : high) || result[2] !== unknown) throw Error(sort + order);
    }
  }
  const pages = [];
  api = async (path,...args) => {
    if (!path.startsWith('/api/anime/search?')) return originalApi(path,...args);
    const qs = new URLSearchParams(path.split('?')[1]);
    pages.push(qs);
    return qs.get('page') === '1' ? {items:[unknown],has_next:true} : {items:[low,high,low],has_next:false};
  };
  try {
    for (const theme of allThemes) {
      state.settings.theme = theme;
      applyTheme();
      for (const lang of ['en','ru']) {
        applyLanguage(lang);
        panel.style.width = '620px';
        if (panel.scrollWidth > panel.clientWidth + 1 || !panel.innerText.includes(lang === 'en' ? 'Advanced filters' : 'Расширенные фильтры'))
          throw Error('Advanced layout ' + theme + lang);
        panel.style.width = '';
      }
    }
    fields.minScore.value = '8.5';
    fields.maxScore.value = '8.25';
    await applyAdvanced();
    if (pages.length || !document.querySelector('#disc-invalid').textContent) throw Error('Invalid rating');
    fields.minScore.value = '7.5';
    fields.minEpisodes.value = '25';
    fields.maxEpisodes.value = '24';
    await applyAdvanced();
    if (pages.length) throw Error('Invalid episode range');
    fields.minEpisodes.value = '12';
    for (const input of form.querySelectorAll('[value=tv],[value=ova]')) input.checked = true;
    d.genres = new Set(['Drama','Comedy']);
    d.genreMode = 'any';
    await applyAdvanced();
    if (!document.querySelector('#disc-more button') || document.querySelector('#disc-grid .anime-card')) throw Error('Empty page');
    await loadSearch(2);
    if (pages[1].get('genre_mode') !== 'any' || JSON.parse(pages[1].get('genres')).length !== 2 ||
        pages[1].get('kind') !== 'tv,ova' || pages[1].get('score') !== '7' ||
        document.querySelectorAll('#disc-grid .anime-card').length !== 2 || d.hasNext) throw Error('Combined pages');
    await changeSort('disc', 'score');
    changeSort('disc');
    if (pages.length !== 2 || sortedDiscoverItems(d)[0] !== low) throw Error('Sort after Show More');
    fields.maxEpisodes.value = '12';
    await applyAdvanced();
    if (pages.length !== 2 || document.querySelectorAll('#disc-grid .anime-card').length !== 1) throw Error('Local reuse');
    resetDiscoverFilters();
    if (d.genres.size || advancedSummary(d.advanced) || pages.length !== 2) throw Error('Discovery reset');
  } finally {
    api = originalApi;
    panel.open = false;
  }
  let catalog = 'offline';
  if (window.testCatalog) {
    state.discover.loadedOnce = true;
    await go('discover');
    setDiscoverTab('search');
    document.querySelector('#disc-search-input').value='Frieren';
    await loadSearch();
    await until('catalog covers',()=>document.querySelector('#disc-grid img')?.naturalWidth>0);
    catalog = state.discover.items.length;
  }
  const batch = Array.from({length:673},(_,i)=>({...row, service_id:100000+i, title:'Тайтл '+i, genres:['Комедия']}));
  batch[0].format = 'MOVIE';
  batch[0].list_status = 'COMPLETED';
  batch[0].genres.push('Драма');
  batch[1].genres = ['Драма'];
  batch[1].score = 95;
  await api('/api/import/json','POST',JSON.stringify(batch));
  await go('library');
  await go('statistics');
  if (document.querySelector('[data-format="movie"] b')?.textContent !== '1' ||
      document.querySelector('[data-format="tv"] b')?.textContent.replace(/\D/g, '') !== '2020')
    throw Error('Movie and TV totals');
  if (document.querySelector('.stat-genre b')?.textContent !== '672') throw Error('Genre statistics');
  await go('library');
  if (document.querySelector('#lib-enrich-genres')) throw Error('Genre refresh still in library');
  const count = document.querySelectorAll('#lib-grid .anime-card').length;
  if (count!==674) throw Error('Card count '+count);
  const select = (id, value) => {
    const el = document.getElementById(id);
    el.value = value;
    el.dispatchEvent(new Event('change'));
  };
  const picker = document.querySelector('#lib-genre');
  const genre = name => picker.querySelector('input[value="' + name + '"]');
  picker.querySelector('summary').click();
  genre('Драма').click();
  select('lib-sort', 'score');
  await until('genre + score',()=>state.library.length===2 && state.library[0].score===95);
  const search = picker.querySelector('#genre-search');
  search.value = 'ком';
  search.dispatchEvent(new Event('input'));
  if (genre('Драма').offsetHeight || !genre('Комедия').offsetHeight) throw Error('Genre search');
  genre('Комедия').click();
  await until('all genres',()=>state.library.length===1 && state.library[0].service_id===100000);
  if(!picker.open || picker.querySelectorAll(':checked').length!==2) throw Error('Genre selection');
  picker.querySelector('[data-mode=any]').click();
  await until('any genre',()=>state.library.length===673 && state.library[0].score===95);
  picker.querySelector('.btn-primary').click();
  await until('close genres',()=>!picker.open && !search.value);
  picker.querySelector('summary').click();
  genre('Комедия').click();
  await until('remove one genre',()=>state.library.length===2);
  picker.querySelector('.btn-ghost').click();
  await until('reset genre',()=>state.library.length===674);
  if (picker.querySelector(':checked')) throw Error('Checkbox reset');
  picker.querySelector('summary').click();
  for (const format of ['json','xml']) {
    const saved=await api('/api/export/save','POST',{format});
    if(!saved.path?.split(/[\\/]/).pop().startsWith('TaigaRust-') || !saved.path.endsWith('.'+format)) throw Error('Export '+format);
  }
  document.querySelector('#lib-sync').click();
  await until('sync',()=>state.page==='settings' && document.querySelector('#shikimori-client-id-input'));
  if (document.querySelector('#refresh-all-genres')?.textContent !== 'Обновить все жанры') throw Error('Genre refresh missing in settings');
  window.testResult={ok:true, themes:allThemes, progress:items[0].progress, version:state.bootstrap.version, count, catalog, updater:'mocked'};
})().catch(error=>{ window.testResult={ok:false,error:String(error),trace:error.stack}; });
