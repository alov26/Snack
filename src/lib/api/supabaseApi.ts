import type { Api } from "./types";

/**
 * Заглушка боевого API. Включается через VITE_API_MODE=supabase.
 *
 * Как подключить backend (делает отдельный разработчик):
 * 1. Установить @supabase/supabase-js и создать клиент из переменных окружения
 *    VITE_SUPABASE_URL и VITE_SUPABASE_ANON_KEY (публичный anon-ключ, не service role).
 * 2. Таблицы:
 *    - brands    (id, name, logo_url, official_url, color)
 *    - offers    (id, brand_id -> brands.id, title, price, old_price, composition text[],
 *                 conditions, restrictions, city, channels text[], valid_from, valid_to,
 *                 source_url, checked_at, is_demo,
 *                 categories text[], emoji text null)
 *    - favorites (user_id -> auth.users.id, offer_id -> offers.id, saved_at;
 *                 уникальный ключ (user_id, offer_id) — для идемпотентного addFavorite)
 *    - events    (event_id, anon_id, session_id, name, params jsonb, created_at, is_test)
 * 3. Анонимная авторизация: при первом запросе вызвать supabase.auth.signInAnonymously()
 *    и использовать auth.uid() как идентификатор пользователя.
 * 4. RLS: brands и offers — только чтение для всех; favorites — select/insert/delete
 *    только своих строк (user_id = auth.uid()); events — только insert.
 * 5. Соответствие методов:
 *    - listOffers: offers + brand, price <= maxPrice, (valid_to is null or valid_to >= today),
 *      сортировка по price.
 *    - getOffer: одна запись по id (включая просроченные), иначе null.
 *    - listFavorites: favorites + offer + brand, сортировка saved_at desc.
 *    - addFavorite: upsert по (user_id, offer_id).
 *    - removeFavorite: delete по (user_id, offer_id).
 *    - trackEvent: insert в events, ошибки проглатывать.
 * 6. Ошибки приводить к ApiError с кодами network | forbidden | not_found | unknown.
 */
function notImplemented(): never {
  throw new Error("not implemented");
}

export const supabaseApi: Api = {
  async listOffers() {
    return notImplemented();
  },
  async getOffer() {
    return notImplemented();
  },
  async listFavorites() {
    return notImplemented();
  },
  async addFavorite() {
    return notImplemented();
  },
  async removeFavorite() {
    return notImplemented();
  },
  async trackEvent() {
    return notImplemented();
  },
};
