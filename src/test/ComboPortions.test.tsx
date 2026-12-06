import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, expect, it, vi } from "vitest";

import { ComboPortions } from "@/components/ComboPortions";
import { ToastProvider } from "@/components/Toast";
import { api } from "@/lib/api";
import { getMockOffers } from "@/lib/api/mockData";

vi.mock("@tanstack/react-router", () => ({
  Link: ({ children }: { children: ReactNode }) => <a href="#offer">{children}</a>,
}));

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it("saves a single-price portion directly and a multi-price portion at the chosen price", async () => {
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  const [sample] = getMockOffers();
  if (!sample) throw new Error("Missing mock offer");
  const offers = [
    { ...sample, id: "five-low", price: 491 },
    { ...sample, id: "five-high", price: 505 },
    { ...sample, id: "seven", price: 539 },
  ];
  const savedIds = new Set<string>();
  const save = vi.spyOn(api, "addFavorite").mockImplementation((id) => {
    savedIds.add(id);
    return Promise.resolve();
  });
  vi.spyOn(api, "listFavorites").mockImplementation(() =>
    Promise.resolve(
      offers
        .filter(({ id }) => savedIds.has(id))
        .map((offer) => ({ offer, saved_at: "2026-12-06" })),
    ),
  );
  vi.spyOn(api, "trackEvent").mockResolvedValue(undefined);

  render(
    <QueryClientProvider client={new QueryClient()}>
      <ToastProvider>
        <ComboPortions
          portions={[
            { quantity: 5, offers: offers.slice(0, 2) },
            { quantity: 7, offers: offers.slice(2) },
          ]}
          search={{ from: "catalog" }}
        />
      </ToastProvider>
    </QueryClientProvider>,
  );

  fireEvent.click(screen.getByRole("button", { name: "В избранное · 7 шт." }));
  await screen.findByRole("button", { name: "Сохранено · 7 шт." });
  expect(save).toHaveBeenCalledWith("seven");

  fireEvent.click(screen.getByRole("button", { name: "Избранное · 5 шт." }));
  const options = within(screen.getByRole("dialog", { name: "Цены за 5 шт." }));
  expect(save).toHaveBeenCalledTimes(1);
  fireEvent.click(options.getByRole("button", { name: /В избранное · 505\s*₽/ }));
  await options.findByRole("button", { name: /Сохранено · 505\s*₽/ });
  expect(save).toHaveBeenCalledTimes(2);
  expect(save).toHaveBeenLastCalledWith("five-high");
  expect(options.getByRole("button", { name: /В избранное · 491\s*₽/ })).toBeVisible();
});
