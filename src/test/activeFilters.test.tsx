import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { ActiveFilters } from "@/components/ActiveFilters";

describe("ActiveFilters", () => {
  it("ничего не показывает, пока фильтры не выбраны", () => {
    const { container } = render(<ActiveFilters labels={[]} keepsStation={false} onReset={vi.fn()} />);
    expect(container).toBeEmptyDOMElement();
  });

  it("показывает выбранное и сбрасывает по кнопке", () => {
    const onReset = vi.fn();
    render(<ActiveFilters labels={["🍔 Бургеры", "🥤 Напитки и десерты"]} keepsStation={false} onReset={onReset} />);
    expect(screen.getByText("🍔 Бургеры")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Сбросить фильтры" }));
    expect(onReset).toHaveBeenCalledTimes(1);
  });

  it("предупреждает, что станция остаётся", () => {
    render(<ActiveFilters labels={["🍔 Бургеры"]} keepsStation onReset={vi.fn()} />);
    expect(screen.getByRole("button", { name: "Сбросить фильтры (станция остаётся)" })).toBeInTheDocument();
  });
});
