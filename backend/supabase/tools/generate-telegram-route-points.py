"""Generate the small server-side route lookup from the existing metro catalog."""

import json
from pathlib import Path


REPO = Path(__file__).resolve().parents[3]
DATA = REPO / "src/lib/api/data"
OUTPUT = REPO / "backend/supabase/functions/telegram-send/route-points.json"
OFFER_PREFIXES = {
    "burgerking": "bk",
    "dodo": "dodo",
    "rostics": "rostics",
    "sushiwok": "sushi-wok",
    "vkusno": "vit",
}

locations = {
    location["id"]: location
    for location in json.loads((DATA / "moscow-metro.json").read_text())["locations"]
}
links = json.loads((DATA / "offer-restaurants.json").read_text())
keys_by_restaurant = {
    restaurant_id: f"{OFFER_PREFIXES[location['brand']]}-{restaurant_id.split(':', 1)[1]}"
    for restaurant_id, location in locations.items()
}
if len(set(keys_by_restaurant.values())) != len(keys_by_restaurant):
    raise ValueError("Restaurant keys overlap")

points = {
    keys_by_restaurant[restaurant_id]: [location["lat"], location["lng"]]
    for restaurant_id, location in locations.items()
}
for link in links:
    offer_id, restaurant_id = link["offer_id"], link["restaurant_id"]
    restaurant_key = keys_by_restaurant[restaurant_id]
    candidate = offer_id
    while candidate not in points and "-" in candidate:
        candidate = candidate.rsplit("-", 1)[0]
    if candidate != restaurant_key:
        if offer_id in points:
            raise ValueError(f"Offer key overlaps a restaurant key: {offer_id}")
        points[offer_id] = points[restaurant_key]

lines = [f"  {json.dumps(key)}: {json.dumps(points[key])}" for key in sorted(points)]
OUTPUT.write_text("{\n" + ",\n".join(lines) + "\n}\n")
