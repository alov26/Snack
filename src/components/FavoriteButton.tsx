import { Check, Heart, LoaderCircle, Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { useFavoriteToggle } from "@/hooks/useFavoriteToggle";
import type { Offer } from "@/lib/api";
import { copy } from "@/lib/copy";
import { iconProps } from "@/lib/icons";

interface FavoriteButtonProps {
  offer: Offer;
  searchId?: string | undefined;
  /** toggle — «В избранное» / «Сохранено»; remove — «Убрать» на странице избранного. */
  mode?: "toggle" | "remove";
  size?: "sm" | "default" | "icon";
  description?: string;
  className?: string;
}

export function FavoriteButton({
  offer,
  searchId,
  mode = "toggle",
  size = "sm",
  description,
  className,
}: FavoriteButtonProps) {
  const favorite = useFavoriteToggle(offer, searchId);
  const spinner = <LoaderCircle {...iconProps} className="animate-spin" />;

  if (mode === "remove") {
    return (
      <Button
        variant="outline"
        size={size}
        className={className}
        disabled={favorite.isPending}
        onClick={favorite.remove}
      >
        {favorite.isRemoving ? spinner : <Trash2 {...iconProps} />}
        {favorite.isRemoving ? copy.card.removing : copy.card.remove}
      </Button>
    );
  }

  let label: string = favorite.isSaved ? copy.card.saved : copy.card.save;
  if (favorite.isAdding) label = copy.card.saving;
  if (favorite.isRemoving) label = copy.card.removing;

  return (
    <Button
      variant={favorite.isSaved ? "mint" : "default"}
      size={size}
      className={className}
      aria-pressed={favorite.isSaved}
      aria-label={description ? copy.card.favoriteWithDescription(label, description) : undefined}
      title={size === "icon" ? label : undefined}
      disabled={favorite.isPending}
      onClick={favorite.toggle}
    >
      {favorite.isPending ? (
        spinner
      ) : favorite.isSaved ? (
        <Check {...iconProps} />
      ) : (
        <Heart {...iconProps} />
      )}
      {size === "icon" ? <span className="sr-only">{label}</span> : label}
    </Button>
  );
}
