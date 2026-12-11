# Интеграция с Telegram (ДЗ №3)

Кнопка «Отправить в Telegram» на странице акции отправляет в тестовый чат сообщение: название, цена, адрес, ссылка на источник и (если выбран адрес) ссылка «Построить маршрут».

## Как включить

- В режиме заглушки (`VITE_API_MODE=mock`, тесты) кнопка работает сразу: отправка имитируется в `mockApi`.
- На настоящем сайте кнопка скрыта, пока не задано `VITE_TELEGRAM_ENABLED=true`. Включать после того, как развёрнута серверная функция.
- `VITE_TELEGRAM_CHAT_URL` (необязательно): ссылка на тестовый чат. По ней в уведомлении появляется кнопка «Открыть чат».
- Симуляция ошибки в заглушке: `?simulate=telegram_error` в адресе страницы.

## Контракт серверной функции `telegram-send` (Supabase Edge Function)

Клиент вызывает `supabase.functions.invoke("telegram-send", { body })` (см. `sendToTelegram` в `src/lib/api/supabaseApi.ts`).

Запрос:

```json
{ "offer_id": "…", "address": "Тверская ул., 18" }
```

`address` необязателен. `chat_id` клиент **не** присылает: получатель и токен бота хранятся только в секретах функции (`TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`).

Ответ при успехе (HTTP 200):

```json
{ "status": "sent" }
```

или `{ "status": "already_sent" }`, если такая отправка уже была сегодня. Любая другая ошибка (неверный чат, Telegram недоступен, акции нет) — не 2xx; клиент покажет «Не получилось отправить» и кнопку «Повторить».

## Что делает функция

1. Находит акцию по `offer_id` в базе (нет — ошибка, ничего не отправляется).
2. Считает ключ повтора: `offer_id + address + дата (UTC)`.
3. Пытается записать ключ в таблицу `telegram_sends` (уникальный индекс по ключу). Если ключ уже есть, возвращает `already_sent`, Telegram не вызывает.
4. Собирает текст: название и цена, сеть, адрес и станция метро (если есть), ссылка на источник, ссылка на маршрут.
5. Вызывает Telegram Bot API `sendMessage`, записывает в `telegram_sends` статус `sent` или `error` и текст ошибки.
6. Отвечает клиенту.

Предлагаемая таблица (права: клиенту только запись через функцию, прямого доступа нет):

```sql
create table telegram_sends (
  id uuid primary key default gen_random_uuid(),
  key text not null unique,
  offer_id text not null,
  address text,
  status text not null check (status in ('sent', 'error')),
  error text,
  created_at timestamptz not null default now()
);
alter table telegram_sends enable row level security;
```

## Ссылка на маршрут

Яндекс Карты, маршрут от текущего положения человека: `https://yandex.ru/maps/?rtext=~<адрес>&rtt=auto` (адрес в кодировке URL, с городом: «Москва, Тверская ул., 18»). Перед сдачей проверить на телефоне, что ссылка открывает приложение или страницу с построенным маршрутом. Если адреса нет, ссылку в сообщение не добавлять.

## События для аналитики

Пишутся с клиента через `trackEvent`, параметры: `offer_id`, `brand_id`, `has_address`, `search_id?`, `data_mode`.

| Событие | Когда |
|---|---|
| `telegram_send_clicked` | нажатие кнопки |
| `telegram_send_sent` | сервер ответил `sent` |
| `telegram_send_already_sent` | сервер ответил `already_sent` |
| `telegram_send_failed` | ошибка; дополнительно `error_code` |

Панель `/analytics` эти события пока не показывает: запросы к таблице `events` по имени события достаточно для подтверждения запуска в ДЗ №3.
