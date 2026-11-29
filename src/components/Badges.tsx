import { CircleSlash, GraduationCap, Hourglass } from "lucide-react";
import type { ReactNode } from "react";

import type { Offer } from "@/lib/api";
import { ENDING_SOON_DAYS } from "@/lib/config";
import { copy } from "@/lib/copy";
import { daysLeft } from "@/lib/format";
import { iconProps } from "@/lib/icons";
import { cn } from "@/lib/utils";

function Badge({ className, children }: { className: string; children: ReactNode }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full border-2 border-ink px-2.5 py-0.5 text-xs font-semibold [&_svg]:size-3.5 [&_svg]:shrink-0",
        className,
      )}
    >
      {children}
    </span>
  );
}

/** Стикер-бейджи: смысл передаётся текстом, а не только цветом. */
export function OfferBadges({
  offer,
  className,
  hideDemo = false,
}: {
  offer: Offer;
  className?: string;
  /** Вся выдача учебная — об этом говорит общий баннер, а не каждая карточка. */
  hideDemo?: boolean;
}) {
  const left = daysLeft(offer.valid_to);
  const expired = left !== null && left < 0;
  const soon = left !== null && left >= 0 && left <= ENDING_SOON_DAYS;
  const demo = offer.is_demo && !hideDemo;
  if (!demo && !expired && !soon) return null;

  return (
    <div className={cn("flex flex-wrap gap-1.5", className)}>
      {expired ? (
        <Badge className="bg-ink text-paper">
          <CircleSlash {...iconProps} />
          {copy.badges.expired}
        </Badge>
      ) : null}
      {soon ? (
        <Badge className="bg-yellow text-ink">
          <Hourglass {...iconProps} />
          {copy.badges.soon}
        </Badge>
      ) : null}
      {demo ? (
        <Badge className="bg-card text-ink">
          <GraduationCap {...iconProps} />
          {copy.badges.demo}
        </Badge>
      ) : null}
    </div>
  );
}
