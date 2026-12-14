import routePoints from "./route-points.json" with { type: "json" };

const points = new Map(Object.entries(routePoints));

function findPoint(offerId: string) {
  let key = offerId;
  while (key) {
    const point = points.get(key);
    if (point) return point;
    const separator = key.lastIndexOf("-");
    if (separator < 0) break;
    key = key.slice(0, separator);
  }
  return undefined;
}

export function telegramMapLinks(offerId: string, address: string, city: string | null) {
  const maps = "https://yandex.ru/maps/";
  const point = findPoint(offerId);
  if (!point) {
    const destination =
      city && !address.toLowerCase().startsWith(city.toLowerCase())
        ? `${city}, ${address}`
        : address;
    return [
      { title: "Найти адрес на карте", url: `${maps}?text=${encodeURIComponent(destination)}` },
    ];
  }

  const [lat, lng] = point;
  const route = encodeURIComponent(`${lat},${lng}`);
  const pin = encodeURIComponent(`${lng},${lat}`);
  return [
    { title: "Построить маршрут", url: `${maps}?rtext=~${route}&rtt=auto` },
    { title: "Открыть точку на карте", url: `${maps}?ll=${pin}&pt=${pin}&z=17` },
  ];
}
