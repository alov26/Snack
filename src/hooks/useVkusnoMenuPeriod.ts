import { useEffect, useState } from "react";

import { getVkusnoMenuClock } from "@/lib/vkusnoMenu";

export function useVkusnoMenuPeriod() {
  const [period, setPeriod] = useState(() => getVkusnoMenuClock().period);

  useEffect(() => {
    let timer: number | undefined;
    const update = () => {
      window.clearTimeout(timer);
      const clock = getVkusnoMenuClock();
      setPeriod(clock.period);
      timer = window.setTimeout(update, clock.millisecondsToSwitch);
    };

    update();
    document.addEventListener("visibilitychange", update);
    window.addEventListener("focus", update);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", update);
      window.removeEventListener("focus", update);
    };
  }, []);

  return period;
}
