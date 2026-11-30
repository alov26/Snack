import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";

import { OfferCard } from "@/components/OfferCard";
import { OfferGridSkeleton } from "@/components/Skeletons";
import { EmptyState, ErrorState } from "@/components/States";
import { buttonVariants } from "@/components/ui/button";
import { useFavorites } from "@/hooks/useFavorites";
import { copy } from "@/lib/copy";
import { iconProps } from "@/lib/icons";
import { parseSimulateSearch } from "@/lib/search";

export const Route = createFileRoute("/favorites")({
  validateSearch: parseSimulateSearch,
  head: () => ({
    meta: [
      { title: copy.meta.favoritesTitle },
      { name: "description", content: copy.meta.favoritesDescription },
      { property: "og:title", content: copy.meta.favoritesTitle },
      { property: "og:description", content: copy.meta.favoritesDescription },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: FavoritesPage,
});

function FavoritesPage() {
  const { simulate } = Route.useSearch();
  const favorites = useFavorites();

  return (
    <div className="mx-auto flex max-w-[1120px] flex-col gap-6 px-4 py-6 sm:py-10">
      <div className="flex flex-col gap-2">
        <h1 className="uppercase">{copy.favorites.title}</h1>
        <p className="text-lg text-muted-foreground">{copy.favorites.lead}</p>
      </div>

      {favorites.isPending ? (
        <OfferGridSkeleton label={copy.favorites.loading} />
      ) : favorites.isError ? (
        <ErrorState title={copy.favorites.errorTitle} onRetry={() => void favorites.refetch()} />
      ) : favorites.data.length === 0 ? (
        <EmptyState title={copy.favorites.emptyTitle} hint={copy.favorites.emptyHint}>
          <Link to="/" search={{ simulate }} className={buttonVariants({ variant: "default" })}>
            <ArrowLeft {...iconProps} />
            {copy.favorites.toCatalog}
          </Link>
        </EmptyState>
      ) : (
        <ul className="grid grid-cols-1 gap-5 pt-[18px] sm:grid-cols-2 lg:grid-cols-3">
          {favorites.data.map((item, index) => (
            <li key={item.offer.id}>
              <OfferCard offer={item.offer} index={index} from="favorites" />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
