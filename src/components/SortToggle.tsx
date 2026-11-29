import { ArrowDownWideNarrow, ArrowUpNarrowWide } from "lucide-react";

import { Button } from "@/components/ui/button";
import type { SortOrder } from "@/lib/api";
import { copy } from "@/lib/copy";
import { iconProps } from "@/lib/icons";

interface SortToggleProps {
  value: SortOrder;
  onChange: (value: SortOrder) => void;
}

export function SortToggle({ value, onChange }: SortToggleProps) {
  return (
    <div role="group" aria-label={copy.catalog.sortLabel} className="flex flex-wrap gap-2">
      <Button
        size="sm"
        variant={value === "price_asc" ? "default" : "outline"}
        aria-pressed={value === "price_asc"}
        onClick={() => onChange("price_asc")}
      >
        <ArrowUpNarrowWide {...iconProps} />
        {copy.catalog.sortAsc}
      </Button>
      <Button
        size="sm"
        variant={value === "price_desc" ? "default" : "outline"}
        aria-pressed={value === "price_desc"}
        onClick={() => onChange("price_desc")}
      >
        <ArrowDownWideNarrow {...iconProps} />
        {copy.catalog.sortDesc}
      </Button>
    </div>
  );
}
