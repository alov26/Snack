import { locations, rules, stations } from "./data/moscow-metro.json";
import links from "./data/offer-restaurants.json";
import type { MetroCatalog, Point } from "./types";

const restaurants = new Map(locations.map((restaurant) => [restaurant.id, restaurant]));
const offerDistancesByStation = new Map(stations.map(({ id }) => [id, new Map<string, number>()]));
const restaurantsByOffer = new Map<string, Point[]>();

for (const { offer_id, restaurant_id } of links) {
  const restaurant = restaurants.get(restaurant_id);
  if (!restaurant) throw new Error(`Missing restaurant ${restaurant_id} for offer ${offer_id}`);

  const point = { lat: restaurant.lat, lng: restaurant.lng };
  const points = restaurantsByOffer.get(offer_id);
  if (points) points.push(point);
  else restaurantsByOffer.set(offer_id, [point]);

  for (const { stationId, distanceMeters } of restaurant.stationLinks) {
    const distances = offerDistancesByStation.get(stationId);
    if (!distances) throw new Error(`Missing station ${stationId} for restaurant ${restaurant_id}`);

    if (distanceMeters < (distances.get(offer_id) ?? Infinity)) {
      distances.set(offer_id, distanceMeters);
    }
  }
}

export const metroCatalog: MetroCatalog = {
  stations: [...stations].sort(
    (a, b) => a.name.localeCompare(b.name, "ru") || a.line.localeCompare(b.line, "ru"),
  ),
  offerDistancesByStation,
  restaurantsByOffer,
  rules,
};
