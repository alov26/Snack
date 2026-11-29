import { Link, useSearch } from "@tanstack/react-router";

import { useFavorites } from "@/hooks/useFavorites";
import { copy } from "@/lib/copy";

const navLinkClass =
  "inline-flex min-h-11 items-center gap-1.5 rounded-full px-2 text-[15px] font-semibold sm:px-4 sm:text-base data-[status=active]:underline data-[status=active]:decoration-[2.5px] data-[status=active]:underline-offset-[6px] hover:bg-ink/10";

export function Header() {
  const { simulate } = useSearch({ strict: false });
  const favorites = useFavorites();
  const count = favorites.data?.length ?? 0;

  return (
    <header className="border-b-[2.5px] border-ink bg-paper">
      <div className="mx-auto flex max-w-[1120px] items-center justify-between gap-2 px-4 py-3">
        <Link
          to="/"
          search={{ simulate }}
          aria-label={copy.nav.home}
          className="inline-flex min-h-11 -rotate-2 items-center rounded-xl bg-ink px-3 font-display text-sm font-extrabold tracking-tight text-yellow sm:px-4 sm:text-lg"
        >
          {copy.logo}
        </Link>
        <nav aria-label={copy.nav.label} className="flex items-center gap-0.5 sm:gap-2">
          <Link
            to="/"
            search={{ simulate }}
            activeOptions={{ exact: true, includeSearch: false }}
            className={navLinkClass}
          >
            {copy.nav.catalog}
          </Link>
          <Link
            to="/favorites"
            search={{ simulate }}
            activeOptions={{ includeSearch: false }}
            aria-label={count > 0 ? copy.nav.favoritesCount(count) : copy.nav.favorites}
            className={navLinkClass}
          >
            {copy.nav.favorites}
            {count > 0 ? (
              <span
                data-testid="favorites-count"
                className="inline-flex h-6 min-w-6 items-center justify-center rounded-full border-2 border-ink bg-yellow px-1.5 text-xs font-bold no-underline"
              >
                {count}
              </span>
            ) : null}
          </Link>
        </nav>
      </div>
    </header>
  );
}
