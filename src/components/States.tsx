import { RotateCw, SearchX, TriangleAlert } from "lucide-react";
import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { copy } from "@/lib/copy";
import { iconProps } from "@/lib/icons";

export function ErrorState({ title, onRetry }: { title: string; onRetry: () => void }) {
  return (
    <div
      role="alert"
      className="sticker flex flex-col items-start gap-4 rounded-[20px] bg-pink p-5 sm:p-8"
    >
      <TriangleAlert {...iconProps} className="size-9" />
      <p className="font-display text-xl leading-snug font-bold">{title}</p>
      <Button variant="outline" onClick={onRetry}>
        <RotateCw {...iconProps} />
        {copy.common.retry}
      </Button>
    </div>
  );
}

export function EmptyState({
  title,
  hint,
  children,
}: {
  title: string;
  hint?: string;
  children?: ReactNode;
}) {
  return (
    <div className="sticker flex flex-col items-start gap-4 rounded-[20px] bg-lilac p-5 sm:p-8">
      <SearchX {...iconProps} className="size-9" />
      <p className="font-display text-xl leading-snug font-bold">{title}</p>
      {hint ? <p>{hint}</p> : null}
      {children ? <div className="flex flex-wrap gap-3">{children}</div> : null}
    </div>
  );
}
