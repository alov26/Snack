import { Link } from "@tanstack/react-router";
import { Heart } from "lucide-react";
import type { ReactElement } from "react";

import { FavoriteButton } from "@/components/FavoriteButton";
import { PriceStickerFace } from "@/components/PriceSticker";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useFavorites } from "@/hooks/useFavorites";
import type { ComboPortion } from "@/lib/catalog";
import { copy } from "@/lib/copy";
import { formatPrice } from "@/lib/format";
import { iconProps } from "@/lib/icons";
import type { OfferSearch } from "@/lib/search";
import { cn } from "@/lib/utils";

export function ComboPortions({
  portions,
  search,
}: {
  portions: ComboPortion[];
  search: OfferSearch;
}) {
  return (
    <ul className="@container w-full space-y-2.5">
      {portions.map((portion) => (
        <PortionRow key={portion.quantity} portion={portion} search={search} />
      ))}
    </ul>
  );
}

interface PortionProps {
  portion: ComboPortion;
  search: OfferSearch;
}

function PortionRow({ portion, search }: PortionProps) {
  const first = portion.offers[0];
  const last = portion.offers.at(-1);
  if (!first || !last) return null;

  const label = copy.card.portion(portion.quantity);
  const multiplePrices = first !== last;
  const price = (
    <PriceStickerFace
      offer={first}
      maxPrice={last.price}
      className={cn(
        "press -rotate-[0.5deg]",
        multiplePrices &&
          "@max-[19.25rem]:px-2 @max-[19.25rem]:text-xl @max-[15.75rem]:px-1.75 @max-[15.75rem]:text-lg",
      )}
    />
  );

  return (
    <li className="grid grid-cols-[2.75rem_max-content_2.75rem] items-center gap-2">
      <span className="text-sm font-bold whitespace-nowrap tabular-nums">{label}</span>
      {multiplePrices ? (
        <PortionOptions
          portion={portion}
          search={search}
          trigger={
            <button type="button" className="cursor-pointer rounded-2xl">
              {price}
            </button>
          }
        />
      ) : (
        <Link to="/offer/$id" params={{ id: first.id }} search={search} className="rounded-2xl">
          {price}
        </Link>
      )}
      {multiplePrices ? (
        <PortionFavoritePicker portion={portion} search={search} />
      ) : (
        <FavoriteButton offer={first} searchId={search.sid} size="icon" description={label} />
      )}
    </li>
  );
}

function PortionFavoritePicker({ portion, search }: PortionProps) {
  const { data: favorites } = useFavorites();
  const saved = favorites?.some(({ offer: savedOffer }) =>
    portion.offers.some(
      (offer) => offer.id === savedOffer.id || offer.relatedOfferIds?.includes(savedOffer.id),
    ),
  );
  const label = copy.card.portionFavorites(copy.card.portion(portion.quantity));

  return (
    <PortionOptions
      portion={portion}
      search={search}
      trigger={
        <Button size="icon" variant={saved ? "mint" : "default"} aria-label={label} title={label}>
          <Heart {...iconProps} aria-hidden="true" className={saved ? "fill-current" : undefined} />
        </Button>
      }
    />
  );
}

function PortionOptions({ portion, search, trigger }: PortionProps & { trigger: ReactElement }) {
  const heading = copy.card.portionPrices(copy.card.portion(portion.quantity));

  return (
    <Popover>
      <PopoverTrigger asChild>{trigger}</PopoverTrigger>
      <PopoverContent
        aria-label={heading}
        sideOffset={8}
        className="sticker max-w-[calc(100vw-2rem)] rounded-2xl bg-card p-3 text-card-foreground"
      >
        <p className="mb-2 px-2 font-display font-bold">{heading}</p>
        <ul className="max-h-[min(16rem,calc(var(--radix-popover-content-available-height)_-_3rem))] space-y-2 overflow-y-auto p-1">
          {portion.offers.map((offer) => {
            const price = formatPrice(offer.price);
            return (
              <li key={offer.id} className="flex items-center gap-2">
                <Link
                  to="/offer/$id"
                  params={{ id: offer.id }}
                  search={search}
                  className="flex min-h-11 flex-1 flex-wrap items-center justify-between gap-x-2 rounded-lg px-2 hover:bg-muted"
                >
                  <span className="font-semibold">{price}</span>
                  <span className="text-sm text-muted-foreground">
                    {copy.card.addressCount(offer.addressCount ?? offer.addresses?.length ?? 0)}
                  </span>
                </Link>
                <FavoriteButton
                  offer={offer}
                  searchId={search.sid}
                  size="icon"
                  description={price}
                />
              </li>
            );
          })}
        </ul>
      </PopoverContent>
    </Popover>
  );
}
