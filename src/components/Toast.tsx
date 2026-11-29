import { CircleAlert, CircleCheck, X } from "lucide-react";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

import { Button } from "@/components/ui/button";
import { copy } from "@/lib/copy";
import { iconProps } from "@/lib/icons";

type ToastKind = "success" | "error";

interface ToastAction {
  label: string;
  onClick: () => void;
}

interface ToastInput {
  kind: ToastKind;
  message: string;
  action?: ToastAction;
}

interface ToastItem extends ToastInput {
  id: number;
}

interface ToastContextValue {
  show: (toast: ToastInput) => void;
}

const SUCCESS_MS = 3000;
const ERROR_MS = 8000;

const ToastContext = createContext<ToastContextValue | null>(null);

export function useToast(): ToastContextValue {
  const context = useContext(ToastContext);
  if (!context) throw new Error("useToast must be used inside ToastProvider");
  return context;
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [current, setCurrent] = useState<ToastItem | null>(null);
  const counter = useRef(0);
  const timer = useRef<number | null>(null);

  const clearTimer = useCallback(() => {
    if (timer.current !== null) {
      window.clearTimeout(timer.current);
      timer.current = null;
    }
  }, []);

  const dismiss = useCallback(() => {
    clearTimer();
    setCurrent(null);
  }, [clearTimer]);

  const show = useCallback(
    (toast: ToastInput) => {
      clearTimer();
      counter.current += 1;
      setCurrent({ ...toast, id: counter.current });
      timer.current = window.setTimeout(
        () => setCurrent(null),
        toast.kind === "success" && !toast.action ? SUCCESS_MS : ERROR_MS,
      );
    },
    [clearTimer],
  );

  useEffect(() => clearTimer, [clearTimer]);

  const value = useMemo(() => ({ show }), [show]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed inset-x-4 bottom-[calc(1rem+var(--bottom-bar,0px))] z-50 flex justify-center"
      >
        {current ? (
          <div
            key={current.id}
            role={current.kind === "error" ? "alert" : "status"}
            className={`sticker pointer-events-auto flex w-full max-w-md flex-wrap items-center gap-x-3 gap-y-2 rounded-2xl py-2 pr-2 pl-4 ${
              current.kind === "error" ? "bg-card" : "bg-mint"
            }`}
          >
            {current.kind === "error" ? (
              <CircleAlert {...iconProps} className="size-6 shrink-0 text-error" />
            ) : (
              <CircleCheck {...iconProps} className="size-6 shrink-0" />
            )}
            <p className="min-w-0 flex-1 basis-40 font-semibold">{current.message}</p>
            <div className="ml-auto flex items-center gap-1">
              {current.action ? (
                <Button
                  size="sm"
                  variant={current.kind === "success" ? "outline" : "default"}
                  onClick={() => {
                    const action = current.action;
                    dismiss();
                    action?.onClick();
                  }}
                >
                  {current.action.label}
                </Button>
              ) : null}
              <Button variant="ghost" size="icon" aria-label={copy.toast.close} onClick={dismiss}>
                <X {...iconProps} />
              </Button>
            </div>
          </div>
        ) : null}
      </div>
    </ToastContext.Provider>
  );
}
