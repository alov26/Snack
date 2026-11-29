const CARD_COUNT = [0, 1, 2, 3, 4, 5];

function Bar({ className }: { className: string }) {
  return <div className={`rounded-full bg-ink/10 ${className}`} />;
}

export function OfferCardSkeleton() {
  return (
    <div className="sticker flex flex-col gap-3 rounded-[20px] bg-card p-4" aria-hidden="true">
      <div className="flex items-center justify-between gap-3">
        <Bar className="h-7 w-20" />
        <Bar className="h-4 w-24" />
      </div>
      <Bar className="h-6 w-3/4" />
      <Bar className="h-4 w-full" />
      <Bar className="h-4 w-2/3" />
      <div className="flex items-end justify-between gap-3 pt-2">
        <div className="h-11 w-28 -rotate-3 rounded-2xl border-[2.5px] border-ink bg-ink/10" />
        <Bar className="h-4 w-20" />
      </div>
      <div className="flex gap-2 pt-1">
        <div className="h-11 flex-1 rounded-full border-[2.5px] border-ink bg-ink/10" />
        <div className="h-11 flex-1 rounded-full border-[2.5px] border-ink bg-ink/10" />
      </div>
    </div>
  );
}

/** Шесть заглушек в форме карточек. */
export function OfferGridSkeleton({ label }: { label: string }) {
  return (
    <div role="status">
      <span className="sr-only">{label}</span>
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {CARD_COUNT.map((index) => (
          <OfferCardSkeleton key={index} />
        ))}
      </div>
    </div>
  );
}

export function OfferPageSkeleton({ label }: { label: string }) {
  return (
    <div role="status">
      <span className="sr-only">{label}</span>
      <div
        className="sticker flex flex-col gap-5 rounded-[20px] bg-card p-5 sm:p-8"
        aria-hidden="true"
      >
        <Bar className="h-7 w-24" />
        <Bar className="h-12 w-4/5" />
        <div className="h-16 w-44 -rotate-3 rounded-2xl border-[2.5px] border-ink bg-ink/10" />
        <Bar className="h-4 w-1/2" />
        <Bar className="h-4 w-full" />
        <Bar className="h-4 w-5/6" />
        <Bar className="h-4 w-2/3" />
        <div className="flex flex-wrap gap-3 pt-2">
          <div className="h-11 w-40 rounded-full border-[2.5px] border-ink bg-ink/10" />
          <div className="h-11 w-64 rounded-full border-[2.5px] border-ink bg-ink/10" />
        </div>
      </div>
    </div>
  );
}
