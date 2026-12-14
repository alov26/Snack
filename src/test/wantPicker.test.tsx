import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { expect, it, vi } from "vitest";

import { BudgetForm } from "@/components/BudgetForm";
import { CatalogFilters } from "@/components/CatalogFilters";
import { WantPicker } from "@/components/WantPicker";
import { copy } from "@/lib/copy";
import { toggleItem } from "@/lib/filters";

function Harness({ onSubmit = () => {} }: { onSubmit?: () => void }) {
  const [categories, setCategories] = useState<string[]>([]);
  return (
    <BudgetForm
      value="300"
      invalid={false}
      onChange={() => {}}
      onSubmit={onSubmit}
      onPick={() => {}}
      want={
        <WantPicker
          categories={categories}
          onToggle={(value) => setCategories((current) => toggleItem(current, value))}
        />
      }
    />
  );
}

it("«Что хочу» стоит над кнопкой «Подобрать» и разрешает выбрать несколько типов", () => {
  render(<Harness />);

  const group = screen.getByRole("group", { name: new RegExp(copy.want.label) });
  const submit = screen.getByRole("button", { name: copy.catalog.submit });
  // Группа раньше кнопки в порядке документа: человек видит её до нажатия.
  expect(group.compareDocumentPosition(submit) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

  const burgers = screen.getByRole("button", { name: copy.filters.categories.burgers });
  const drinks = screen.getByRole("button", { name: copy.filters.categories.drinks });
  expect(burgers).toHaveAttribute("aria-pressed", "false");

  fireEvent.click(burgers);
  fireEvent.click(drinks);
  expect(burgers).toHaveAttribute("aria-pressed", "true");
  expect(drinks).toHaveAttribute("aria-pressed", "true");

  // Повторное нажатие снимает выбор.
  fireEvent.click(burgers);
  expect(burgers).toHaveAttribute("aria-pressed", "false");
  expect(drinks).toHaveAttribute("aria-pressed", "true");
});

it("выбор типа не отправляет форму", () => {
  const onSubmit = vi.fn();
  render(<Harness onSubmit={onSubmit} />);
  fireEvent.click(screen.getByRole("button", { name: copy.filters.categories.pizza }));
  expect(onSubmit).not.toHaveBeenCalled();
});

function renderFilters(props: { resettableCount: number; stationKept: boolean }) {
  render(
    <CatalogFilters
      query=""
      onQueryChange={() => {}}
      categories={[]}
      onToggleCategory={() => {}}
      brands={[]}
      selectedBrands={[]}
      hiddenBrands={[]}
      onToggleBrand={() => {}}
      onToggleHidden={() => {}}
      soon={false}
      onToggleSoon={() => {}}
      activeCount={props.resettableCount + (props.stationKept ? 1 : 0)}
      resettableCount={props.resettableCount}
      stationKept={props.stationKept}
      onReset={() => {}}
    />,
  );
}

it("кнопка «Сбросить фильтры» не показывается, если активна только станция метро", () => {
  renderFilters({ resettableCount: 0, stationKept: true });
  expect(screen.queryByRole("button", { name: /Сбросить фильтры/ })).not.toBeInTheDocument();
});

it("при активной станции кнопка сброса говорит, что станция останется", () => {
  renderFilters({ resettableCount: 2, stationKept: true });
  expect(
    screen.getByRole("button", { name: copy.filters.resetKeepStation }),
  ).toBeInTheDocument();
});

it("без станции кнопка сброса называется как раньше", () => {
  renderFilters({ resettableCount: 1, stationKept: false });
  expect(screen.getByRole("button", { name: copy.filters.reset })).toBeInTheDocument();
});
