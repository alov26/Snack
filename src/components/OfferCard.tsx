import { Link, useSearch } from "@tanstack/react-router";
import { ArrowRight, Clock } from "lucide-react";

import { OfferBadges } from "@/components/Badges";
import { BrandPill } from "@/components/BrandPill";
import { EmojiSticker } from "@/components/EmojiSticker";
import { FavoriteButton } from "@/components/FavoriteButton";
import { PriceSticker } from "@/components/PriceSticker";
import { buttonVariants } from "@/components/ui/button";
import type { Offer, SortOrder } from "@/lib/api";
import { copy } from "@/lib/copy";
import { formatDate, isExpired } from "@/lib/format";
import { iconProps } from "@/lib/icons";
import type { OfferSource } from "@/lib/search";
import { cn } from "@/lib/utils";

interface OfferCardProps {
  offer: Offer;
  /** Порядковый номер в сетке — для чередования наклона ценника. */
  index: number;
  from: OfferSource;
  /** Бюджет и сортировка, с которыми вернуться в каталог. */
  back?: { budget: number; sort: SortOrder } | undefined;
  hideDemoBadge?: boolean;
}

export function OfferCard({ offer, index, from, back, hideDemoBadge = false }: OfferCardProps) {
  const { simulate, sid } = useSearch({ strict: false });
  const expired = isExpired(offer.valid_to);
  // Справа сверху стоит наклейка: текст рядом с ней получает отступ.
  const hasSticker = Boolean(offer.emoji);

  return (
    <article
      className={cn(
        "sticker relative flex h-full flex-col gap-3 rounded-[20px] bg-card p-4",
        expired && "bg-paper grayscale",
      )}
    >
      {offer.emoji ? (
        // Наклейка выступает за край карточки на 12px и не перехватывает клики.
        <EmojiSticker
          emoji={offer.emoji}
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

      <h2
        className={cn(
          "font-display text-lg leading-snug font-bold break-words",
          hasSticker && "pr-12",
        )}
      >
        {/* Ссылка растянута на всю карточку; кнопки ниже лежат поверх неё. */}
        <Link
          to="/offer/$id"
          params={{ id: offer.id }}
          search={{ from, budget: back?.budget, sort: back?.sort, simulate, sid }}
          className="underline-offset-4 after:absolute after:inset-0 after:z-[1] after:rounded-[18px] after:content-[''] hover:underline"
        >
          {offer.title}
        </Link>
      </h2>
      <p className="line-clamp-2 text-muted-foreground">{offer.composition.join(", ")}</p>

      <div className="mt-auto flex flex-wrap items-end justify-between gap-x-3 gap-y-3 pt-2">
        <PriceSticker offer={offer} tilt={index % 2 === 0 ? "left" : "right"} />
        <p className="inline-flex items-center gap-1.5 text-sm font-semibold">
          <Clock {...iconProps} className="size-4 shrink-0" />
          {offer.valid_to ? copy.card.until(formatDate(offer.valid_to)) : copy.card.noExpiry}
        </p>
      </div>

      <div className="relative z-10 flex flex-wrap gap-2 pt-1">
        <FavoriteButton
          offer={offer}
          searchId={sid}
          mode={from === "favorites" ? "remove" : "toggle"}
          className="flex-1"
        />
        <Link
          to="/offer/$id"
          params={{ id: offer.id }}
          search={{ from, budget: back?.budget, sort: back?.sort, simulate, sid }}
          aria-label={copy.card.moreAria(offer.title)}
          className={cn(buttonVariants({ variant: "outline", size: "sm" }), "flex-1")}
        >
          {copy.card.more}
          <ArrowRight {...iconProps} />
        </Link>
      </div>
    </article>
  );
}
