import { LoaderCircle, Route, Send } from "lucide-react";

import { Button } from "@/components/ui/button";
import { useTelegramSend } from "@/hooks/useTelegramSend";
import type { Offer } from "@/lib/api";
import { copy } from "@/lib/copy";
import { iconProps } from "@/lib/icons";

interface TelegramSendButtonProps {
  offer: Offer;
  searchId?: string | undefined;
  /** Адрес, который уйдёт в сообщении вместе со ссылкой на маршрут. Без него — только акция. */
  address?: string;
  /** main — основная кнопка страницы; route — маленькая кнопка у адреса. */
  variant?: "main" | "route";
  /** Подпись основной кнопки: «Отправить в Telegram» или «Отправить акцию в Telegram». */
  label?: string;
  size?: "sm" | "default";
  className?: string;
}

export function TelegramSendButton({
  offer,
  searchId,
  address,
  variant = "main",
  label,
  size = "default",
  className,
}: TelegramSendButtonProps) {
  const { send, statusFor } = useTelegramSend(offer, searchId);
  const status = statusFor(address);
  const pending = status === "sending";
  const done = status === "sent" || status === "already_sent";
  const isRoute = variant === "route";

  let text = isRoute ? copy.telegram.route : (label ?? copy.telegram.send);
  if (pending) text = copy.telegram.sending;
  else if (done) text = copy.telegram.sent;
  const Icon = isRoute ? Route : Send;

  return (
    <>
      <Button
        variant={done ? "mint" : "secondary"}
        size={size}
        className={className}
        disabled={pending}
        aria-label={isRoute && address && !pending && !done ? copy.telegram.routeAria(address) : undefined}
        onClick={() => send(address)}
      >
        {pending ? <LoaderCircle {...iconProps} className="animate-spin" /> : <Icon {...iconProps} />}
        {text}
      </Button>
      {/* Статус виден и читается экранным диктором; тост пропадает через несколько секунд. */}
      <span role="status" className="sr-only">
        {status === "sent" ? copy.telegram.sentStatus : null}
        {status === "already_sent" ? copy.telegram.alreadySentStatus : null}
      </span>
    </>
  );
}
