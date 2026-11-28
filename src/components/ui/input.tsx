import * as React from "react";
import { cn } from "@/lib/utils";

const fieldBase =
  "w-full rounded-2xl border border-mist-100/15 bg-arena-950/60 px-4 text-mist-100 " +
  "placeholder:text-mist-400/60 transition-colors duration-200 " +
  "focus:border-lime-400/70 focus:outline-none focus:ring-2 focus:ring-lime-400/25 " +
  "disabled:opacity-50";

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  hint?: string;
  error?: string | null;
  right?: React.ReactNode;
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(function Input(
  { className, hint, error, right, id, ...props },
  ref,
) {
  const generatedId = React.useId();
  const inputId = id ?? generatedId;
  return (
    <div className="w-full">
      <div className="relative">
        <input
          ref={ref}
          id={inputId}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${inputId}-error` : undefined}
          className={cn(fieldBase, "h-12", right && "pr-12", error && "border-coral-500/70", className)}
          {...props}
        />
        {right ? (
          <div className="absolute inset-y-0 right-1.5 flex items-center">{right}</div>
        ) : null}
      </div>
      {error ? (
        <p id={`${inputId}-error`} className="mt-1.5 text-xs text-coral-500">
          {error}
        </p>
      ) : hint ? (
        <p className="mt-1.5 text-xs text-mist-400">{hint}</p>
      ) : null}
    </div>
  );
});

export interface TextareaProps
  extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  hint?: string;
  error?: string | null;
}

export const Textarea = React.forwardRef<HTMLTextAreaElement, TextareaProps>(
  function Textarea({ className, hint, error, id, ...props }, ref) {
    const generatedId = React.useId();
    const areaId = id ?? generatedId;
    return (
      <div className="w-full">
        <textarea
          ref={ref}
          id={areaId}
          aria-invalid={error ? true : undefined}
          className={cn(
            fieldBase,
            "min-h-24 py-3 leading-relaxed",
            error && "border-coral-500/70",
            className,
          )}
          {...props}
        />
        {hint ? <p className="mt-1.5 text-xs text-mist-400">{hint}</p> : null}
      </div>
    );
  },
);

export interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  hint?: string;
}

export const Select = React.forwardRef<HTMLSelectElement, SelectProps>(function Select(
  { className, hint, id, children, ...props },
  ref,
) {
  const generatedId = React.useId();
  const selectId = id ?? generatedId;
  return (
    <div className="w-full">
      <div className="relative">
        <select
          ref={ref}
          id={selectId}
          className={cn(fieldBase, "h-12 appearance-none pr-10", className)}
          {...props}
        >
          {children}
        </select>
        <svg
          aria-hidden
          viewBox="0 0 24 24"
          className="pointer-events-none absolute top-1/2 right-3.5 h-4 w-4 -translate-y-1/2 text-mist-400"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
        >
          <path d="m6 9 6 6 6-6" />
        </svg>
      </div>
      {hint ? <p className="mt-1.5 text-xs text-mist-400">{hint}</p> : null}
    </div>
  );
});

export interface SwitchProps {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  label: string;
  className?: string;
}

export function Switch({ checked, onCheckedChange, label, className }: SwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onCheckedChange(!checked)}
      className={cn(
        "relative h-7 w-12 rounded-full border transition-colors duration-200",
        checked ? "border-lime-400/60 bg-lime-400/80" : "border-mist-100/20 bg-arena-950/70",
        className,
      )}
    >
      <span
        className={cn(
          "absolute top-1 h-5 w-5 rounded-full transition-all duration-200",
          checked ? "left-6 bg-arena-950" : "left-1 bg-mist-400",
        )}
      />
    </button>
  );
}