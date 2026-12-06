import { Check, ChevronDown, TrainFront } from "lucide-react";
import { useId, useState } from "react";

import { Button } from "@/components/ui/button";
import {
  Command,
  CommandEmpty,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import type { MetroStation } from "@/lib/api";
import { copy } from "@/lib/copy";
import { iconProps } from "@/lib/icons";
import { normalizeStationSearch } from "@/lib/metro";

interface MetroPickerProps {
  stations: readonly MetroStation[];
  selected: MetroStation | undefined;
  loading: boolean;
  failed: boolean;
  onSelect: (station: MetroStation | undefined) => void;
  onRetry: () => void;
}

export function MetroPicker({
  stations,
  selected,
  loading,
  failed,
  onSelect,
  onRetry,
}: MetroPickerProps) {
  const labelId = useId();
  const valueId = useId();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const needle = normalizeStationSearch(query);
  const matches = stations.filter((station) =>
    normalizeStationSearch(station.name).includes(needle),
  );

  const pick = (station: MetroStation | undefined) => {
    onSelect(station);
    setOpen(false);
  };

  return (
    <div className="flex min-w-0 flex-col gap-2">
      <span id={labelId} className="font-semibold">
        {copy.metro.label}
      </span>
      <Popover
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
          if (next) setQuery("");
        }}
      >
        <PopoverTrigger asChild>
          <Button
            type="button"
            variant="outline"
            aria-labelledby={`${labelId} ${valueId}`}
            className="h-14 w-full justify-start gap-2 rounded-2xl bg-card px-3 text-left sm:px-4"
          >
            <TrainFront {...iconProps} aria-hidden="true" />
            <span id={valueId} className="min-w-0 flex-1 truncate">
              {selected ? `${selected.name} · ${selected.line}` : copy.metro.any}
            </span>
            <ChevronDown {...iconProps} aria-hidden="true" />
          </Button>
        </PopoverTrigger>
        <PopoverContent
          aria-label={copy.metro.stations}
          align="start"
          className="sticker w-[min(320px,calc(100vw-32px))] rounded-2xl border-ink bg-card p-1"
        >
          {loading ? (
            <p role="status" className="px-3 py-2 text-sm">
              {copy.metro.loading}
            </p>
          ) : failed ? (
            <div className="space-y-2 px-3 py-2 text-sm">
              <p role="alert">{copy.metro.error}</p>
              <Button type="button" size="sm" variant="outline" onClick={onRetry}>
                {copy.common.retry}
              </Button>
            </div>
          ) : (
            <Command shouldFilter={false} label={copy.metro.stations} className="bg-card">
              <CommandInput
                aria-label={copy.metro.search}
                placeholder={copy.metro.search}
                value={query}
                onValueChange={setQuery}
              />
              <CommandList className="h-60 max-h-[40vh] overscroll-contain p-1">
                <CommandEmpty>{copy.metro.noMatches}</CommandEmpty>
                {matches.map((station) => (
                  <CommandItem key={station.id} value={station.id} onSelect={() => pick(station)}>
                    <span
                      aria-hidden="true"
                      className="size-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: station.color }}
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold">{station.name}</span>
                      <span className="block text-xs text-muted-foreground">{station.line}</span>
                    </span>
                    {station.id === selected?.id ? (
                      <Check {...iconProps} aria-hidden="true" />
                    ) : null}
                  </CommandItem>
                ))}
              </CommandList>
            </Command>
          )}
          <div className="border-t border-ink/15 p-1">
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="w-full justify-start"
              onClick={() => pick(undefined)}
            >
              {copy.metro.any}
              {selected === undefined ? <Check {...iconProps} aria-hidden="true" /> : null}
            </Button>
          </div>
        </PopoverContent>
      </Popover>
    </div>
  );
}
