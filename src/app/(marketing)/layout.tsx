import type { ReactNode } from "react";
import { SiteHeader } from "@/components/layout/site-header";
import { SiteFooter } from "@/components/layout/site-footer";

export default function MarketingLayout({ children }: { children: ReactNode }) {
  return (
    <div className="relative flex min-h-dvh flex-col overflow-x-hidden">
      <SiteHeader />
      <main id="main" className="flex-1 min-w-0">
        {children}
      </main>
      <SiteFooter />
    </div>
  );
}