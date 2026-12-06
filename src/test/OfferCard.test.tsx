import { cleanup, render, screen, within } from "@testing-library/react";
import type { ComponentProps } from "react";
import { afterEach, expect, it, vi } from "vitest";

import { OfferCard } from "@/components/OfferCard";
import { PriceSticker } from "@/components/PriceSticker";
import { copy } from "@/lib/copy";
import { getMockOffers } from "@/lib/api/mockData";

vi.mock("@tanstack/react-router", () => ({
  Link: ({
    params,
    to,
    search: _search,
    ...props
  }: ComponentProps<"a"> & { params: { id: string }; to: string; search: unknown }) => (
    <a {...props} href={to.replace("$id", params.id)} />
  ),
  useSearch: () => ({}),
}));

vi.mock("@/components/FavoriteButton", () => ({ FavoriteButton: () => null }));
vi.mock("@/hooks/useFavorites", () => ({ useFavorites: () => ({ data: [] }) }));

afterEach(cleanup);

it("links the title, price and details while keeping the composition outside links", () => {
  const [offer] = getMockOffers();
  if (!offer) throw new Error("Missing mock offer");

  render(<OfferCard offer={offer} index={0} from="catalog" />);

  const card = within(screen.getByRole("article"));
  const title = card.getByRole("link", { name: offer.title });
  expect(title).toHaveAttribute("href", `/offer/${offer.id}`);
  expect(card.getByText(offer.composition.join(", "), { exact: true }).closest("a")).toBeNull();
  expect(card.getAllByRole("link")).toHaveLength(3);
  const price = card.getByRole("link", { name: copy.card.priceAria(offer.price, offer.title) });
  const details = card.getByRole("link", { name: copy.card.moreAria(offer.title) });
  expect(price).toHaveAttribute("href", `/offer/${offer.id}`);
  expect(details).toHaveAttribute("href", `/offer/${offer.id}`);
});

it("opens the largest available combo portion at its lowest price from the title", () => {
  const [sample] = getMockOffers();
  if (!sample) throw new Error("Missing mock offer");
  const small = { ...sample, id: "three", price: 388 };
  const large = { ...sample, id: "seven-low", price: 539 };
  const middle = { ...sample, id: "five", price: 491 };

  render(
    <OfferCard
      offer={small}
      index={0}
      from="catalog"
      combo={{
        family: "stripsy",
        portions: [
          { quantity: 3, offers: [small] },
          { quantity: 7, offers: [large, { ...large, id: "seven-high", price: 549 }] },
          { quantity: 5, offers: [middle] },
        ],
      }}
    />,
  );

  expect(screen.getByRole("link", { name: "Стрипсы Комбо" })).toHaveAttribute(
    "href",
    "/offer/seven-low",
  );
  expect(screen.getByRole("link", { name: /388/ })).toHaveAttribute("href", "/offer/three");
});

it("leaves the displayed price static on the offer page", () => {
  const [offer] = getMockOffers();
  if (!offer) throw new Error("Missing mock offer");

  render(<PriceSticker offer={offer} size="lg" />);

  expect(screen.queryByRole("link")).not.toBeInTheDocument();
});
