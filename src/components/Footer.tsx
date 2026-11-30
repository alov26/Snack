import { MapPin } from "lucide-react";

import { CITY_LABEL, isCityKnown } from "@/lib/config";
import { copy } from "@/lib/copy";
import { iconProps } from "@/lib/icons";

export function Footer() {
  return (
    <footer className="mt-16 border-t-[2.5px] border-ink bg-paper">
      <div className="mx-auto flex max-w-[1120px] flex-col gap-3 px-4 py-8 text-sm text-muted-foreground">
        <p className="max-w-2xl">{copy.footer.disclaimer}</p>
        <p className="font-semibold text-ink">{copy.footer.credit}</p>
        {isCityKnown(CITY_LABEL) ? (
          <p className="inline-flex items-center gap-1.5 font-semibold text-ink">
            <MapPin {...iconProps} className="size-4 shrink-0" />
            {copy.footer.city}: {CITY_LABEL}
          </p>
        ) : null}
      </div>
    </footer>
  );
}
