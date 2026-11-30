import { Search } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { BUDGET_CHIPS } from "@/lib/config";
import { copy } from "@/lib/copy";
import { iconProps } from "@/lib/icons";

interface BudgetFormProps {
  value: string;
  invalid: boolean;
  onChange: (value: string) => void;
  onSubmit: () => void;
  onPick: (amount: number) => void;
}

const INPUT_ID = "budget-input";
const ERROR_ID = "budget-error";

export function BudgetForm({ value, invalid, onChange, onSubmit, onPick }: BudgetFormProps) {
  // Ошибка появляется после ухода из поля или нажатия кнопки, а не пока человек перепечатывает сумму.
  const [touched, setTouched] = useState(false);
  useEffect(() => {
    if (!invalid) setTouched(false);
  }, [invalid]);
  const showError = invalid && touched;

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setTouched(true);
    onSubmit();
  };

  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-3">
      <label htmlFor={INPUT_ID} className="font-semibold">
        {copy.catalog.budgetLabel}
      </label>
      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="relative min-w-0 sm:flex-1">
          <input
            id={INPUT_ID}
            type="text"
            inputMode="numeric"
            autoComplete="off"
            value={value}
            onChange={(event) => onChange(event.target.value)}
            onBlur={() => setTouched(true)}
            aria-invalid={showError}
            aria-describedby={showError ? ERROR_ID : undefined}
            className="sticker h-14 w-full rounded-2xl bg-card pr-12 pl-4 font-display text-2xl font-bold text-ink"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 right-4 -translate-y-1/2 font-display text-2xl font-bold"
          >
            {copy.catalog.budgetSuffix}
          </span>
        </div>
        <Button type="submit" variant="pink" size="lg" className="h-14 w-full sm:w-auto">
          <Search {...iconProps} />
          {copy.catalog.submit}
        </Button>
      </div>
      {showError ? (
        <p
          id={ERROR_ID}
          role="alert"
          className="w-fit rounded-xl border-2 border-error bg-card px-3 py-1 font-semibold text-error"
        >
          {copy.catalog.budgetError}
        </p>
      ) : null}
      <div role="group" aria-label={copy.catalog.quickLabel} className="flex flex-wrap gap-2">
        {BUDGET_CHIPS.map((amount) => (
          <Button
            key={amount}
            type="button"
            variant="outline"
            size="sm"
            aria-pressed={value.trim() === String(amount)}
            onClick={() => onPick(amount)}
          >
            {copy.catalog.chip(amount)}
          </Button>
        ))}
      </div>
    </form>
  );
}
