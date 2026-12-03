# Перекус 

# 1. Продукт и главный сценарий
Рабочее название: «Перекус». Сайт показывает цены и условия акций, но ничего не продаёт; клик по акции не равен покупке.
Сценарий: пользователь вводит максимальный бюджет (например 300 ₽) → получает подборку действующих предложений и сортирует по цене → открывает карточку (состав, условия, срок) → сохраняет в избранное (сайт подтверждает ТОЛЬКО после успешного ответа API) → при желании переходит на официальный источник акции. Переход возможен и без сохранения.
НЕ делать: регистрацию с паролем, карту и геолокацию, уведомления, заказ на сайте, парсинг, платежи, админку, персональные рекомендации, ИИ-функции.

# 2. Стек
React + Vite + TypeScript, Tailwind CSS, shadcn/ui, TanStack Router, TanStack Query и lucide-react. Бэкенд размещается в отдельном Supabase-проекте команды. Все данные идут через слой API (раздел 6).

# 3. Визуальный стиль «стикерпак» (необрутализм + яркие dopamine-цвета)
Настроение: как наклейки и мерч — ярко, дружелюбно. Плоская графика: без градиентов, без blur и стеклянных эффектов, без размытых теней, без тёмной темы, без фото еды (картинок нет: работают цвет, типографика и стикеры), без реальных логотипов сетей.
Цвета (CSS variables и Tailwind theme): paper #FFFBEF (фон), ink #14110F (текст и обводки), muted #4A453F (второстепенный текст), yellow #FFE14D (главный акцент, CTA), pink #FF5CA8, lilac #A78BFF, mint #5CE1B0, orange #FF8A3D, sky #5CC8FF, error #D62828.
Правило контраста: текст на цветных заливках ВСЕГДА ink, белый текст на цветных заливках не использовать.
Цвет сети: каждой сети назначается цвет из [pink, mint, lilac, orange, sky] по порядку (или brand.color, если задан). Он используется для плашки сети и фона ценника.
Форма: обводка 2.5px solid ink; радиус 16px (карточки 20px, кнопки и чипы 999px); жёсткая тень 4px 4px 0 ink. Hover на интерактивных: сдвиг translate(-2px,-2px) и тень 6px 6px 0; active: translate(2px,2px) и тень 0; transition 120ms. Все нажимаемые элементы не меньше 44×44px.
Типографика (Google Fonts, с кириллицей): заголовки и цены — Unbounded 700/800 (для коротких заголовков допустим uppercase); основной текст — Onest 400/500/600; базовый размер 16px, line-height 1.5; H1 fluid clamp(32px, 6vw, 64px), letter-spacing -0.02em.
Фирменные элементы:
- Ценник-стикер: цена крупно (Unbounded 800) в плашке цвета сети, поворот −3° (на соседних карточках чередовать −3° и +2°).
- Бегущая строка над шапкой: «ПОДБОРКА ПО БЮДЖЕТУ ✱ ЦЕНА ✱ СОСТАВ ✱ СРОК ✱ ПРОВЕРЬ УСЛОВИЯ ✱», CSS-анимация, aria-hidden, при prefers-reduced-motion статична.
- Стикер-бейджи с текстом: «Учебная запись» (is_demo), «Скоро закончится» (осталось до 3 дней), «Закончилась» (срок прошёл).
- Bento-блок в hero каталога: две плитки — большая (заголовок + форма бюджета, фон yellow) и узкая (3 шага: «Введи сумму → Сравни цены → Открой условия», фон sky). На мобильном плитки друг под другом.
- Иконки только lucide-react (stroke 2.5), emoji — только наклейки акций и подписи фильтров.

# 4. Экраны
Роуты: / (каталог), /offer/:id (карточка), /favorites (избранное), * (404 в том же стиле).
Шапка на всех страницах: логотип-плашка «ПЕРЕКУС» (фон ink, текст yellow, поворот −2°), ссылки «Каталог» и «Избранное» со счётчиком-бейджем. На ширине до 640px шапка в одну строку, без горизонтальной прокрутки.
Подвал: «Цены, условия и сроки приведены по данным сетей и могут измениться. Переход по ссылке — не покупка. Данные проекта учебные.» + «Город: [ГОРОД]» (константа CITY_LABEL в одном месте).

## 4.1 Каталог /
- Поле «Мой бюджет, ₽» с видимым label: input type=text, inputMode=numeric, суффикс «₽», быстрые чипы 150 / 300 / 500 / 1000. По умолчанию 300.
- Валидация: допустимо целое число от 1 до 10000. Пусто, не число, 0, отрицательное, больше 10000 → под полем текст ошибки (role=alert) «Введите сумму от 1 до 10 000 ₽», запрос НЕ отправляется.
- Запрос уходит при вводе с debounce 500 мс и по Enter или кнопке «Подобрать». Бюджет и сортировка хранятся в URL (?budget=300&sort=price_asc), поэтому страницу можно открыть повторно.
- Строка результата: «Нашли N предложений до 300 ₽» (правильное склонение) и переключатель сортировки «Сначала дешёвые / Сначала дорогие» (две кнопки, aria-pressed).
- Сетка карточек: 1 колонка до 640px, 2 колонки от 640px, 3 колонки от 1024px.
- Карточка предложения: плашка сети, канал («В ресторане», «В приложении», «Доставка», «Навынос»), название, краткий состав (до 2 строк), ценник-стикер (если есть old_price, рядом зачёркнутая старая цена), срок «до 31 дек» или «бессрочно», кнопка «В избранное» / «Сохранено» (aria-pressed), ссылка «Подробнее».
- Состояния: loading (6 скелетонов в форме карточек, с обводкой), error (блок «Не получилось загрузить акции» + кнопка «Повторить»), empty («На эту сумму пока ничего нет» + чипы «Показать до 500 ₽» и «до 1000 ₽»), invalid input (см. выше).

## 4.2 Карточка /offer/:id
Плашка сети, название, большой ценник-стикер, срок и «Осталось N дн.» (если срок известен), «Где действует» (канал и город), состав списком, «Условия», «Ограничения» (если есть), «Проверено: дата» (checked_at), бейдж «Учебная запись» при is_demo.
Кнопки: «В избранное» / «Сохранено» (поведение как в разделе 4.4), «Перейти к акции на сайте сети» (ссылка на source_url, target=_blank, rel=noopener noreferrer, фиксирует offer_link_clicked), «← К подборке» (возвращает в каталог с бюджетом и сортировкой из URL).
Состояния: loading; not found («Такой акции нет или она закончилась» + ссылка в каталог); error + «Повторить». У просроченной акции бейдж «Закончилась», кнопки перехода нет.

## 4.3 Избранное /favorites
Список сохранённых (тот же компонент карточки) с кнопкой «Убрать», новые сверху. Состояния: loading; error + «Повторить»; empty («Пока ничего не сохранено» + кнопка «К подборке»). Просроченные акции приглушены и с бейджем «Закончилась». После перезагрузки страницы избранное восстанавливается из API.

## 4.4 Сохранение в избранное (критично)
- Никаких оптимистичных обновлений. Пока идёт запрос, кнопка disabled и показывает «Сохраняем…» (защита от дублей при двойном клике).
- Успех: кнопка «Сохранено», toast «Добавлено в избранное» (role=status, исчезает через 3 с), счётчик в шапке обновляется, отправляется favorite_saved.
- Ошибка: кнопка возвращается в исходное состояние, toast «Не удалось сохранить. Попробуйте ещё раз» с кнопкой «Повторить», отправляется favorite_save_failed. Сообщения об успехе при ошибке быть не должно.
- Нажатие на «Сохранено» убирает из избранного (favorite_removed). Повторное добавление уже сохранённого не создаёт дубль.

# 5. Адаптивность и доступность
- Mobile-first, проверить ширины 360, 390, 768, 1280; без горизонтальной прокрутки; контейнер max-width 1120px.
- Семантика: header, main, nav, footer; один h1 на страницу; label у каждого поля; aria-live для toast; aria-label у иконок-кнопок; видимый фокус (outline 3px ink, offset 3px) на всех интерактивных элементах.
- Контраст текста не ниже 4.5:1; смысл не передаётся только цветом (бейджи с текстом).
- prefers-reduced-motion: отключить marquee, hover-сдвиги и анимации.
- lang=ru, свои title и meta description у каждой страницы.

# 6. Слой данных (самое важное технически)
Создай src/lib/api/ с файлами types.ts, index.ts, mockApi.ts, supabaseApi.ts. Компоненты и хуки НИКОГДА не импортируют mock-данные или supabase напрямую, только `api` из index.ts. Хуки на TanStack Query: useOffers, useOffer, useFavorites, useAddFavorite, useRemoveFavorite.

types.ts:
  type Channel = 'in_restaurant' | 'app' | 'delivery' | 'takeaway'
  interface Brand { id: string; name: string; logo_url: string | null; official_url: string; color?: string }
  interface Offer { id: string; brand: Brand; title: string; price: number (целые ₽); old_price: number | null; composition: string[]; conditions: string; restrictions: string | null; city: string | null; channels: Channel[]; valid_from: string | null (ISO date); valid_to: string | null (null = бессрочно); source_url: string; checked_at: string (ISO date); is_demo: boolean }
  interface FavoriteItem { offer: Offer; saved_at: string }
  type SortOrder = 'price_asc' | 'price_desc'
  type EventName = 'catalog_opened' | 'search_completed' | 'filter_applied' | 'filters_cleared' | 'offer_viewed' | 'favorite_saved' | 'favorite_removed' | 'favorite_save_failed' | 'offer_link_clicked'
  class ApiError extends Error { code: 'network' | 'forbidden' | 'not_found' | 'unknown' }
  interface Api {
    listOffers(p: { maxPrice: number; sort: SortOrder }): Promise<Offer[]>   // только действующие (valid_to не в прошлом)
    getOffer(id: string): Promise<Offer | null>   // null, если нет такой
    listFavorites(): Promise<FavoriteItem[]>
    addFavorite(offerId: string): Promise<void>   // идемпотентно
    removeFavorite(offerId: string): Promise<void>
    trackEvent(name: EventName, params?: Record<string, unknown>): Promise<void>   // не бросает ошибок, не блокирует UI
  }

index.ts: экспортирует `api: Api`; если import.meta.env.VITE_API_MODE === 'supabase' — supabaseApi, иначе mockApi (по умолчанию mock).
mockApi.ts: избранное и события хранит в localStorage (ключи perekus.favorites, perekus.events, perekus.anon_id = uuid, он же идентификатор пользователя и сессии); задержка ответа 300–700 мс. Режимы для тестов через query-параметр ?simulate=: error (любой запрос падает с ApiError network), save_error (падают только addFavorite и removeFavorite), slow (задержка 3 с), empty (listOffers возвращает пустой список). Каждое событие пишется в perekus.events с полями event_id (uuid), anon_id, session_id, name, params, created_at, is_test: true.
Mock-данные: 12 ВЫДУМАННЫХ учебных записей, is_demo: true; сети «Сеть А», «Сеть Б», «Сеть В», «Сеть Г» (никаких реальных брендов); цены от 99 до 650 ₽ (бюджет 300 даёт 5–7 результатов, бюджет 50 даёт пусто); разные каналы; у 1–2 есть old_price; одна без срока (бессрочно); одна с valid_to через 2 дня (бейдж «Скоро закончится»); одна просроченная (listOffers её не возвращает, но getOffer и избранное возвращают — для проверки бейджа «Закончилась»); source_url вида https://example.com/offer-N; свежие checked_at.
`supabaseApi.ts` реализует тот же контракт через Supabase. `listOffers` применяет бюджет, сортировку и границы срока действия. Фронтенд применяет остальные фильтры поверх загруженных результатов. Карточку и сохранённую акцию можно открыть после окончания срока. В ответах есть `categories`, `emoji` и вложенная сеть.

# 7. События аналитики (через api.trackEvent, без блокировки UI)
События и обязательные параметры описаны в [`docs/analytics/analytics_spec.md`](docs/analytics/analytics_spec.md); запросы для отчётов — в [`docs/analytics/analytics_queries.sql`](docs/analytics/analytics_queries.sql). Результат поиска включает число карточек после фильтров и отдельно число до фильтров. Текст поиска не сохраняется. Сохранение отмечается только после подтверждения API.

# 8. Качество кода
Структура: `src/routes` — маршруты, `src/components` — интерфейс, `src/hooks` — запросы TanStack Query, `src/lib/api` — общий контракт и адаптеры данных, `src/lib/format.ts` — форматирование, `src/lib/copy.ts` — тексты, `backend/supabase` — SQL отдельного проекта Supabase.

# 9. Что вернуть
Работающий сайт со всеми экранами и состояниями. В конце кратко напиши: где лежит слой API, как переключить режим на supabase, как включать симуляции ошибок.

This project was built with [Lovable](https://lovable.dev).

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/a86b5cde-b2d3-4a26-b640-97239df7797c).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Локальный запуск

Установи Bun и выполни в корне проекта:

```sh
bun install
bun dev
```

По умолчанию используется mock-режим. `bun run test` запускает тесты, `bun run build` — сборку.

## Подключение Supabase

1. Внешняя БД проекта настраивается через Supabase MCP. В пустом проекте примени `backend/supabase/001_schema.sql`, затем `backend/supabase/002_demo_catalog.sql` для учебного каталога. Даты в каталоге отсчитываются от дня заполнения.
2. В Supabase Dashboard открой **Authentication → Sign In / Providers** и включи **Allow anonymous sign-ins**. Браузер сохраняет анонимную сессию, чтобы восстановить избранное при перезагрузке.
3. Скопируй `.env.example` в `.env.local`, укажи URL проекта и публичный ключ `publishable` или `anon`, затем перезапусти `bun dev`. Все переменные `VITE_*` публичны в клиентской сборке. Пароль БД, `service_role` и ключи `sb_secret_…` хранятся вне репозитория.

`VITE_CATALOG_MODE` задаёт учебный или реальный каталог и записывается в `data_mode`. `VITE_ANALYTICS_IS_TEST` задаёт внутренний тестовый трафик независимо от режима сборки: включай его только для тестовых сессий. События включают UUID `session_id`. Команда читает события через панель Supabase. Для проверки доступа используй два независимых профиля браузера. Повторное добавление должно оставить одну запись, чужое избранное должно быть недоступно, попытки редактирования каталога с клиента должны отклоняться.

## Ветки и публикация

Рабочие изменения идут в отдельные ветки `codex/*` и вливаются через PR в ветку, подключённую к Lovable. Для публикации добавь значения из `.env.example` в среду сборки, проверь предпросмотр с Supabase и нажми **Publish** в Lovable. После обновления кода нажми **Publish changes**, чтобы обновить опубликованный сайт.
