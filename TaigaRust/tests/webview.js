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
  if (status.version !== '3.2.3' || status.version !== state.bootstrap.version ||
      document.querySelector('#app-version').textContent !== status.version) {
    throw Error('Version mismatch between status, bootstrap and sidebar');
  }
  if (document.title !== 'TaigaRust' || document.querySelector('.brand-name').textContent !== 'TaigaRust') {
    throw Error('Expected TaigaRust window title and sidebar');
  }
  if (state.libFilter.sort !== 'added' || document.querySelector('#lib-sort').value !== 'added') throw Error('Default library sort');
  if (state.libFilter.genres.size || document.querySelector('#genre-label').textContent !== 'Все жанры') throw Error('Default genre filter');
  const row = {service_id:52991,title:'Фрирен',title_english:'Frieren',score:80,progress:3,total_episodes:28,list_status:'WATCHING'};
  await api('/api/import/json','POST',JSON.stringify([row]));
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
  document.querySelector('.anime-card').click();
  await until('open card', () => document.querySelector('#ed-progress'));
  document.querySelector('#ed-progress').value = '4';
  await saveAnime(state.library[0].id);
  const items = (await api('/api/library?status=WATCHING&q='+encodeURIComponent(row.title))).items;
  if (items[0]?.progress !== 4) throw Error('update');
  document.querySelector('[data-page=settings]').click();
  await until('settings',()=>document.querySelector('.theme-picker'));
  const allThemes=Object.keys(themes);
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

    if (allThemes.length !== 7) throw Error('Expected seven themes');
    for (const id of allThemes) {
      document.querySelector('input[name=theme][value='+id+']').click();
      await until('switch '+id,()=>document.body.classList.contains('theme-'+id)&&!document.querySelector('.theme-picker').disabled);
      await wait(180);
      const card = document.getElementById('updates');
      if (!card.offsetWidth || card.scrollWidth > card.clientWidth + 1 ||
          !el('download').offsetWidth || el('download').disabled || el('check').disabled)
        throw Error('Update layout or controls in theme ' + id);
    }

    const changeLanguage = async value => {
      const input = document.getElementById('app-language');
      input.value = value;
      input.dispatchEvent(new Event('change'));
      await until('language ' + value, () => document.documentElement.lang === value);
    };
    await changeLanguage('en');
    if (!document.querySelector('#updates h3').textContent.includes('Updates') ||
        label('check') !== 'Check for updates' || label('download') !== 'Download and install' ||
        !label('status').includes('Version 3.10.0 is available')) throw Error('English update labels');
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
  batch[0].genres.push('Драма');
  batch[1].genres = ['Драма'];
  batch[1].score = 95;
  await api('/api/import/json','POST',JSON.stringify(batch));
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
