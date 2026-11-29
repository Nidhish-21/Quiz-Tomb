import * as React from "react";
import { cn } from "@/lib/utils";

const variants = {
  primary:
    "bg-gradient-flux text-white shadow-glow-flux hover:brightness-[1.08] font-semibold",
  secondary:
    "surface-raised text-mist-100 hover:border-flux-400/70 hover:text-white",
  outline:
    "border border-mist-100/25 text-mist-100 hover:border-flux-400 hover:text-flux-400 bg-transparent",
  ghost: "text-mist-400 hover:text-mist-100 hover:bg-arena-800/60",
  danger: "bg-coral-500 text-white hover:bg-coral-400 font-semibold",
  saffron: "bg-saffron-500 text-arena-950 hover:bg-saffron-400 font-semibold",
} as const;

const sizes = {
  sm: "h-9 px-3.5 text-sm gap-1.5",
  md: "h-11 px-5 text-[0.95rem] gap-2",
  lg: "h-14 px-7 text-base gap-2.5",
  icon: "h-10 w-10",
} as const;

export type ButtonVariant = keyof typeof variants;
export type ButtonSize = keyof typeof sizes;

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  function Button(
    { className, variant = "primary", size = "md", loading = false, children, disabled, ...props },
    ref,
  ) {
    return (
      <button
        ref={ref}
        disabled={disabled || loading}
        aria-busy={loading || undefined}
        className={cn(
          "btn-sheen relative inline-flex select-none items-center justify-center rounded-full",
          "transition-all duration-200 active:scale-[0.985]",
          "disabled:pointer-events-none disabled:opacity-45",
          variants[variant],
          sizes[size],
          className,
        )}
        {...props}
      >
        {loading ? (
          <span
            aria-hidden
            className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent"
          />
        ) : null}
        <span className={cn("inline-flex items-center", loading && "sr-only")}>
          {children}
        </span>
      </button>
    );
  },
);