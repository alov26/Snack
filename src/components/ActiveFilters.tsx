import { Button } from "@/components/ui/button";
import { copy } from "@/lib/copy";

interface ActiveFiltersProps {
  /** Подписи выбранных фильтров: типы еды, сети, «Скоро закончится», запрос. */
  labels: readonly string[];
  /** Выбрана станция метро: она при сбросе остаётся. */
  keepsStation: boolean;
  onReset: () => void;
}

/** Строка активных фильтров с кнопкой «Сбросить»; без выбранных фильтров не показывается. */
export function ActiveFilters({ labels, keepsStation, onReset }: ActiveFiltersProps) {
  if (labels.length === 0) return null;
  return (
    <div
      role="group"
      aria-label={copy.filters.activeLabel}
      className="-mt-2 flex flex-wrap items-center gap-2"
    >
      <span className="text-sm font-semibold">{copy.filters.activeLabel}:</span>
      <ul className="flex flex-wrap items-center gap-2">
        {labels.map((label) => (
          <li
            key={label}
            className="rounded-full border-2 border-ink bg-card px-3 py-1 text-sm font-semibold text-ink"
          >
            {label}
          </li>
        ))}
      </ul>
      <Button type="button" variant="outline" size="sm" onClick={onReset}>
        {keepsStation ? copy.filters.resetKeepMetro : copy.filters.reset}
      </Button>
    </div>
  );
}
