<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Lovable-managed database.** Do not hand-edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change any schema it manages. The external Snack Supabase project
  is maintained by this team and follows the project rule below.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Project rules

- **Data layer.** Components, hooks and routes read and write data only through `api` from `src/lib/api/index.ts`; never import `mockApi`, `mockData` or a Supabase client elsewhere (tests excepted). Why: the backend is built separately and swapped in via `VITE_API_MODE`.
- **Supabase backend.** The team owns the external Supabase project's schema, Auth, and RLS. Keep its SQL under `backend/supabase/` and apply it to the agreed project through Supabase MCP. Keep the browser client inside `src/lib/api/` and use only the public client key. Lovable hosts the frontend.
- **Client-side data.** Pages fetch with TanStack Query hooks from `src/hooks` (`useQuery`), not route loaders. Why: the API depends on the browser (localStorage, `?simulate=`), so it cannot run during SSR.
- **Routing.** TanStack Router file routes in `src/routes` (no react-router-dom, no `src/pages`). Why: the stack is fixed.
- **Copy.** Every user-facing string lives in `src/lib/copy.ts`; formatting helpers in `src/lib/format.ts`; `CITY_LABEL` and budget limits in `src/lib/config.ts`. Why: one place to edit texts and constants.
- **Favorites.** No optimistic updates: UI confirms a save only after the API resolves (`useFavoriteToggle`). Why: explicit product requirement.
- **Styling.** Sticker look via `sticker` / `press` utilities and palette tokens in `src/styles.css`; text on colored fills is always `text-ink`; lucide icons with `iconProps` (stroke 2.5); emoji only as offer stickers (`Offer.emoji`) and in filter labels from `copy.filters`, never as UI icons. Why: design system consistency.
- **Analytics.** Events go through `api.trackEvent` with `void`, never awaited in UI paths. Why: tracking must not block or break the interface.
- **Dashboard analytics.** Keep the separate team-auth client inside `src/lib/api`, expose its operations through `api`, and fetch reports with `useAnalyticsDashboard`; display aligned RPC fields without recomputing conversions. Why: the installed server contract is the single source of metric values and the catalog auth must remain separate.
