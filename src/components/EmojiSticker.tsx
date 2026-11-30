import type { Brand } from "@/lib/api";
import { brandColor } from "@/lib/brandColor";
import { cn } from "@/lib/utils";

interface EmojiStickerProps {
  emoji: string;
  brand: Brand;
  /** md — 72px для карточки в сетке, lg — 88px для страницы акции. */
  size?: "md" | "lg";
  className?: string;
}

/** Круглая декоративная наклейка с эмодзи на фоне цвета сети. */
export function EmojiSticker({ emoji, brand, size = "md", className }: EmojiStickerProps) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "flex shrink-0 rotate-[8deg] items-center justify-center rounded-full border-[2.5px] border-ink leading-none whitespace-nowrap shadow-[3px_3px_0_var(--ink)] select-none",
        size === "md"
          ? "size-[72px] text-[36px] tracking-[-0.2em]"
          : "size-[88px] text-[44px] tracking-[-0.2em]",
        className,
      )}
      style={{ backgroundColor: brandColor(brand) }}
    >
      {/* Отрицательный трекинг сдвигает пару эмодзи влево; отступ возвращает её в центр. */}
      <span className="pr-[0.2em]">{emoji}</span>
    </span>
  );
}
