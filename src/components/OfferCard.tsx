import { Link, useSearch } from "@tanstack/react-router";
import { ArrowRight, Clock, MapPin } from "lucide-react";

import { OfferBadges } from "@/components/Badges";
import { BrandPill } from "@/components/BrandPill";
import { ComboPortions } from "@/components/ComboPortions";
import { EmojiSticker } from "@/components/EmojiSticker";
import { FavoriteButton } from "@/components/FavoriteButton";
import { PriceSticker } from "@/components/PriceSticker";
import { buttonVariants } from "@/components/ui/button";
import type { Offer } from "@/lib/api";
import { resolveOfferEmoji, type CatalogCard, type ComboPortion } from "@/lib/catalog";
import { copy } from "@/lib/copy";
import { formatDate, formatDistance, isExpired } from "@/lib/format";
import { iconProps } from "@/lib/icons";
import type { CatalogSearch, OfferSource } from "@/lib/search";
import { cn } from "@/lib/utils";

interface OfferCardProps {
  offer: Offer;
  /** Порядковый номер в сетке — для чередования наклона ценника. */
  index: number;
  from: OfferSource;
  /** Бюджет и сортировка, с которыми вернуться в каталог. */
  back?: Pick<CatalogSearch, "budget" | "sort" | "metro" | "metroWide" | "q"> | undefined;
  hideDemoBadge?: boolean;
  metroDistance?: number | undefined;
  combo?: CatalogCard["combo"];
  addressCount?: number;
}

export function OfferCard({
  offer,
  index,
  from,
  back,
  hideDemoBadge = false,
  metroDistance,
  combo,
  addressCount = offer.addresses?.length ?? 0,
}: OfferCardProps) {
  const { simulate, sid } = useSearch({ strict: false });
  const offerSearch = {
    ...back,
    from,
    simulate,
    sid,
    range: from === "catalog" && offer.priceRange ? (1 as const) : undefined,
  };
  const largestPortion = combo?.portions.reduce<ComboPortion | undefined>(
    (largest, portion) => (!largest || portion.quantity > largest.quantity ? portion : largest),
    undefined,
  );
  const titleOffer = largestPortion?.offers[0] ?? offer;
  const expired = isExpired(offer.valid_to);
  // Справа сверху стоит наклейка: текст рядом с ней получает отступ.
  const emoji = resolveOfferEmoji(offer);
  const hasSticker = Boolean(emoji);

  return (
    <article
      className={cn(
        "sticker relative flex h-full flex-col gap-3 rounded-[20px] bg-card p-4",
        expired && "bg-paper grayscale",
      )}
    >
      {emoji ? (
        // Наклейка выступает за край карточки на 12px и не перехватывает клики.
        <EmojiSticker
          emoji={emoji}
          brand={offer.brand}
          className="pointer-events-none absolute -top-3 -right-3 z-[2]"
        />
      ) : null}

      <div
        className={cn(
          "flex flex-wrap items-center justify-between gap-x-3 gap-y-1",
          hasSticker && "pr-14",
        )}
      >
        <BrandPill brand={offer.brand} />
        <p className="text-sm text-muted-foreground">
          {offer.channels.map((channel) => copy.channels[channel]).join(" · ")}
        </p>
      </div>

      <OfferBadges offer={offer} hideDemo={hideDemoBadge} className={hasSticker ? "pr-14" : ""} />

      <h2 className="font-display text-lg leading-snug font-bold break-words">
        <Link
          to="/offer/$id"
          params={{ id: titleOffer.id }}
          search={offerSearch}
          className={cn(
            "block rounded-sm underline-offset-4 hover:underline",
            hasSticker && "pr-12",
          )}
        >
          {combo ? copy.card.comboTitle[combo.family] : offer.title}
        </Link>
      </h2>
      <p className="line-clamp-2 text-muted-foreground">
        {combo ? copy.card.comboComposition[combo.family] : offer.composition.join(", ")}
      </p>
      {addressCount > 1 || metroDistance !== undefined ? (
        <div className="flex flex-wrap gap-x-3 gap-y-1 text-sm font-semibold">
          {addressCount > 1 ? <span>{copy.card.addressCount(addressCount)}</span> : null}
          {metroDistance !== undefined ? (
            <span className="inline-flex items-center gap-1.5">
              <MapPin {...iconProps} aria-hidden="true" className="size-4 shrink-0" />
              {copy.metro.distance(formatDistance(metroDistance))}
            </span>
          ) : null}
        </div>
      ) : null}

      <div
        className={cn(
          "flex flex-wrap items-end justify-between gap-x-3 gap-y-3 pt-2",
          !combo && "mt-auto",
        )}
      >
        {combo ? (
          <ComboPortions portions={combo.portions} search={offerSearch} />
        ) : (
          <PriceSticker
            offer={offer}
            tilt={index % 2 === 0 ? "left" : "right"}
            search={offerSearch}
          />
        )}
        <p className="inline-flex items-center gap-1.5 text-sm font-semibold">
          <Clock {...iconProps} className="size-4 shrink-0" />
          {offer.valid_to ? copy.card.until(formatDate(offer.valid_to)) : copy.card.noExpiry}
        </p>
      </div>

      {combo ? null : (
        <div className="flex flex-wrap gap-2 pt-1">
          <FavoriteButton
            offer={offer}
            searchId={sid}
            mode={from === "favorites" ? "remove" : "toggle"}
            className="flex-1"
          />
          <Link
            to="/offer/$id"
            params={{ id: offer.id }}
            search={offerSearch}
            aria-label={copy.card.moreAria(offer.title)}
            className={cn(buttonVariants({ variant: "outline", size: "sm" }), "flex-1")}
          >
            {copy.card.more}
            <ArrowRight {...iconProps} />
          </Link>
        </div>
      )}
    </article>
  );
}
