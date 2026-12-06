-- Перекус, блок 3. Применять только в согласованной БД через владельца блока 2.
begin;
set local standard_conforming_strings = on;
lock table public.brands, public.offers in share row exclusive mode;
select proposed.id, case
      when saved.id is null then 'added'
      when saved.is_demo then 'skipped_demo'
      when saved.brand_id <> proposed.brand_id then 'skipped_brand_conflict'
      when saved.checked_at > proposed.checked_at then 'skipped_newer_data'
      when (to_jsonb(saved) - 'withdrawn_at' - 'withdrawal_reason') =
        (to_jsonb(proposed) - 'withdrawn_at' - 'withdrawal_reason') then 'unchanged'
      else 'updated'
    end as status
    from jsonb_populate_recordset(null::public.offers, '[
  {
    "id": "rostics-mira-92s1-app-167773",
    "brand_id": "brand-rostics",
    "title": "Чикенбургер и напиток",
    "price": 161,
    "old_price": 201,
    "composition": [
      "Чикенбургер",
      "Напиток 0,3 л на выбор"
    ],
    "conditions": "Выберите купон 5907 в приложении ROSTIC’S для ресторана по адресу Москва, проспект Мира, 92с1.",
    "restrictions": "Цена проверена для указанного ресторана. Срок в списке купонов не опубликован. Доступность уточняйте перед заказом.",
    "city": "Москва",
    "channels": [
      "app"
    ],
    "valid_from": null,
    "valid_to": null,
    "source_url": "https://rostics.ru/product/167773",
    "checked_at": "2026-12-05",
    "is_demo": false,
    "categories": [
      "burgers",
      "combo"
    ],
    "emoji": "🍔"
  },
  {
    "id": "rostics-mira-92s1-app-187639",
    "brand_id": "brand-rostics",
    "title": "Чизбургер и напиток",
    "price": 173,
    "old_price": 216,
    "composition": [
      "Чизбургер",
      "Напиток 0,3 л на выбор"
    ],
    "conditions": "Выберите купон 6883 в приложении ROSTIC’S для ресторана по адресу Москва, проспект Мира, 92с1.",
    "restrictions": "Цена проверена для указанного ресторана. Срок в списке купонов не опубликован. Доступность уточняйте перед заказом.",
    "city": "Москва",
    "channels": [
      "app"
    ],
    "valid_from": null,
    "valid_to": null,
    "source_url": "https://rostics.ru/product/187639",
    "checked_at": "2026-12-05",
    "is_demo": false,
    "categories": [
      "burgers",
      "combo"
    ],
    "emoji": "🍔"
  },
  {
    "id": "rostics-mira-92s1-app-232476",
    "brand_id": "brand-rostics",
    "title": "Кофе с сиропом",
    "price": 186,
    "old_price": 208,
    "composition": [
      "Большой капучино или латте",
      "Карамельный или ванильный сироп"
    ],
    "conditions": "Выберите купон 7134 в приложении ROSTIC’S для ресторана по адресу Москва, проспект Мира, 92с1.",
    "restrictions": "Цена проверена для указанного ресторана. Срок в списке купонов не опубликован. Доступность уточняйте перед заказом.",
    "city": "Москва",
    "channels": [
      "app"
    ],
    "valid_from": null,
    "valid_to": null,
    "source_url": "https://rostics.ru/product/232476",
    "checked_at": "2026-12-05",
    "is_demo": false,
    "categories": [
      "drinks"
    ],
    "emoji": "☕"
  },
  {
    "id": "rostics-mira-92s1-app-751113",
    "brand_id": "brand-rostics",
    "title": "Ай-Ролл комбо",
    "price": 222,
    "old_price": 291,
    "composition": [
      "Ай-Ролл",
      "Малый картофель фри",
      "Напиток 0,3 л на выбор"
    ],
    "conditions": "Выберите купон 8355 в приложении ROSTIC’S для ресторана по адресу Москва, проспект Мира, 92с1.",
    "restrictions": "Цена проверена для указанного ресторана. Срок в списке купонов не опубликован. Доступность уточняйте перед заказом.",
    "city": "Москва",
    "channels": [
      "app"
    ],
    "valid_from": null,
    "valid_to": null,
    "source_url": "https://rostics.ru/product/751113",
    "checked_at": "2026-12-05",
    "is_demo": false,
    "categories": [
      "rolls",
      "combo"
    ],
    "emoji": "🌯"
  },
  {
    "id": "rostics-mira-92s1-app-748864",
    "brand_id": "brand-rostics",
    "title": "Чикенбургер комбо",
    "price": 239,
    "old_price": 297,
    "composition": [
      "Чикенбургер",
      "Малый картофель фри",
      "Напиток 0,3 л на выбор"
    ],
    "conditions": "Выберите купон 8353 в приложении ROSTIC’S для ресторана по адресу Москва, проспект Мира, 92с1.",
    "restrictions": "Цена проверена для указанного ресторана. Срок в списке купонов не опубликован. Доступность уточняйте перед заказом.",
    "city": "Москва",
    "channels": [
      "app"
    ],
    "valid_from": null,
    "valid_to": null,
    "source_url": "https://rostics.ru/product/748864",
    "checked_at": "2026-12-05",
    "is_demo": false,
    "categories": [
      "burgers",
      "combo"
    ],
    "emoji": "🍔"
  },
  {
    "id": "rostics-mira-92s1-kiosk-130676",
    "brand_id": "brand-rostics",
    "title": "Стрипсы и соус",
    "price": 217,
    "old_price": 249,
    "composition": [
      "3 стрипса на выбор",
      "Сырный соус"
    ],
    "conditions": "Выберите купон 3072 в киоске ROSTIC’S для ресторана по адресу Москва, проспект Мира, 92с1.",
    "restrictions": "Цена проверена для указанного ресторана. Срок в списке купонов не опубликован. Доступность уточняйте перед заказом.",
    "city": "Москва",
    "channels": [
      "in_restaurant"
    ],
    "valid_from": null,
    "valid_to": null,
    "source_url": "https://rostics.ru/product/130676",
    "checked_at": "2026-12-05",
    "is_demo": false,
    "categories": [
      "chicken",
      "combo"
    ],
    "emoji": "🍗"
  },
  {
    "id": "rostics-mira-92s1-kiosk-760753",
    "brand_id": "brand-rostics",
    "title": "Наггетсы и снэк",
    "price": 222,
    "old_price": 269,
    "composition": [
      "6 наггетсов",
      "Малый картофель фри",
      "Соус на выбор"
    ],
    "conditions": "Выберите купон 8361 в киоске ROSTIC’S для ресторана по адресу Москва, проспект Мира, 92с1.",
    "restrictions": "Цена проверена для указанного ресторана. Срок в списке купонов не опубликован. Доступность уточняйте перед заказом.",
    "city": "Москва",
    "channels": [
      "in_restaurant"
    ],
    "valid_from": null,
    "valid_to": null,
    "source_url": "https://rostics.ru/product/760753",
    "checked_at": "2026-12-05",
    "is_demo": false,
    "categories": [
      "chicken",
      "combo"
    ],
    "emoji": "🍗"
  },
  {
    "id": "rostics-mira-92s1-kiosk-232417",
    "brand_id": "brand-rostics",
    "title": "Снэк и напиток",
    "price": 239,
    "old_price": 329,
    "composition": [
      "Средний картофель фри",
      "Соус на выбор",
      "Напиток 0,4 л на выбор"
    ],
    "conditions": "Выберите купон 7128 в киоске ROSTIC’S для ресторана по адресу Москва, проспект Мира, 92с1.",
    "restrictions": "Цена проверена для указанного ресторана. Срок в списке купонов не опубликован. Доступность уточняйте перед заказом.",
    "city": "Москва",
    "channels": [
      "in_restaurant"
    ],
    "valid_from": null,
    "valid_to": null,
    "source_url": "https://rostics.ru/product/232417",
    "checked_at": "2026-12-05",
    "is_demo": false,
    "categories": [
      "drinks",
      "combo"
    ],
    "emoji": "🥤"
  },
  {
    "id": "rostics-mira-92s1-kiosk-133848",
    "brand_id": "brand-rostics",
    "title": "Шефролл и картошка",
    "price": 272,
    "old_price": 367,
    "composition": [
      "Шефролл на выбор",
      "Средний картофель фри"
    ],
    "conditions": "Выберите купон 6535 в киоске ROSTIC’S для ресторана по адресу Москва, проспект Мира, 92с1.",
    "restrictions": "Цена проверена для указанного ресторана. Срок в списке купонов не опубликован. Доступность уточняйте перед заказом.",
    "city": "Москва",
    "channels": [
      "in_restaurant"
    ],
    "valid_from": null,
    "valid_to": null,
    "source_url": "https://rostics.ru/product/133848",
    "checked_at": "2026-12-05",
    "is_demo": false,
    "categories": [
      "rolls",
      "combo"
    ],
    "emoji": "🌯"
  },
  {
    "id": "rostics-mira-92s1-kiosk-760375",
    "brand_id": "brand-rostics",
    "title": "Шеф Баскет комбо",
    "price": 510,
    "old_price": 674,
    "composition": [
      "Байтсы из куриного филе",
      "Куриная ножка",
      "Острые крылышки",
      "Наггетсы или стрипсы",
      "Соус на выбор",
      "Напиток 0,5 л на выбор"
    ],
    "conditions": "Выберите купон 8359 в киоске ROSTIC’S для ресторана по адресу Москва, проспект Мира, 92с1.",
    "restrictions": "Цена проверена для указанного ресторана. Срок в списке купонов не опубликован. Доступность уточняйте перед заказом.",
    "city": "Москва",
    "channels": [
      "in_restaurant"
    ],
    "valid_from": null,
    "valid_to": null,
    "source_url": "https://rostics.ru/product/760375",
    "checked_at": "2026-12-05",
    "is_demo": false,
    "categories": [
      "chicken",
      "combo"
    ],
    "emoji": "🍗"
  },
  {
    "id": "rostics-krasnobogatyrskaya-13-app-758025",
    "brand_id": "brand-rostics",
    "title": "Чизбургер комбо",
    "price": 308,
    "old_price": 387,
    "composition": [
      "Чизбургер",
      "Средний картофель фри",
      "Напиток 0,4 л на выбор"
    ],
    "conditions": "Выберите купон 8358 в приложении ROSTIC’S для ресторана по адресу Москва, Краснобогатырская улица, 13.",
    "restrictions": "Цена проверена для указанного ресторана. Срок в списке купонов не опубликован. Доступность уточняйте перед заказом.",
    "city": "Москва",
    "channels": [
      "app"
    ],
    "valid_from": null,
    "valid_to": null,
    "source_url": "https://rostics.ru/product/758025",
    "checked_at": "2026-12-05",
    "is_demo": false,
    "categories": [
      "burgers",
      "combo"
    ],
    "emoji": "🍔"
  },
  {
    "id": "rostics-krasnobogatyrskaya-13-app-187695",
    "brand_id": "brand-rostics",
    "title": "Шефбургер и снэк",
    "price": 325,
    "old_price": 431,
    "composition": [
      "Шефбургер острый или суперострый",
      "Средний картофель фри",
      "Соус на выбор"
    ],
    "conditions": "Выберите купон 4471 в приложении ROSTIC’S для ресторана по адресу Москва, Краснобогатырская улица, 13.",
    "restrictions": "Цена проверена для указанного ресторана. Срок в списке купонов не опубликован. Доступность уточняйте перед заказом.",
    "city": "Москва",
    "channels": [
      "app"
    ],
    "valid_from": null,
    "valid_to": null,
    "source_url": "https://rostics.ru/product/187695",
    "checked_at": "2026-12-05",
    "is_demo": false,
    "categories": [
      "burgers",
      "combo"
    ],
    "emoji": "🍔"
  },
  {
    "id": "rostics-krasnobogatyrskaya-13-app-130781",
    "brand_id": "brand-rostics",
    "title": "Шефбургер и наггетсы",
    "price": 335,
    "old_price": 421,
    "composition": [
      "Шефбургер острый или суперострый",
      "6 наггетсов",
      "Соус на выбор"
    ],
    "conditions": "Выберите купон 5572 в приложении ROSTIC’S для ресторана по адресу Москва, Краснобогатырская улица, 13.",
    "restrictions": "Цена проверена для указанного ресторана. Срок в списке купонов не опубликован. Доступность уточняйте перед заказом.",
    "city": "Москва",
    "channels": [
      "app"
    ],
    "valid_from": null,
    "valid_to": null,
    "source_url": "https://rostics.ru/product/130781",
    "checked_at": "2026-12-05",
    "is_demo": false,
    "categories": [
      "burgers",
      "combo"
    ],
    "emoji": "🍔"
  },
  {
    "id": "rostics-krasnobogatyrskaya-13-app-755502",
    "brand_id": "brand-rostics",
    "title": "Терияки ролл и картошка",
    "price": 373,
    "old_price": 456,
    "composition": [
      "Терияки-ролл с креветками",
      "Средний картофель фри"
    ],
    "conditions": "Выберите купон 8356 в приложении ROSTIC’S для ресторана по адресу Москва, Краснобогатырская улица, 13.",
    "restrictions": "Цена проверена для указанного ресторана. Срок в списке купонов не опубликован. Доступность уточняйте перед заказом.",
    "city": "Москва",
    "channels": [
      "app"
    ],
    "valid_from": null,
    "valid_to": null,
    "source_url": "https://rostics.ru/product/755502",
    "checked_at": "2026-12-05",
    "is_demo": false,
    "categories": [
      "rolls",
      "combo"
    ],
    "emoji": "🌯"
  },
  {
    "id": "rostics-krasnobogatyrskaya-13-app-234332",
    "brand_id": "brand-rostics",
    "title": "Кофе и Ростмастер",
    "price": 389,
    "old_price": 435,
    "composition": [
      "Ростмастер острый или суперострый",
      "Малый американо, капучино или латте"
    ],
    "conditions": "Выберите купон 7136 в приложении ROSTIC’S для ресторана по адресу Москва, Краснобогатырская улица, 13.",
    "restrictions": "Цена проверена для указанного ресторана. Срок в списке купонов не опубликован. Доступность уточняйте перед заказом.",
    "city": "Москва",
    "channels": [
      "app"
    ],
    "valid_from": null,
    "valid_to": null,
    "source_url": "https://rostics.ru/product/234332",
    "checked_at": "2026-12-05",
    "is_demo": false,
    "categories": [
      "rolls",
      "combo"
    ],
    "emoji": "🌯"
  },
  {
    "id": "rostics-krasnobogatyrskaya-13-kiosk-1520238",
    "brand_id": "brand-rostics",
    "title": "Два мороженых с топпингом",
    "price": 190,
    "old_price": 258,
    "composition": [
      "2 порции мороженого",
      "Карамельный, шоколадный или клубничный топпинг"
    ],
    "conditions": "Выберите купон 9853 в киоске ROSTIC’S для ресторана по адресу Москва, Краснобогатырская улица, 13.",
    "restrictions": "Цена проверена для указанного ресторана. Срок в списке купонов не опубликован. Доступность уточняйте перед заказом.",
    "city": "Москва",
    "channels": [
      "in_restaurant"
    ],
    "valid_from": null,
    "valid_to": null,
    "source_url": "https://rostics.ru/product/1520238",
    "checked_at": "2026-12-05",
    "is_demo": false,
    "categories": [
      "drinks"
    ],
    "emoji": "🍦"
  },
  {
    "id": "rostics-krasnobogatyrskaya-13-kiosk-761176",
    "brand_id": "brand-rostics",
    "title": "Байтсы и снэк",
    "price": 318,
    "old_price": 422,
    "composition": [
      "Средние байтсы",
      "Малый картофель фри",
      "Соус на выбор"
    ],
    "conditions": "Выберите купон 8365 в киоске ROSTIC’S для ресторана по адресу Москва, Краснобогатырская улица, 13.",
    "restrictions": "Цена проверена для указанного ресторана. Срок в списке купонов не опубликован. Доступность уточняйте перед заказом.",
    "city": "Москва",
    "channels": [
      "in_restaurant"
    ],
    "valid_from": null,
    "valid_to": null,
    "source_url": "https://rostics.ru/product/761176",
    "checked_at": "2026-12-05",
    "is_demo": false,
    "categories": [
      "chicken",
      "combo"
    ],
    "emoji": "🍗"
  },
  {
    "id": "rostics-krasnobogatyrskaya-13-kiosk-133480",
    "brand_id": "brand-rostics",
    "title": "Ростмастер и картошка",
    "price": 378,
    "old_price": 483,
    "composition": [
      "Ростмастер острый или суперострый",
      "Средний картофель фри"
    ],
    "conditions": "Выберите купон 6536 в киоске ROSTIC’S для ресторана по адресу Москва, Краснобогатырская улица, 13.",
    "restrictions": "Цена проверена для указанного ресторана. Срок в списке купонов не опубликован. Доступность уточняйте перед заказом.",
    "city": "Москва",
    "channels": [
      "in_restaurant"
    ],
    "valid_from": null,
    "valid_to": null,
    "source_url": "https://rostics.ru/product/133480",
    "checked_at": "2026-12-05",
    "is_demo": false,
    "categories": [
      "rolls",
      "combo"
    ],
    "emoji": "🌯"
  },
  {
    "id": "rostics-krasnobogatyrskaya-13-kiosk-761035",
    "brand_id": "brand-rostics",
    "title": "Крылышки и снэк",
    "price": 394,
    "old_price": 508,
    "composition": [
      "5 острых крылышек",
      "Малый картофель фри",
      "Соус на выбор"
    ],
    "conditions": "Выберите купон 8363 в киоске ROSTIC’S для ресторана по адресу Москва, Краснобогатырская улица, 13.",
    "restrictions": "Цена проверена для указанного ресторана. Срок в списке купонов не опубликован. Доступность уточняйте перед заказом.",
    "city": "Москва",
    "channels": [
      "in_restaurant"
    ],
    "valid_from": null,
    "valid_to": null,
    "source_url": "https://rostics.ru/product/761035",
    "checked_at": "2026-12-05",
    "is_demo": false,
    "categories": [
      "chicken",
      "combo"
    ],
    "emoji": "🍗"
  },
  {
    "id": "rostics-krasnobogatyrskaya-13-kiosk-131896",
    "brand_id": "brand-rostics",
    "title": "Маэстро и снэк",
    "price": 400,
    "old_price": 513,
    "composition": [
      "Острый Маэстро Бургер",
      "Средний картофель фри или по-деревенски",
      "Соус на выбор"
    ],
    "conditions": "Выберите купон 5782 в киоске ROSTIC’S для ресторана по адресу Москва, Краснобогатырская улица, 13.",
    "restrictions": "Цена проверена для указанного ресторана. Срок в списке купонов не опубликован. Доступность уточняйте перед заказом.",
    "city": "Москва",
    "channels": [
      "in_restaurant"
    ],
    "valid_from": null,
    "valid_to": null,
    "source_url": "https://rostics.ru/product/131896",
    "checked_at": "2026-12-05",
    "is_demo": false,
    "categories": [
      "burgers",
      "combo"
    ],
    "emoji": "🍔"
  }
]'::jsonb) proposed
    left join public.offers saved using (id)
    order by proposed.id;
insert into public.brands (id, name, logo_url, official_url, color)
select id, name, logo_url, official_url, color
from jsonb_populate_recordset(null::public.brands, '[
  {
    "id": "brand-rostics",
    "name": "ROSTIC’S",
    "official_url": "https://rostics.ru/",
    "logo_url": null
  }
]'::jsonb)
on conflict (id) do update set name = excluded.name, logo_url = excluded.logo_url, official_url = excluded.official_url, color = excluded.color;
insert into public.offers (id, brand_id, title, price, old_price, composition, conditions, restrictions, city, channels, valid_from, valid_to, source_url, checked_at, is_demo, categories, emoji)
select id, brand_id, title, price, old_price, composition, conditions, restrictions, city, channels, valid_from, valid_to, source_url, checked_at, is_demo, categories, emoji
from jsonb_populate_recordset(null::public.offers, '[
  {
    "id": "rostics-mira-92s1-app-167773",
    "brand_id": "brand-rostics",
    "title": "Чикенбургер и напиток",
    "price": 161,
    "old_price": 201,
    "composition": [
      "Чикенбургер",
      "Напиток 0,3 л на выбор"
    ],
    "conditions": "Выберите купон 5907 в приложении ROSTIC’S для ресторана по адресу Москва, проспект Мира, 92с1.",
    "restrictions": "Цена проверена для указанного ресторана. Срок в списке купонов не опубликован. Доступность уточняйте перед заказом.",
    "city": "Москва",
    "channels": [
      "app"
    ],
    "valid_from": null,
    "valid_to": null,
    "source_url": "https://rostics.ru/product/167773",
    "checked_at": "2026-12-05",
    "is_demo": false,
    "categories": [
      "burgers",
      "combo"
    ],
    "emoji": "🍔"
  },
  {
    "id": "rostics-mira-92s1-app-187639",
    "brand_id": "brand-rostics",
    "title": "Чизбургер и напиток",
    "price": 173,
    "old_price": 216,
    "composition": [
      "Чизбургер",
      "Напиток 0,3 л на выбор"
    ],
    "conditions": "Выберите купон 6883 в приложении ROSTIC’S для ресторана по адресу Москва, проспект Мира, 92с1.",
    "restrictions": "Цена проверена для указанного ресторана. Срок в списке купонов не опубликован. Доступность уточняйте перед заказом.",
    "city": "Москва",
    "channels": [
      "app"
    ],
    "valid_from": null,
    "valid_to": null,
    "source_url": "https://rostics.ru/product/187639",
    "checked_at": "2026-12-05",
    "is_demo": false,
    "categories": [
      "burgers",
      "combo"
    ],
    "emoji": "🍔"
  },
  {
    "id": "rostics-mira-92s1-app-232476",
    "brand_id": "brand-rostics",
    "title": "Кофе с сиропом",
    "price": 186,
    "old_price": 208,
    "composition": [
      "Большой капучино или латте",
      "Карамельный или ванильный сироп"
    ],
    "conditions": "Выберите купон 7134 в приложении ROSTIC’S для ресторана по адресу Москва, проспект Мира, 92с1.",
    "restrictions": "Цена проверена для указанного ресторана. Срок в списке купонов не опубликован. Доступность уточняйте перед заказом.",
    "city": "Москва",
    "channels": [
      "app"
    ],
    "valid_from": null,
    "valid_to": null,
    "source_url": "https://rostics.ru/product/232476",
    "checked_at": "2026-12-05",
    "is_demo": false,
    "categories": [
      "drinks"
    ],
    "emoji": "☕"
  },
  {
    "id": "rostics-mira-92s1-app-751113",
    "brand_id": "brand-rostics",
    "title": "Ай-Ролл комбо",
    "price": 222,
    "old_price": 291,
    "composition": [
      "Ай-Ролл",
      "Малый картофель фри",
      "Напиток 0,3 л на выбор"
    ],
    "conditions": "Выберите купон 8355 в приложении ROSTIC’S для ресторана по адресу Москва, проспект Мира, 92с1.",
    "restrictions": "Цена проверена для указанного ресторана. Срок в списке купонов не опубликован. Доступность уточняйте перед заказом.",
    "city": "Москва",
    "channels": [
      "app"
    ],
    "valid_from": null,
    "valid_to": null,
    "source_url": "https://rostics.ru/product/751113",
    "checked_at": "2026-12-05",
    "is_demo": false,
    "categories": [
      "rolls",
      "combo"
    ],
    "emoji": "🌯"
  },
  {
    "id": "rostics-mira-92s1-app-748864",
    "brand_id": "brand-rostics",
    "title": "Чикенбургер комбо",
    "price": 239,
    "old_price": 297,
    "composition": [
      "Чикенбургер",
      "Малый картофель фри",
      "Напиток 0,3 л на выбор"
    ],
    "conditions": "Выберите купон 8353 в приложении ROSTIC’S для ресторана по адресу Москва, проспект Мира, 92с1.",
    "restrictions": "Цена проверена для указанного ресторана. Срок в списке купонов не опубликован. Доступность уточняйте перед заказом.",
    "city": "Москва",
    "channels": [
      "app"
    ],
    "valid_from": null,
    "valid_to": null,
    "source_url": "https://rostics.ru/product/748864",
    "checked_at": "2026-12-05",
    "is_demo": false,
    "categories": [
      "burgers",
      "combo"
    ],
    "emoji": "🍔"
  },
  {
    "id": "rostics-mira-92s1-kiosk-130676",
    "brand_id": "brand-rostics",
    "title": "Стрипсы и соус",
    "price": 217,
    "old_price": 249,
    "composition": [
      "3 стрипса на выбор",
      "Сырный соус"
    ],
    "conditions": "Выберите купон 3072 в киоске ROSTIC’S для ресторана по адресу Москва, проспект Мира, 92с1.",
    "restrictions": "Цена проверена для указанного ресторана. Срок в списке купонов не опубликован. Доступность уточняйте перед заказом.",
    "city": "Москва",
    "channels": [
      "in_restaurant"
    ],
    "valid_from": null,
    "valid_to": null,
    "source_url": "https://rostics.ru/product/130676",
    "checked_at": "2026-12-05",
    "is_demo": false,
    "categories": [
      "chicken",
      "combo"
    ],
    "emoji": "🍗"
  },
  {
    "id": "rostics-mira-92s1-kiosk-760753",
    "brand_id": "brand-rostics",
    "title": "Наггетсы и снэк",
    "price": 222,
    "old_price": 269,
    "composition": [
      "6 наггетсов",
      "Малый картофель фри",
      "Соус на выбор"
    ],
    "conditions": "Выберите купон 8361 в киоске ROSTIC’S для ресторана по адресу Москва, проспект Мира, 92с1.",
    "restrictions": "Цена проверена для указанного ресторана. Срок в списке купонов не опубликован. Доступность уточняйте перед заказом.",
    "city": "Москва",
    "channels": [
      "in_restaurant"
    ],
    "valid_from": null,
    "valid_to": null,
    "source_url": "https://rostics.ru/product/760753",
    "checked_at": "2026-12-05",
    "is_demo": false,
    "categories": [
      "chicken",
      "combo"
    ],
    "emoji": "🍗"
  },
  {
    "id": "rostics-mira-92s1-kiosk-232417",
    "brand_id": "brand-rostics",
    "title": "Снэк и напиток",
    "price": 239,
    "old_price": 329,
    "composition": [
      "Средний картофель фри",
      "Соус на выбор",
      "Напиток 0,4 л на выбор"
    ],
    "conditions": "Выберите купон 7128 в киоске ROSTIC’S для ресторана по адресу Москва, проспект Мира, 92с1.",
    "restrictions": "Цена проверена для указанного ресторана. Срок в списке купонов не опубликован. Доступность уточняйте перед заказом.",
    "city": "Москва",
    "channels": [
      "in_restaurant"
    ],
    "valid_from": null,
    "valid_to": null,
    "source_url": "https://rostics.ru/product/232417",
    "checked_at": "2026-12-05",
    "is_demo": false,
    "categories": [
      "drinks",
      "combo"
    ],
    "emoji": "🥤"
  },
  {
    "id": "rostics-mira-92s1-kiosk-133848",
    "brand_id": "brand-rostics",
    "title": "Шефролл и картошка",
    "price": 272,
    "old_price": 367,
    "composition": [
      "Шефролл на выбор",
      "Средний картофель фри"
    ],
    "conditions": "Выберите купон 6535 в киоске ROSTIC’S для ресторана по адресу Москва, проспект Мира, 92с1.",
    "restrictions": "Цена проверена для указанного ресторана. Срок в списке купонов не опубликован. Доступность уточняйте перед заказом.",
    "city": "Москва",
    "channels": [
      "in_restaurant"
    ],
    "valid_from": null,
    "valid_to": null,
    "source_url": "https://rostics.ru/product/133848",
    "checked_at": "2026-12-05",
    "is_demo": false,
    "categories": [
      "rolls",
      "combo"
    ],
    "emoji": "🌯"
  },
  {
    "id": "rostics-mira-92s1-kiosk-760375",
    "brand_id": "brand-rostics",
    "title": "Шеф Баскет комбо",
    "price": 510,
    "old_price": 674,
    "composition": [
      "Байтсы из куриного филе",
      "Куриная ножка",
      "Острые крылышки",
      "Наггетсы или стрипсы",
      "Соус на выбор",
      "Напиток 0,5 л на выбор"
    ],
    "conditions": "Выберите купон 8359 в киоске ROSTIC’S для ресторана по адресу Москва, проспект Мира, 92с1.",
    "restrictions": "Цена проверена для указанного ресторана. Срок в списке купонов не опубликован. Доступность уточняйте перед заказом.",
    "city": "Москва",
    "channels": [
      "in_restaurant"
    ],
    "valid_from": null,
    "valid_to": null,
    "source_url": "https://rostics.ru/product/760375",
    "checked_at": "2026-12-05",
    "is_demo": false,
    "categories": [
      "chicken",
      "combo"
    ],
    "emoji": "🍗"
  },
  {
    "id": "rostics-krasnobogatyrskaya-13-app-758025",
    "brand_id": "brand-rostics",
    "title": "Чизбургер комбо",
    "price": 308,
    "old_price": 387,
    "composition": [
      "Чизбургер",
      "Средний картофель фри",
      "Напиток 0,4 л на выбор"
    ],
    "conditions": "Выберите купон 8358 в приложении ROSTIC’S для ресторана по адресу Москва, Краснобогатырская улица, 13.",
    "restrictions": "Цена проверена для указанного ресторана. Срок в списке купонов не опубликован. Доступность уточняйте перед заказом.",
    "city": "Москва",
    "channels": [
      "app"
    ],
    "valid_from": null,
    "valid_to": null,
    "source_url": "https://rostics.ru/product/758025",
    "checked_at": "2026-12-05",
    "is_demo": false,
    "categories": [
      "burgers",
      "combo"
    ],
    "emoji": "🍔"
  },
  {
    "id": "rostics-krasnobogatyrskaya-13-app-187695",
    "brand_id": "brand-rostics",
    "title": "Шефбургер и снэк",
    "price": 325,
    "old_price": 431,
    "composition": [
      "Шефбургер острый или суперострый",
      "Средний картофель фри",
      "Соус на выбор"
    ],
    "conditions": "Выберите купон 4471 в приложении ROSTIC’S для ресторана по адресу Москва, Краснобогатырская улица, 13.",
    "restrictions": "Цена проверена для указанного ресторана. Срок в списке купонов не опубликован. Доступность уточняйте перед заказом.",
    "city": "Москва",
    "channels": [
      "app"
    ],
    "valid_from": null,
    "valid_to": null,
    "source_url": "https://rostics.ru/product/187695",
    "checked_at": "2026-12-05",
    "is_demo": false,
    "categories": [
      "burgers",
      "combo"
    ],
    "emoji": "🍔"
  },
  {
    "id": "rostics-krasnobogatyrskaya-13-app-130781",
    "brand_id": "brand-rostics",
    "title": "Шефбургер и наггетсы",
    "price": 335,
    "old_price": 421,
    "composition": [
      "Шефбургер острый или суперострый",
      "6 наггетсов",
      "Соус на выбор"
    ],
    "conditions": "Выберите купон 5572 в приложении ROSTIC’S для ресторана по адресу Москва, Краснобогатырская улица, 13.",
    "restrictions": "Цена проверена для указанного ресторана. Срок в списке купонов не опубликован. Доступность уточняйте перед заказом.",
    "city": "Москва",
    "channels": [
      "app"
    ],
    "valid_from": null,
    "valid_to": null,
    "source_url": "https://rostics.ru/product/130781",
    "checked_at": "2026-12-05",
    "is_demo": false,
    "categories": [
      "burgers",
      "combo"
    ],
    "emoji": "🍔"
  },
  {
    "id": "rostics-krasnobogatyrskaya-13-app-755502",
    "brand_id": "brand-rostics",
    "title": "Терияки ролл и картошка",
    "price": 373,
    "old_price": 456,
    "composition": [
      "Терияки-ролл с креветками",
      "Средний картофель фри"
    ],
    "conditions": "Выберите купон 8356 в приложении ROSTIC’S для ресторана по адресу Москва, Краснобогатырская улица, 13.",
    "restrictions": "Цена проверена для указанного ресторана. Срок в списке купонов не опубликован. Доступность уточняйте перед заказом.",
    "city": "Москва",
    "channels": [
      "app"
    ],
    "valid_from": null,
    "valid_to": null,
    "source_url": "https://rostics.ru/product/755502",
    "checked_at": "2026-12-05",
    "is_demo": false,
    "categories": [
      "rolls",
      "combo"
    ],
    "emoji": "🌯"
  },
  {
    "id": "rostics-krasnobogatyrskaya-13-app-234332",
    "brand_id": "brand-rostics",
    "title": "Кофе и Ростмастер",
    "price": 389,
    "old_price": 435,
    "composition": [
      "Ростмастер острый или суперострый",
      "Малый американо, капучино или латте"
    ],
    "conditions": "Выберите купон 7136 в приложении ROSTIC’S для ресторана по адресу Москва, Краснобогатырская улица, 13.",
    "restrictions": "Цена проверена для указанного ресторана. Срок в списке купонов не опубликован. Доступность уточняйте перед заказом.",
    "city": "Москва",
    "channels": [
      "app"
    ],
    "valid_from": null,
    "valid_to": null,
    "source_url": "https://rostics.ru/product/234332",
    "checked_at": "2026-12-05",
    "is_demo": false,
    "categories": [
      "rolls",
      "combo"
    ],
    "emoji": "🌯"
  },
  {
    "id": "rostics-krasnobogatyrskaya-13-kiosk-1520238",
    "brand_id": "brand-rostics",
    "title": "Два мороженых с топпингом",
    "price": 190,
    "old_price": 258,
    "composition": [
      "2 порции мороженого",
      "Карамельный, шоколадный или клубничный топпинг"
    ],
    "conditions": "Выберите купон 9853 в киоске ROSTIC’S для ресторана по адресу Москва, Краснобогатырская улица, 13.",
    "restrictions": "Цена проверена для указанного ресторана. Срок в списке купонов не опубликован. Доступность уточняйте перед заказом.",
    "city": "Москва",
    "channels": [
      "in_restaurant"
    ],
    "valid_from": null,
    "valid_to": null,
    "source_url": "https://rostics.ru/product/1520238",
    "checked_at": "2026-12-05",
    "is_demo": false,
    "categories": [
      "drinks"
    ],
    "emoji": "🍦"
  },
  {
    "id": "rostics-krasnobogatyrskaya-13-kiosk-761176",
    "brand_id": "brand-rostics",
    "title": "Байтсы и снэк",
    "price": 318,
    "old_price": 422,
    "composition": [
      "Средние байтсы",
      "Малый картофель фри",
      "Соус на выбор"
    ],
    "conditions": "Выберите купон 8365 в киоске ROSTIC’S для ресторана по адресу Москва, Краснобогатырская улица, 13.",
    "restrictions": "Цена проверена для указанного ресторана. Срок в списке купонов не опубликован. Доступность уточняйте перед заказом.",
    "city": "Москва",
    "channels": [
      "in_restaurant"
    ],
    "valid_from": null,
    "valid_to": null,
    "source_url": "https://rostics.ru/product/761176",
    "checked_at": "2026-12-05",
    "is_demo": false,
    "categories": [
      "chicken",
      "combo"
    ],
    "emoji": "🍗"
  },
  {
    "id": "rostics-krasnobogatyrskaya-13-kiosk-133480",
    "brand_id": "brand-rostics",
    "title": "Ростмастер и картошка",
    "price": 378,
    "old_price": 483,
    "composition": [
      "Ростмастер острый или суперострый",
      "Средний картофель фри"
    ],
    "conditions": "Выберите купон 6536 в киоске ROSTIC’S для ресторана по адресу Москва, Краснобогатырская улица, 13.",
    "restrictions": "Цена проверена для указанного ресторана. Срок в списке купонов не опубликован. Доступность уточняйте перед заказом.",
    "city": "Москва",
    "channels": [
      "in_restaurant"
    ],
    "valid_from": null,
    "valid_to": null,
    "source_url": "https://rostics.ru/product/133480",
    "checked_at": "2026-12-05",
    "is_demo": false,
    "categories": [
      "rolls",
      "combo"
    ],
    "emoji": "🌯"
  },
  {
    "id": "rostics-krasnobogatyrskaya-13-kiosk-761035",
    "brand_id": "brand-rostics",
    "title": "Крылышки и снэк",
    "price": 394,
    "old_price": 508,
    "composition": [
      "5 острых крылышек",
      "Малый картофель фри",
      "Соус на выбор"
    ],
    "conditions": "Выберите купон 8363 в киоске ROSTIC’S для ресторана по адресу Москва, Краснобогатырская улица, 13.",
    "restrictions": "Цена проверена для указанного ресторана. Срок в списке купонов не опубликован. Доступность уточняйте перед заказом.",
    "city": "Москва",
    "channels": [
      "in_restaurant"
    ],
    "valid_from": null,
    "valid_to": null,
    "source_url": "https://rostics.ru/product/761035",
    "checked_at": "2026-12-05",
    "is_demo": false,
    "categories": [
      "chicken",
      "combo"
    ],
    "emoji": "🍗"
  },
  {
    "id": "rostics-krasnobogatyrskaya-13-kiosk-131896",
    "brand_id": "brand-rostics",
    "title": "Маэстро и снэк",
    "price": 400,
    "old_price": 513,
    "composition": [
      "Острый Маэстро Бургер",
      "Средний картофель фри или по-деревенски",
      "Соус на выбор"
    ],
    "conditions": "Выберите купон 5782 в киоске ROSTIC’S для ресторана по адресу Москва, Краснобогатырская улица, 13.",
    "restrictions": "Цена проверена для указанного ресторана. Срок в списке купонов не опубликован. Доступность уточняйте перед заказом.",
    "city": "Москва",
    "channels": [
      "in_restaurant"
    ],
    "valid_from": null,
    "valid_to": null,
    "source_url": "https://rostics.ru/product/131896",
    "checked_at": "2026-12-05",
    "is_demo": false,
    "categories": [
      "burgers",
      "combo"
    ],
    "emoji": "🍔"
  }
]'::jsonb)
on conflict (id) do update set brand_id = excluded.brand_id, title = excluded.title, price = excluded.price, old_price = excluded.old_price, composition = excluded.composition, conditions = excluded.conditions, restrictions = excluded.restrictions, city = excluded.city, channels = excluded.channels, valid_from = excluded.valid_from, valid_to = excluded.valid_to, source_url = excluded.source_url, checked_at = excluded.checked_at, is_demo = excluded.is_demo, categories = excluded.categories, emoji = excluded.emoji
where offers.is_demo = false and offers.brand_id = excluded.brand_id
  and offers.checked_at <= excluded.checked_at
  and (to_jsonb(offers) - 'withdrawn_at' - 'withdrawal_reason') is distinct from
    (to_jsonb(excluded) - 'withdrawn_at' - 'withdrawal_reason');
commit;
