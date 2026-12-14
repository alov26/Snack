import { useEffect, useRef, useState } from "react";

import { useToast } from "@/components/Toast";
import { api, ApiError, type EventName, type Offer } from "@/lib/api";
import { copy } from "@/lib/copy";

type SendState =
  | { status: "idle" | "sending" | "sent" | "already_sent" | "failed" | "uncertain" | "expired" }
  | { status: "waiting"; botUrl: string };

export function useTelegramSend(offer: Offer, searchId?: string, addressOfferId?: string) {
  const toast = useToast();
  const [state, setState] = useState<SendState>({ status: "idle" });
  const active = useRef<AbortController | null>(null);
  const offerId = addressOfferId ?? offer.id;

  useEffect(() => () => active.current?.abort(), [offerId]);

  function track(name: EventName, address?: string, errorCode = "unknown") {
    const base = {
      offer_id: offerId,
      brand_id: offer.brand.id,
      has_address: address !== undefined,
      ...(searchId ? { search_id: searchId } : {}),
      data_mode: offer.is_demo ? ("demo" as const) : ("real" as const),
    };
    if (name === "telegram_send_failed") {
      void api.trackEvent(name, { ...base, error_code: errorCode });
    } else if (
      name === "telegram_send_clicked" ||
      name === "telegram_send_sent" ||
      name === "telegram_send_already_sent"
    ) {
      void api.trackEvent(name, base);
    }
  }

  async function send(address?: string) {
    if (active.current && !active.current.signal.aborted) return;
    const controller = new AbortController();
    active.current = controller;
    const { signal } = controller;
    const getStatus = api.getTelegramSendStatus;
    // Открываем вкладку при клике, пока браузер допускает открытие нового окна.
    const tab = getStatus ? window.open("about:blank", "_blank") : null;
    if (tab) tab.opener = null;
    setState({ status: "sending" });
    track("telegram_send_clicked", address);

    const finish = (status: "sent" | "already_sent") => {
      setState({ status });
      toast.show({
        kind: "success",
        message: status === "sent" ? copy.telegram.toastSent : copy.telegram.toastAlreadySent,
      });
      if (!getStatus) {
        track(status === "sent" ? "telegram_send_sent" : "telegram_send_already_sent", address);
      }
    };

    let opened = false;
    let requestCreated = false;
    try {
      if (!api.sendToTelegram) throw new ApiError("unknown");
      const result = await api.sendToTelegram(
        {
          offerId,
          ...(address !== undefined ? { address } : {}),
          ...(searchId ? { searchId } : {}),
        },
        signal,
      );
      if (signal.aborted) return;
      if (result.status !== "pending") {
        finish(result.status);
        return;
      }
      requestCreated = true;
      if (!getStatus) throw new ApiError("unknown");
      setState({ status: "waiting", botUrl: result.botUrl });
      if (tab && !tab.closed) {
        tab.location.replace(result.botUrl);
        opened = true;
      }

      const deadline = Date.parse(result.expiresAt) + 120_000;
      while (!signal.aborted && Date.now() < deadline) {
        await new Promise((resolve) => window.setTimeout(resolve, 2_000));
        if (signal.aborted) return;

        const lastStatus = await getStatus(result.requestId, signal).catch(() => "pending");
        if (signal.aborted) return;
        if (lastStatus === "pending") continue;
        if (lastStatus === "sent" || lastStatus === "already_sent") finish(lastStatus);
        else if (lastStatus === "error") throw new ApiError("unknown");
        else setState({ status: lastStatus === "expired" ? "expired" : "uncertain" });
        return;
      }
      if (!signal.aborted) setState({ status: "uncertain" });
    } catch (error: unknown) {
      if (signal.aborted) return;
      setState({ status: "failed" });
      toast.show({
        kind: "error",
        message: copy.telegram.toastFailed,
        action: { label: copy.common.retry, onClick: () => void send(address) },
      });
      if (!getStatus) {
        track("telegram_send_failed", address, error instanceof ApiError ? error.code : "unknown");
      }
    } finally {
      if (!opened) tab?.close();
      if (active.current === controller) active.current = null;
    }
  }

  return { send, state };
}
