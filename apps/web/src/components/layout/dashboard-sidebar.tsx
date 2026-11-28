"use client";

import { Menu, PanelLeftClose, PanelLeftOpen, X } from "lucide-react";
import Link from "next/link";
import { type ReactNode, useCallback, useEffect, useSyncExternalStore } from "react";
import { SmileLogo } from "@/components/landing/smile-logo";
import { Button } from "@/components/ui/button";
import { SheetClose, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";

function getSidebarEventName(storageKey: string) {
  return `smile-sidebar-change:${storageKey}`;
}

function readPersistedSidebarOpen(storageKey: string): boolean {
  try {
    return window.localStorage.getItem(storageKey) !== "false";
  } catch {
    return true;
  }
}

function writePersistedSidebarOpen(storageKey: string, next: boolean) {
  try {
    window.localStorage.setItem(storageKey, String(next));
    window.dispatchEvent(new Event(getSidebarEventName(storageKey)));
  } catch {
    // Ignore storage errors in restricted environments
  }
}

function getSidebarServerSnapshot(): boolean {
  return true;
}

/**
 * Shared desktop sidebar on/off state persisted in localStorage with Ctrl+B / Cmd+B shortcut.
 * Keeps sidebar toggle behavior 100% consistent across Super Admin, Clinic Admin,
 * Front Desk (Receptionist), Dentist, and Patient dashboards.
 */
export function useSidebarState(storageKey: string) {
  const subscribe = useCallback(
    (callback: () => void) => {
      const eventName = getSidebarEventName(storageKey);
      const onStorage = (e: StorageEvent) => {
        if (e.key === null || e.key === storageKey) {
          callback();
        }
      };
      window.addEventListener("storage", onStorage);
      window.addEventListener(eventName, callback);
      return () => {
        window.removeEventListener("storage", onStorage);
        window.removeEventListener(eventName, callback);
      };
    },
    [storageKey]
  );

  const getSnapshot = useCallback(
    () => readPersistedSidebarOpen(storageKey),
    [storageKey]
  );

  const sidebarOpen = useSyncExternalStore(
    subscribe,
    getSnapshot,
    getSidebarServerSnapshot
  );

  const setSidebarOpen = useCallback(
    (next: boolean) => {
      writePersistedSidebarOpen(storageKey, next);
    },
    [storageKey]
  );

  const toggleSidebar = useCallback(() => {
    writePersistedSidebarOpen(storageKey, !readPersistedSidebarOpen(storageKey));
  }, [storageKey]);

  // Keyboard shortcut: Ctrl+B / Cmd+B toggles desktop sidebar across every role
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "b") {
        e.preventDefault();
        writePersistedSidebarOpen(
          storageKey,
          !readPersistedSidebarOpen(storageKey)
        );
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [storageKey]);

  return { sidebarOpen, setSidebarOpen, toggleSidebar };
}

export function SidebarDesktopToggleButton({
  sidebarOpen,
  onToggle,
}: {
  sidebarOpen: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-label={
        sidebarOpen ? "Hide navigation sidebar" : "Show navigation sidebar"
      }
      aria-expanded={sidebarOpen}
      title={`${sidebarOpen ? "Hide" : "Show"} sidebar (Ctrl+B)`}
      className="hidden size-9 shrink-0 items-center justify-center rounded-xl border border-slate-200/80 bg-[#F6F8FB] text-slate-700 transition-colors hover:bg-[#EDF1F7] hover:text-slate-950 lg:inline-flex cursor-pointer"
    >
      {sidebarOpen ? (
        <PanelLeftClose className="size-4" aria-hidden="true" />
      ) : (
        <PanelLeftOpen className="size-4" aria-hidden="true" />
      )}
    </button>
  );
}

export function SidebarMobileMenuTrigger({
  ariaLabel = "Open navigation menu",
}: {
  ariaLabel?: string;
}) {
  return (
    <SheetTrigger
      aria-label={ariaLabel}
      className="inline-flex size-9 shrink-0 items-center justify-center rounded-xl border border-slate-200/80 bg-[#F6F8FB] text-slate-700 transition-colors hover:bg-[#EDF1F7] hover:text-slate-950 lg:hidden cursor-pointer"
    >
      <Menu className="size-4" aria-hidden="true" />
    </SheetTrigger>
  );
}

export function SidebarRolePill({
  label,
  className,
}: {
  label: string;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "shrink-0 whitespace-nowrap rounded-full border border-slate-200/80 bg-white px-2.5 py-0.5 text-[11px] font-semibold text-slate-700",
        className
      )}
    >
      {label}
    </span>
  );
}

export function SidebarDesktopBrandHeader({
  href,
  roleLabel,
}: {
  href: string;
  roleLabel: string;
}) {
  return (
    <div className="flex items-center justify-between gap-2 px-1.5 pt-1">
      <Link
        href={href}
        className="inline-flex min-w-0 items-center gap-2 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6C5CE7]"
      >
        <SmileLogo variant="full" size="md" priority />
      </Link>
      <SidebarRolePill label={roleLabel} />
    </div>
  );
}

/**
 * Mobile / tablet Sheet drawer header with explicit inline close button (`showCloseButton={false}` on SheetContent)
 * so the role badge pill and X close icon sit cleanly side-by-side and NEVER overlap.
 */
export function SidebarSheetHeader({
  roleLabel,
  title,
  href,
  onNavigate,
}: {
  roleLabel?: string;
  title?: ReactNode;
  href?: string;
  onNavigate?: () => void;
}) {
  const brandNode =
    title ??
    (href ? (
      <Link
        href={href}
        onClick={onNavigate}
        className="inline-flex min-w-0 items-center gap-2 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6C5CE7]"
      >
        <SmileLogo variant="full" size="sm" />
      </Link>
    ) : (
      <SmileLogo variant="full" size="sm" />
    ));

  return (
    <SheetHeader className="flex flex-row items-center justify-between gap-2 border-b border-slate-200/70 px-4 py-3.5 text-left">
      <SheetTitle className="flex min-w-0 items-center">{brandNode}</SheetTitle>
      <div className="flex shrink-0 items-center gap-1.5">
        {roleLabel ? <SidebarRolePill label={roleLabel} /> : null}
        <SheetClose
          render={
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label="Close navigation menu"
              className="size-8 rounded-lg text-slate-500 hover:bg-slate-200/70 hover:text-slate-950 cursor-pointer"
            />
          }
        >
          <X className="size-4" aria-hidden="true" />
        </SheetClose>
      </div>
    </SheetHeader>
  );
}
