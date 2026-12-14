// Адрес в проверенных форматах импорта расположен в конце текста условий.
const addressCondition =
  /^(?<conditions>(?:Комбо из (?:основного )?меню|Выберите купон)[^\n]*?)\s+по адресу\s+(?<address>[^\n]+?)(?<suffix>\s+в приложении)?\.$/iu;
const burgerKingAddressCondition =
  /^(?<conditions>(?:Комбо|Купон) из адресного меню\. Получение в ресторане «Бургер Кинг»)\s+по адресу\s+(?<address>[^\n]+)\.$/iu;
const dodoAddressCondition =
  /^(?<conditions>Доставка через сайт «Додо Пиццы»)\.\s+Адрес меню:\s+(?<address>[^\n]+)\.$/iu;
export const DODO_BRAND_ID = "brand-dodo-pizza";

function normalize(text: string) {
  return text.trim().toLowerCase().replace(/\s+/gu, " ").replaceAll("ё", "е");
}

export function readOfferAddress(offer: {
  is_demo: boolean;
  city: string | null;
  conditions: string;
  brand: { id: string };
}) {
  if (offer.is_demo || !offer.city) return null;

  const source = offer.conditions.trim();
  const burgerKingMatch =
    offer.brand.id === "brand-burger-king" ? burgerKingAddressCondition.exec(source) : null;
  const match =
    burgerKingMatch ??
    (offer.brand.id === DODO_BRAND_ID ? dodoAddressCondition : addressCondition).exec(source);
  const { address, conditions, suffix } = match?.groups ?? {};
  if (!address || !conditions) return null;

  const location = address
    .replace(/^(?:\d{6},\s*)?(?:г(?:\.\s*|\s+))?/iu, "")
    .trim()
    .replace(/^([^,]+?)\s*,\s*/u, "$1, ");
  if (!burgerKingMatch && !normalize(location).startsWith(`${normalize(offer.city)},`)) return null;

  return { address: location, conditions: `${conditions}${suffix ?? ""}.` };
}
