import { useCallback, useEffect, useRef, useState } from "react";

import { useToast } from "@/components/Toast";
import { api, ApiError, type Offer } from "@/lib/api";
import { TELEGRAM_CHAT_URL } from "@/lib/config";
import { copy } from "@/lib/copy";

export type TelegramSendStatus = "idle" | "sending" | "sent" | "already_sent" | "failed";

/** Ключ состояния: отправка без адреса и по каждому адресу считаются отдельно. */
const keyOf = (address?: string) => address ?? "";

/**
 * Отправка акции (и маршрута до адреса) в Telegram. Подтверждение показывается только после
 * ответа API; повторное нажатие на ту же отправку не создаёт новое сообщение.
 */
export function useTelegramSend(offer: Offer, searchId?: string) {
  const toast = useToast();
  const [statuses, setStatuses] = useState<Record<string, TelegramSendStatus>>({});
  const busy = useRef(new Set<string>());
  const sendRef = useRef<(address?: string) => void>(() => {});

  const track = useCallback(
    (name: Parameters<typeof api.trackEvent>[0], address: string | undefined, errorCode?: string) => {
      const base = {
        offer_id: offer.id,
        brand_id: offer.brand.id,
        has_address: address !== undefined,
        ...(searchId ? { search_id: searchId } : {}),
        data_mode: offer.is_demo ? ("demo" as const) : ("real" as const),
      };
      if (name === "telegram_send_failed") {
        void api.trackEvent(name, { ...base, error_code: errorCode ?? "unknown" });
      } else if (
        name === "telegram_send_clicked" ||
        name === "telegram_send_sent" ||
        name === "telegram_send_already_sent"
      ) {
        void api.trackEvent(name, base);
      }
    },
    [offer, searchId],
  );

  const send = useCallback(
    (address?: string) => {
      const key = keyOf(address);
      if (busy.current.has(key)) return;
      busy.current.add(key);
      setStatuses((previous) => ({ ...previous, [key]: "sending" }));
      track("telegram_send_clicked", address);

      const chatAction = TELEGRAM_CHAT_URL
        ? {
            label: copy.telegram.openChat,
            onClick: () => window.open(TELEGRAM_CHAT_URL, "_blank", "noopener,noreferrer"),
          }
        : undefined;

      const request = api.sendToTelegram
        ? api.sendToTelegram({ offerId: offer.id, ...(address ? { address } : {}) })
        : Promise.reject(new ApiError("unknown", "Telegram is not available"));

      request
        .then((result) => {
          const already = result.status === "already_sent";
          setStatuses((previous) => ({ ...previous, [key]: already ? "already_sent" : "sent" }));
          toast.show({
            kind: "success",
            message: already ? copy.telegram.toastAlreadySent : copy.telegram.toastSent,
            ...(chatAction ? { action: chatAction } : {}),
          });
          track(already ? "telegram_send_already_sent" : "telegram_send_sent", address);
        })
        .catch((error: unknown) => {
          setStatuses((previous) => ({ ...previous, [key]: "failed" }));
          toast.show({
            kind: "error",
            message: copy.telegram.toastFailed,
            action: { label: copy.common.retry, onClick: () => sendRef.current(address) },
          });
          track("telegram_send_failed", address, error instanceof ApiError ? error.code : "unknown");
        })
        .finally(() => {
          busy.current.delete(key);
        });
    },
    [offer.id, toast, track],
  );
  useEffect(() => {
    sendRef.current = send;
  }, [send]);

  const statusFor = (address?: string): TelegramSendStatus => statuses[keyOf(address)] ?? "idle";

  return { send, statusFor };
}
