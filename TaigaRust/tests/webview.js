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
  for (const id of allThemes) {
    document.querySelector('input[name=theme][value='+id+']').click();
    await until('switch '+id,()=>document.body.classList.contains('theme-'+id)&&!document.querySelector('.theme-picker').disabled);
    await wait(180);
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
  window.testResult={ok:true, themes:allThemes, progress:items[0].progress, version:state.bootstrap.version, count, catalog};
})().catch(error=>{ window.testResult={ok:false,error:String(error),trace:error.stack}; });
