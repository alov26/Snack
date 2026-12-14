import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import {
  ArrowLeft,
  CalendarCheck,
  ChevronDown,
  Clock,
  ExternalLink,
  ListChecks,
  MapPin,
  ScrollText,
  ShieldAlert,
} from "lucide-react";
import { useEffect, useRef, type ReactNode } from "react";

import { OfferBadges } from "@/components/Badges";
import { BrandPill } from "@/components/BrandPill";
import { EmojiSticker } from "@/components/EmojiSticker";
import { FavoriteButton } from "@/components/FavoriteButton";
import { PriceSticker } from "@/components/PriceSticker";
import { TelegramSendButton } from "@/components/TelegramSendButton";
import { OfferPageSkeleton } from "@/components/Skeletons";
import { EmptyState, ErrorState } from "@/components/States";
import { buttonVariants } from "@/components/ui/button";
import { useOffer } from "@/hooks/useOffer";
import { useVkusnoMenuPeriod } from "@/hooks/useVkusnoMenuPeriod";
import { api, type Offer } from "@/lib/api";
import { CITY_LABEL, TELEGRAM_ENABLED } from "@/lib/config";
import { copy } from "@/lib/copy";
import {
  daysLeft,
  formatDate,
  formatDistance,
  formatFullDate,
  formatPrice,
  formatPriceRange,
} from "@/lib/format";
import { iconProps } from "@/lib/icons";
import { parseOfferSearch } from "@/lib/search";
import { cn } from "@/lib/utils";

/** Кнопка маршрута в Telegram есть у первых адресов списка, чтобы страница не превращалась в стену кнопок. */
const TELEGRAM_ADDRESS_LIMIT = 5;

export const Route = createFileRoute("/offer/$id")({
  validateSearch: parseOfferSearch,
  head: () => ({
    meta: [
      { title: copy.meta.offerTitle },
      { name: "description", content: copy.meta.offerDescription },
      { property: "og:title", content: copy.meta.offerTitle },
      { property: "og:description", content: copy.meta.offerDescription },
      { property: "og:type", content: "article" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: OfferPage,
});

function OfferPage() {
  const { id } = Route.useParams();
  const search = Route.useSearch();
  const router = useRouter();
  const menuPeriod = useVkusnoMenuPeriod();
  const offer = useOffer(
    id,
    search.metro,
    search.metroWide === 1,
    search.from === "catalog" ? menuPeriod : undefined,
    search.range && search.budget !== undefined
      ? { budget: search.budget, query: search.q }
      : undefined,
  );
  const source = search.from ?? "direct";
  const backSearch = {
    budget: search.budget,
    sort: search.sort,
    simulate: search.simulate,
    q: search.q,
    sid: search.sid,
    metro: search.metro,
    metroWide: search.metroWide,
  };

  const viewed = useRef<string | null>(null);
  const loaded = offer.data ?? null;
  useEffect(() => {
    if (!loaded) return;
    document.title = copy.meta.offerTitleFor(loaded.title);
    if (viewed.current === loaded.id) return;
    viewed.current = loaded.id;
    void api.trackEvent("offer_viewed", {
      offer_id: loaded.id,
      brand_id: loaded.brand.id,
      price: loaded.price,
      source,
      ...(search.sid ? { search_id: search.sid } : {}),
      data_mode: loaded.is_demo ? "demo" : "real",
    });
  }, [loaded, source, search.sid]);

  const backLink = (
    <Link
      to="/"
      search={backSearch}
      onClick={(event) => {
        // Пришли из подборки — возвращаемся по истории: бюджет, сортировка и прокрутка на месте.
        if (search.from !== "catalog" || !router.history.canGoBack()) return;
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        router.history.back();
      }}
      className={cn(buttonVariants({ variant: "outline", size: "sm" }), "self-start")}
    >
      <ArrowLeft {...iconProps} />
      {copy.offer.back}
    </Link>
  );

  return (
    <div className="mx-auto flex max-w-[1120px] flex-col gap-6 px-4 py-6 sm:py-10">
      {backLink}

      {offer.isPending ? (
        <OfferPageSkeleton label={copy.offer.loading} />
      ) : offer.isError ? (
        <>
          <h1 className="sr-only">{copy.offer.errorTitle}</h1>
          <ErrorState title={copy.offer.errorTitle} onRetry={() => void offer.refetch()} />
        </>
      ) : offer.data === null ? (
        <>
          <h1 className="sr-only">{copy.offer.notFoundTitle}</h1>
          <EmptyState title={copy.offer.notFoundTitle}>
            <Link to="/" search={backSearch} className={buttonVariants({ variant: "default" })}>
              {copy.offer.notFoundLink}
            </Link>
          </EmptyState>
        </>
      ) : (
        <OfferDetails
          key={offer.data.id}
          offer={offer.data}
          searchId={search.sid}
          hasMetro={!!search.metro}
        />
      )}
    </div>
  );
}

function Section({
  title,
  icon,
  children,
}: {
  title: string;
  icon: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="flex flex-col gap-1.5">
      <h2 className="inline-flex items-center gap-2 font-display text-sm font-bold uppercase [&_svg]:size-5 [&_svg]:shrink-0">
        {icon}
        {title}
      </h2>
      <div className="text-lg">{children}</div>
    </section>
  );
}

function OfferDetails({
  offer,
  searchId,
  hasMetro,
}: {
  offer: Offer;
  searchId?: string | undefined;
  hasMetro: boolean;
}) {
  const left = daysLeft(offer.valid_to);
  const expired = left !== null && left < 0;
  const channels = offer.channels.map((channel) => copy.channels[channel]).join(", ");
  const addresses = offer.addresses ?? [];
  const defaultComposition = offer.composition.join(", ");
  const hasMenuVariants = (offer.menuVariantCount ?? 0) > 1;
  const trackLink = () => {
    void api.trackEvent("offer_link_clicked", {
      offer_id: offer.id,
      brand_id: offer.brand.id,
      ...(searchId ? { search_id: searchId } : {}),
      data_mode: offer.is_demo ? "demo" : "real",
    });
  };

  const addressCount = new Set(addresses.map(({ address }) => address)).size;
  const showAddressDisclosure = !hasMetro && addresses.length > 5;
  const addressList =
    addresses.length > 0 ? (
      <ul
        aria-label={copy.offer.addresses}
        className="mt-2 list-disc space-y-1 pl-5 marker:text-ink"
      >
        {addresses.map(
          ({
            address,
            offerId: addressOfferId,
            composition,
            price,
            oldPrice,
            sourceUrl,
            distanceMeters,
            menuAvailability,
            availabilityNotes,
            menuVariants,
          }, index) => (
            <li key={JSON.stringify([address, price])}>
              <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                <span>{address}</span>
                {offer.priceRange && price !== undefined ? (
                  <span className="text-sm font-semibold">{formatPrice(price)}</span>
                ) : null}
                {distanceMeters !== undefined ? (
                  <span className="text-sm font-semibold">
                    {copy.metro.distance(formatDistance(distanceMeters))}
                  </span>
                ) : null}
                {offer.old_price === null && oldPrice !== null ? (
                  <span className="text-sm text-muted-foreground">
                    {copy.card.oldPrice} {formatPrice(oldPrice)}
                  </span>
                ) : null}
              </div>
              {TELEGRAM_ENABLED && !expired && index < TELEGRAM_ADDRESS_LIMIT ? (
                <div className="mt-1.5">
                  <TelegramSendButton
                    offer={offer}
                    searchId={searchId}
                    address={address}
                    addressOfferId={addressOfferId}
                    variant="route"
                    size="sm"
                  />
                </div>
              ) : null}
              {sourceUrl && !expired ? (
                <a
                  href={sourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={trackLink}
                  className="text-sm underline underline-offset-2"
                >
                  {copy.offer.restaurantMenu}
                </a>
              ) : null}
              {availabilityNotes?.map((note) => (
                <p key={note} className="text-sm text-muted-foreground">
                  {note}
                </p>
              ))}
              {composition && composition.join(", ") !== defaultComposition ? (
                <p className="text-sm text-muted-foreground">{composition.join(", ")}</p>
              ) : null}
              {hasMenuVariants && menuVariants ? (
                <ul className="mt-1 space-y-2 text-sm text-muted-foreground">
                  {menuVariants.map(({ composition, sourceUrl, availability }) => (
                    <li key={JSON.stringify([sourceUrl, composition, availability])}>
                      <p>{composition.join(", ")}</p>
                      {availability ? <p>{availability}</p> : null}
                      {!expired ? (
                        <a
                          href={sourceUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={trackLink}
                          className="underline underline-offset-2"
                        >
                          {copy.offer.variantSource}
                        </a>
                      ) : null}
                    </li>
                  ))}
                </ul>
              ) : (
                menuAvailability?.map((note) => (
                  <p key={note} className="text-sm text-muted-foreground">
                    {note}
                  </p>
                ))
              )}
            </li>
          ),
        )}
      </ul>
    ) : null;

  return (
    <article className="sticker flex flex-col gap-6 rounded-[20px] bg-card p-5 sm:p-8">
      <div className="flex flex-wrap items-center gap-2">
        <BrandPill brand={offer.brand} />
        <OfferBadges offer={offer} />
      </div>

      <div className="flex items-center gap-4">
        <h1 className="min-w-0 flex-1">{offer.title}</h1>
        {offer.emoji ? <EmojiSticker emoji={offer.emoji} brand={offer.brand} size="lg" /> : null}
      </div>

      <div className={cn("py-1", expired && "grayscale")}>
        <PriceSticker offer={offer} size="lg" />
      </div>

      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        <Section title={copy.offer.term} icon={<Clock {...iconProps} />}>
          <p>
            {offer.valid_to ? copy.card.until(formatDate(offer.valid_to)) : copy.card.noExpiry}
            {left !== null && left >= 0 ? (
              <span className="ml-2 font-semibold">{copy.offer.daysLeft(left)}</span>
            ) : null}
          </p>
        </Section>

        <Section title={copy.offer.composition} icon={<ListChecks {...iconProps} />}>
          <ul className="list-disc pl-5 marker:text-ink">
            {offer.composition.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
          {hasMenuVariants ? (
            <p className="mt-1 text-sm text-muted-foreground">{copy.offer.compositionByAddress}</p>
          ) : null}
        </Section>

        <Section title={copy.offer.conditions} icon={<ScrollText {...iconProps} />}>
          <p>{offer.conditions}</p>
        </Section>

        {offer.restrictions ? (
          <Section title={copy.offer.restrictions} icon={<ShieldAlert {...iconProps} />}>
            <p>{offer.restrictions}</p>
          </Section>
        ) : null}
      </div>

      <p className="inline-flex items-center gap-2 text-sm text-muted-foreground">
        <CalendarCheck {...iconProps} className="size-4 shrink-0" />
        {copy.offer.checked(formatFullDate(offer.checked_at))}
      </p>

      <div className="flex flex-col gap-3 border-t-[2.5px] border-ink pt-6">
        <div className="flex flex-wrap gap-3">
          <FavoriteButton offer={offer} searchId={searchId} size="default" />
          {TELEGRAM_ENABLED && !expired ? (
            <TelegramSendButton
              offer={offer}
              searchId={searchId}
              {...(addresses.length === 1 && addresses[0] ? { address: addresses[0].address, addressOfferId: addresses[0].offerId } : {})}
              label={addresses.length > 1 ? copy.telegram.sendOffer : copy.telegram.send}
            />
          ) : null}
          {!expired ? (
            <a
              href={offer.source_url}
              target="_blank"
              rel="noopener noreferrer"
              onClick={trackLink}
              className={cn(
                buttonVariants({ variant: "pink" }),
                "h-auto max-w-full py-2 text-center whitespace-normal max-sm:hidden",
              )}
            >
              {copy.offer.source}
              <ExternalLink {...iconProps} />
            </a>
          ) : null}
        </div>
        {!expired ? <p className="text-sm text-muted-foreground">{copy.offer.sourceHint}</p> : null}
        {TELEGRAM_ENABLED && !expired && addresses.length > 1 ? (
          <p className="text-sm text-muted-foreground">{copy.telegram.routeHint}</p>
        ) : null}
      </div>

      <Section title={copy.offer.where} icon={<MapPin {...iconProps} />}>
        <p>
          {channels}
          {addresses.length === 0 ? (
            <>
              <br />
              {copy.footer.city}: {offer.city ?? CITY_LABEL}
            </>
          ) : null}
        </p>
        {showAddressDisclosure ? (
          <details className="group mt-2">
            <summary
              className={cn(
                buttonVariants({ variant: "outline", size: "sm" }),
                "list-none [&::-webkit-details-marker]:hidden",
              )}
            >
              <span className="group-open:hidden">{copy.offer.showAddresses(addressCount)}</span>
              <span className="hidden group-open:inline">{copy.offer.hideAddresses}</span>
              <ChevronDown {...iconProps} className="group-open:rotate-180" />
            </summary>
            {addressList}
          </details>
        ) : (
          addressList
        )}
      </Section>

      {!expired ? (
        <div
          data-bottom-bar
          className="fixed inset-x-0 bottom-0 z-40 flex min-h-20 items-center gap-3 border-t-[2.5px] border-ink bg-card px-4 pt-2 pb-[calc(0.5rem+env(safe-area-inset-bottom,0px))] sm:hidden"
        >
          <p className="shrink-0 font-display text-2xl font-extrabold whitespace-nowrap">
            <span className="sr-only">{copy.card.price}: </span>
            {formatPriceRange(
              offer.priceRange?.min ?? offer.price,
              offer.priceRange?.max ?? offer.price,
            )}
          </p>
          <a
            href={offer.source_url}
            target="_blank"
            rel="noopener noreferrer"
            onClick={trackLink}
            className={cn(
              buttonVariants({ variant: "pink", size: "sm" }),
              "h-auto min-w-0 flex-1 py-1.5 text-center leading-tight whitespace-normal",
            )}
          >
            {copy.offer.source}
            <ExternalLink {...iconProps} />
          </a>
        </div>
      ) : null}
    </article>
  );
}
