import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { expect, it, vi } from "vitest";

import { MetroPicker } from "@/components/MetroPicker";
import { metroCatalog } from "@/lib/api/metroCatalog";
import type { MetroStation } from "@/lib/api";

it("browses stations, searches by name, selects the intended line and clears the selection", () => {
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  const scroll = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "scrollIntoView");
  Object.defineProperty(HTMLElement.prototype, "scrollIntoView", {
    configurable: true,
    value() {},
  });

  function Harness() {
    const [selected, setSelected] = useState<MetroStation>();
    return (
      <MetroPicker
        stations={metroCatalog.stations}
        selected={selected}
        loading={false}
        failed={false}
        onSelect={setSelected}
        onRetry={() => {}}
      />
    );
  }

  try {
    render(<Harness />);
    const open = () =>
      fireEvent.click(screen.getByRole("button", { name: /Станция метро или МЦК/ }));
    open();
    expect(screen.getAllByRole("option")).toHaveLength(309);
    const input = screen.getByRole("combobox");
    fireEvent.change(input, { target: { value: "РИЖСК" } });
    expect(screen.getAllByRole("option")).toHaveLength(2);
    fireEvent.click(screen.getByRole("option", { name: /Рижская.*Большая кольцевая/ }));
    expect(
      screen.getByRole("button", { name: /Станция метро или МЦК.*Рижская.*Большая кольцевая/ }),
    ).toBeVisible();
    open();
    fireEvent.change(screen.getByRole("combobox"), { target: { value: "несуществующая станция" } });
    expect(screen.getByText("Станции с таким названием нет")).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Без станции" }));
    expect(
      screen.getByRole("button", { name: /Станция метро или МЦК.*Без станции/ }),
    ).toBeVisible();
  } finally {
    if (scroll) Object.defineProperty(HTMLElement.prototype, "scrollIntoView", scroll);
    else Reflect.deleteProperty(HTMLElement.prototype, "scrollIntoView");
    vi.unstubAllGlobals();
  }
});
