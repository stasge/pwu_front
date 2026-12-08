# pwu_front — сайт сервера Valor (Perfect World)

Відповідай українською. Власник сам викладає на прод; ти працюєш лише з кодом і тестовим сервером.

## Проєкти (усі в D:\projects)
- **pwu_front** (цей) — Vue 3 + Vite + TypeScript + SCSS (scoped), PrimeFlex, Pinia, vue-router; менеджер пакетів `yarn`.
- **pwu_back** — бек сайта на Java (HttpServer :21191, WebSocket :21192). Git, гілка ринку `feature/market`.
- **pwdatabase** — Java-бекенд, що говорить з грою й MySQL `pw`; підключається до pwu_back по WebSocket. Не git, на прод іде файлами.
- Адмінка й клієнт гри: `D:\pwTest-2-0`, тестовий клієнт `D:\Games\PW_TEST\element`.

## Як працювати в цьому репо
- Файли мають CRLF — зберігай їх так само.
- Перевірка типів: `npx vue-tsc --noEmit -p tsconfig.app.json`; збірка: `yarn build`.
- API: `VITE_API_URL` (у збірці `/api/`); `src/utils/fetchApi.ts`.
- Тест-деплой: `D:\projects\deploy-test\deploy.ps1 -Front` (збирає й кладе на 192.168.0.103 у `/var/www/pwu_front`). **Тільки для тесту.** Прод: коміт, пуш, далі власник сам.
- Тестовий сайт: test.valor.in.ua (Apache :8080 + cloudflared на 192.168.0.103, Ubuntu 14.04). Годинник сервера ~на 9 днів уперед.

## Хедер (`src/components/Header.vue`)
Перероблений за Figma («Valor Server PW», вузол 2001:2189). Верхня смуга 34px (VollkornSC 600, 10px), головний рядок 72px; ширина вмісту 1390px; бургер з 1080px. Текст із іконками центрується через `.hdr-text { top: 0.0825em }` (метрики VollkornSC). Іконки — `src/assets/icons/header/` (`top-*.svg`, `nav-active-sm.svg`, `header-dot.svg`; індикатор онлайну — `icons/online-indicator.png`). Хедер вищий за старий (106 px замість ~66; до 1080 px — 90 замість ~55–63), тому в Hero, PageView, Download, ClanBonusTabs, SupportProject збільшено відступи зверху.

## Ринок Valor (`/market`, `src/pages/Market.vue`)
Вкладки: Товари, Коти, Комісійні магазини, Аукціон, Обмін золота, Лідери ринку, Статистика.
- Дані: `src/market/api.ts` → pwu_back `/api/market/{stalls,shops,auction,exchange,status,stats,item}`; типи в `src/market/types.ts` (у `Good`/`Lot` є `item_data` — hex байтів екземпляра, `''` якщо немає).
- Каталог предметів: `public/market-data/` — збирає `yarn market-data` (`scripts/market-data/build.cjs`) з `scripts/market-data/source/` (не в git): `elements.data` (з сервера `/home/gamed/config/`), `iconlist_ivtrm.dds|png` і `.txt` (клієнт), `item_color.txt` (клієнт, `configs.pck`). Вихід: `items.json` (`[назва, іконка, колір?]`), `icons/*.png`, `item-info.json` (для тултіпів: тип, маска класів, підтип, рівень, вимоги, дистанція крихкості, боєприпаси; назви каменів і аддонів). Після оновлення elements.data/іконок/кольорів — перезапустити й закомітити `public/market-data`. `RECIPE_ESSENCE` (рецепти) у каталог не входить: їхні ID перетинаються з предметами. `items.json` фронт тягне з `cache: 'no-cache'`, щоб нові назви з'являлися одразу.
- **Тултіп екземпляра** (`components/market/ItemCopyTip.vue`, `composables/useItemRefine.ts`, `market/itemCopy.ts`, `market/itemdecode.ts`):
  - `decodeEquip`/`decodeFashion` — порт `itemdecode.js` з адмінки (`D:\pwTest-2-0\pw-admin-panel`, `src/tools/server/itemdecode.js`); байти читає так само. Не переписуй декодер; поля, позначені в адмінці як невідомі, не вгадуй.
  - `describe` складає рядки як у грі: назва (осередки, `+N` заточки), підтип, рівень, характеристики, міцність, боєприпаси, класи (лише 6 класів сервера: Воїн Чарівник Друїд Перевертень Лучник Жрець), вимоги, сині аддони, блакитні камені; ціна (кольори як на ринку) і творець додає компонент.
  - Збережені в item_data характеристики вже містять аддони й камені, але не заточку: показуємо базу мінус аддони плюс заточка (звірено зі скріншотами гри).
  - Біжутерія: 9 int = фіз. атака, маг. атака, захист, ухилення, 5 стихій (порядок полів шаблону); броня — захист, ухилення, мана, здоров'я, стихії.
  - Параметр аддона буває float у бітах (від 0x30000000 за модулем; напр. «Міцність %» 0x3F000000 = 0.5): для підписів із «%» показуємо ×100 (`paramValue` в itemdecode). «Час активації» гра пише з мінусом.
  - Прапорець 0x4000 = «два параметри». Заточка — лише аддони типів 200–212; інші (вміння тип 55) — звичайні властивості.
  - Неповний розбір → «Дані прочитано не повністю», `+N` не показуємо.
  - Колір назви: `item_color.txt` (таблиця з elementclient.exe: 0 білий, 1 #8080ff, 2 #ffdc50, 3 #aa32ff, 4 #ff6000, 5 білий, 6 #b0b0b0, 7 #00ffae, 8 #ff0000); якщо там немає або 0 — `fixed_props` шаблону.
  - Підказка лише для розібраних екземплярів; без даних — звичайна назва. У «Товарах» такі екземпляри — окремими рядками, не зводяться.
  - Текст лише інтерполяцією Vue, без `v-html`.
  - Рядок аддона: є підпис типу (`LABEL` у itemdecode) → він із реальним значенням; інакше текст із `scripts/market-data/text/addons.ts` (в git, від власника; діапазон «35~45» замінюється реальним значенням, якщо воно одне й у межах); інакше код з elements.data + значення. Аддон-вміння (тип 55) — текст з `addons.ts`, а якщо його там немає — назва вміння з `text/skillStr.ts` за `param1` аддона. Усе це `build.cjs` кладе в `item-info.json` → `addonTexts`.
- **Відкрите:** ~400 аддонів типів 100–176 (та кілька інших) без тексту ні в `LABEL`, ні в `addons.ts` (показуються кодом з elements.data); ☆☆Неудача в грі синя, а в даних колір 0 і `fixed_props` 0 — джерело кольору невідоме.
- Пошук на ринку — `components/market/MarketSearch.vue` (лупа, червоний хрестик очищення); у «Товарах» пошук зліва, перемикач і «Обране» справа.

## Автодонат (особистий кабінет, `/page/admin-donate`)
- Типи, реквізити, підписи статусів, `formatGold` («33,33»), `formatGoldWord` («3,33 голди», «1 голда», «5 голд») — `src/models/donate.ts`; бек — pwu_back `/api/user/donate`, `/api/user/donate/code`, `/api/admin/donate/{list,assign,reject,clans}`.
- Кабінет: блок «Підтримка проєкту» (сума голди за весь час) з кнопкою «Підтримати проєкт» і посиланням «Дивитися →» на статистику (`/top-up`) у тексті, щоб блок був не вищий за сусідні; «Підтримати проєкт» -> `components/modals/TopUpModal.vue` (оформлення як у `RoleActivityModal`): ігровий акаунт -> персонаж (`user/getRoles`; рівня там немає) -> реквізити, призначення з кодом персонажа, QR. «Історія платежів» — окремий вид у тому ж вікні.
- QR — посилання НБУ формату 002 (`utils/nbuQr.ts`): `https://bank.gov.ua/qr/` + base64url рядків у Windows-1251; з порожнім призначенням дає рівно той самий рядок, що й QR ПриватБанку (`assets/images/privat-qr-code.png`). Картинку малює пакет `qrcode`; типи — власні `src/types/qrcode.d.ts` (`@types/qrcode` тягне `@types/node` і ламає `setTimeout`).
- SupportProject лишився як був, лише рядок про «Підтримати проєкт» у кабінеті.
- AdminDonate — незіставлені/помилкові платежі (зарахувати за кодом або ID персонажа з кодом, відхилити) і «Клановий облік» за місяць.
- «Експорт CSV» (`utils/donateExport.ts`): автоплатежі місяця з колонками як у ручній таблиці підтримки (Логін, Статус «авто», Клан, Голд (сума) без бонусу, Нік діскорд, далі деталі); «;», десяткова кома, BOM.
- Тест-деплой з worktree: потрібні `.env.*.local` (не в git) — інакше збірка ходить на `/user/...` без `/api/`.

## SEO і прев'ю посилань
- Прев'ю в соцмережах і месенджерах — статичні OG-теги в `index.html` (картинка `public/og/valor-preview.jpg`, 1200×630, абсолютний URL). Боти JavaScript не виконують, тому для всіх сторінок прев'ю однакове.
- Для пошуковиків — `src/utils/seo.ts`: `router.afterEach` ставить title, description, robots і canonical з `meta` маршруту (`title`, `description`, `noindex`, `canonical`); `requiresAuth` -> `noindex`. Новина, розділ і тема форуму підставляють свій заголовок після завантаження (`setPageTitle`). Зміна лише query (`?page=`, `?tab=`) заголовок не скидає.
- Будь-який хост, крім valor.in.ua, отримує `noindex` (тест і локальна розробка не індексуються).
- `public/robots.txt` закриває кабінет і адмінку, вказує на sitemap `https://valor.in.ua/api/sitemap.xml` (генерує pwu_back, `seo/SitemapHandler`). `/api/` у robots не закривати: Google тягне через нього дані форуму й новин.
- Імена маршрутів `leaderboard`, `support-project`, `single-news` повторюються: дублі під `/page/...` перекриті й ведуть на «не знайдено».

## Інше
- Інструкція з викладки ринку на прод: `D:\projects\pwdatabase\market-prod-deploy.html`.
