"use client";

import * as React from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { CircleCheck, CircleX, Info, TriangleAlert } from "lucide-react";

export type ToastTone = "success" | "error" | "info" | "warning";

export interface Toast {
  id: string;
  title: string;
  description?: string;
  tone: ToastTone;
}

export interface ToastInput {
  title: string;
  description?: string;
  tone?: ToastTone;
}

interface ToastContextValue {
  toasts: Toast[];
  toast: (input: ToastInput) => void;
  dismiss: (id: string) => void;
}

const ToastContext = React.createContext<ToastContextValue | null>(null);

const icons: Record<ToastTone, React.ReactNode> = {
  success: <CircleCheck className="h-5 w-5 text-lime-400" />,
  error: <CircleX className="h-5 w-5 text-coral-500" />,
  info: <Info className="h-5 w-5 text-mist-400" />,
  warning: <TriangleAlert className="h-5 w-5 text-saffron-500" />,
};

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = React.useState<Toast[]>([]);

  const dismiss = React.useCallback((id: string) => {
    setToasts((current) => current.filter((item) => item.id !== id));
  }, []);

  const toast = React.useCallback<ToastContextValue["toast"]>(({ title, description, tone = "info" }) => {
    const id = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((current) => [...current.slice(-2), { id, title, description, tone }]);
    window.setTimeout(() => dismiss(id), 4600);
  }, [dismiss]);

  const value = React.useMemo<ToastContextValue>(
    () => ({ toasts, toast, dismiss }),
    [toasts, toast, dismiss],
  );

  return <ToastContext.Provider value={value}>{children}</ToastContext.Provider>;
}

/** Renders the live toast region. Must sit inside <ToastProvider>. */
export function Toaster() {
  const context = React.useContext(ToastContext);
  const reduced = useReducedMotion();
  const toasts = context?.toasts ?? [];

  return (
    <div
      aria-live="polite"
      aria-atomic="true"
      className="pointer-events-none fixed inset-x-0 bottom-4 z-[60] flex flex-col items-center gap-2 px-4 sm:inset-x-auto sm:right-6 sm:bottom-6 sm:items-end sm:px-0"
    >
      <AnimatePresence>
        {toasts.map((item) => (
          <motion.div
            key={item.id}
            layout
            initial={{ opacity: 0, y: reduced ? 0 : 10, scale: reduced ? 1 : 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: reduced ? 0 : 6, scale: reduced ? 1 : 0.98 }}
            transition={{ duration: reduced ? 0 : 0.18 }}
            className="pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-2xl border border-mist-100/15 bg-arena-900/95 p-3.5 shadow-[0_24px_60px_-30px_rgba(0,0,0,0.9)] backdrop-blur"
          >
            <span className="mt-0.5 shrink-0">{icons[item.tone]}</span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium text-mist-100">{item.title}</p>
              {item.description ? (
                <p className="mt-0.5 text-xs leading-relaxed text-mist-400">{item.description}</p>
              ) : null}
            </div>
            <button
              type="button"
              onClick={() => context?.dismiss(item.id)}
              className="rounded-full p-1 text-mist-400 transition-colors hover:bg-arena-800 hover:text-mist-100"
              aria-label="Dismiss notification"
            >
              <span aria-hidden className="text-xs">
                ✕
              </span>
            </button>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}

export function useToast() {
  const context = React.useContext(ToastContext);
  if (!context) throw new Error("useToast must be used inside <ToastProvider>");
  return context;
}