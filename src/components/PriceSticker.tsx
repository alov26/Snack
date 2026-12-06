import { Link } from "@tanstack/react-router";

import type { Offer } from "@/lib/api";
import { brandColor } from "@/lib/brandColor";
import { copy } from "@/lib/copy";
import { formatPrice, formatPriceRange } from "@/lib/format";
import type { OfferSearch } from "@/lib/search";
import { cn } from "@/lib/utils";

interface PriceStickerProps {
  offer: Offer;
  /** Наклон: -3° или +2°, чередуется на соседних карточках. */
  tilt?: "left" | "right";
  size?: "md" | "lg";
  search?: OfferSearch;
}

interface PriceStickerFaceProps extends Omit<PriceStickerProps, "offer" | "search"> {
  offer: Pick<Offer, "price" | "brand">;
  maxPrice?: number;
  className?: string;
}

export function PriceStickerFace({
  offer,
  tilt = "left",
  size = "md",
  maxPrice = offer.price,
  className,
}: PriceStickerFaceProps) {
  return (
    <span
      className={cn(
        "sticker inline-block rounded-2xl font-display font-extrabold whitespace-nowrap text-ink",
        tilt === "left" ? "-rotate-3" : "rotate-2",
        size === "lg" ? "px-5 py-2 text-4xl sm:text-5xl" : "px-3 py-1 text-2xl",
        className,
      )}
      style={{ backgroundColor: brandColor(offer.brand) }}
    >
      <span className="sr-only">{copy.card.price}: </span>
      {formatPriceRange(offer.price, maxPrice)}
    </span>
  );
}

export function PriceSticker({ offer, tilt = "left", size = "md", search }: PriceStickerProps) {
  const { min, max } = offer.priceRange ?? { min: offer.price, max: offer.price };
  const sticker = (
    <PriceStickerFace
      offer={{ price: min, brand: offer.brand }}
      maxPrice={max}
      tilt={tilt}
      size={size}
      className={search ? "press" : ""}
    />
  );

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
      {search ? (
        <Link
          to="/offer/$id"
          params={{ id: offer.id }}
          search={search}
          aria-label={copy.card.priceAria(min, offer.title, max)}
          className="inline-flex rounded-2xl"
        >
          {sticker}
        </Link>
      ) : (
        sticker
      )}
      {offer.old_price !== null ? (
        <span className={cn("text-muted-foreground", size === "lg" ? "text-xl" : "text-base")}>
          <span className="sr-only">{copy.card.oldPrice}: </span>
          <s>{formatPrice(offer.old_price)}</s>
        </span>
      ) : null}
    </div>
  );
}
