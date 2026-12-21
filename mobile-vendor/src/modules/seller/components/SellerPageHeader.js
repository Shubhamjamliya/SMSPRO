import { Div, H1, P, Section } from "@/dom/elements";
import React from "react";
import { useLocation, matchPath } from "@/dom/router";
import { cn } from "@/lib/utils";
import { sellerNavItems } from "@/modules/seller/config/navItems";

/** Icon of the nav section this page belongs to (exact match first, then the closest parent path). */
const resolveNavIcon = (pathname) => {
  const exact = sellerNavItems.find((item) =>
    matchPath({ path: item.path, end: true }, pathname),
  );
  if (exact) return exact.icon;
  const parent = sellerNavItems
    .filter((item) => !item.end && pathname.startsWith(`${item.path}/`))
    .sort((a, b) => b.path.length - a.path.length)[0];
  return parent?.icon || null;
};

/**
 * Page title section for seller pages: icon tile, title + badge, description,
 * and optional actions (right on desktop, below on mobile).
 */
const SellerPageHeader = ({
  title,
  description,
  badge,
  actions,
  icon,
  className,
}) => {
  const location = useLocation();
  const Icon = icon || resolveNavIcon(location.pathname);

  return (
    <Section
      className={cn(
        "relative overflow-hidden rounded-2xl border border-primary/10 bg-gradient-to-br from-white via-white to-primary/10 p-4 shadow-sm",
        className,
      )}>
      <Div
        aria-hidden="true"
        className="pointer-events-none absolute -right-12 -top-16 h-40 w-40 rounded-full bg-primary/10 blur-2xl"
      />
      <Div className="relative flex flex-col gap-4">
        <Div className="flex min-w-0 items-start gap-3">
          {Icon && (
            <Div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary text-white shadow-md shadow-primary/25">
              <Icon className="h-5 w-5" />
            </Div>
          )}
          <Div className="min-w-0">
            <Div className="flex flex-wrap items-center gap-2">
              <H1 className="text-xl font-black tracking-tight text-slate-900">
                {title}
              </H1>
              {badge}
            </Div>
            {description && (
              <P className="mt-1 text-xs font-medium text-slate-600">
                {description}
              </P>
            )}
          </Div>
        </Div>
        {actions && (
          <Div className="flex min-w-0 flex-wrap items-center gap-2">
            {actions}
          </Div>
        )}
      </Div>
    </Section>
  );
};

export default SellerPageHeader;
