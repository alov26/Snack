-- Demo catalog from the existing fixture, with dates relative to the seed date.
insert into public.brands (id, name, logo_url, official_url) values
  ('brand-a', 'Сеть А', null, 'https://example.com/brand-a'),
  ('brand-b', 'Сеть Б', null, 'https://example.com/brand-b'),
  ('brand-c', 'Сеть В', null, 'https://example.com/brand-c'),
  ('brand-d', 'Сеть Г', null, 'https://example.com/brand-d')
on conflict (id) do nothing;

insert into public.offers (
  id, brand_id, title, price, old_price, composition, conditions, restrictions, city, channels,
  valid_from, valid_to, source_url, checked_at, is_demo, categories, emoji
) values
  ('offer-1', 'brand-a', 'Комбо «Перемена»', 99, null, array['Мини-бургер с курицей', 'Чай 0,3 л'], 'По промокоду в приложении сети. Один набор на один заказ.', 'Не суммируется с другими акциями.', null, array['app'], current_date - 30, current_date + 24, 'https://example.com/offer-1', current_date, true, array['burgers', 'combo'], '🍔🍵'),
  ('offer-2', 'brand-b', 'Ролл и напиток', 149, 199, array['Ролл с курицей', 'Газированный напиток 0,4 л'], 'В будни с 12:00 до 16:00 при заказе на кассе.', null, null, array['in_restaurant', 'takeaway'], current_date - 30, current_date + 18, 'https://example.com/offer-2', current_date - 1, true, array['rolls'], '🌯🥤'),
  ('offer-3', 'brand-c', 'Кусок пиццы и чай', 179, null, array['Кусок пиццы «Маргарита»', 'Чай 0,3 л'], 'Действует при заказе навынос. Вкус пиццы — на выбор из трёх.', null, null, array['takeaway'], current_date - 30, current_date + 2, 'https://example.com/offer-3', current_date, true, array['pizza'], '🍕🍵'),
  ('offer-4', 'brand-d', 'Бургер-сет «Пара»', 219, null, array['Чизбургер', 'Картофель фри малый', 'Соус на выбор'], 'Действует весь день. При доставке — от суммы заказа 500 ₽.', 'Стоимость доставки оплачивается отдельно.', null, array['in_restaurant', 'delivery'], current_date - 30, current_date + 31, 'https://example.com/offer-4', current_date - 2, true, array['burgers', 'combo'], '🍔🍟'),
  ('offer-5', 'brand-a', 'Большой перекус', 249, null, array['Бургер с говядиной', 'Картофель фри средний', 'Напиток 0,4 л'], 'Постоянное предложение в приложении сети.', null, null, array['app', 'in_restaurant'], current_date - 30, null, 'https://example.com/offer-5', current_date - 1, true, array['burgers', 'combo'], '🍔🍟'),
  ('offer-6', 'brand-b', 'Студенческий обед', 299, 380, array['Суп дня', 'Ролл с овощами', 'Морс 0,3 л'], 'При предъявлении студенческого билета или школьной карты.', 'Только в будни до 17:00.', null, array['in_restaurant'], current_date - 30, current_date + 40, 'https://example.com/offer-6', current_date, true, array['rolls', 'combo'], '🌯🥤'),
  ('offer-7', 'brand-c', 'Завтрак «Первая пара»', 189, null, array['Сэндвич с омлетом', 'Кофе 0,2 л'], 'С 8:00 до 11:00 при заказе в ресторане.', null, null, array['in_restaurant'], current_date - 30, current_date - 5, 'https://example.com/offer-7', current_date - 6, true, array['drinks', 'combo'], '🥪☕'),
  ('offer-8', 'brand-d', 'Двойной сет', 349, null, array['Два бургера с курицей', 'Картофель фри большой'], 'При заказе через приложение или на кассе.', null, null, array['app', 'in_restaurant'], current_date - 30, current_date + 12, 'https://example.com/offer-8', current_date - 1, true, array['burgers', 'chicken', 'combo'], '🍔🍟'),
  ('offer-9', 'brand-a', 'Коробка на двоих', 399, null, array['Два бургера', 'Наггетсы 6 шт.', 'Два напитка 0,4 л'], 'Действует при заказе навынос и в доставке.', 'В доставке — от суммы заказа 600 ₽.', null, array['takeaway', 'delivery'], current_date - 30, current_date + 20, 'https://example.com/offer-9', current_date - 2, true, array['burgers', 'chicken', 'combo'], '🍔🍗'),
  ('offer-10', 'brand-b', 'Роллы на компанию', 459, null, array['Три ролла на выбор', 'Картофельные дольки', 'Соус'], 'Один набор на один заказ в ресторане.', null, null, array['in_restaurant', 'takeaway'], current_date - 30, current_date + 15, 'https://example.com/offer-10', current_date, true, array['rolls', 'combo'], '🌯🍟'),
  ('offer-11', 'brand-c', 'Пицца целиком', 549, null, array['Пицца 30 см на выбор', 'Напиток 1 л'], 'По промокоду в приложении, при самовывозе.', 'Не действует в праздничные дни.', null, array['app', 'takeaway'], current_date - 30, current_date + 27, 'https://example.com/offer-11', current_date - 1, true, array['pizza', 'drinks'], '🍕🥤'),
  ('offer-12', 'brand-d', 'Сет «Вся группа»', 650, null, array['Четыре бургера', 'Два картофеля фри', 'Наггетсы 9 шт.'], 'Только доставка. Время доставки зависит от адреса.', 'Стоимость доставки оплачивается отдельно.', null, array['delivery'], current_date - 30, current_date + 9, 'https://example.com/offer-12', current_date - 2, true, array['burgers', 'chicken', 'combo'], '🍔🍗')
on conflict (id) do nothing;
