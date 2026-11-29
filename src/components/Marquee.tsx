import { copy } from "@/lib/copy";

const REPEATS = [0, 1, 2, 3];

/** Декоративная бегущая строка; при prefers-reduced-motion стоит на месте. */
export function Marquee() {
  const line = copy.marquee.map((word) => `${word} ${copy.marqueeSeparator}`).join(" ");
  return (
    <div
      aria-hidden="true"
      className="hidden overflow-hidden border-b-[2.5px] border-ink bg-pink sm:block"
    >
      <div className="marquee-track py-2 font-display text-xs font-bold tracking-wide uppercase">
        {[0, 1].map((half) => (
          <div key={half} className="flex shrink-0">
            {REPEATS.map((index) => (
              <span key={index} className="pr-2 whitespace-nowrap">
                {line}
              </span>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
