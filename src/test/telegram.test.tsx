import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { TelegramSendButton } from "@/components/TelegramSendButton";
import { ToastProvider } from "@/components/Toast";
import { api } from "@/lib/api";
import { mockApi } from "@/lib/api/mockApi";
import { getMockOffers } from "@/lib/api/mockData";
import { copy } from "@/lib/copy";

function storedEventNames(): string[] {
  const raw = window.localStorage.getItem("perekus.events");
  return (JSON.parse(raw ?? "[]") as Array<{ name: string }>).map((event) => event.name);
}

describe("mockApi.sendToTelegram", () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
    window.history.pushState({}, "", "/");
  });

  it("sends once and answers already_sent on a repeat of the same offer and address", async () => {
    const [offer] = getMockOffers();
    if (!offer) throw new Error("Missing mock offer");
    const input = { offerId: offer.id, address: "Тверская ул., 18" };

    expect(await mockApi.sendToTelegram?.(input)).toEqual({ status: "sent" });
    expect(await mockApi.sendToTelegram?.(input)).toEqual({ status: "already_sent" });
  }, 15_000);

  it("treats another address, or no address, as a separate send", async () => {
    const [offer] = getMockOffers();
    if (!offer) throw new Error("Missing mock offer");

    expect(await mockApi.sendToTelegram?.({ offerId: offer.id, address: "A" })).toEqual({
      status: "sent",
    });
    expect(await mockApi.sendToTelegram?.({ offerId: offer.id, address: "B" })).toEqual({
      status: "sent",
    });
    expect(await mockApi.sendToTelegram?.({ offerId: offer.id })).toEqual({ status: "sent" });
  }, 15_000);

  it("rejects an unknown offer and fails in the telegram_error simulation", async () => {
    await expect(mockApi.sendToTelegram?.({ offerId: "missing" })).rejects.toMatchObject({
      code: "not_found",
    });

    const [offer] = getMockOffers();
    if (!offer) throw new Error("Missing mock offer");
    window.history.pushState({}, "", "/?simulate=telegram_error");
    await expect(mockApi.sendToTelegram?.({ offerId: offer.id })).rejects.toMatchObject({
      code: "network",
    });
  }, 15_000);
});

describe("TelegramSendButton", () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
    window.history.pushState({}, "", "/");
  });
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  function renderButton(props: { address?: string; variant?: "main" | "route" } = {}) {
    const [offer] = getMockOffers();
    if (!offer) throw new Error("Missing mock offer");
    render(
      <ToastProvider>
        <TelegramSendButton offer={offer} {...props} />
      </ToastProvider>,
    );
  }

  it("shows the sent state, then says a repeat was already sent, and logs events", async () => {
    renderButton();
    fireEvent.click(screen.getByRole("button", { name: copy.telegram.send }));

    expect(await screen.findByRole("button", { name: copy.telegram.sent })).toBeInTheDocument();
    await waitFor(() => expect(screen.getByText(copy.telegram.sentStatus)).toBeVisible());

    fireEvent.click(screen.getByRole("button", { name: copy.telegram.sent }));
    await waitFor(() => expect(screen.getByText(copy.telegram.alreadySentStatus)).toBeVisible());
    await waitFor(() => {
      const names = storedEventNames();
      expect(names).toContain("telegram_send_clicked");
      expect(names).toContain("telegram_send_sent");
      expect(names).toContain("telegram_send_already_sent");
    });
  }, 15_000);

  it("keeps the bot link available and shows success only after polling the server", async () => {
    const botUrl = "https://t.me/example_test_bot?start=00000000000000000000000000000001";
    vi.spyOn(window, "open").mockReturnValue(null);
    vi.spyOn(api, "sendToTelegram").mockResolvedValue({
      status: "pending",
      requestId: "request-1",
      botUrl,
      expiresAt: new Date(Date.now() + 60_000).toISOString(),
    });
    const getStatus = vi.fn().mockResolvedValue("sent");
    Object.defineProperty(api, "getTelegramSendStatus", { configurable: true, value: getStatus });
    try {
      renderButton();
      fireEvent.click(screen.getByRole("button", { name: copy.telegram.send }));
      expect(await screen.findByRole("link", { name: copy.telegram.openChat })).toHaveAttribute(
        "href",
        botUrl,
      );
      expect(screen.queryByText(copy.telegram.sentStatus)).not.toBeInTheDocument();
      expect(
        await screen.findByText(copy.telegram.sentStatus, {}, { timeout: 4_000 }),
      ).toBeVisible();
      expect(getStatus).toHaveBeenCalledWith("request-1", expect.any(AbortSignal));
      expect(storedEventNames()).not.toContain("telegram_send_sent");
    } finally {
      Reflect.deleteProperty(api, "getTelegramSendStatus");
    }
  });

  it("keeps the button usable and offers a retry when sending fails", async () => {
    window.history.pushState({}, "", "/?simulate=telegram_error");
    renderButton({ address: "Тверская ул., 18", variant: "route" });
    fireEvent.click(
      screen.getByRole("button", { name: copy.telegram.routeAria("Тверская ул., 18") }),
    );

    expect(await screen.findByText(copy.telegram.toastFailed)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: copy.common.retry })).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: copy.telegram.routeAria("Тверская ул., 18") }),
    ).toBeEnabled();
    await waitFor(() => expect(storedEventNames()).toContain("telegram_send_failed"));
  }, 15_000);
});
