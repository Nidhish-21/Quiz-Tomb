import * as React from "react";
import { cn } from "@/lib/utils";

export interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: "glass" | "raised" | "flat";
  interactive?: boolean;
}

export function Card({
  className,
  variant = "glass",
  interactive = false,
  ...props
}: CardProps) {
  return (
    <div
      className={cn(
        variant === "glass" && "surface",
        variant === "raised" && "surface-raised",
        variant === "flat" && "rounded-card border border-mist-100/10 bg-arena-900/70",
        interactive &&
          "transition-all duration-300 hover:-translate-y-1 hover:border-flux-400/40 hover:shadow-[0_30px_70px_-40px_rgba(167,139,250,0.55)]",
        "p-5 sm:p-6",
        className,
      )}
      {...props}
    />
  );
}

export function CardHeader({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("mb-4 flex items-start justify-between gap-4", className)} {...props} />;
}

export function CardTitle({
  className,
  as: Tag = "h3",
  ...props
}: React.HTMLAttributes<HTMLHeadingElement> & { as?: "h1" | "h2" | "h3" | "h4" }) {
  return (
    <Tag
      className={cn("font-display text-lg leading-tight font-semibold text-mist-100", className)}
      {...props}
    />
  );
}

export function CardDescription({ className, ...props }: React.HTMLAttributes<HTMLParagraphElement>) {
  return <p className={cn("text-sm leading-relaxed text-mist-400", className)} {...props} />;
}

export function CardContent({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("space-y-4", className)} {...props} />;
}

export function CardFooter({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("mt-5 flex flex-wrap items-center gap-3", className)} {...props} />;
}