'use strict';

/* ============================================================
   State & constants
   ============================================================ */
const state = {
  page: 'library',
  settings: {},
  counts: {},
  bootstrap: null,
  update: { state: 'idle', revision: -1 },
  updateAction: null,
  library: [],
  libFilter: { status: 'ALL', q: '', sort: 'added', order: 'desc', genres: new Set(), genreMode: 'all' },
  discover: {
    advanced: { kinds: [], library: 'ALL' },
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

// Russian source strings double as keys and the default translation.
let language = 'ru';
const english = {
  "Библиотека": "Library",
  "Поиск и сезоны": "Search & Seasons",
  "Торренты": "Torrents",
  "Настройки": "Settings",
  "Обновления": "Updates",
  "Установленная версия": "Installed version",
  "Последняя версия": "Latest version",
  "Дата публикации": "Published",
  "Что нового": "Release notes",
  "Описание отсутствует": "No release notes",
  "Проверять обновления при запуске": "Check for updates on startup",
  "Загрузка и установка выполняются только по вашему запросу.": "Downloads and installation start only at your request.",
  "Проверить обновления": "Check for updates",
  "Скачать и установить": "Download and install",
  "Открыть релиз на GitHub": "Open release on GitHub",
  "Проверка обновлений…": "Checking for updates…",
  "Обновлений нет": "Up to date",
  "Доступна версия {0}": "Version {0} is available",
  "Загрузка обновления": "Downloading update",
  "Проверка файла…": "Verifying file…",
  "Файл проверен и готов к установке.": "The update is verified and ready to install.",
  "Перезапуск TaigaRust…": "Restarting TaigaRust…",
  "Обновить TaigaRust до версии {0}?": "Update TaigaRust to version {0}?",
  "Сохраните изменения. Приложение закроется и запустится снова.": "Save any changes first. The app will close and restart.",
  "SHA-256 совпадает с данными GitHub. Подпись издателя не проверяется.": "SHA-256 matches GitHub’s digest. The publisher’s signature is not checked.",
  "Установить и перезапустить": "Install and restart",
  "Не удалось выполнить обновление. Попробуйте ещё раз.": "The update failed. Please try again.",
  "Не удалось подключиться к GitHub. Проверьте соединение.": "Could not reach GitHub. Check your connection.",
  "Время ожидания ответа от GitHub истекло. Попробуйте ещё раз.": "GitHub timed out. Please try again.",
  "GitHub вернул ошибку. Попробуйте позже.": "GitHub returned an error. Try again later.",
  "Достигнут лимит запросов к GitHub. Попробуйте позже.": "GitHub rate limit reached. Try again later.",
  "Не удалось прочитать данные релиза.": "Could not read the release information.",
  "В релизе отсутствует TaigaRust.exe.": "The release is missing TaigaRust.exe.",
  "Ссылка на обновление не прошла проверку.": "The update link failed validation.",
  "GitHub не предоставил SHA-256 для проверки файла. Обновите приложение вручную со страницы релиза.": "GitHub did not provide a valid SHA-256 digest. Visit the release page to update manually.",
  "Размер файла не прошёл проверку.": "The file size failed validation.",
  "SHA-256 файла не совпадает с данными GitHub. Установка отменена.": "The file’s SHA-256 does not match GitHub’s digest. Installation canceled.",
  "Файл не является приложением для Windows x64.": "This file is not a Windows x64 application.",
  "Не удалось записать файл. Проверьте права доступа и свободное место.": "Could not write the file. Check permissions and free space.",
  "Не удалось запустить установку. Обновите приложение вручную со страницы релиза.": "Could not start installation. Visit the release page to update manually.",
  "В этой сборке установка обновлений отключена.": "Update installation is disabled in this build.",
  "Дождитесь завершения текущей операции.": "Wait for the current operation to finish.",
  "Сейчас смотрится": "Now playing",
  "Shikimori не подключён": "Shikimori disconnected",
  "Моя библиотека": "My Library",
  "Следите за прогрессом и не теряйте ни одной серии": "Track your progress and never miss an episode",
  "Синхронизировать": "Sync",
  "Добавить аниме": "Add anime",
  "Поиск по библиотеке…": "Search library…",
  "Сортировка": "Sort by",
  "По дате обновления": "Last updated",
  "По названию": "Title",
  "По оценке": "Score",
  "По прогрессу": "Progress",
  "По дате добавления": "Date added",
  "По убыванию": "Descending",
  "Все жанры": "All genres",
  "Совпадение жанров": "Match genres",
  "Все выбранные": "All selected",
  "Любой из них": "Any selected",
  "Найти жанр…": "Find a genre…",
  "Найти жанр": "Find a genre",
  "Сбросить": "Reset",
  "Готово": "Done",
  "Сезонные чарты и каталог Shikimori": "Seasonal charts and the Shikimori catalog",
  "Сезонные чарты": "Seasonal charts",
  "Поиск": "Search",
  "Зима": "Winter",
  "Весна": "Spring",
  "Лето": "Summer",
  "Осень": "Fall",
  "Название аниме (латиницей или японским)…": "Anime title in Latin or Japanese script…",
  "Сортировка загруженных результатов": "Sort loaded results",
  "Весь год": "Full year",
  "Расширенные фильтры": "Advanced filters",
  "Рейтинг Shikimori (0–10)": "Shikimori rating (0–10)",
  "Число серий": "Episode count",
  "От": "Min",
  "До": "Max",
  "Минимальный рейтинг": "Minimum rating",
  "Максимальный рейтинг": "Maximum rating",
  "Минимум серий": "Minimum episodes",
  "Максимум серий": "Maximum episodes",
  "Статус в библиотеке": "Library status",
  "Исключить просмотренные": "Exclude watched",
  "Применить": "Apply",
  "Сбросить фильтры": "Reset filters",
  "Нет в библиотеке": "Not in library",
  "ТВ-спешл": "TV Special",
  "Фильм": "Movie",
  "Спецвыпуск": "Special",
  "Музыка": "Music",
  "Укажите рейтинг от 0 до 10 и целое число серий от 1.": "Use a rating from 0 to 10 and a positive whole episode count.",
  "Минимум не может превышать максимум.": "Minimum cannot exceed maximum.",
  "Сортировка по загруженным страницам": "Sorted across loaded pages",
  "По числу добавлений в списки": "By user list count",
  "Нет данных о популярности": "Popularity data unavailable",
  "Название или пустое поле для всего каталога": "Title or leave blank for the whole catalog",
  "Сначала высокий рейтинг": "Highest rating",
  "Сначала низкий рейтинг": "Lowest rating",
  "Сначала популярные": "Most popular",
  "Сначала менее популярные": "Least popular",
  "Сначала новые": "Newest releases",
  "Сначала старые": "Oldest releases",
  "Сначала больше серий": "Most episodes",
  "Сначала меньше серий": "Fewest episodes",
  "По популярности": "Popularity",
  "По числу серий": "Episode count",
  "По дате выхода": "Air date",
  "Обновить": "Refresh",
  "Найти": "Search",
  "RSS-ленты релизов, фильтры и безопасная загрузка .torrent": "RSS feeds, filters and safe .torrent downloads",
  "Обновить ленты": "Refresh feeds",
  "Добавить ленту": "Add feed",
  "Только релизы из моей библиотеки": "Only releases in my library",
  "Только русская озвучка": "Russian audio only",
  "Показать все ленты": "Show all feeds",
  "Аккаунт, детектор просмотра, оформление, торренты и данные": "Account, playback detection, appearance, torrents and data",
  "Все": "All",
  "Смотрю": "Watching",
  "Просмотрено": "Completed",
  "Отложено": "On hold",
  "Брошено": "Dropped",
  "В планах": "Plan to watch",
  "Пауза": "Paused",
  "Без названия": "Untitled",
  "только что": "just now",
  "сек назад": "sec ago",
  "мин назад": "min ago",
  "ч назад": "hr ago",
  "Тёмная": "Dark",
  "Светлая": "Light",
  "Океан": "Ocean",
  "Тайга": "Taiga",
  "Сакура": "Sakura",
  "Песок": "Sand",
  "Графит": "Graphite",
  "Аметист": "Amethyst",
  "Рубин": "Ruby",
  "Тема оформления": "Theme",
  "Матовое стекло": "Frosted Glass",
  "Прозрачность стекла": "Glass opacity",
  "Полупрозрачные панели и размытие фона окна, если поддерживается": "Translucent panels and window blur where supported",
  "Синхронизация…": "Syncing…",
  "Загрузить список из Shikimori и отправить локальные изменения": "Download your Shikimori list and upload local changes",
  "Подключить Shikimori в настройках": "Connect Shikimori in Settings",
  "подключён": "connected",
  "отправлено": "sent",
  ", ошибок": ", failed",
  "Синхронизация завершена:": "Sync complete:",
  "готово": "done",
  "Синхронизация не удалась:": "Sync failed:",
  "неизвестная ошибка": "unknown error",
  "из": "of",
  "Ошибка задачи": "Task failed",
  "Неизвестно": "Unknown",
  "• эп.": "• ep.",
  "Неизвестный файл": "Unknown file",
  "Распознано": "Matched",
  "Неоднозначно": "Ambiguous",
  "Спешл": "Special",
  "Не распознано": "Unrecognized",
  "Серия": "Episode",
  "Серия не определена": "Unknown episode",
  "• сезон": "• season",
  "Открыть": "Open",
  "Отметить серию": "Mark episode",
  "Скрыть": "Hide",
  "Совпадение": "Match",
  "— эп.": "— ep.",
  "Найти в каталоге": "Search catalog",
  "Сейчас играет •": "Now playing •",
  "прогресс:": "progress:",
  "Проверьте номер серии": "Check the episode number",
  "Отмечено:": "Marked as watched:",
  "— серия": "— episode",
  "А → Я": "A → Z",
  "Я → А": "Z → A",
  "сначала старые": "oldest first",
  "сначала новые": "newest first",
  "сначала меньшие значения": "lowest first",
  "сначала большие значения": "highest first",
  "По возрастанию": "Ascending",
  ". Изменить направление сортировки": ". Reverse sort order",
  "Жанры ·": "Genres ·",
  "Загрузка жанров…": "Loading genres…",
  "Не удалось закончить загрузку.": "Could not finish loading.",
  "В библиотеке нет тайтлов для обновления": "No library titles to update",
  "Не удалось загрузить жанры:": "Could not load genres:",
  "Жанр не найден": "Genre not found",
  "Жанры ещё не загружены": "Genres have not loaded yet",
  "Найдено": "Matches:",
  "Не удалось загрузить библиотеку": "Could not load the library",
  "Shikimori подключён": "Shikimori connected",
  "локальный список": "local list",
  "Добавьте первое аниме из каталога": "Add your first anime from the catalog",
  "Ничего не найдено": "No results",
  "Библиотека пока пуста": "Your library is empty",
  "Попробуйте изменить фильтр или поисковый запрос": "Try changing the filters or search terms",
  "Найдите аниме в каталоге Shikimori или импортируйте список из MyAnimeList / JSON": "Find anime on Shikimori or import a MyAnimeList or JSON file",
  "Открыть каталог": "Open catalog",
  "Смотреть серию": "Watch episode",
  "+1 серия": "+1 episode",
  "−1 серия": "−1 episode",
  "Редактировать": "Edit",
  "Открыть на Shikimori": "Open on Shikimori",
  "эп.": "ep.",
  "Поиск серии в папках просмотра…": "Searching watch folders for the episode…",
  "Статус": "Status",
  "Прогресс": "Progress",
  "Оценка (0–100, на Shikimori округляется до 0–10)": "Score (0–100, rounded to 0–10 on Shikimori)",
  "Связь с Shikimori": "Shikimori link",
  "Обновить данные": "Refresh details",
  "Не связан с Shikimori": "Not linked to Shikimori",
  "Заметки": "Notes",
  "Личные заметки…": "Personal notes…",
  "Связанные тайтлы": "Related titles",
  "Искать торренты только с русской озвучкой": "Only search for torrents with Russian audio",
  "Удалить": "Delete",
  "Найти торренты": "Find torrents",
  "Поиск на RuTracker": "Search RuTracker",
  "Отмена": "Cancel",
  "Сохранить": "Save",
  "Просмотр уже запущен": "Playback already started",
  "Сохраните изменения перед просмотром": "Save your changes before watching",
  "Не удалось проверить папки просмотра": "Could not check watch folders",
  "Сохранено": "Saved",
  "Данные обновлены:": "Updated:",
  "Удалено из библиотеки": "Removed from library",
  "Ищу релизы на AniLiberty, RuTor, RuTracker и Nyaa…": "Searching AniLiberty, RuTor, RuTracker and Nyaa…",
  "Найдено релизов:": "Releases found:",
  "Введите название": "Enter a title",
  "Например: Frieren, Apothecary, One Piece": "Try Frieren, Apothecary or One Piece",
  "Не удалось загрузить сезон": "Could not load the season",
  "Повторить": "Retry",
  "Введите хотя бы 2 символа": "Enter at least 2 characters",
  "Ошибка поиска": "Search failed",
  "На загруженных страницах совпадений нет": "No matches on the pages loaded so far",
  "Нажмите «Показать ещё», чтобы продолжить поиск": "Click “Show more” to keep searching",
  "Попробуйте другой сезон, жанр или запрос": "Try another season, genre or search term",
  "Показать ещё": "Show more",
  "Уже в библиотеке": "Already in library",
  "Добавить в библиотеку": "Add to library",
  "В списке": "In library",
  "Добавлено:": "Added:",
  "Загрузка…": "Loading…",
  "Не удалось загрузить": "Could not load details",
  "? эп.": "? ep.",
  "мин": "min",
  "Уже в библиотеке:": "Already in library:",
  "Открыть в библиотеке": "Open in library",
  "Добавить со статусом": "Add with status",
  "Описание отсутствует.": "No description available.",
  "Рекомендации": "Recommendations",
  "Ошибка подключения. Обновите ленту для повторной проверки.": "Connection failed. Refresh the feed to try again.",
  "Лент пока нет. Добавьте Nyaa RSS или любую свою ленту — например,": "No feeds yet. Add Nyaa RSS or another feed, for example,",
  "вкл:": "include:",
  "искл:": "exclude:",
  "сиды ≥": "seeds ≥",
  "без батчей": "no batches",
  "русская озвучка": "Russian audio",
  "вкл": "on",
  "выкл": "off",
  "обновлено": "updated",
  "ещё не обновлялась": "never refreshed",
  "для тайтла": "linked to anime",
  "Изменить": "Edit",
  "Изменить ленту": "Edit feed",
  "Новая RSS-лента": "New RSS feed",
  "Любая RSS-лента с релизами: Nyaa, AniDex, SubsPlease или своя": "Use a release feed from Nyaa, AniDex, SubsPlease or another source",
  "Название": "Name",
  "Например: Nyaa — Frieren": "Example: Nyaa — Frieren",
  "Обязательные слова (через запятую)": "Required words (comma-separated)",
  "Исключить слова": "Excluded words",
  "Минимум сидов": "Minimum seeders",
  "Исключать батчи (01–12)": "Exclude batches (01–12)",
  "Лента включена": "Feed enabled",
  "Для конкретного аниме проще открыть его карточку → «Найти торренты»: лента с поисковым запросом создастся автоматически.": "For a specific anime, select “Find torrents” on its details screen to create a search feed automatically.",
  "Лента": "Feed",
  "Лента обновлена": "Feed updated",
  "Лента добавлена": "Feed added",
  "Обновляю все ленты…": "Refreshing all feeds…",
  "Лента удалена": "Feed deleted",
  "В выбранных лентах нет релизов с пометкой о русской озвучке.": "No releases tagged with Russian audio in the selected feeds.",
  "Релизов нет. Нажмите «Обновить ленты» или добавьте RSS-ленту.": "No releases. Click “Refresh feeds” or add an RSS feed.",
  "скачано": "downloaded",
  "уже есть локально": "available locally",
  "спешл": "special",
  "Открыть страницу раздачи": "Open release page",
  "Скачать": "Download",
  "Релиз": "Release",
  "Аниме": "Anime",
  "Размер": "Size",
  "Сиды": "Seeds",
  "Действия": "Actions",
  "Magnet-ссылка открыта в торрент-клиенте": "Magnet link opened in torrent client",
  ".torrent сохранён:": "Saved .torrent:",
  "(открыт в торрент-клиенте)": "(opened in torrent client)",
  "Сопоставление с Shikimori": "Matching with Shikimori",
  "Не удалось скопировать. Выделите текст и нажмите Ctrl+C": "Could not copy. Select the text and press Ctrl+C",
  "Скопировано в буфер обмена": "Copied to clipboard",
  "Прокси для торрентов": "Torrent proxy",
  "Зеркало AniLiberty": "AniLiberty mirror",
  "Зеркало RuTor": "RuTor mirror",
  "Зеркало RuTracker": "RuTracker mirror",
  "Настройки подключения сохранены. Обновите ленты, чтобы проверить их.": "Connection settings saved. Refresh the feeds to test them.",
  "Последняя синхронизация:": "Last sync:",
  "Последняя синхронизация: ошибка —": "Last sync failed —",
  "Синхронизация ещё не выполнялась": "No previous sync",
  "Shikimori пользователь": "Shikimori user",
  "Полная синхронизация": "Full sync",
  "Загрузить из Shikimori": "Download from Shikimori",
  "Отправить в Shikimori": "Upload to Shikimori",
  "Выйти": "Sign out",
  "Синхронизация выполняется…": "Sync in progress…",
  "Полная синхронизация загружает список из Shikimori, затем отправляет локальные изменения. Черновики (изменённые локально) не перезаписываются сервером.": "Full sync downloads your Shikimori list and then uploads local changes. Local drafts are preserved.",
  "Как войти:": "How to sign in:",
  "1. Создайте приложение на": "1. Create an application at",
  "Копировать URL приложения": "Copy application URL",
  "Копировать": "Copy",
  "Укажите Redirect URI": "Set the Redirect URI to",
  "Копировать Redirect URI": "Copy Redirect URI",
  "2. Введите ниже": "2. Enter your",
  "и": "and",
  "3. Нажмите «Открыть Shikimori» — разрешите доступ приложению.": "3. Click “Open Shikimori” and grant the app access.",
  "4. Скопируйте выданный": "4. Copy the",
  "код": "code",
  "и вставьте его в поле «Код авторизации».": "and paste it into “Authorization code”.",
  "Client ID приложения Shikimori": "Shikimori application Client ID",
  "Client Secret приложения Shikimori": "Shikimori application Client Secret",
  "Открыть Shikimori": "Open Shikimori",
  "Создать приложение": "Create application",
  "Код авторизации": "Authorization code",
  "Вставьте код авторизации…": "Paste your authorization code…",
  "Войти": "Sign in",
  "Аккаунт Shikimori": "Shikimori account",
  "Полная синхронизация списка: прогресс, статусы, оценки и заметки": "Sync progress, statuses, scores and notes",
  "Автоотправка прогресса": "Send progress automatically",
  "После отметки серии отправлять изменения этого тайтла в Shikimori в фоновом режиме": "After marking an episode as watched, send changes for that title to Shikimori in the background",
  "Полная синхронизация выполняется вручную. Удаление действует только на этом компьютере.": "Start a full sync manually. Deletions only affect this computer.",
  "Интерфейс": "Interface",
  "Сворачивать в трей": "Minimize to system tray",
  "Скрывать окно с панели задач при сворачивании": "Hide the window from the taskbar when minimized",
  "При закрытии скрывать в трей": "Close to system tray",
  "Отслеживание просмотра и обновление RSS продолжатся в фоне": "Playback tracking and RSS updates will continue in the background",
  "Язык приложения": "App language",
  "Язык интерфейса и названий аниме": "Language for the interface and anime titles",
  "Статус при добавлении": "Default status",
  "Какой статус ставится новым тайтлам": "Status assigned to new titles",
  "Детектор просмотра": "Playback detection",
  "Автоматически определяет, что вы смотрите, и обновляет прогресс": "Detect what you watch and update your progress automatically",
  "Включить детектор": "Enable detection",
  "Опрос медиаплееров и браузеров в фоне": "Check media players and browsers in the background",
  "Авто-скробблинг": "Auto-scrobble",
  "Отмечать распознанную серию после 20 минут воспроизведения, подтверждённого плеером": "Mark a detected episode as watched after 20 minutes of playback reported by the player",
  "Добавлять новые тайтлы": "Add new titles",
  "Если файла нет в библиотеке — найти на Shikimori и добавить": "Look up missing titles on Shikimori and add them to your library",
  "Запущенные плееры": "Running players",
  "Не запущено ни одного поддерживаемого плеера": "No supported players running",
  "Поддерживаются: VLC, mpv, MPC-HC/BE, PotPlayer, Kodi, SMPlayer, Zoom Player; браузеры — на официальных стримингах.": "Supports VLC, mpv, MPC-HC/BE, PotPlayer, Kodi, SMPlayer, Zoom Player and browsers on official streaming sites.",
  "Папки наблюдения (по одной в строке)": "Watch folders (one per line)",
  "Сохранить папки": "Save folders",
  "Проверка распознавания": "Test detection",
  "Проверить": "Test",
  "Куда сохранять .torrent и как часто обновлять ленты": "Choose where to save .torrent files and how often to refresh feeds",
  "Папка для .torrent": "Folder for .torrent files",
  "Открывать торрент-клиентом": "Open in torrent client",
  "Автоматически открывать скачанный .torrent (только проверенные домены)": "Automatically open downloaded .torrent files from trusted domains only",
  "Интервал обновления лент": "Feed refresh interval",
  "В минутах, не менее 5": "In minutes, at least 5",
  "HTTP-прокси без авторизации используется для поиска и скачивания .torrent. Локальный Jackett подключается напрямую.": "Searches and .torrent downloads use an HTTP proxy without authentication. Local Jackett connects directly.",
  "Укажите адрес зеркала с http:// или https:// без пути. Оставьте поля пустыми для подключения напрямую по стандартным адресам.": "Enter a mirror address starting with http:// or https:// without a path. Leave blank to use the default addresses directly.",
  "Сохранить настройки подключения": "Save connection settings",
  "RuTracker через Jackett": "RuTracker via Jackett",
  "· настроен": "· configured",
  "Добавьте RuTracker в локальный Jackett. Вставьте адрес из Copy Torznab Feed и API Key из Jackett.": "Add RuTracker to your local Jackett. Paste the URL from Copy Torznab Feed and your Jackett API key.",
  "Локальный адрес Torznab": "Local Torznab URL",
  "Отключить RuTracker": "Disconnect RuTracker",
  "Данные и резервные копии": "Data and backups",
  "Экспорт в формате MyAnimeList XML и JSON, импорт списков": "Export MyAnimeList XML or JSON and import lists",
  "Экспорт MAL XML": "Export MAL XML",
  "Экспорт JSON": "Export JSON",
  "Импорт MAL XML": "Import MAL XML",
  "Импорт JSON": "Import JSON",
  "Обновить все жанры": "Refresh all genres",
  "Папка данных": "Data folder",
  "Открыть папку данных": "Open data folder",
  "Экспорт сохраняется на рабочем столе или в папке данных. Библиотека и настройки хранятся в library.json.": "Exports are saved to the desktop or data folder. The library and settings are stored in library.json.",
  "О программе": "About",
  "Журнал событий": "Activity log",
  "Событий пока нет": "No activity yet",
  "Сначала укажите папку просмотра": "Enter a watch folder first",
  "Открыть папку": "Open folder",
  "Папки наблюдения сохранены": "Watch folders saved",
  "Настройки RuTracker сохранены": "RuTracker settings saved",
  "RuTracker отключён": "RuTracker disconnected",
  "Папка сохранена": "Folder saved",
  "Папка загрузок qBittorrent": "qBittorrent download folder",
  "Выбрать папку": "Choose folder",
  "Папка по умолчанию торрент-клиента": "Torrent client's default folder",
  "Папка для новых загрузок, открытых в qBittorrent из TaigaRust.": "Used for new downloads opened in qBittorrent from TaigaRust.",
  "Папка загрузок не найдена или недоступна": "The download folder is missing or inaccessible",
  "Не удалось выбрать папку загрузок": "Could not choose the download folder",
  "Не удалось открыть папку загрузок": "Could not open the download folder",
  "Не найдена установленная программа qBittorrent": "Could not find an installed copy of qBittorrent",
  "Не удалось передать загрузку в qBittorrent": "Could not send the download to qBittorrent",
  "Введите Client ID": "Enter your Client ID",
  "Вставьте код авторизации": "Paste your authorization code",
  "Проверяю код авторизации…": "Checking authorization code…",
  "Добро пожаловать,": "Welcome,",
  "Аккаунт Shikimori отключён": "Shikimori account disconnected",
  "Введите имя файла": "Enter a filename",
  "Проверяю…": "Checking…",
  "Серия не определена — скробблинга не будет": "Unknown episode — progress will stay unchanged",
  "Неоднозначное совпадение — потребуется подтверждение": "Ambiguous match — confirmation required",
  "В библиотеке не найдено": "Not found in library",
  "✓ Будет отмечено:": "✓ Will mark as watched:",
  "(прогресс": "(progress",
  "✓ Распознано:": "✓ Matched:",
  "(серия уже отмечена)": "(already watched)",
  "Название:": "Title:",
  "Серия:": "Episode:",
  "Сезон:": "Season:",
  "Спешл:": "Special:",
  "да": "yes",
  "нет": "no",
  "Качество:": "Quality:",
  "Группа:": "Group:",
  "Совпадение:": "Match:",
  "Кандидаты:": "Candidates:",
  "Экспорт сохранён:": "Export saved:",
  "Закрыть": "Close",
  "Ключ API Jackett": "Jackett API key",
  "Тайтл не найден": "Title not found",
  "Неверный список жанров": "Invalid genre list",
  "Недопустимый статус": "Invalid status",
  "Неверное число": "Invalid number",
  "Серия уже отмечена или данные тайтла изменились": "This episode was already marked as watched or the title has changed",
  "Сначала сохраните папку в настройках": "Save the folder in Settings first",
  "Не удалось открыть": "Could not open the requested item",
  "Размер данных превышает 32 МБ": "Data exceeds 32 MB",
  "Неизвестный запрос": "Unknown request",
  "Добавлено": "Added",
  "Удалено локально": "Removed locally",
  "Папка не найдена или недоступна": "Folder not found or unavailable",
  "Драма": "Drama",
  "Комедия": "Comedy",
  "Сёнен": "Shounen",
  "Школа": "School",
  "Романтика": "Romance",
  "Экшен": "Action",
  "Фэнтези": "Fantasy",
  "Приключения": "Adventure",
  "Повседневность": "Slice of Life",
  "Фантастика": "Sci-Fi",
  "Ужасы": "Horror",
  "Мистика": "Mystery",
  "Меха": "Mecha",
  "Спорт": "Sports",
  "Триллер": "Thriller",
  "Сверхъестественное": "Supernatural",
  "Предыстория": "Prequel",
  "Продолжение": "Sequel",
  "Адаптация": "Adaptation",
  "Ответвление": "Side story",
  "Альтернативная версия": "Alternative version",
  "Другое": "Other",
  "Вышло": "Released",
  "Онгоинг": "Airing",
  "Анонс": "Announced",
  "получено {0}, новых {1}, обновлено {2}": "fetched {0}, new {1}, updated {2}",
  "Сопоставление с Shikimori: {0} из {1}": "Matched on Shikimori: {0} of {1}",
  "Получены жанры для {0} из {1} тайтлов": "Fetched genres for {0} of {1} titles",
  "Серия {0} не найдена в папках просмотра": "Episode {0} was not found in your watch folders",
  "Удалить «{0}» из библиотеки? На Shikimori запись останется и вернётся при загрузке списка.": "Remove “{0}” from your library? It will stay on Shikimori and return the next time you download your list.",
  "По запросу «{0}» ничего не найдено": "No results for “{0}”",
  "Лента обновлена: записей {0}, новых {1}": "Feed updated: entries {0}, new {1}",
  "Обновлено лент: {0}, ошибок: {1}. Новых релизов: {2}": "Feeds refreshed: {0}, errors: {1}. New releases: {2}",
  "Импорт завершён: добавлено {0}, обновлено {1}": "Import complete: added {0}, updated {1}",
  ". Сопоставляю {0} тайтлов с Shikimori в фоне…": ". Matching {0} titles with Shikimori in the background…",
  "Удалить ленту «{0}» и её релизы?": "Delete feed “{0}” and its releases?",
  "Спешл/OVA (эп. {0}) — прогресс не изменится": "Special/OVA (ep. {0}) — progress will stay unchanged",
  "Серия {0} засчитана": "Episode {0} counted",
  "Тайтлов в библиотеке: {0}": "Titles in library: {0}",
  "Статистика": "Statistics",
  "Статистика просмотров": "Viewing statistics",
  "По сохранённому прогрессу и статусам во всей библиотеке": "Based on saved progress and statuses across your entire library",
  "Всего просмотрено": "Total watched",
  "Серии ТВ": "TV episodes",
  "Спецсерии ТВ": "TV special episodes",
  "Фильмы": "Movies",
  "Спецвыпуски": "Special episodes",
  "Музыкальные клипы": "Music videos",
  "Не включено в итог из-за неизвестного или неподдерживаемого формата: {0}.": "Progress excluded from the total due to missing or unsupported formats: {0}.",
  "Завершено аниме": "Anime completed",
  "Начато аниме": "Anime started",
  "Пока нет просмотров": "No viewing progress yet",
  "Просмотрено серий по месяцам": "Episodes watched by month",
  "Только новые серии, отмеченные в TaigaRust. Прошлые просмотры без точных дат не учтены.": "Only episodes newly marked in TaigaRust. Earlier progress without viewing dates is excluded.",
  "Аниме по жанрам": "Anime by genre",
  "Доля от всех начатых аниме. У одного аниме может быть несколько жанров.": "Share of all started titles. A title can have several genres.",
  "Жанр не указан": "Unknown genre",
  "Не удалось загрузить статистику": "Could not load statistics",
  "Показано релизов: {0}": "Releases shown: {0}"
};

function t(key, ...values) {
  const text = language === 'en' && Object.hasOwn(english, key) ? english[key] : key;
  return values.length ? text.replace(/\{(\d+)\}/g, (_, i) => values[i]) : text;
}

// Keep filenames, user data and service diagnostics intact.
function localMessage(message = '') {
  if (language === 'ru') return message;
  return message.split('\n').map(line => {
    const [label, ...details] = line.split(/( — |: )/);
    return (t(label) + details.join('')).replace(/ • (\d+) эп\.$/, ' • $1 ep.');
  }).join('\n');
}

const STATUS_LABEL = {
  ALL: 'Все', WATCHING: 'Смотрю', COMPLETED: 'Просмотрено', ON_HOLD: 'Отложено', DROPPED: 'Брошено', PLANNED: 'В планах',
};
const STATUS_LIST = ['ALL', 'WATCHING', 'COMPLETED', 'ON_HOLD', 'DROPPED', 'PLANNED'];
const STATUS_SHORT = { WATCHING: 'Смотрю', COMPLETED: 'Готово', ON_HOLD: 'Пауза', DROPPED: 'Брошено', PLANNED: 'В планах' };
const SEASON_LABEL = { WINTER: 'Зима', SPRING: 'Весна', SUMMER: 'Лето', FALL: 'Осень' };

/* ============================================================
   Icons (feather-like, inline)
   ============================================================ */
const ICONS = {
  chart: '<path d="M4 3v17h17M9 15V9m5 6V4m5 11v-4"/>',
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

const libraryTitles = new Map();

function rememberTitles(items, complete) {
  if (complete) libraryTitles.clear();
  for (const { id, title, title_english } of items) libraryTitles.set(id, { title, title_english });
}

function localTitle(item) {
  const match = item.title_english ? item : libraryTitles.get(item.id);
  return match || item.title || item.title_english ? displayTitle(match || item) : '';
}

function displayTitle(a) {
  if (!a) return '';
  if (language === 'en' && a.title_english?.trim()) return a.title_english;
  return a.title?.trim() || a.title_english?.trim() || t('Без названия');
}
function scoreText(score) {
  const s = Number(score || 0);
  return s > 0 ? (s / 10).toFixed(1) : '';
}
function timeAgo(ts) {
  if (!ts) return '—';
  const timestamp = Number(ts); const sec = timestamp > 1e12 ? Math.floor(timestamp / 1000) : timestamp; // some APIs return ms
  const diff = Math.max(0, Math.floor(Date.now() / 1000 - sec));
  if (diff < 10) return t('только что');
  if (diff < 60) return `${diff} ${t('сек назад')}`;
  if (diff < 3600) return `${Math.floor(diff / 60)} ${t('мин назад')}`;
  if (diff < 86400) return `${Math.floor(diff / 3600)} ${t('ч назад')}`;
  return new Date(sec * 1000).toLocaleDateString(language);
}
function fmtDate(sec) {
  if (!sec) return '—';
  return new Date(sec * 1000).toLocaleString(language, { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
}
function debounce(fn, ms) {
  let t; return (...args) => { clearTimeout(t); t = setTimeout(() => fn(...args), ms); };
}

async function api(path, method = 'GET', body) {
  const raw = body === undefined ? '' : typeof body === 'string' ? body : JSON.stringify(body);
  try {
    const result = await window.__TAURI__.core.invoke('request', { path, method, raw });
    // Local writes can precede the next revision poll by up to 2.5 seconds.
    if (method !== 'GET' && /^\/api\/(library|import|settings|sync|feeds|releases|rutracker|detector\/resolve)\b/.test(path)) {
      dataVersion++;
    }
    return result;
  } catch (error) {
    throw new Error(localMessage(String(error)));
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
  return el;
}

/* ============================================================
   Startup
   ============================================================ */
function setupResizeMotion() {
  const main = $('.main');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const visible = new Set();
  const grids = { library: $('#lib-grid'), discover: $('#disc-grid'), settings: $('#settings-root') };
  const playing = new Map();
  let positions = new Map(), columns = 0, visit = navigation, frame = 0;

  function measure(grid) {
    const next = new Map();
    const height = window.innerHeight, scroll = main.scrollTop;
    let budget = 40;
    for (const card of visible) {
      if (!grid.contains(card)) continue;
      if (!budget--) break;
      const rect = card.getBoundingClientRect();
      if (rect.bottom <= 0 || rect.top >= height || !rect.width) continue;

      // Keep layout coordinates separate from any in-flight FLIP translation.
      let x = 0, y = 0;
      if (playing.has(card)) {
        const transform = getComputedStyle(card).transform;
        if (transform !== 'none') {
          const matrix = new DOMMatrixReadOnly(transform);
          x = matrix.m41;
          y = matrix.m42;
        }
      }
      next.set(card, { left: rect.left - x, top: rect.top + scroll - y, x, y });
    }
    return next;
  }

  function cancel() {
    for (const animation of playing.values()) animation.cancel();
    playing.clear();
  }

  function refresh() {
    if (!frame) frame = requestAnimationFrame(layout);
  }

  function layout() {
    frame = 0;
    const grid = grids[state.page];
    const previous = visit === navigation ? columns : 0;
    visit = navigation;
    if (!grid || reduced.matches || !grid.clientWidth) {
      cancel();
      columns = 0;
      positions.clear();
      return;
    }

    // WebView2 resolves auto-fill to one pixel length per track.
    const style = getComputedStyle(grid);
    columns = grid === grids.settings ? Number(style.columnCount)
      : style.gridTemplateColumns.split(' ').length;
    if (!previous) cancel();
    const first = positions;
    positions = measure(grid);
    if (!previous || previous === columns) return;

    // Retarget a second snap from the current visual offset, before paint.
    cancel();
    for (const [card, last] of positions) {
      const from = first.get(card);
      if (!from) continue;
      const dx = from.left + last.x - last.left;
      const dy = from.top + last.y - last.top;
      if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5) continue;
      const animation = card.animate([
        { transform: `translate(${dx}px, ${dy}px)` },
        { transform: 'translate(0, 0)' }
      ], { duration: 190, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' });
      playing.set(card, animation);
      animation.onfinish = () => {
        if (playing.get(card) !== animation) return;
        playing.delete(card);
        if (!playing.size) refresh();
      };
    }
  }

  // Register newly rendered nodes once. Resize and scroll only use intersections.
  const observer = new IntersectionObserver(entries => {
    for (const { target, isIntersecting, boundingClientRect: rect } of entries) {
      if (isIntersecting && rect.bottom > 0 && rect.top < window.innerHeight) visible.add(target);
      else visible.delete(target);
    }
    refresh();
  }, { threshold: [0, 0.00001] });
  // Settings stacks are transparent to the card animation at every width.
  function* mountedCards(nodes) {
    for (const node of nodes) {
      if (node.matches?.('.settings-stack')) yield* node.children;
      else if (node.matches?.('.card, .settings-card')) yield node;
    }
  }
  const mounts = new MutationObserver(records => {
    for (const { addedNodes, removedNodes } of records) {
      for (const node of mountedCards(removedNodes)) {
        observer.unobserve(node);
        visible.delete(node);
      }
      for (const node of mountedCards(addedNodes)) observer.observe(node);
    }
  });

  const resize = new ResizeObserver(refresh);
  window.addEventListener('resize', refresh);
  resize.observe(main, { box: 'border-box' });
  for (const grid of Object.values(grids)) {
    mounts.observe(grid, { childList: true });
    resize.observe(grid);
  }
  reduced.addEventListener('change', () => { cancel(); columns = 0; refresh(); });
}

async function init() {
  setupResizeMotion();
  iconify();
  const libraryPicker = $('#lib-genre');
  const discoverPicker = $('#disc-genre');
  const copy = libraryPicker.cloneNode(true);
  for (const el of copy.querySelectorAll('[id]')) el.id = 'disc-' + el.id;
  discoverPicker.replaceChildren(...copy.childNodes);
  setupGenrePicker(libraryPicker);
  setupGenrePicker(discoverPicker);
  setupYearSelect();
  setupAdvanced();
  try {
    const b = await api('/api/bootstrap');
    state.bootstrap = b;
    state.counts = b.counts || {};
    state.activity = b.activity || [];
    state.settings = b.settings || {};
    state.syncRunning = !!b.sync_running;
    $('#app-version').textContent = b.version || '3.3.0';
    applyTheme();
    applyLanguage(state.settings.title_language);
    acceptUpdate(b.update);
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
  graphite: 'Графит', amethyst: 'Аметист', ruby: 'Рубин',
};

function currentTheme() {
  return Object.hasOwn(themes, state.settings.theme) ? state.settings.theme : 'dark';
}

function themePicker() {
  return `<fieldset class="theme-picker">
    <legend>${t('Тема оформления')}</legend>
    <div class="theme-options">
      ${Object.entries(themes).map(([id, label]) => `
        <label class="theme-choice">
          <input type="radio" name="theme" value="${id}" ${currentTheme() === id ? 'checked' : ''} onchange="selectTheme(this)">
          <span class="theme-sample theme-${id}" aria-hidden="true"><i></i><i></i><i></i></span>
          <span class="theme-label">${t(label)}</span>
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

function applyGlassOpacity(percent) {
  document.documentElement.style.setProperty('--glass-alpha', percent / 100);
  const output = $('#glass-opacity-value');
  if (output) output.value = `${percent}%`;
}

function applyTheme() {
  const theme = currentTheme();
  const classes = document.body.classList;
  for (const name of [...classes]) if (name.startsWith("theme-")) classes.remove(name);
  classes.add(`theme-${theme}`);
  const frosted = state.settings.frosted_glass !== false;
  document.body.classList.toggle('frosted', frosted);
  const slider = $('#glass-opacity');
  if (slider) slider.disabled = !frosted;
  applyGlassOpacity(state.settings.glass_opacity ?? 75);
  document.body.classList.toggle('native-backdrop', !!state.bootstrap?.native_backdrop);
}
function applyLanguage(lang) {
  language = lang === 'en' || lang === 'english' ? 'en' : 'ru';
  state.settings.title_language = language;
  document.documentElement.lang = language;
  for (const el of $$('[data-i18n]')) el.textContent = t(el.dataset.i18n);
  for (const attr of ['placeholder', 'aria-label']) {
    for (const el of $$('[data-i18n-' + attr + ']')) {
      el.setAttribute(attr, t(el.getAttribute('data-i18n-' + attr)));
    }
  }
  updateSortControls('lib', state.libFilter);
  updateSortControls('disc', state.discover);
  syncPill();
  state.nowSnapshot = undefined;
  handleNowPlaying(state.nowPlaying);
  renderStatusTabs();
  renderGenreFilter($('#lib-genre'), libraryGenres);
  renderDiscoverGenres();
  if ($('#lib-grid').hasChildNodes()) {
    renderLibrary();
    $('#genre-count').textContent = t('Найдено') + ' ' + state.library.length;
  }
  const d = state.discover;
  $('#disc-active').textContent = advancedSummary(d.advanced);
  $('#disc-invalid').textContent = '';
  if (d.error) renderDiscoverError(d.error);
  else if (d.tab === 'search' && !d.query && !d.loadedOnce) showSearchPrompt();
  else if (d.loadedOnce || d.query) renderDiscover();
  if ($('#feeds-list').hasChildNodes()) renderFeeds();
  if ($('#releases-table').hasChildNodes()) renderReleases();
  if ($('#settings-root').hasChildNodes()) {
    // Preserve unfinished edits, including OAuth fields, only during this repaint.
    const fields = $$('#settings-root input[id], #settings-root textarea[id]');
    renderSettings();
    for (const field of fields) {
      const replacement = document.getElementById(field.id);
      if (replacement && field.type !== 'file') replacement.value = field.value;
    }
  }
}

function syncPill() {
  const button = $('#lib-sync');
  button.disabled = state.syncRunning;
  button.setAttribute('aria-busy', String(state.syncRunning));
  $('#lib-sync-label').textContent = state.syncRunning ? t('Синхронизация…') : t('Синхронизировать');
  button.title = state.settings.shikimori_token
    ? t('Загрузить список из Shikimori и отправить локальные изменения')
    : t('Подключить Shikimori в настройках');
  const pill = $('#sync-pill'); const text = $('#sync-pill-text');
  pill.classList.remove('on', 'busy');
  if (state.syncRunning) { pill.classList.add('busy'); text.textContent = t('Синхронизация…'); return; }
  if (state.settings.shikimori_token) {
    pill.classList.add('on');
    text.textContent = `Shikimori: ${state.settings.shikimori_user || t('подключён')}`;
  } else {
    text.textContent = t('Shikimori не подключён');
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
        dataVersion++;
        refreshLibraryDebounced();
        if (state.page === 'torrents') { loadFeeds(); refreshReleasesDebounced(); }
      }
      if (state.page === 'statistics' && statisticsKey !== undefined) loadStatistics();
      revision = r.revision;
      handleNowPlaying(r.now);
      acceptUpdate(r.update);
    } catch { /* Retry on the next poll. */ }
    setTimeout(poll, 2500);
  }
  poll();
}

const refreshReleasesDebounced = debounce(() => { if (state.page === 'torrents') loadReleases(true); }, 900);
const refreshLibraryDebounced = debounce(() => { if (state.page === 'library') loadLibrary(true); refreshCounts(); }, 350);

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
        if (r.pull) parts.push(t('получено {0}, новых {1}, обновлено {2}', r.pull.fetched, r.pull.added, r.pull.updated));
        if (r.push) parts.push(`${t('отправлено')} ${r.push.pushed}` + (r.push.failed ? `${t(', ошибок')} ${r.push.failed}` : ''));
        toast(t('Синхронизация завершена:') + ' ' + (parts.join('; ') || t('готово')), r.push && r.push.failed ? 'warn' : 'success', 6000);
      } else {
        toast(t('Синхронизация не удалась:') + ' ' + (data.error || t('неизвестная ошибка')), 'error', 7000);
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
      if (data && data.total) toast(t('Сопоставление с Shikimori: {0} из {1}', data.matched, data.total), 'success');
      refreshCounts();
      break;
    }
    case 'job_error': toast(`${t('Ошибка задачи')} ${data.job || ''}: ${data.message || ''}`, 'error', 7000); break;
    case 'releases_changed': refreshReleasesDebounced(); break;
    case 'feeds_changed': if (state.page === 'torrents') loadFeeds(); break;
    default: break;
  }
}

async function refreshCounts() {
  try {
    const res = await api('/api/library?status=ALL&sort=updated');
    rememberTitles(res.items || [], true);
    refreshDiscoverLinks(res.items || []);
    state.counts = res.counts || state.counts;
    libraryGenres = res.genres || [];
    renderDiscoverGenres();
    if (state.page === 'library') renderStatusTabs();
  } catch (e) { /* ignore */ }
}

/* ============================================================
   Navigation
   ============================================================ */
// Each key describes the DOM already mounted or its latest in-flight request.
let dataVersion = 0, navigation = 0;
let libraryKey, feedsVersion, releasesKey, settingsKey, seasonRequest;
const settingsStamp = () => [dataVersion, language, state.syncRunning].join(':');

async function go(page) {
  const visit = ++navigation;
  state.page = page;
  $$('.nav-item').forEach(b => b.classList.toggle('active', b.dataset.page === page));
  $$('.page').forEach(p => p.classList.toggle('hidden', p.id !== 'page-' + page));

  // Let the WebView paint the mounted page before starting any refresh.
  await new Promise(resolve => requestAnimationFrame(() => setTimeout(resolve, 0)));
  if (visit !== navigation) return;
  const d = state.discover;
  if (page === 'library') await loadLibrary(true);
  else if (page === 'statistics') await loadStatistics();
  else if (page === 'discover' && d.tab === 'season' && !d.loadedOnce && seasonRequest !== d.reqId) await loadSeason(1);
  else if (page === 'torrents') await Promise.all([loadFeeds(true), loadReleases(true)]);
  else if (page === 'settings' && settingsKey !== settingsStamp()) {
    const stamp = settingsStamp();
    const refreshed = await refreshBootstrap();
    if (visit !== navigation) return;
    renderSettings();
    settingsKey = refreshed ? stamp : undefined;
  }
}

async function refreshBootstrap() {
  try {
    const b = await api('/api/bootstrap');
    state.bootstrap = b; state.counts = b.counts || state.counts; state.activity = b.activity || [];
    state.settings = b.settings || state.settings;
    applyTheme();
    if (state.settings.title_language !== language) applyLanguage(state.settings.title_language);
    else syncPill();
    acceptUpdate(b.update);
    return true;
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
    const name = playing.matched ? displayTitle(playing.matched) : (playing.parsed && playing.parsed.title) || playing.filename || t('Неизвестно');
    const ep = playing.parsed && playing.parsed.episode != null ? ` ${t('• эп.')} ${playing.parsed.episode}` : '';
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
  const title = matched ? displayTitle(matched) : (parsed.title || p.filename || t('Неизвестный файл'));
  const playbackLabel = fallback => esc((language === 'ru' && p.message) || t(fallback));
  const statusChip = p.status === 'matched' ? `<span class="np-chip">${ico('check', 12)} ${playbackLabel('Распознано')}</span>`
    : p.status === 'ambiguous' ? `<span class="np-chip warn">${playbackLabel('Неоднозначно')}</span>`
    : p.status === 'special' ? `<span class="np-chip muted">${playbackLabel('Спешл')}</span>`
    : `<span class="np-chip err">${playbackLabel('Не распознано')}</span>`;

  const epText = ep != null ? `${t('Серия')} ${ep}${total ? ' ' + t('из') + ' ' + total : ''}` : t('Серия не определена');
  const clock = ep > 0 && !parsed.is_special && !p.scrobbled && p.threshold_seconds
    ? '<span class="np-timer"></span>' : '';
  const seasonText = parsed.season ? ` ${t('• сезон')} ${parsed.season}` : (parsed.alt_season ? ` ${t('• сезон')} ${parsed.alt_season}` : '');

  let actions = '';
  if (matched) {
    actions += `<button class="btn btn-sm btn-primary" onclick="openAnime(${matched.id})">${t('Открыть')}</button>`;
    if (ep > 0 && !parsed.is_special && !p.scrobbled && ep > (matched.progress || 0)) {
      actions += `<button class="btn btn-sm" onclick="resolveCandidate(${matched.id})">${t('Отметить серию')} ${ep}</button>`;
    }
  }
  actions += `<button class="btn btn-sm btn-ghost" onclick="dismissNow()">${t('Скрыть')}</button>`;

  let candidates = '';
  if (p.status === 'unknown' || p.status === 'ambiguous') {
    const list = (p.candidates || []).slice(0, 4);
    if (list.length) {
      candidates = `<div class="np-candidates">` + list.map((c) =>
        `<button class="btn btn-sm" onclick="resolveCandidate(${c.id})" title="${t('Совпадение')} ${(c.score * 100).toFixed(0)}%">` +
        `${esc(localTitle(c))}${ep != null ? ` <span class="muted">${t('— эп.')} ${ep}</span>` : ''}</button>`).join('') + `</div>`;
    } else {
      candidates = `<div class="np-candidates"><button class="btn btn-sm" onclick="searchFromNow()">${ico('search', 14)} ${t('Найти в каталоге')}</button></div>`;
    }
  }

  box.classList.remove('hidden');
  box.innerHTML = `
    <div class="np-card">
      ${coverImg(matched ? matched.cover : '', title, 'np-cover')}
      <div class="np-info">
        <div class="np-eyebrow"><span class="np-eq"><i></i><i></i><i></i></span> ${t('Сейчас играет •')} ${p.scrobbled ? t('Серия {0} засчитана', ep) : epText}${seasonText} ${clock}</div>
        <div class="np-title">${esc(title)}</div>
        <div class="np-sub">${esc(p.filename || '')}</div>
        <div style="margin-top:6px">${statusChip} ${matched && total ? `<span class="muted small">${t('прогресс:')} ${matched.progress || 0} / ${total}</span>` : ''}</div>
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
  const ep = p?.parsed?.episode; if (!ep || p.parsed.is_special) return toast(t('Проверьте номер серии'),'warn');
  try {
    const res = await api('/api/detector/resolve', 'POST', { anime_id: animeId, episode: ep });
    toast(`${t('Отмечено:')} ${displayTitle(res.item)} ${t('— серия')} ${ep}`, 'success');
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
  const hint = filter.sort === 'title' ? (asc ? t('А → Я') : t('Я → А'))
    : ['updated', 'added', 'aired_on'].includes(filter.sort) ? (asc ? t('сначала старые') : t('сначала новые'))
    : (asc ? t('сначала меньшие значения') : t('сначала большие значения'));
  button.title = (asc ? t('По возрастанию') : t('По убыванию')) + ' (' + hint + ')';
  button.setAttribute('aria-label', button.title + t('. Изменить направление сортировки'));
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
  // Keep the loaded set for local sorts after Show More. REST popularity
  // has no numeric field, so switching back to it needs the original order.
  if (criterion && f.loadedOnce && criterion !== 'popularity' && (!f.hasNext || f.page > 1)) {
    return renderDiscover();
  }
  if (criterion && (f.loadedOnce || $('#disc-grid .skeleton'))) {
    if (f.tab === 'search') return loadSearch(1, f.query, true);
    return loadSeason(1, true);
  }
  if (f.loadedOnce) renderDiscover();
}
function setupGenrePicker(picker) {
  picker.addEventListener('toggle', () => {
    if (picker.open) {
      $('.genre-search', picker).focus({ preventScroll: true });
      if (picker.id === 'disc-genre' || language === 'en') loadDiscoverGenres();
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

function updateGenreLabel(picker) {
  const names = [...genreState(picker).genres].map(genreLabel);
  $('.genre-label', picker).textContent = names.length > 1 ? `${t('Жанры ·')} ${names.length}` : names[0] || t('Все жанры');
  $('summary', picker).title = names.join(', ') || t('Все жанры');
  picker.classList.toggle('selected', names.length > 0);
}
function applyGenres(picker) {
  updateGenreLabel(picker);
  const f = genreState(picker);
  if (f === state.libFilter) return loadLibrary();
  if (f.tab === 'season') return loadSeason(1);
  const query = $('#disc-search-input').value.trim();
  if (query.length >= 2 || f.query || f.loadedOnce || f.genres.size || advancedSummary(f.advanced)) loadSearch(1, query.length >= 2 ? query : f.query);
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
  $('#genre-job-status').textContent = button.disabled ? t('Загрузка жанров…')
    : result?.error ? `${t('Не удалось закончить загрузку.')} ${localMessage(result.error)}`
    : result?.processed ? t('Получены жанры для {0} из {1} тайтлов', result.matched, result.processed)
    : result ? t('В библиотеке нет тайтлов для обновления') : '';
}

async function refreshAllGenres() {
  if (state.requestingGenres || state.genreJob.running) return;
  state.requestingGenres = true;
  renderGenreJob();
  try {
    await api('/api/library/enrich-genres', 'POST', { all: true });
    state.genreJob = { running: true };
  } catch (e) {
    toast(`${t('Не удалось загрузить жанры:')} ${e.message}`, 'error', 7000);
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
  $('.genre-empty', picker).textContent = options.length ? t('Жанр не найден') : t('Жанры ещё не загружены');
}

let libraryGenres = [];
let catalogGenres;
let loadingCatalog = false;

async function loadDiscoverGenres() {
  if (catalogGenres || loadingCatalog) return;
  loadingCatalog = true;
  try {
    catalogGenres = await api('/api/anime/genres');
    for (const genre of catalogGenres) {
      for (const alias of [genre.name, genre.russian]) {
        if (alias) genreAliases.set(alias.trim().toLowerCase(), genre);
      }
    }
    renderGenreFilter($('#lib-genre'), libraryGenres);
    renderDiscoverGenres();
  } catch (e) {
    toast(e.message, 'error');
  } finally { loadingCatalog = false; }
}

const genreAliases = new Map();

function genreLabel(name) {
  const entry = genreAliases.get(name.toLowerCase());
  return (language === 'en' ? entry?.name : entry?.russian)?.trim() || t(name);
}

function renderDiscoverGenres() {
  const names = new Map();
  for (const name of [...state.discover.genres, ...libraryGenres]) names.set(name.toLowerCase(), name);
  for (const genre of catalogGenres || []) {
    const ru = genre.russian?.trim(), en = genre.name?.trim();
    const name = ru || en;
    if (name && !names.has(ru?.toLowerCase()) && !names.has(en?.toLowerCase())) names.set(name.toLowerCase(), name);
  }
  renderGenreFilter($('#disc-genre'), [...names.values()]);
}

function renderGenreFilter(picker, genres) {
  const selected = genreState(picker).genres;
  const names = [...new Set([...genres, ...selected])];
  updateGenreLabel(picker);
  const options = names.map(name => [name, genreLabel(name)]);
  options.sort((a, b) => a[1].localeCompare(b[1], language));
  const key = JSON.stringify([language, options, [...selected]]);
  if (key === picker.dataset.optionsKey) return;
  picker.dataset.optionsKey = key;
  $('.genre-options', picker).innerHTML = options.map(([name, label]) =>
    `<label class="check"><input type="checkbox" value="${esc(name)}" ${selected.has(name) ? 'checked' : ''}>${esc(label)}</label>`).join('');
  filterGenreOptions(picker);
}

function appendGenres(qs, f) {
  if (f.genres.size) {
    qs.set('genres', JSON.stringify([...f.genres]));
    qs.set('genre_mode', f.genreMode);
  }
}

let statisticsKey, statisticsRequest = 0;
async function loadStatistics() {
  const today = new Date();
  const key = [dataVersion, language, today.getFullYear(), today.getMonth()].join(':');
  if (key === statisticsKey) return;
  statisticsKey = key;
  const request = ++statisticsRequest;
  const root = $('#statistics-root');
  const dates = Array.from({length: 12}, (_, i) => new Date(today.getFullYear(), today.getMonth() - 11 + i, 1));
  const months = dates.map(date => date.getTime() / 1000);
  try {
    const stats = await api('/api/statistics?' + new URLSearchParams({months: JSON.stringify(months)}));
    if (request !== statisticsRequest) return;
    renderStatistics(root, stats, dates);
  } catch (error) {
    if (request !== statisticsRequest) return;
    statisticsKey = undefined;
    root.innerHTML = `<div class="empty"><h3>${t('Не удалось загрузить статистику')}</h3>
      <p>${esc(error.message)}</p><button class="btn" onclick="loadStatistics()">${t('Повторить')}</button></div>`;
  }
}

function renderStatistics(root, stats, dates) {
  const formats = [
    ['tv', t('Серии ТВ')], ['tv_special', t('Спецсерии ТВ')], ['movie', t('Фильмы')],
    ['ova', 'OVA'], ['ona', 'ONA'], ['special', t('Спецвыпуски')], ['music', t('Музыкальные клипы')]
  ];
  if (stats.content.oad) formats.splice(4, 0, ['oad', 'OAD']);
  const breakdown = formats.map(([key, label]) =>
    `<div data-format="${key}"><span>${label}</span><b>${(stats.content[key] || 0).toLocaleString(language)}</b></div>`
  ).join('');
  const metric = (icon, label, count) => `<div class="set-card">
    <h3><span class="ico">${ico(icon)}</span>${t(label)}</h3>
    <strong>${count.toLocaleString(language)}</strong></div>`;
  const totals = `<div class="stat-totals">
    ${metric('tv', 'Всего просмотрено', stats.total)}
    ${metric('check', 'Завершено аниме', stats.completed)}
    ${metric('eye', 'Начато аниме', stats.watched)}
  </div>
  <div class="set-card stat-formats">
    ${breakdown}
    ${stats.unclassified ? `<small class="muted">${t('Не включено в итог из-за неизвестного или неподдерживаемого формата: {0}.', stats.unclassified.toLocaleString(language))}</small>` : ''}
  </div>`;
  if (!stats.watched && !stats.months.some(Boolean)) {
    root.innerHTML = totals + `<div class="empty"><h3>${t('Пока нет просмотров')}</h3></div>`;
    return;
  }
  const month = new Intl.DateTimeFormat(language, {month:'short'});
  const full = new Intl.DateTimeFormat(language, {month:'long', year:'numeric'});
  const peak = Math.max(1, ...stats.months);
  const bars = stats.months.map((count, i) => {
    const date = dates[i];
    return `<div title="${full.format(date)} · ${count}">
      <b>${count}</b><i style="height:${count / peak * 96}px"></i>
      <span>${month.format(date).replace(/\.$/, '')}</span><small>${date.getFullYear()}</small></div>`;
  }).join('');
  const genres = stats.genres.map(([name, count]) => [genreLabel(name), count]);
  if (stats.unknown) genres.push([t('Жанр не указан'), stats.unknown]);
  genres.sort(([a, x], [b, y]) => y - x || a.localeCompare(b, language));
  const rows = genres.map(([name, count]) => `<div class="stat-genre">
    <span>${esc(name)}</span><div><i style="width:${100 * count / stats.watched}%"></i></div>
    <b>${count}</b></div>`).join('');
  root.innerHTML = totals + `<div class="stat-charts">
    <section class="set-card">
      <h3>${t('Просмотрено серий по месяцам')}</h3>
      <p>${t('Только новые серии, отмеченные в TaigaRust. Прошлые просмотры без точных дат не учтены.')}</p>
      <div class="stat-months">${bars}</div>
    </section>
    <section class="set-card">
      <h3>${t('Аниме по жанрам')}</h3>
      <p>${t('Доля от всех начатых аниме. У одного аниме может быть несколько жанров.')}</p>
      <div class="stat-genres">${rows}</div>
    </section></div>`;
}

let libraryRequest = 0;
async function loadLibrary(reuse = false) {
  const f = state.libFilter;
  const qs = new URLSearchParams({ status: f.status, q: f.q, sort: f.sort, order: f.order });
  appendGenres(qs, f);
  const key = [dataVersion, language, qs].join(':');
  if (reuse === true && libraryKey === key) return;
  libraryKey = key;
  const requestId = ++libraryRequest;
  try {
    const res = await api('/api/library?' + qs.toString());
    if (requestId !== libraryRequest) return;
    state.library = res.items || [];
    rememberTitles(state.library, f.status === 'ALL' && !f.q && !f.genres.size);
    state.counts = res.counts || state.counts;
    libraryGenres = res.genres || [];
    $('#genre-count').textContent = `${t('Найдено')} ${state.library.length}`;
    renderGenreFilter($('#lib-genre'), libraryGenres);
    renderDiscoverGenres();
    renderStatusTabs();
    renderLibrary();
  } catch (e) {
    if (requestId !== libraryRequest) return;
    libraryKey = undefined;
    $('#lib-grid').innerHTML = `<div class="empty"><div class="big-ico">${ico('alert', 52)}</div><h3>${t('Не удалось загрузить библиотеку')}</h3><p>${esc(e.message)}</p></div>`;
  }
}

function renderStatusTabs() {
  const total = STATUS_LIST.slice(1).reduce((sum, s) => sum + (state.counts[s] || 0), 0);
  $('#status-tabs').innerHTML = STATUS_LIST.map((s) => {
    const count = s === 'ALL' ? total : (state.counts[s] || 0);
    return `<button class="tab ${state.libFilter.status === s ? 'active' : ''}" onclick="setStatusFilter('${s}')">${t(STATUS_LABEL[s])}<span class="tab-count">${count}</span></button>`;
  }).join('');
  $('#lib-subtitle').textContent = total ? `${t('Тайтлов в библиотеке: {0}', total)} • ${state.settings.shikimori_token ? t('Shikimori подключён') : t('локальный список')}` : t('Добавьте первое аниме из каталога');
}

function renderLibrary() {
  const grid = $('#lib-grid');
  const items = state.library;
  if (!items.length) {
    const filtered = state.libFilter.status !== 'ALL' || state.libFilter.q || state.libFilter.genres.size;
    grid.innerHTML = `<div class="empty">
      <div class="big-ico">${ico(filtered ? 'search' : 'library', 52)}</div>
      <h3>${filtered ? t('Ничего не найдено') : t('Библиотека пока пуста')}</h3>
      <p>${filtered ? t('Попробуйте изменить фильтр или поисковый запрос') : t('Найдите аниме в каталоге Shikimori или импортируйте список из MyAnimeList / JSON')}</p>
      ${filtered ? '' : `<button class="btn btn-primary" style="margin-top:8px" onclick="go('discover')">${ico('compass', 16)} ${t('Открыть каталог')}</button>`}
    </div>`;
    return;
  }
  grid.innerHTML = items.map((a) => libraryCard(a)).join('');
}

function libraryCard(a) {
  const episode = a.next_episode;
  const watchTitle = a.has_next_episode
    ? t('Смотреть серию') + ' ' + episode
    : t('Серия {0} не найдена в папках просмотра', episode);
  const title = displayTitle(a);
  const total = a.total_episodes || 0;
  const progress = a.progress || 0;
  const pct = total > 0 ? Math.min(100, Math.round(progress / total * 100)) : (progress > 0 ? 8 : 0);
  const score = scoreText(a.score);
  const metaRight = [a.format, a.season_year].filter(Boolean).join(' • ') || t(STATUS_LABEL[a.list_status]) || '';
  return `<div class="anime-card card" onclick="openAnime(${a.id})" title="${esc(title)}">
    <div class="card-cover-wrap">
      ${coverImg(a.cover, title, 'card-cover')}
      <div class="cover-shade"></div>
      ${score ? `<div class="card-score">★ ${score}</div>` : ''}
      <div class="card-status ${String(a.list_status).toLowerCase()}">${esc(t(STATUS_SHORT[a.list_status]) || a.list_status)}</div>
      <div class="card-hover" onclick="event.stopPropagation()">
        <button class="mini-btn" title="${esc(watchTitle)}" aria-label="${esc(watchTitle)}"
          ${a.has_next_episode ? '' : 'disabled'} onclick="event.stopPropagation();playNext(${a.id},${episode},this)">${ico('play', 16)}</button>
        <button class="mini-btn" title="${t('+1 серия')}" onclick="event.stopPropagation();bump(${a.id},1)">${ico('plus', 16)}</button>
        <button class="mini-btn" title="${t('−1 серия')}" onclick="event.stopPropagation();bump(${a.id},-1)">${ico('minus', 16)}</button>
        <button class="mini-btn" title="${t('Редактировать')}" onclick="event.stopPropagation();openAnime(${a.id})">${ico('edit', 16)}</button>
        ${a.service_id ? `<button class="mini-btn" title="${t('Открыть на Shikimori')}" onclick="event.stopPropagation();openShikimori(${a.service_id})">${ico('external', 16)}</button>` : ''}
      </div>
    </div>
    <div class="card-body">
      <div class="card-title">${esc(title)}</div>
      <div class="progress"><i style="width:${pct}%"></i></div>
      <div class="card-meta"><span>${progress} / ${total || '?'} ${t('эп.')}</span><span>${esc(metaRight)}</span></div>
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
    `<button class="rel-chip" onclick="openDiscoverDetails(${r.id})">${r.cover ? `<img src="${esc(r.cover)}" alt="">` : ''}<span>${esc(displayTitle(r))}</span><small>${esc(t(r.relation || ''))}</small></button>`).join('');
  openModal(`
    <div class="modal-head">
      <div><h2>${esc(title)}</h2><p>${esc(alternatives.filter((x) => x !== title).slice(0, 2).join(' • '))}</p></div>
      <button class="modal-close" aria-label="${t('Закрыть')}" onclick="closeModal()">${ico('x', 20)}</button>
    </div>
    <div class="modal-body">
      <div class="detail-hero">
        ${coverImg(item.cover, title, 'detail-cover')}
        <div class="detail-meta">
          <div class="chips">
            <span class="pill violet">${esc(t(STATUS_LABEL[item.list_status]) || item.list_status)}</span>
            ${item.format ? `<span class="pill">${esc(item.format)}</span>` : ''}
            ${item.season_year ? `<span class="pill">${esc(item.season_year)}${item.season ? ' • ' + esc(t(SEASON_LABEL[item.season]) || item.season) : ''}</span>` : ''}
            ${item.airing_status ? `<span class="pill">${esc(t(item.airing_status))}</span>` : ''}
            ${(item.genres || []).slice(0, 5).map((g) => `<span class="pill">${esc(genreLabel(g))}</span>`).join('')}
          </div>
          <button id="watch-next" class="btn btn-primary" disabled>${t('Поиск серии в папках просмотра…')}</button>
          <div class="form-grid" style="margin-top:4px">
            <div class="field"><label>${t('Статус')}</label>
              <select id="ed-status" class="select">${['WATCHING', 'COMPLETED', 'ON_HOLD', 'DROPPED', 'PLANNED'].map((s) => `<option value="${s}" ${s === item.list_status ? 'selected' : ''}>${t(STATUS_LABEL[s])}</option>`).join('')}</select>
            </div>
            <div class="field"><label>${t('Прогресс')}</label>
              <div class="stepper">
                <button class="btn btn-icon btn-sm" onclick="stepEditProgress(-1)">−</button>
                <input id="ed-progress" class="input" type="number" min="0" value="${item.progress || 0}">
                <button class="btn btn-icon btn-sm" onclick="stepEditProgress(1)">+</button>
                <span class="muted">/ <input id="ed-total" class="input" style="width:64px" type="number" min="0" value="${item.total_episodes || 0}"></span>
              </div>
            </div>
            <div class="field"><label>${t('Оценка (0–100, на Shikimori округляется до 0–10)')}</label>
              <input id="ed-score" class="input" type="number" min="0" max="100" step="1" value="${Math.round(item.score || 0)}">
            </div>
            <div class="field"><label>${t('Связь с Shikimori')}</label>
              <div class="btn-row">
                ${item.service_id ? `<button class="btn btn-sm" onclick="refreshAnime(${item.id})">${ico('refresh', 14)} ${t('Обновить данные')}</button><button class="btn btn-sm" onclick="openShikimori(${item.service_id})">${ico('external', 14)} Shikimori</button>` : `<span class="muted small" style="align-self:center">${t('Не связан с Shikimori')}</span>`}
              </div>
            </div>
            <div class="field full"><label>${t('Заметки')}</label>
              <textarea id="ed-notes" class="input" rows="2" placeholder="${t('Личные заметки…')}">${esc(item.notes || '')}</textarea>
            </div>
          </div>
        </div>
      </div>
      ${relationChips ? `<div><div class="section-title">${t('Связанные тайтлы')}</div><div class="rel-chips" style="margin-top:8px">${relationChips}</div></div>` : ''}
      <label class="check"><input type="checkbox" id="anime-russian-audio" checked> ${t('Искать торренты только с русской озвучкой')}</label>
    </div>
    <div class="modal-foot">
      <button class="btn btn-danger" onclick="deleteAnime(${item.id}, ${esc(JSON.stringify(title))})">${ico('trash', 15)} ${t('Удалить')}</button>
      <button class="btn" onclick="findTorrentsFor(${item.id})">${ico('rss', 15)} ${t('Найти торренты')}</button>
      <button class="btn" onclick="openExternal(this.dataset.url)" data-url="${esc('https://rutracker.org/forum/tracker.php?nm=' + encodeURIComponent(item.title || item.title_english || title))}">${ico('external', 15)} ${t('Поиск на RuTracker')}</button>
      <span class="grow"></span>
      <button class="btn btn-ghost" onclick="closeModal()">${t('Отмена')}</button>
      <button class="btn btn-primary" onclick="saveAnime(${item.id})">${ico('check', 15)} ${t('Сохранить')}</button>
    </div>
  `);
  const watch = $('#watch-next');
  const fields = ['status', 'progress', 'total', 'score', 'notes'].map(key => $('#ed-' + key));
  const initial = fields.map(field => field.value);
  try {
    const { episode, available, active } = await api(`/api/library/${animeId}/next-file`);
    if (active) {
      watch.textContent = t('Просмотр уже запущен');
    } else if (!available) {
      watch.textContent = t('Серия {0} не найдена в папках просмотра', episode);
    } else {
      watch.innerHTML = `${ico('play', 16)} ${t('Смотреть серию')} ${episode}`;
      watch.disabled = false;
      watch.onclick = async () => {
        if (fields.some((field, i) => field.value !== initial[i])) {
          toast(t('Сохраните изменения перед просмотром'));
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
    watch.textContent = t('Не удалось проверить папки просмотра');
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
    if (payload.list_status === 'COMPLETED' && payload.total_episodes > 0) {
      payload.entered_progress = payload.progress;
      payload.progress = payload.total_episodes;
    }
    await api(`/api/library/${animeId}`, 'PUT', payload);
    closeModal(); toast(t('Сохранено'), 'success', 2200);
    refreshCounts();
    if (state.page === 'library') loadLibrary();
  } catch (e) { toast(e.message, 'error'); }
}

async function refreshAnime(animeId) {
  try {
    const res = await api(`/api/library/${animeId}/refresh`, 'POST', {});
    toast(`${t('Данные обновлены:')} ${displayTitle(res.item)}`, 'success');
    closeModal(); if (state.page === 'library') loadLibrary();
  } catch (e) { toast(e.message, 'error', 6000); }
}

async function deleteAnime(animeId, title) {
  if (!confirm(t('Удалить «{0}» из библиотеки? На Shikimori запись останется и вернётся при загрузке списка.', title))) return;
  try {
    await api(`/api/library/${animeId}`, 'DELETE');
    closeModal(); toast(t('Удалено из библиотеки'), 'info');
    refreshCounts();
    if (state.page === 'library') loadLibrary();
  } catch (e) { toast(e.message, 'error'); }
}

async function findTorrentsFor(animeId) {
  const russianAudio = $('#anime-russian-audio').checked;
  closeModal();
  toast(t('Ищу релизы на AniLiberty, RuTor, RuTracker и Nyaa…'), 'info', 2500);
  try {
    const res = await api(`/api/library/${animeId}/torrents`, 'POST', { russian_audio: russianAudio });
    const r = res.result || {};
    state.torrents.feedId = res.feed_id;
    $('#rel-russian-audio').checked = russianAudio;
    torrentNotice(`${t('Найдено релизов:')} ${r.entries || 0}`, r.warnings);
    await go('torrents');
  } catch (e) { toast(e.message, 'error', 7000); }
}

/* ============================================================
   Discover (season charts + search)
   ============================================================ */
const formats = {
  tv: 'TV', tv_special: 'ТВ-спешл', movie: 'Фильм', ova: 'OVA', ona: 'ONA', special: 'Спецвыпуск', music: 'Музыка',
};

function setupAdvanced() {
  $('#disc-formats').innerHTML = Object.entries(formats).map(([kind, label]) =>
    `<label class="check"><input type="checkbox" name="kind" value="${kind}"><span data-i18n="${label}"></span></label>`).join('');
  $('#disc-status').innerHTML = [...STATUS_LIST, 'NONE'].map(status =>
    `<option value="${status}" data-i18n="${STATUS_LABEL[status] || 'Нет в библиотеке'}"></option>`).join('');
}

function advancedSummary(f) {
  const values = f.kinds.map(k => t(formats[k]));
  if (f.minScore != null || f.maxScore != null) values.push(`★ ${f.minScore ?? 0}–${f.maxScore ?? 10}`);
  if (f.minEpisodes != null || f.maxEpisodes != null) values.push(`${f.minEpisodes ?? 1}–${f.maxEpisodes ?? '∞'} ${t('эп.')}`);
  if (f.library !== 'ALL') values.push(t(STATUS_LABEL[f.library] || 'Нет в библиотеке'));
  if (f.exclude) values.push(t('Исключить просмотренные'));
  return values.join(' · ');
}

function matchesAdvanced(a, f) {
  if (f.kinds.length && !f.kinds.includes((a.format || '').toLowerCase())) return false;
  const rating = Number(a.average_score);
  const episodes = Number(a.total_episodes);
  if ((f.minScore != null || f.maxScore != null) &&
      !(rating > 0 && rating >= (f.minScore ?? 0) && rating <= (f.maxScore ?? 10))) return false;
  if ((f.minEpisodes != null || f.maxEpisodes != null) &&
      !(episodes > 0 && episodes >= (f.minEpisodes ?? 1) && episodes <= (f.maxEpisodes ?? Infinity))) return false;
  if (f.library !== 'ALL' && f.library !== (a.in_library ? a.local_status : 'NONE')) return false;
  const total = episodes || a.local_total;
  return !(f.exclude && a.in_library && (a.local_status === 'COMPLETED' || (total > 0 && a.local_progress >= total)));
}

function refreshDiscoverLinks(items) {
  const d = state.discover;
  if (!d.items.length) return;
  const library = new Map(items.map(item => [item.service_id, item]));
  let changed = false;
  for (const a of d.items) {
    const item = library.get(a.service_id);
    const link = { in_library: !!item, local_id: item?.id, local_status: item?.list_status,
      local_progress: item?.progress, local_total: item?.total_episodes };
    if (Object.keys(link).some(key => a[key] !== link[key])) changed = true;
    Object.assign(a, link);
  }
  if (changed && !d.error) renderDiscover();
}

function applyAdvanced() {
  const d = state.discover;
  const form = $('#disc-form');
  const data = new FormData(form);
  const f = { kinds: data.getAll('kind'), library: data.get('library'), exclude: data.has('exclude') };
  for (const el of $$('input[type=number]', form)) {
    if (!el.validity.valid) {
      $('#disc-invalid').textContent = t('Укажите рейтинг от 0 до 10 и целое число серий от 1.');
      el.focus();
      return;
    }
    if (el.value) f[el.name] = el.valueAsNumber;
  }
  if (f.minScore > f.maxScore || f.minEpisodes > f.maxEpisodes) {
    $('#disc-invalid').textContent = t('Минимум не может превышать максимум.');
    return;
  }
  if (d.tab === 'search' && $('#disc-search-input').value.trim().length === 1) {
    $('#disc-invalid').textContent = t('Введите хотя бы 2 символа');
    return;
  }
  d.advanced = f;
  $('#disc-active').textContent = advancedSummary(f);
  return reloadDiscovery();
}

function resetDiscoverFilters() {
  const d = state.discover;
  $('#disc-form').reset();
  $('#disc-invalid').textContent = $('#disc-active').textContent = '';
  d.advanced = { kinds: [], library: 'ALL' };
  d.sort = 'popularity';
  d.order = 'desc';
  updateSortControls('disc', d);
  setupYearSelect();
  const picker = $('#disc-genre');
  if (d.tab === 'search' && !$('#disc-search-input').value.trim()) {
    d.loadedOnce = false;
    d.query = '';
  }
  d.genres.clear();
  setGenreMode('all', picker);
  resetGenres(picker);
  if (d.tab === 'search' && !d.query && !$('#disc-search-input').value.trim()) {
    ++d.reqId;
    d.loadedOnce = false;
    d.items = [];
    d.error = null;
    showSearchPrompt();
  }
}

function discoveryParams(d, page) {
  if (page > 1) {
    const qs = new URLSearchParams(d.source);
    qs.set('page', page);
    return qs;
  }
  const qs = new URLSearchParams({ page, order: d.sort === 'title' ? 'name' : d.sort });
  if (d.tab === 'season') {
    qs.set('season', d.season);
    qs.set('year', d.year);
  } else qs.set('q', d.query);
  appendGenres(qs, d);
  if (d.advanced.kinds.length) qs.set('kind', d.advanced.kinds.join(','));
  const score = Math.min(9, Math.floor(d.advanced.minScore || 0));
  if (score) qs.set('score', score);
  return qs;
}

function reloadDiscovery() {
  const d = state.discover;
  if (d.tab === 'season') return loadSeason(1, true);
  return loadSearch(1, null, true);
}

function startDiscovery(d, qs, reuse) {
  const previous = new URLSearchParams(d.source);
  if (d.sort !== 'popularity' && (d.page > 1 || !d.hasNext)) previous.set('order', qs.get('order'));
  if (reuse && !d.error && d.loadedOnce && previous.toString() === qs.toString()) {
    renderDiscover();
    return false;
  }
  d.source = qs.toString();
  d.loadedOnce = d.hasNext = false;
  d.items = [];
  $('#disc-scope').textContent = $('#disc-genre-count').textContent = '';
  $('#disc-grid').innerHTML = discoverSkeleton();
  $('#disc-more').innerHTML = '';
  return true;
}

function acceptDiscoveryPage(d, page, res) {
  d.loadedOnce = true;
  d.page = page;
  d.hasNext = res.has_next;
  const seen = new Set(d.items.map(a => a.service_id));
  for (const a of res.items) {
    if (!seen.has(a.service_id)) d.items.push(a);
    seen.add(a.service_id);
  }
  renderDiscover();
}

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
  d.error = null;
  $('#disc-tab-season').classList.toggle('active', tab === 'season');
  $('#disc-tab-search').classList.toggle('active', tab === 'search');
  $('#discover-season-controls').classList.toggle('hidden', tab !== 'season');
  $('#discover-search-controls').classList.toggle('hidden', tab !== 'search');
  $('#disc-refresh').classList.toggle('hidden', tab !== 'season');
  $('#disc-find').classList.toggle('hidden', tab !== 'search');
  if (tab === 'season') loadSeason(1);
  else if (d.query || d.genres.size || advancedSummary(d.advanced)) loadSearch(1, d.query);
  else showSearchPrompt();
}

function showSearchPrompt() {
  $('#disc-scope').textContent = '';
  $('#disc-grid').innerHTML = emptyDiscover(t('Введите название'), t('Например: Frieren, Apothecary, One Piece')); $('#disc-more').innerHTML = '';
}

function emptyDiscover(title, text) {
  return `<div class="empty"><div class="big-ico">${ico('compass', 52)}</div><h3>${esc(title)}</h3><p>${esc(text)}</p></div>`;
}

function renderDiscoverError(e) {
  $('#disc-grid').innerHTML = state.discover.tab === 'season'
    ? `<div class="empty"><div class="big-ico">${ico('alert', 52)}</div><h3>${t('Не удалось загрузить сезон')}</h3><p>${esc(e.message)}</p><button class="btn" style="margin-top:8px" onclick="loadSeason(1)">${ico('refresh', 15)} ${t('Повторить')}</button></div>`
    : `<div class="empty"><div class="big-ico">${ico('alert', 52)}</div><h3>${t('Ошибка поиска')}</h3><p>${esc(e.message)}</p></div>`;
  $('#disc-more').innerHTML = '';
}

function discoverSkeleton() {
  return Array.from({ length: 10 }).map(() => `<div class="skeleton"></div>`).join('');
}

async function loadSeason(page = 1, reuse = false) {
  const d = state.discover;
  if (page === 1) {
    d.season = $('#season-select').value; d.year = Number($('#year-select').value);
  }
  const qs = discoveryParams(d, page);
  if (page === 1 && !startDiscovery(d, qs, reuse)) return;
  if (page > 1) $('#disc-more button')?.setAttribute('disabled', '');
  d.error = null;
  const reqId = ++d.reqId;
  seasonRequest = reqId;
  try {
    const res = await api('/api/anime/season?' + qs.toString());
    if (reqId !== d.reqId) return;
    acceptDiscoveryPage(d, page, res);
  } catch (e) {
    if (reqId !== d.reqId) return;
    if (page > 1) { renderDiscover(); toast(e.message, "error"); return; }
    d.error = e;
    renderDiscoverError(e);
  } finally {
    if (seasonRequest === reqId) seasonRequest = undefined;
  }
}

async function loadSearch(page = 1, query = null, reuse = false) {
  const d = state.discover;
  const q = page === 1 ? query ?? $('#disc-search-input').value.trim() : d.query;
  if (q.length === 1) { toast(t('Введите хотя бы 2 символа'), 'warn'); return; }
  d.query = q;
  const qs = discoveryParams(d, page);
  if (page === 1 && !startDiscovery(d, qs, reuse)) return;
  if (page > 1) $('#disc-more button')?.setAttribute('disabled', '');
  d.error = null;
  const reqId = ++d.reqId;
  try {
    const res = await api('/api/anime/search?' + qs.toString());
    if (reqId !== d.reqId) return;
    acceptDiscoveryPage(d, page, res);
  } catch (e) {
    if (reqId !== d.reqId) return;
    if (page > 1) { renderDiscover(); toast(e.message, "error"); return; }
    d.error = e;
    renderDiscoverError(e);
  }
}

function sortedDiscoverItems({ items, sort, order, advanced }) {
  const rows = items.filter(a => matchesAdvanced(a, advanced));
  if (sort === 'popularity' && !rows.some(a => a.members != null)) {
    return order === 'asc' ? rows.reverse() : rows;
  }
  const key = a => {
    if (sort === 'title') return displayTitle(a).trim().toLowerCase();
    if (sort === 'aired_on') return a.aired_on || null;
    if (sort === 'popularity') return a.members;
    const value = Number(sort === 'episodes' ? a.total_episodes : a.average_score);
    return value > 0 ? value : null;
  };
  return rows.sort((a, b) => {
    const x = key(a), y = key(b);
    if (x == null || y == null) return Number(x == null) - Number(y == null);
    return (x < y ? -1 : x > y ? 1 : 0) * (order === 'desc' ? -1 : 1);
  });
}

function renderDiscover() {
  const d = state.discover;
  const grid = $('#disc-grid');
  const rows = sortedDiscoverItems(d);
  const sortNames = {
    score: ['Сначала высокий рейтинг', 'Сначала низкий рейтинг'],
    popularity: ['Сначала популярные', 'Сначала менее популярные'],
    aired_on: ['Сначала новые', 'Сначала старые'],
    episodes: ['Сначала больше серий', 'Сначала меньше серий'],
    title: ['Я → А', 'А → Я'],
  };
  const scope = [t(sortNames[d.sort][d.order === 'desc' ? 0 : 1]),
    t('Сортировка по загруженным страницам'), t('Найдено') + ' ' + rows.length];
  if (d.tab === 'search' && d.query && d.sort === 'popularity' && rows.length) {
    scope.push(t(rows.some(a => a.members != null) ? 'По числу добавлений в списки' : 'Нет данных о популярности'));
  }
  $('#disc-scope').textContent = scope.join(' · ');
  $('#disc-genre-count').textContent = t('Найдено') + ' ' + rows.length;
  if (rows.length) grid.innerHTML = rows.map(discoverCard).join('');
  else grid.innerHTML = d.hasNext
    ? emptyDiscover(t('На загруженных страницах совпадений нет'), t('Нажмите «Показать ещё», чтобы продолжить поиск'))
    : emptyDiscover(t('Ничего не найдено'), t('Попробуйте другой сезон, жанр или запрос'));
  $('#disc-more').innerHTML = d.hasNext
    ? `<button class="btn" onclick="${d.tab === 'season' ? `loadSeason(${d.page + 1})` : `loadSearch(${d.page + 1})`}">${t('Показать ещё')}</button>` : '';
}

function discoverCard(a) {
  const title = displayTitle(a);
  const score = Number(a.average_score) > 0 ? String(a.average_score) : '';
  const fab = a.in_library
    ? `<button class="add-fab in" title="${t('Уже в библиотеке')}" onclick="event.stopPropagation();openAnime(${a.local_id})">${ico('check', 18)}</button>`
    : `<button class="add-fab" title="${t('Добавить в библиотеку')}" onclick="event.stopPropagation();addFromService(${a.service_id})">${ico('plus', 18)}</button>`;
  return `<div class="anime-card card" onclick="openDiscoverDetails(${a.service_id})" title="${esc(title)}">
    <div class="card-cover-wrap">
      ${coverImg(a.cover, title, 'card-cover')}
      <div class="cover-shade"></div>
      ${score ? `<div class="card-score">★ ${esc(score)}</div>` : ''}
      ${a.in_library ? `<div class="in-lib-chip">${t('В списке')}</div>` : ''}
      ${fab}
    </div>
    <div class="card-body">
      <div class="card-title">${esc(title)}</div>
      <div class="card-meta"><span>${esc(a.format || '')}</span><span>${esc([a.season_year || '', a.total_episodes ? a.total_episodes + ' ' + t('эп.') : ''].filter(Boolean).join(' • '))}</span></div>
    </div>
  </div>`;
}

async function addFromService(serviceId, status) {
  try {
    const res = await api('/api/library/from-service', 'POST', { service_id: serviceId, list_status: status || state.settings.start_status || 'PLANNED' });
    const item = res.item;
    if (!res.existing) toast(`${t('Добавлено:')} ${displayTitle(item)} — ${t(STATUS_LABEL[item.list_status])}`, 'success');
    const d = state.discover;
    d.items.forEach((x) => { if (x.service_id === serviceId) { x.in_library = true; x.local_id = item.id; x.local_status = item.list_status; x.local_progress = item.progress; x.local_total = item.total_episodes; } });
    if (state.page === 'discover') renderDiscover();
    refreshCounts();
    return item;
  } catch (e) { toast(e.message, 'error'); return null; }
}

async function openDiscoverDetails(serviceId) {
  openModal(`<div class="modal-head"><div><h2>${t('Загрузка…')}</h2></div><button class="modal-close" aria-label="${t('Закрыть')}" onclick="closeModal()">${ico('x', 20)}</button></div>
    <div class="modal-body"><div class="skeleton" style="aspect-ratio:auto;height:260px"></div></div>`);
  let m;
  try { m = await api(`/api/anime/details/${serviceId}`); }
  catch (e) { openModal(`<div class="modal-head"><h2>${t('Не удалось загрузить')}</h2><button class="modal-close" aria-label="${t('Закрыть')}" onclick="closeModal()">${ico('x', 20)}</button></div><div class="modal-body"><p>${esc(e.message)}</p></div>`); return; }
  const title = displayTitle(m);
  const alt = [m.title_english, m.title_native, ...(m.synonyms || [])].filter(Boolean).filter((x) => x !== title).slice(0, 3).join(' • ');
  const chips = [
    m.format && `<span class="pill violet">${esc(m.format)}</span>`,
    m.average_score && `<span class="pill warn">★ ${m.average_score}</span>`,
    m.season_year && `<span class="pill">${esc(m.season_year)}${m.season ? ' • ' + esc(t(SEASON_LABEL[m.season]) || m.season) : ''}</span>`,
    `<span class="pill">${m.total_episodes ? esc(m.total_episodes) + ' ' + t('эп.') : t('? эп.')}${m.duration ? ' • ' + m.duration + ' ' + t('мин') : ''}</span>`,
    ...(m.genres || []).map((g) => `<span class="pill">${esc(genreLabel(g))}</span>`),
  ].filter(Boolean).join('');
  const relations = (m.relations || []).map((r) =>
    `<button class="rel-chip" onclick="openDiscoverDetails(${r.id})">${r.cover ? `<img src="${esc(r.cover)}" alt="">` : ''}<span>${esc(displayTitle(r))}</span><small>${esc(r.relation || '')}</small></button>`).join('');
  const recs = (m.recommendations || []).slice(0, 8).map((r) =>
    `<div class="rec-card" onclick="openDiscoverDetails(${r.id})" title="${esc(displayTitle(r))}"><img src="${esc(r.cover)}" alt="" loading="lazy"><span>${esc(displayTitle(r))}</span></div>`).join('');
  const addBlock = m.in_library
    ? `<div class="note ok"><b>${t('Уже в библиотеке:')}</b> ${esc(t(STATUS_LABEL[m.local_status]) || m.local_status)} • ${m.local_progress || 0} ${t('эп.')}</div>
       <button class="btn btn-primary" onclick="closeModal();openAnime(${m.local_id})">${ico('library', 16)} ${t('Открыть в библиотеке')}</button>`
    : `<div class="field"><label>${t('Добавить со статусом')}</label>
          <select id="disc-add-status" class="select" style="width:auto">${['WATCHING', 'COMPLETED', 'ON_HOLD', 'DROPPED', 'PLANNED'].map((s) => `<option value="${s}" ${s === (state.settings.start_status || 'PLANNED') ? 'selected' : ''}>${t(STATUS_LABEL[s])}</option>`).join('')}</select>
       </div>
       <button class="btn btn-primary" onclick="addFromDetails(${m.service_id})">${ico('plus', 16)} ${t('Добавить в библиотеку')}</button>`;

  openModal(`
    <div class="modal-head">
      <div><h2>${esc(title)}</h2><p>${esc(alt)}</p></div>
      <button class="modal-close" aria-label="${t('Закрыть')}" onclick="closeModal()">${ico('x', 20)}</button>
    </div>
    <div class="modal-body">
      <div class="detail-hero">
        ${coverImg(m.cover, title, 'detail-cover')}
        <div class="detail-meta">
          <div class="chips">${chips}</div>
          <div class="detail-desc">${esc(m.description || t('Описание отсутствует.'))}</div>
          <div class="btn-row" style="margin-top:auto">${addBlock}
            <button class="btn btn-ghost" onclick="openShikimori(${m.service_id})">${ico('external', 15)} Shikimori</button>
          </div>
        </div>
      </div>
      ${relations ? `<div><div class="section-title">${t('Связанные тайтлы')}</div><div class="rel-chips" style="margin-top:8px">${relations}</div></div>` : ''}
      ${recs ? `<div><div class="section-title">${t('Рекомендации')}</div><div class="rec-grid" style="margin-top:8px">${recs}</div></div>` : ''}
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
let feedsRequest = 0;
async function loadFeeds(reuse = false) {
  if (reuse === true && feedsVersion === dataVersion) return;
  feedsVersion = dataVersion;
  const requestId = ++feedsRequest;
  try {
    const res = await api('/api/feeds');
    if (requestId !== feedsRequest) return;
    state.torrents.feeds = res.items || [];
    renderFeeds();
  } catch (e) {
    if (requestId !== feedsRequest) return;
    feedsVersion = undefined;
    $('#feeds-list').innerHTML = `<div class="feed-error">${esc(e.message)}</div>`;
  }
}

function torrentNotice(summary, warnings = []) {
  if (warnings.length) toast([summary, ...warnings.map(localMessage)].join('\n'), 'warn', 8500);
  else toast(summary, 'success');
}

// Older profiles can contain full request URLs and TLS diagnostics.
function feedError(message) {
  return /https?:\/\/|%[a-f\d]{2}|native[_-]tls|os error/i.test(message)
    ? t('Ошибка подключения. Обновите ленту для повторной проверки.')
    : localMessage(message);
}

function renderFeeds() {
  const box = $('#feeds-list');
  const feeds = state.torrents.feeds;
  if (!feeds.length) {
    box.innerHTML = `<div class="note">${t('Лент пока нет. Добавьте Nyaa RSS или любую свою ленту — например,')} <span class="mono">https://nyaa.si/?page=rss&amp;c=1_0&amp;f=0</span></div>`;
    return;
  }
  box.innerHTML = feeds.map((f) => {
    const filters = f.filters || {};
    const bits = [];
    if (filters.include && filters.include.length) bits.push(t('вкл:') + ' ' + filters.include.join(', '));
    if (filters.exclude && filters.exclude.length) bits.push(t('искл:') + ' ' + filters.exclude.join(', '));
    if (filters.min_seeders) bits.push(t('сиды ≥') + ' ' + filters.min_seeders);
    if (filters.exclude_batch) bits.push(t('без батчей'));
    if (filters.russian_audio) bits.push(t('русская озвучка'));
    return `<div class="feed-card">
      <div class="feed-top">
        <span class="feed-name" title="${esc(f.name)}">${esc(f.name)}</span>
        <span class="pill ${f.enabled ? 'ok' : ''}">${f.enabled ? t('вкл') : t('выкл')}</span>
      </div>
      <div class="feed-url mono" title="${esc(f.url)}">${esc(f.url)}</div>
      <div class="feed-meta">
        <span>${f.last_fetch ? t('обновлено') + ' ' + esc(timeAgo(f.last_fetch)) : t('ещё не обновлялась')}</span>
        ${bits.length ? `<span class="pill violet">${esc(bits.join(' • '))}</span>` : ''}
        ${f.anime_id ? `<span class="pill">${t('для тайтла')}</span>` : ''}
      </div>
      ${f.last_error ? `<div class="feed-error">⚠ ${esc(feedError(f.last_error))}</div>` : ''}
      <div class="feed-actions">
        <button class="btn btn-sm" onclick="fetchFeed(${f.id})">${ico('refresh', 13)} ${t('Обновить')}</button>
        <button class="btn btn-sm btn-ghost" onclick="openFeedModal(${f.id})">${ico('edit', 13)} ${t('Изменить')}</button>
        <span class="grow"></span>
        <button class="btn btn-sm btn-danger" title="${t('Удалить')}" onclick="deleteFeed(${f.id})">${ico('trash', 13)}</button>
      </div>
    </div>`;
  }).join('');
}

function openFeedModal(feedId) {
  const feed = feedId ? state.torrents.feeds.find((f) => f.id === feedId) : null;
  const filters = (feed && feed.filters) || {};
  openModal(`
    <div class="modal-head">
      <div><h2>${feed ? t('Изменить ленту') : t('Новая RSS-лента')}</h2><p>${t('Любая RSS-лента с релизами: Nyaa, AniDex, SubsPlease или своя')}</p></div>
      <button class="modal-close" aria-label="${t('Закрыть')}" onclick="closeModal()">${ico('x', 20)}</button>
    </div>
    <div class="modal-body">
      <div class="field"><label>${t('Название')}</label><input id="feed-name" class="input" value="${esc(feed ? feed.name : '')}" placeholder="${t('Например: Nyaa — Frieren')}"></div>
      <div class="field"><label>URL RSS</label><input id="feed-url" class="input mono" value="${esc(feed ? feed.url : 'https://nyaa.si/?page=rss&c=1_0&f=0')}" placeholder="https://nyaa.si/?page=rss&c=1_0&f=0"></div>
      <div class="form-grid">
        <div class="field"><label>${t('Обязательные слова (через запятую)')}</label><input id="feed-include" class="input" value="${esc((filters.include || []).join(', '))}" placeholder="1080p, HEVC"></div>
        <div class="field"><label>${t('Исключить слова')}</label><input id="feed-exclude" class="input" value="${esc((filters.exclude || []).join(', '))}" placeholder="RAW, DVD"></div>
        <div class="field"><label>${t('Минимум сидов')}</label><input id="feed-seeders" class="input" type="number" min="0" value="${Number(filters.min_seeders || 0)}"></div>
        <div class="field" style="justify-content:flex-end"><label class="check" style="text-transform:none;letter-spacing:0;font-size:13px"><input type="checkbox" id="feed-nobatch" ${filters.exclude_batch ? 'checked' : ''}> ${t('Исключать батчи (01–12)')}</label></div>
      </div>
      <label class="check"><input type="checkbox" id="feed-russian-audio" ${filters.russian_audio ? 'checked' : ''}> ${t('Только русская озвучка')}</label>
      ${feed ? `<label class="check"><input type="checkbox" id="feed-enabled" ${feed.enabled ? 'checked' : ''}> ${t('Лента включена')}</label>` : ''}
      <div class="note">${t('Для конкретного аниме проще открыть его карточку → «Найти торренты»: лента с поисковым запросом создастся автоматически.')}</div>
    </div>
    <div class="modal-foot">
      <button class="btn btn-ghost" onclick="closeModal()">${t('Отмена')}</button>
      <button class="btn btn-primary" onclick="saveFeed(${feed ? feed.id : 'null'})">${ico('check', 15)} ${t('Сохранить')}</button>
    </div>
  `, true);
}

async function saveFeed(feedId) {
  const splitList = (v) => String(v || '').split(',').map((s) => s.trim()).filter(Boolean);
  const payload = {
    name: ($('#feed-name').value || '').trim() || t('Лента'),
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
      toast(t('Лента обновлена'), 'success', 2200);
    } else {
      await api('/api/feeds', 'POST', payload);
      toast(t('Лента добавлена'), 'success', 2200);
    }
    closeModal();
    await Promise.all([loadFeeds(), loadReleases()]);
  } catch (e) { toast(e.message, 'error', 6000); }
}

async function fetchFeed(feedId) {
  try {
    const res = await api(`/api/feeds/${feedId}/fetch`, 'POST', {});
    const r = res.result || {};
    torrentNotice(t('Лента обновлена: записей {0}, новых {1}', r.entries || 0, r.new || 0), r.warnings);
    await Promise.all([loadFeeds(), loadReleases()]);
  } catch (e) { toast(e.message, 'error', 7000); await loadFeeds(); }
}

async function fetchAllFeeds() {
  toast(t('Обновляю все ленты…'), 'info', 2500);
  try {
    const res = await api('/api/feeds/fetch-all', 'POST', {});
    const results = res.results || [];
    const fresh = results.reduce((s, r) => s + (r.new || 0), 0);
    const errors = res.errors || [];
    const issues = [...new Set([...errors, ...results.flatMap(r => r.warnings || [])].flatMap(m => m.split('\n')))];
    torrentNotice(t('Обновлено лент: {0}, ошибок: {1}. Новых релизов: {2}', results.length, errors.length, fresh), issues.slice(0, 6));
    await Promise.all([loadFeeds(), loadReleases()]);
  } catch (e) { toast(e.message, 'error', 6000); }
}

async function deleteFeed(feedId) {
  const feed = state.torrents.feeds.find((f) => f.id === feedId);
  if (!confirm(t('Удалить ленту «{0}» и её релизы?', feed ? feed.name : feedId))) return;
  try {
    await api(`/api/feeds/${feedId}`, 'DELETE');
    if (state.torrents.feedId === feedId) state.torrents.feedId = null;
    toast(t('Лента удалена'), 'info', 2200);
    await Promise.all([loadFeeds(), loadReleases()]);
  } catch (e) { toast(e.message, 'error'); }
}

let releasesRequest = 0;
async function loadReleases(reuse = false) {
  const t = state.torrents;
  $('#rel-clear-feed').classList.toggle('hidden', t.feedId === null);
  const query = new URLSearchParams({
    only_matched: String(t.onlyMatched),
    russian_audio: String($('#rel-russian-audio').checked),
  });
  if (t.feedId !== null) query.set('feed_id', t.feedId);
  const key = [dataVersion, query].join(':');
  if (reuse === true && releasesKey === key) return;
  releasesKey = key;
  const requestId = ++releasesRequest;
  try {
    const res = await api('/api/releases?' + query);
    if (requestId !== releasesRequest) return;
    t.releases = res.items || [];
    renderReleases();
  } catch (e) {
    if (requestId !== releasesRequest) return;
    releasesKey = undefined;
    $('#releases-table').innerHTML = `<div class="rel-empty">${esc(e.message)}</div>`;
  }
}

function renderReleases() {
  const box = $('#releases-table');
  const items = state.torrents.releases;
  $('#rel-count').textContent = items.length ? t('Показано релизов: {0}', items.length) : '';
  if (!items.length) {
    box.innerHTML = `<div class="rel-empty">${$('#rel-russian-audio').checked
      ? t('В выбранных лентах нет релизов с пометкой о русской озвучке.')
      : t('Релизов нет. Нажмите «Обновить ленты» или добавьте RSS-ленту.')}</div>`;
    return;
  }
  const rows = items.map((r) => {
    const anime = localTitle({ id: r.anime_id, title: r.anime_title, title_english: r.anime_title_english });
    const seederText = r.seeders >= 0 ? String(r.seeders) : '—';
    const seederClass = r.seeders >= 10 ? 'ok' : r.seeders >= 0 ? 'warn' : '';
    const badges = [
      r.source ? `<span class="pill">${esc(r.source)}</span>` : '',
      r.downloaded ? `<span class="pill ok">${t('скачано')}</span>` : '',
      r.has_local ? `<span class="pill violet">${t('уже есть локально')}</span>` : '',
      r.is_special ? `<span class="pill">${t('спешл')}</span>` : '',
    ].filter(Boolean).join(' ');
    return `<div class="rel-row">
      <div class="rel-title"><div class="rel-title-text" title="${esc(r.title)}">${esc(r.title)}</div><div style="margin-top:3px">${badges}</div></div>
      <div class="rel-anime" title="${esc(anime)}">${anime ? esc(anime) : '<span class="muted">—</span>'}</div>
      <div>${r.episode != null ? (r.is_special ? 'SP' : t('эп.') + ' ' + r.episode) : '<span class="muted">—</span>'}</div>
      <div class="rel-size"><span class="pill">${esc(r.size || '—')}</span></div>
      <div><span class="pill ${seederClass}">↑ ${seederText}</span></div>
      <div class="rel-actions">
        ${r.page_url ? `<button class="btn btn-sm ${r.torrent_url ? 'btn-icon' : ''}" title="${t('Открыть страницу раздачи')}" onclick="openExternal(this.dataset.url)" data-url="${esc(r.page_url)}">${ico('external', 14)}${r.torrent_url ? '' : ' ' + t('Открыть')}</button>` : ''}
        ${r.torrent_url ? `<button class="btn btn-sm btn-primary" onclick="downloadRelease(${r.id})">${ico('download', 13)} ${t('Скачать')}</button>` : ''}
      </div>
    </div>`;
  }).join('');
  box.innerHTML = `<div class="rel-row head"><div>${t('Релиз')}</div><div>${t('Аниме')}</div><div>${t('Серия')}</div><div class="rel-size">${t('Размер')}</div><div>${t('Сиды')}</div><div style="text-align:right">${t('Действия')}</div></div>` + rows;
}

function openExternal(url) {
  api('/api/system/open-url', 'POST', { url }).catch((e) => toast(e.message, 'error'));
}

async function downloadRelease(releaseId) {
  try {
    const res = await api(`/api/releases/${releaseId}/download`, 'POST', {});
    if (res.magnet) toast(t('Magnet-ссылка открыта в торрент-клиенте'), 'success', 6000);
    else {
      const saved = `${t('.torrent сохранён:')} ${res.path}`;
      if (res.open_error) toast(`${saved}\n${localMessage(res.open_error)}`, 'warn', 7000);
      else toast(saved + (res.opened ? ' ' + t('(открыт в торрент-клиенте)') : ''), 'success', 6000);
    }
    loadReleases();
  } catch (e) { toast(e.message, 'error', 7000); }
}

/* ============================================================
   Settings
   ============================================================ */
const updateErrors = {
  network: 'Не удалось подключиться к GitHub. Проверьте соединение.',
  timeout: 'Время ожидания ответа от GitHub истекло. Попробуйте ещё раз.',
  http: 'GitHub вернул ошибку. Попробуйте позже.',
  rate_limit: 'Достигнут лимит запросов к GitHub. Попробуйте позже.',
  invalid_release: 'Не удалось прочитать данные релиза.',
  missing_asset: 'В релизе отсутствует TaigaRust.exe.',
  invalid_url: 'Ссылка на обновление не прошла проверку.',
  no_digest: 'GitHub не предоставил SHA-256 для проверки файла. Обновите приложение вручную со страницы релиза.',
  size: 'Размер файла не прошёл проверку.',
  digest: 'SHA-256 файла не совпадает с данными GitHub. Установка отменена.',
  invalid_exe: 'Файл не является приложением для Windows x64.',
  permission: 'Не удалось записать файл. Проверьте права доступа и свободное место.',
  install: 'Не удалось запустить установку. Обновите приложение вручную со страницы релиза.',
  disabled: 'В этой сборке установка обновлений отключена.',
  busy: 'Дождитесь завершения текущей операции.',
};

function updateError(code) {
  return t(updateErrors[code] || 'Не удалось выполнить обновление. Попробуйте ещё раз.');
}

function notifyUpdate(message) {
  $('#update-open')?.closest('.toast').remove();
  const notice = toast(message, 'info', 12000);
  const button = document.createElement('button');
  button.id = 'update-open';
  button.className = 'btn btn-sm';
  button.textContent = t('Обновления');
  button.onclick = async () => {
    notice.remove();
    if (state.page !== 'settings') await go('settings');
    if (state.page !== 'settings') return;
    const card = $('#updates');
    card?.scrollIntoView({ block: 'center' });
    card?.focus({ preventScroll: true });
  };
  notice.append(button);
}

let notifiedVersion;
function acceptUpdate(snapshot) {
  // Polls and explicit IPC responses can arrive out of order.
  if (!snapshot || snapshot.revision <= state.update.revision) return;
  state.update = snapshot;
  renderUpdate();
  if (snapshot.state === 'available' && notifiedVersion !== snapshot.latest_version) {
    notifiedVersion = snapshot.latest_version;
    notifyUpdate(t('Доступна версия {0}', snapshot.latest_version));
  } else if (snapshot.state !== 'available') {
    $('#update-open')?.closest('.toast').remove();
  }
}

function renderUpdate() {
  const status = $('#update-status');
  if (!status) return;
  const u = state.update;
  const phase = state.updateAction || u.state;
  const ready = phase === 'ready';
  const available = phase === 'available';
  const busy = ['checking', 'downloading', 'installing'].includes(phase);
  const error = busy ? '' : u.error || (available && !u.can_install ? 'disabled' : '');
  const pct = u.total ? Math.min(100, Math.floor(100 * u.downloaded / u.total)) : 0;
  const labels = {
    checking: t('Проверка обновлений…'),
    up_to_date: t('Обновлений нет'),
    available: t('Доступна версия {0}', u.latest_version),
    downloading: pct === 100 ? t('Проверка файла…') : `${t('Загрузка обновления')} · ${pct}%`,
    ready: t('Файл проверен и готов к установке.'),
    installing: t('Перезапуск TaigaRust…'),
  };
  $('#update-current').textContent = u.current_version || state.bootstrap?.version || '—';
  $('#update-latest').textContent = u.latest_version || '—';
  const published = Date.parse(u.published_at);
  $('#update-date').textContent = Number.isFinite(published)
    ? new Date(published).toLocaleDateString(language, { dateStyle: 'medium' }) : '—';
  $('#update-changes').classList.toggle('hidden', !u.latest_version);
  const notes = $('#update-notes');
  const content = u.body || t('Описание отсутствует');
  if (notes.textContent !== content) notes.textContent = content;

  status.dataset.state = phase;
  status.classList.toggle('hidden', phase === 'idle');
  status.classList.toggle('warn', !!error || phase === 'error');
  status.classList.toggle('ok', ready || phase === 'up_to_date');
  status.textContent = [labels[phase], error || phase === 'error' ? updateError(error) : ''].filter(Boolean).join('\n');
  const progress = $('#update-progress');
  progress.classList.toggle('hidden', phase !== 'downloading');
  progress.setAttribute('aria-valuenow', pct);
  progress.firstElementChild.style.width = `${pct}%`;
  $('#update-check').disabled = busy;
  $('#update-check').setAttribute('aria-busy', phase === 'checking');
  const download = $('#update-download');
  download.disabled = !(available || ready) || !u.can_install || !!error;
  download.classList.toggle('btn-primary', !download.disabled);
  $('span', download).textContent = ready ? t('Установить и перезапустить') : t('Скачать и установить');
}

function openUpdatePage() {
  const url = state.update.html_url;
  openExternal(/^https:\/\/github\.com\/Hanb0r\/TaigaRust\/releases\/tag\/v?\d+(?:\.\d+)*$/.test(url)
    ? url : 'https://github.com/Hanb0r/TaigaRust/releases/latest');
}

async function requestUpdate(action, version) {
  if (state.updateAction || ['checking', 'downloading', 'installing'].includes(state.update.state)) return;
  if (action === 'download' && state.update.state === 'ready') return confirmUpdate();
  state.updateAction = { check: 'checking', download: 'downloading', install: 'installing' }[action];
  renderUpdate();
  try {
    const body = action === 'install' ? { confirmed: true, version } : {};
    const snapshot = await api('/api/update/' + action, 'POST', body);
    acceptUpdate(snapshot);
  } catch (e) {
    toast(updateError(e.message), 'error', 7000);
    return;
  } finally {
    state.updateAction = null;
    renderUpdate();
  }
  if (action === 'download' && state.update.state === 'ready') {
    if (state.page === 'settings' && $('#modal-root').classList.contains('hidden')) confirmUpdate();
    else notifyUpdate(t('Файл проверен и готов к установке.'));
  }
}

function confirmUpdate() {
  const { latest_version: version, can_install, revision } = state.update;
  if (!can_install || state.update.state !== 'ready') return;
  openModal(`
    <div class="modal-head">
      <h2>${esc(t('Обновить TaigaRust до версии {0}?', version))}</h2>
      <button class="modal-close" aria-label="${t('Закрыть')}" onclick="closeModal()">${ico('x', 20)}</button>
    </div>
    <p>${t('Сохраните изменения. Приложение закроется и запустится снова.')}</p>
    <div class="note">${t('SHA-256 совпадает с данными GitHub. Подпись издателя не проверяется.')}</div>
    <div class="modal-foot">
      <button id="update-cancel" class="btn btn-ghost" onclick="closeModal()">${t('Отмена')}</button>
      <button id="update-confirm" class="btn btn-primary">${t('Установить и перезапустить')}</button>
    </div>`, true);
  $('#update-cancel').focus();
  $('#update-confirm').onclick = () => {
    closeModal();
    if (state.update.revision === revision) requestUpdate('install', version);
  };
}

function renderEnrichProgress(p) {
  if (!p || !p.total) return '';
  const done = p.done || 0; const pct = Math.round(done / p.total * 100);
  return `<div class="set-col">
    <div class="kv"><span>${t('Сопоставление с Shikimori')}${p.title ? ': ' + esc(p.title) : ''}</span><span>${done} / ${p.total}</span></div>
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
      toast(t('Не удалось скопировать. Выделите текст и нажмите Ctrl+C'));
      return;
    } finally {
      field.remove();
      previous?.focus({ preventScroll: true });
    }
  }
  toast(t('Скопировано в буфер обмена'));
}

const torrentNetworkFields = [
  ['torrent_proxy', 'Прокси для торрентов', 'http://127.0.0.1:2080'],
  ['mirror_aniliberty', 'Зеркало AniLiberty', 'https://anilibria.top'],
  ['mirror_rutor', 'Зеркало RuTor', 'https://rutor.info'],
  ['mirror_rutracker', 'Зеркало RuTracker', 'http://rutracker.ru'],
];

async function saveTorrentNetwork() {
  const values = Object.fromEntries(torrentNetworkFields.map(([key]) => [key, document.getElementById(key).value.trim()]));
  try {
    const res = await api('/api/settings', 'PUT', values);
    state.settings = res.settings;
    toast(t('Настройки подключения сохранены. Обновите ленты, чтобы проверить их.'), 'success');
  } catch (e) { toast(e.message, 'error', 7000); }
}

function renderSettings() {
  const s = state.settings; const b = state.bootstrap || {};
  const opacity = s.glass_opacity ?? 75;
  const players = b.players || [];
  const lastSync = b.last_sync;
  const syncInfo = lastSync
    ? (lastSync.ok ? `${t('Последняя синхронизация:')} ${timeAgo(lastSync.ts)}` : `${t('Последняя синхронизация: ошибка —')} ${esc(localMessage(lastSync.error))}`)
    : (s.shikimori_last_sync ? `${t('Последняя синхронизация:')} ${esc(fmtDate(s.shikimori_last_sync))}` : t('Синхронизация ещё не выполнялась'));

  const accountHtml = s.shikimori_token ? `
    <div class="set-row">
      <div style="display:flex;gap:12px;align-items:center">
        <div class="avatar-circle">${esc((s.shikimori_user || 'S').slice(0, 1).toUpperCase())}</div>
        <div class="lbl"><b>${esc(s.shikimori_user || t('Shikimori пользователь'))}</b><small>${syncInfo}</small></div>
      </div>
      <span class="pill ok">${t('подключён')}</span>
    </div>
    <div class="btn-row">
      <button class="btn btn-primary" ${state.syncRunning ? 'disabled' : ''} onclick="runSync('full')">${ico('refresh', 15)} ${t('Полная синхронизация')}</button>
      <button class="btn" ${state.syncRunning ? 'disabled' : ''} onclick="runSync('pull')">${ico('download', 15)} ${t('Загрузить из Shikimori')}</button>
      <button class="btn" ${state.syncRunning ? 'disabled' : ''} onclick="runSync('push')">${ico('upload', 15)} ${t('Отправить в Shikimori')}</button>
      <button class="btn btn-ghost" onclick="logoutShikimori()">${t('Выйти')}</button>
    </div>
    <div id="sync-status" class="note">${state.syncRunning ? t('Синхронизация выполняется…') : t('Полная синхронизация загружает список из Shikimori, затем отправляет локальные изменения. Черновики (изменённые локально) не перезаписываются сервером.')}</div>
  ` : `
    <div class="note"><b>${t('Как войти:')}</b><br>
      ${t('1. Создайте приложение на')}<br>
      <code class="mono">https://shikimori.io/oauth/applications</code>
      <button type="button" class="btn btn-sm oauth-copy" aria-label="${t('Копировать URL приложения')}" onclick="copyShikimoriValue(this.previousElementSibling.textContent)">${t('Копировать')}</button><br>
      ${t('Укажите Redirect URI')}<br>
      <code class="mono">urn:ietf:wg:oauth:2.0:oob</code>
      <button type="button" class="btn btn-sm oauth-copy" aria-label="${t('Копировать Redirect URI')}" onclick="copyShikimoriValue(this.previousElementSibling.textContent)">${t('Копировать')}</button><br>
      ${t('2. Введите ниже')} <b>Client ID</b> ${t('и')} <b>Client Secret</b>.<br>
      ${t('3. Нажмите «Открыть Shikimori» — разрешите доступ приложению.')}<br>
      ${t('4. Скопируйте выданный')} <b>${t('код')}</b> ${t('и вставьте его в поле «Код авторизации».')}</div>
    <div class="field"><label>Client ID</label>
      <input id="shikimori-client-id-input" class="input mono" value="${esc(s.shikimori_client_id || '')}" placeholder="${t('Client ID приложения Shikimori')}" autocomplete="off">
    </div>
    <div class="field"><label>Client Secret</label>
      <input id="shikimori-client-secret-input" class="input mono" type="password" placeholder="${t('Client Secret приложения Shikimori')}" autocomplete="off">
    </div>
    <div class="btn-row">
      <button class="btn" onclick="openShikimoriAuth()">${ico('external', 15)} ${t('Открыть Shikimori')}</button>
      <button class="btn btn-ghost" onclick="openExternal('https://shikimori.io/oauth/applications')">${ico('globe', 15)} ${t('Создать приложение')}</button>
    </div>
    <div class="field"><label>${t('Код авторизации')}</label>
      <div style="display:flex;gap:8px">
        <input id="shikimori-token-input" class="input grow mono" placeholder="${t('Вставьте код авторизации…')}" autocomplete="off">
        <button class="btn btn-primary" onclick="loginShikimori()">${t('Войти')}</button>
      </div>
    </div>
  `;
  const html = `
    <div class="set-card settings-card">
      <h3><span class="ico">${ico('users', 16)}</span> ${t('Аккаунт Shikimori')}</h3>
      <div class="set-desc">${t('Полная синхронизация списка: прогресс, статусы, оценки и заметки')}</div>
      <div id="sync-root">${accountHtml}</div>
      ${toggleRow('auto_push_shikimori', t('Автоотправка прогресса'), t('После отметки серии отправлять изменения этого тайтла в Shikimori в фоновом режиме'), s.auto_push_shikimori ?? true)}
      <div class="note">${t('Полная синхронизация выполняется вручную. Удаление действует только на этом компьютере.')}</div>
    </div>

    <div class="settings-stack settings-viewing">
    <div class="set-card settings-card">
      <h3><span class="ico">${ico('monitor', 16)}</span> ${t('Интерфейс')}</h3>
      ${themePicker()}
      ${toggleRow('frosted_glass', t('Матовое стекло'), t('Полупрозрачные панели и размытие фона окна, если поддерживается'), s.frosted_glass !== false)}
      <div class="set-row glass-opacity">
        <label class="lbl" for="glass-opacity"><b>${t('Прозрачность стекла')}</b></label>
        <div class="ctl">
          <input id="glass-opacity" type="range" min="20" max="100" step="5" value="${opacity}" ${s.frosted_glass === false ? 'disabled' : ''}
            oninput="applyGlassOpacity(this.valueAsNumber)" onchange="saveSettingFromEl(this,'glass_opacity','number')">
          <output id="glass-opacity-value" for="glass-opacity">${opacity}%</output>
        </div>
      </div>
      <div class="set-row"><div class="lbl"><b>${t('Язык приложения')}</b><small>${t('Язык интерфейса и названий аниме')}</small></div>
        <div class="ctl"><select id="app-language" aria-label="${t('Язык приложения')}" class="select" onchange="saveSettingFromEl(this,'title_language','text',true)">
          <option value="ru" ${language === 'ru' ? 'selected' : ''}>Русский</option>
          <option value="en" ${language === 'en' ? 'selected' : ''}>English</option>
        </select></div>
      </div>
      ${toggleRow('minimize_to_tray', t('Сворачивать в трей'), t('Скрывать окно с панели задач при сворачивании'), s.minimize_to_tray)}
      ${toggleRow('close_to_tray', t('При закрытии скрывать в трей'), t('Отслеживание просмотра и обновление RSS продолжатся в фоне'), s.close_to_tray)}
      <div class="set-row"><div class="lbl"><b>${t('Статус при добавлении')}</b><small>${t('Какой статус ставится новым тайтлам')}</small></div>
        <div class="ctl"><select class="select" onchange="saveSettingFromEl(this,'start_status','text',true)">
          ${['PLANNED', 'WATCHING', 'COMPLETED', 'ON_HOLD', 'DROPPED'].map((st) => `<option value="${st}" ${s.start_status === st ? 'selected' : ''}>${t(STATUS_LABEL[st])}</option>`).join('')}
        </select></div>
      </div>
    </div>

    <div class="set-card settings-card">
      <h3><span class="ico">${ico('eye', 16)}</span> ${t('Детектор просмотра')}</h3>
      <div class="set-desc">${t('Автоматически определяет, что вы смотрите, и обновляет прогресс')}</div>
      ${toggleRow('detect_enabled', t('Включить детектор'), t('Опрос медиаплееров и браузеров в фоне'), s.detect_enabled)}
      ${toggleRow('auto_scrobble', t('Авто-скробблинг'), t('Отмечать распознанную серию после 20 минут воспроизведения, подтверждённого плеером'), s.auto_scrobble)}
      ${toggleRow('auto_add_detected', t('Добавлять новые тайтлы'), t('Если файла нет в библиотеке — найти на Shikimori и добавить'), s.auto_add_detected)}
      <div class="set-col">
        <div class="kv"><span>${t('Запущенные плееры')}</span><span id="players-refresh"><button class="btn btn-sm btn-ghost" onclick="refreshPlayers()">${ico('refresh', 13)} ${t('Обновить')}</button></span></div>
        <div id="players-list" class="chips">${players.length ? players.map((p) => `<span class="pill violet">${esc(p.name)}${p.title ? ' • ' + esc(p.title.slice(0, 36)) : ''}</span>`).join('') : `<span class="muted small">${t('Не запущено ни одного поддерживаемого плеера')}</span>`}</div>
        <small class="muted">${t('Поддерживаются: VLC, mpv, MPC-HC/BE, PotPlayer, Kodi, SMPlayer, Zoom Player; браузеры — на официальных стримингах.')}</small>
      </div>
      <div class="set-col">
        <div class="kv"><span>${t('Папки наблюдения (по одной в строке)')}</span></div>
        <textarea id="watch-folders" class="input mono" rows="2" placeholder="D:\\Anime">${esc((s.watch_folders || []).join('\n'))}</textarea>
        <div class="btn-row">
          <button class="btn btn-sm" onclick="saveWatchFolders()">${t('Сохранить папки')}</button>
          <div class="btn-row" id="watch-folder-actions"></div>
        </div>
      </div>
      <div class="set-col">
        <div class="kv"><span>${t('Проверка распознавания')}</span></div>
        <div style="display:flex;gap:8px">
          <input id="parser-test-input" class="input grow mono" placeholder="[SubsPlease] Sousou no Frieren - 12 (1080p).mkv" onkeydown="if(event.key==='Enter') testParser()">
          <button class="btn" onclick="testParser()">${t('Проверить')}</button>
        </div>
        <div id="parser-test-result"></div>
      </div>
    </div>

    </div>

    <div class="set-card settings-card">
      <h3><span class="ico">${ico('rss', 16)}</span> ${t('Торренты')}</h3>
      <div class="set-desc">${t('Куда сохранять .torrent и как часто обновлять ленты')}</div>
      <div class="field"><label>${t('Папка для .torrent')}</label>
        <div style="display:flex;gap:8px">
          <input id="torrent-dir" class="input grow mono" value="${esc(s.torrent_dir || '')}">
          <button class="btn" onclick="saveTorrentDir()">${t('Сохранить')}</button>
          <button class="btn btn-ghost" onclick="openFolder($('#torrent-dir').value)">${ico('folder', 15)}</button>
        </div>
      </div>
      <div class="field" id="torrent-download-folder">
        <label id="torrent-download-label">${t('Папка загрузок qBittorrent')}</label>
        <div class="torrent-download-controls">
          <output id="torrent-download-path" class="input mono" aria-labelledby="torrent-download-label" aria-live="polite">${esc(s.torrent_download_dir || t('Папка по умолчанию торрент-клиента'))}</output>
          <div class="btn-row">
            <button id="torrent-download-choose" class="btn" onclick="chooseTorrentDownloadFolder(this)">${t('Выбрать папку')}</button>
            <button id="torrent-download-open" class="btn btn-ghost" onclick="openTorrentDownloadFolder()" ${s.torrent_download_dir ? '' : 'disabled'}>${ico('folder', 15)} ${t('Открыть папку')}</button>
          </div>
        </div>
        <small>${t('Папка для новых загрузок, открытых в qBittorrent из TaigaRust.')}</small>
      </div>
      ${toggleRow('torrent_auto_open', t('Открывать торрент-клиентом'), t('Автоматически открывать скачанный .torrent (только проверенные домены)'), s.torrent_auto_open)}
      <div class="set-row"><div class="lbl"><b>${t('Интервал обновления лент')}</b><small>${t('В минутах, не менее 5')}</small></div>
        <div class="ctl"><input class="input" style="width:80px" type="number" min="5" max="720" value="${Number(s.torrent_refresh_minutes || 20)}" onchange="saveSettingFromEl(this,'torrent_refresh_minutes','number')"></div>
      </div>
      <div class="note">${t('HTTP-прокси без авторизации используется для поиска и скачивания .torrent. Локальный Jackett подключается напрямую.')}</div>
      ${torrentNetworkFields.map(([key, label, placeholder]) => `
        <div class="field">
          <label for="${key}">${t(label)}</label>
          <input id="${key}" class="input mono" autocomplete="off" spellcheck="false" placeholder="${placeholder}" value="${esc(s[key] || '')}">
        </div>`).join('')}
      <div class="note">${t('Укажите адрес зеркала с http:// или https:// без пути. Оставьте поля пустыми для подключения напрямую по стандартным адресам.')}</div>
      <div class="btn-row"><button class="btn" onclick="saveTorrentNetwork()">${t('Сохранить настройки подключения')}</button></div>
      <div class="field">
        <label for="rutracker-torznab">${t('RuTracker через Jackett')} ${s.rutracker_configured ? t('· настроен') : ''}</label>
        <div class="note">${t('Добавьте RuTracker в локальный Jackett. Вставьте адрес из Copy Torznab Feed и API Key из Jackett.')}</div>
        <input id="rutracker-torznab" class="input mono" autocomplete="off" placeholder="${t('Локальный адрес Torznab')}">
        <input id="rutracker-api-key" class="input mono" type="password" autocomplete="off" placeholder="${t('Ключ API Jackett')}">
        <div class="btn-row">
          <button class="btn" onclick="saveRuTracker(false)">${t('Сохранить')}</button>
          ${s.rutracker_configured ? `<button class="btn btn-ghost" onclick="saveRuTracker(true)">${t('Отключить RuTracker')}</button>` : ''}
        </div>
      </div>
    </div>

    <div class="set-card settings-card settings-data">
      <h3><span class="ico">${ico('database', 16)}</span> ${t('Данные и резервные копии')}</h3>
      <div class="set-desc">${t('Экспорт в формате MyAnimeList XML и JSON, импорт списков')}</div>
      <div class="btn-row">
        <button class="btn" onclick="saveExport('xml')">${ico('download', 15)} ${t('Экспорт MAL XML')}</button>
        <button class="btn" onclick="saveExport('json')">${ico('download', 15)} ${t('Экспорт JSON')}</button>
      </div>
      <div class="btn-row">
        <label class="btn" style="position:relative;overflow:hidden">${ico('upload', 15)} ${t('Импорт MAL XML')}
          <input type="file" accept=".xml,.txt" style="position:absolute;inset:0;opacity:0;cursor:pointer" onchange="importFile(this, 'mal')">
        </label>
        <label class="btn" style="position:relative;overflow:hidden">${ico('upload', 15)} ${t('Импорт JSON')}
          <input type="file" accept=".json,.txt" style="position:absolute;inset:0;opacity:0;cursor:pointer" onchange="importFile(this, 'json')">
        </label>
      </div>
      <div id="enrich-progress">${state.enrich ? renderEnrichProgress(state.enrich) : ''}</div>
      <div class="btn-row"><button id="refresh-all-genres" class="btn" onclick="refreshAllGenres()">${t('Обновить все жанры')}</button></div>
      <div id="genre-job-status" class="muted small" role="status"></div>
      <div class="kv"><span>${t('Папка данных')}</span><span class="mono" style="word-break:break-all;text-align:right">${esc(b.data_dir || '')}</span></div>
      <div class="btn-row"><button class="btn btn-ghost btn-sm" onclick="openFolder(state.bootstrap.data_dir)">${ico('folder', 14)} ${t('Открыть папку данных')}</button></div>
      <div class="note">${t('Экспорт сохраняется на рабочем столе или в папке данных. Библиотека и настройки хранятся в library.json.')}</div>
    </div>

    <div class="settings-stack">
    <div class="set-card settings-card" id="updates" tabindex="-1" aria-labelledby="updates-title">
      <h3 id="updates-title"><span class="ico">${ico('download', 16)}</span> ${t('Обновления')}</h3>
      <div class="set-col">
        <div class="kv"><span>${t('Установленная версия')}</span><b id="update-current"></b></div>
        <div class="kv"><span>${t('Последняя версия')}</span><b id="update-latest"></b></div>
        <div class="kv"><span>${t('Дата публикации')}</span><span id="update-date"></span></div>
      </div>
      ${toggleRow('auto_check_updates', t('Проверять обновления при запуске'), t('Загрузка и установка выполняются только по вашему запросу.'), s.auto_check_updates !== false)}
      <div id="update-status" class="note hidden" role="status"></div>
      <div id="update-progress" class="progress hidden" role="progressbar" aria-label="${t('Загрузка обновления')}"><i></i></div>
      <div id="update-changes" class="set-col hidden">
        <div class="section-title">${t('Что нового')}</div>
        <div id="update-notes" class="detail-desc" tabindex="0"></div>
      </div>
      <div class="btn-row">
        <button id="update-check" class="btn" onclick="requestUpdate('check')">${ico('refresh', 15)} ${t('Проверить обновления')}</button>
        <button id="update-download" class="btn" disabled onclick="requestUpdate('download')">${ico('download', 15)} <span></span></button>
        <button id="update-github" class="btn btn-ghost btn-sm" onclick="openUpdatePage()">${ico('external', 14)} ${t('Открыть релиз на GitHub')}</button>
      </div>
    </div>

    <div class="set-card settings-card wide">
      <h3><span class="ico">${ico('shield', 16)}</span> ${t('О программе')}</h3><div class="set-desc">TaigaRust ${esc(b.version)} • Tauri 2 • WebView2 • Shikimori</div><div class="section-title">${t('Журнал событий')}</div>
      <div class="fix-list" style="max-height:180px;overflow-y:auto">
        ${(state.activity || []).slice(0, 12).map((a) => `<div class="kv"><span class="mono">${esc(fmtDate(a.ts))}</span><span style="text-align:right">${esc(localMessage(a.message))}</span></div>`).join('') || `<span class="muted small">${t('Событий пока нет')}</span>`}
      </div>
    </div>
    </div>
  `;
  const root = $('#settings-root');
  if (!root) return;
  root.innerHTML = html;
  renderWatchFolderActions();
  iconify(root);
  renderGenreJob();
  renderUpdate();
}

function toggleRow(key, title, subtitle, checked) {
  return `<div class="set-row">
    <div class="lbl"><b>${esc(title)}</b><small>${esc(subtitle)}</small></div>
    <label class="switch"><input type="checkbox" aria-label="${esc(title)}" data-key="${key}" data-type="bool" ${checked ? 'checked' : ''} onchange="saveSettingFromEl(this,'${key}','bool')"><i></i></label>
  </div>`;
}

async function saveSettingFromEl(el, key, type, apply = false) {
  let value;
  if (type === 'bool') value = el.checked;
  else if (type === 'number') value = Number(el.value || 0);
  else value = el.value;
  const glass = key === 'frosted_glass';
  const lockControl = glass || key === 'title_language' || key === 'auto_check_updates';
  const previous = state.settings.frosted_glass !== false;
  if (glass) {
    state.settings.frosted_glass = value;
    applyTheme();
  }
  try {
    if (lockControl) el.disabled = true;
    const res = await api('/api/settings', 'PUT', { [key]: value });
    state.settings[key] = res.settings?.[key] ?? value;
    if (glass) {
      state.bootstrap.native_backdrop = res.native_backdrop;
      applyTheme();
    } else if (key === 'title_language') {
      $('#toasts').replaceChildren();
      applyLanguage(value);
    } else if (apply) applyTheme();
  } catch (e) {
    if (glass) {
      el.checked = state.settings.frosted_glass = previous;
      applyTheme();
    }
    if (key === 'glass_opacity') {
      el.value = state.settings.glass_opacity ?? 75;
      applyGlassOpacity(el.valueAsNumber);
    }
    if (key === 'title_language') el.value = language;
    if (key === 'auto_check_updates') el.checked = state.settings.auto_check_updates !== false;
    toast(e.message, 'error');
  } finally {
    if (lockControl) el.disabled = false;
  }
}

function renderWatchFolderActions() {
  const actions = $('#watch-folder-actions');
  if (!actions) return;
  const folders = (state.settings.watch_folders || []).map(path => path.trim()).filter(Boolean);
  actions.replaceChildren();
  if (!folders.length) {
    actions.innerHTML = `<span title="${t('Сначала укажите папку просмотра')}"><button class="btn btn-sm" disabled>${t('Открыть папку')}</button></span>`;
    return;
  }
  folders.forEach((path, index) => {
    const button = document.createElement('button');
    button.className = 'btn btn-sm';
    button.textContent = folders.length > 1 ? `${t('Открыть папку')} ${index + 1}` : t('Открыть папку');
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
    toast(t('Папки наблюдения сохранены'), 'success', 2200);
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
    toast(res.configured ? t('Настройки RuTracker сохранены') : t('RuTracker отключён'), 'success');
  } catch (e) { toast(e.message, 'error'); }
}

async function saveTorrentDir() {
  try {
    const res = await api('/api/settings', 'PUT', { torrent_dir: $('#torrent-dir').value.trim() });
    state.settings = res.settings;
    toast(t('Папка сохранена'), 'success', 2200);
  } catch (e) { toast(e.message, 'error'); }
}

async function chooseTorrentDownloadFolder(button) {
  button.disabled = true;
  try {
    const res = await api('/api/settings/torrent-download-folder/choose', 'POST');
    if (res.cancelled) return;
    state.settings.torrent_download_dir = res.settings.torrent_download_dir;
    const output = $('#torrent-download-path');
    if (output) output.textContent = state.settings.torrent_download_dir;
    const openButton = $('#torrent-download-open');
    if (openButton) openButton.disabled = false;
    toast(t('Папка сохранена'), 'success', 2200);
  } catch (e) {
    toast(e.message, 'error');
  } finally {
    button.disabled = false;
  }
}

function openTorrentDownloadFolder() {
  return api('/api/settings/torrent-download-folder/open', 'POST').catch((e) => toast(e.message, 'error'));
}

function openFolder(path) {
  api('/api/system/open-folder', 'POST', { path }).catch((e) => toast(e.message, 'error'));
}

async function openShikimoriAuth() {
  const cid = ($('#shikimori-client-id-input')?.value || '').trim() ; if (!cid) return toast(t('Введите Client ID'),'warn');
  const url = `https://shikimori.io/oauth/authorize?client_id=${encodeURIComponent(cid)}&redirect_uri=urn%3Aietf%3Awg%3Aoauth%3A2.0%3Aoob&response_type=code&scope=user_rates`;
  openExternal(url);
}

async function loginShikimori() {
  const input = $('#shikimori-token-input');
  const value = (input.value || '').trim();
  const clientId = ($('#shikimori-client-id-input')?.value || '').trim();
  const clientSecret = ($('#shikimori-client-secret-input')?.value || '').trim();
  if (!value) { toast(t('Вставьте код авторизации'), 'warn'); return; }
  toast(t('Проверяю код авторизации…'), 'info', 2000);
  try {
    const res = await api('/api/sync/shikimori/login', 'POST', { code: value, client_id: clientId, client_secret: clientSecret });
    state.settings.shikimori_token = 'set';
    state.settings.shikimori_user = res.user;
    state.settings.shikimori_client_id = clientId;
    toast(`${t('Добро пожаловать,')} ${res.user}!`, 'success');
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
    toast(t('Аккаунт Shikimori отключён'), 'info');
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
    box.innerHTML = res.items.length ? res.items.map((p) => `<span class="pill violet">${esc(p.name)}${p.title ? ' • ' + esc(p.title.slice(0, 36)) : ''}</span>`).join('') : `<span class="muted small">${t('Не запущено ни одного поддерживаемого плеера')}</span>`;
  } catch (e) { toast(e.message, 'error'); }
}

async function testParser() {
  const input = $('#parser-test-input'); const box = $('#parser-test-result');
  const filename = (input.value || '').trim();
  if (!filename) { toast(t('Введите имя файла'), 'warn'); return; }
  box.innerHTML = `<div class="test-result">${t('Проверяю…')}</div>`;
  try {
    const r = await api('/api/detector/test', 'POST', { filename });
    const p = r.parsed || {};
    const cands = (r.candidates || []).slice(0, 4).map((c) => `<span class="pill violet">${esc(localTitle(c))} — ${Math.round(c.score * 100)}%</span>`).join(' ');
    let verdict;
    if (p.is_special || p.episode === 0) verdict = `<span class="bad">${t('Спешл/OVA (эп. {0}) — прогресс не изменится', p.episode ?? '—')}</span>`;
    else if (p.episode == null) verdict = `<span class="bad">${t('Серия не определена — скробблинга не будет')}</span>`;
    else if (r.ambiguous) verdict = `<span class="bad">${t('Неоднозначное совпадение — потребуется подтверждение')}</span>`;
    else if (!r.best) verdict = `<span class="bad">${t('В библиотеке не найдено')}</span>`;
    else if (r.would_scrobble) verdict = `<span class="ok">${t('✓ Будет отмечено:')} ${esc(localTitle(r.best))} ${t('— серия')} ${p.episode} ${t('(прогресс')} ${r.best.progress}/${r.best.total_episodes || '?'})</span>`;
    else verdict = `<span class="ok">${t('✓ Распознано:')} ${esc(localTitle(r.best))} ${t('— серия')} ${p.episode} ${t('(серия уже отмечена)')}</span>`;
    box.innerHTML = `<div class="test-result">
      <div><span class="muted">${t('Название:')}</span> ${esc(p.title || '—')}</div>
      <div><span class="muted">${t('Серия:')}</span> ${p.episode ?? '—'} • <span class="muted">${t('Сезон:')}</span> ${p.season ?? p.alt_season ?? '—'} • <span class="muted">${t('Спешл:')}</span> ${p.is_special ? t('да') : t('нет')} • <span class="muted">${t('Качество:')}</span> ${esc(p.resolution || '—')} • <span class="muted">${t('Группа:')}</span> ${esc(p.group || '—')}</div>
      <div><span class="muted">${t('Совпадение:')}</span> ${r.best ? Math.round(r.score * 100) + '%' : '—'}</div>
      <div>${cands ? `<span class="muted">${t('Кандидаты:')}</span> ` + cands : ''}</div>
      <div>${verdict}</div>
    </div>`;
  } catch (e) { box.innerHTML = `<div class="test-result"><span class="bad">${esc(e.message)}</span></div>`; }
}

async function saveExport(format) {
  try {
    const res = await api('/api/export/save', 'POST', { format });
    toast(`${t('Экспорт сохранён:')} ${res.path}`, 'success', 6500);
  } catch (e) { toast(e.message, 'error', 6000); }
}

async function importFile(input, kind) {
  const file = input.files && input.files[0];
  if (!file) return;
  try {
    const text = await file.text();
    const data = await api('/api/import/' + kind, 'POST', text);
    toast(t('Импорт завершён: добавлено {0}, обновлено {1}', data.imported || 0, data.updated || 0) + (data.enrichment_total ? t('. Сопоставляю {0} тайтлов с Shikimori в фоне…', data.enrichment_total) : ''), 'success', 6500);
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
