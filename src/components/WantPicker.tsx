import { Button } from "@/components/ui/button";
import { copy } from "@/lib/copy";
import { CATEGORIES } from "@/lib/filters";

interface WantPickerProps {
  /** Выбранные типы еды: те же, что в блоке фильтров ниже. */
  categories: readonly string[];
  onToggle: (category: string) => void;
}

const LABEL_ID = "want-label";

/** «Что хочу»: типы еды в форме подбора, над кнопкой «Подобрать». Ничего не выбрано — значит, что угодно. */
export function WantPicker({ categories, onToggle }: WantPickerProps) {
  return (
    <div role="group" aria-labelledby={LABEL_ID} className="flex flex-col gap-2">
      <p id={LABEL_ID} className="font-semibold">
        {copy.want.label}{" "}
        <span className="text-sm font-normal text-muted-foreground">· {copy.want.hint}</span>
      </p>
      <div className="flex flex-wrap gap-2">
        {CATEGORIES.map((category) => (
          <Button
            key={category}
            type="button"
            variant="outline"
            size="sm"
            aria-pressed={categories.includes(category)}
            onClick={() => onToggle(category)}
          >
            {copy.filters.categories[category]}
          </Button>
        ))}
      </div>
    </div>
  );
}
