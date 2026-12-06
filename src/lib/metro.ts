import type { MetroCatalog, Point } from "./api";
import { EXPANDED_METRO_RADIUS_METERS } from "./config";

const emptyDistances: ReadonlyMap<string, number> = new Map();

function distanceMeters(a: Point, b: Point): number {
  const rad = Math.PI / 180;
  const lat = Math.sin(((b.lat - a.lat) * rad) / 2);
  const lng = Math.sin(((b.lng - a.lng) * rad) / 2);
  const h = lat ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * lng ** 2;
  return 12_742_000 * Math.asin(Math.sqrt(Math.min(h, 1)));
}

export function getStationOfferDistances(
  catalog: MetroCatalog,
  stationId: string,
  expanded = false,
): ReadonlyMap<string, number> {
  const assigned = catalog.offerDistancesByStation.get(stationId) ?? emptyDistances;
  if (!expanded) return assigned;

  const station = catalog.stations.find(({ id }) => id === stationId);
  if (!station) return assigned;

  const nearby = new Map(assigned);
  for (const [id, restaurants] of catalog.restaurantsByOffer) {
    const distance = Math.min(
      ...restaurants.map((restaurant) => distanceMeters(station, restaurant)),
    );
    if (distance <= EXPANDED_METRO_RADIUS_METERS && distance < (nearby.get(id) ?? Infinity)) {
      nearby.set(id, distance);
    }
  }
  return nearby;
}

export function normalizeStationSearch(value: string) {
  return value.trim().toLocaleLowerCase("ru").replaceAll("ё", "е");
}

export function findMetroStation(catalog: MetroCatalog | undefined, value: string | undefined) {
  return value ? catalog?.stations.find(({ id }) => `m-${id}` === value) : undefined;
}

export function nearestOfferDistance(
  offerIds: readonly string[],
  distances: ReadonlyMap<string, number>,
): number | undefined {
  const distance = Math.min(...offerIds.map((id) => distances.get(id) ?? Infinity));
  return Number.isFinite(distance) ? distance : undefined;
}
