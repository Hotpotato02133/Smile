"use client";

import { UserButton } from "@clerk/nextjs";
import { useApiAuth, useMutation, useQuery } from "@/lib/api";
import {
  AlertTriangle,
  Armchair,
  ArrowLeft,
  BarChart3,
  BriefcaseMedical,
  Building2,
  CreditCard,
  ExternalLink,
  Eye,
  Home,
  Kanban,
  LayoutDashboard,
  Megaphone,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Stethoscope,
  Users,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import {
  createContext,
  type ReactNode,
  Suspense,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { AccountDeactivatedCard } from "@/components/auth/account-deactivated-card";
import { SmileLogo } from "@/components/landing/smile-logo";
import {
  SidebarDesktopBrandHeader,
  SidebarDesktopToggleButton,
  SidebarMobileMenuTrigger,
  SidebarSheetHeader,
  useSidebarState,
} from "@/components/layout/dashboard-sidebar";
import { useEnvConfig } from "@/components/providers/app-providers";
import { ClinicStatusBadge } from "@/components/super-admin/status-badges";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent } from "@/components/ui/sheet";
import { formatDate, getErrorMessage } from "@/lib/format";
import { cn } from "@/lib/utils";
import { api } from "@/lib/api";
import type { Id } from "@/lib/api";

const SIDEBAR_STORAGE_KEY = "smile.clinicAdmin.sidebarOpen";

const NAV_ITEMS = [
  { href: "/admin", label: "Overview", icon: LayoutDashboard, exact: true },
  { href: "/admin/dentists", label: "Dentists & Shifts", icon: Stethoscope },
  { href: "/admin/chairs", label: "Operatory Chairs", icon: Armchair },
  { href: "/admin/services", label: "Dental Services", icon: BriefcaseMedical },
  { href: "/admin/staff", label: "Staff & Invites", icon: Users },
  { href: "/admin/settings", label: "Clinic Settings", icon: Settings },
  { href: "/admin/billing", label: "Subscription & Billing", icon: CreditCard },
  { href: "/admin/reports", label: "Local Reports", icon: BarChart3 },
] as const;

function isRouteActive(pathname: string, item: (typeof NAV_ITEMS)[number]) {
  return "exact" in item && item.exact
    ? pathname === item.href
    : pathname === item.href || pathname.startsWith(`${item.href}/`);
}

function getPageBreadcrumb(pathname: string): string {
  const active = NAV_ITEMS.find((item) => isRouteActive(pathname, item));
  return active ? active.label : "Clinic Administration";
}

type ClinicAdminContextValue = {
  overrideClinicId: Id<"clinics"> | undefined;
  isReadOnly: boolean;
  readOnlyReason: string | null;
  isSuperAdminOverride: boolean;
  buildHref: (path: string) => string;
};

const ClinicAdminContext = createContext<ClinicAdminContextValue>({
  overrideClinicId: undefined,
  isReadOnly: false,
  readOnlyReason: null,
  isSuperAdminOverride: false,
  buildHref: (p) => p,
});

export function useClinicAdminContext(): ClinicAdminContextValue {
  return useContext(ClinicAdminContext);
}

function useViewAsClinicId(): Id<"clinics"> | undefined {
  const searchParams = useSearchParams();
  const viewAs = searchParams.get("viewAsClinicId")?.trim() || undefined;
  return viewAs as Id<"clinics"> | undefined;
}

function buildClinicHref(
  path: string,
  overrideClinicId?: Id<"clinics">
): string {
  return overrideClinicId
    ? `${path}?viewAsClinicId=${encodeURIComponent(overrideClinicId)}`
    : path;
}

function NavLinks({
  pathname,
  buildHref,
  onNavigate,
}: {
  pathname: string;
  buildHref: (p: string) => string;
  onNavigate?: () => void;
}) {
  return (
    <nav className="flex flex-col gap-1" aria-label="Clinic Admin navigation">
      {NAV_ITEMS.map((item) => {
        const isActive = isRouteActive(pathname, item);
        const Icon = item.icon;
        return (
          <Link
            key={item.href}
            href={buildHref(item.href)}
            onClick={onNavigate}
            aria-current={isActive ? "page" : undefined}
            className={cn(
              "flex h-10 w-full items-center gap-2.5 rounded-xl px-3 text-sm font-medium transition-colors",
              isActive
                ? "bg-[#E9ECF2] font-semibold text-slate-950"
                : "text-slate-600 hover:bg-[#EDF1F7] hover:text-slate-950"
            )}
          >
            <Icon
              className={cn(
                "size-4 shrink-0",
                isActive ? "text-[#6C5CE7]" : "text-slate-500"
              )}
              aria-hidden="true"
            />
            <span className="truncate">{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}

function useActiveWorkspace(overrideClinicId?: Id<"clinics">) {
  const { isAuthenticated } = useApiAuth();
  const user = useQuery(api.users.current, isAuthenticated ? {} : "skip");
  const canQueryWorkspace = Boolean(
    isAuthenticated &&
      user?.isActive &&
      ((user.role === "clinic_admin" && Boolean(user.clinicId)) ||
        (user.role === "super_admin" && Boolean(overrideClinicId)))
  );
  return useQuery(
    api.clinicAdmin.getClinicWorkspace,
    canQueryWorkspace ? { overrideClinicId } : "skip"
  );
}

function ClinicAdminPageSkeleton() {
  return (
    <div className="space-y-5 py-1">
      <div className="space-y-2">
        <div className="h-7 w-56 animate-pulse rounded-lg bg-muted" />
        <div className="h-4 w-80 animate-pulse rounded bg-muted" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div
            key={i}
            className="h-28 animate-pulse rounded-xl border bg-muted/40"
          />
        ))}
      </div>
    </div>
  );
}

function ClinicAdminPageGuard({ children }: { children: ReactNode }) {
  const overrideClinicId = useViewAsClinicId();
  const { isAuthenticated, isLoading: authLoading } = useApiAuth();
  const ensureUser = useMutation(api.users.ensureCurrentUser);
  const user = useQuery(api.users.current, isAuthenticated ? {} : "skip");
  const [syncError, setSyncError] = useState<string | null>(null);
  const syncStartedRef = useRef(false);

  useEffect(() => {
    if (!isAuthenticated || user !== null || syncStartedRef.current) return;
    let cancelled = false;
    syncStartedRef.current = true;
    void ensureUser()
      .then(() => {
        if (!cancelled) setSyncError(null);
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setSyncError(
            getErrorMessage(err, "Unable to sync your user account.")
          );
        }
      });
    return () => {
      cancelled = true;
    };
  }, [isAuthenticated, user, ensureUser]);

  const canAccessAdmin = Boolean(
    user?.isActive &&
      ((user.role === "clinic_admin" && Boolean(user.clinicId)) ||
        (user.role === "super_admin" && Boolean(overrideClinicId)))
  );

  const workspace = useQuery(
    api.clinicAdmin.getClinicWorkspace,
    isAuthenticated && canAccessAdmin ? { overrideClinicId } : "skip"
  );

  if (authLoading || (isAuthenticated && user === undefined)) {
    return <ClinicAdminPageSkeleton />;
  }

  if (!isAuthenticated) {
    return (
      <div className="mx-auto my-12 max-w-md px-4">
        <Alert className="p-6">
          <ShieldCheck className="size-4" />
          <AlertTitle>Clinic Admin sign-in required</AlertTitle>
          <AlertDescription className="mt-2 space-y-4">
            <p>
              Sign in with your Clinic Admin account to manage dentists,
              operatory chairs, dental services, staff, billing, and reports.
            </p>
            <Button
              className="w-full"
              render={<Link href="/sign-in?redirect_url=%2Fadmin" />}
            >
              Sign in to Clinic Admin
            </Button>
          </AlertDescription>
        </Alert>
      </div>
    );
  }

  if (user && !user.isActive) {
    return <AccountDeactivatedCard />;
  }

  if (!user) {
    if (syncError) {
      return <AccountDeactivatedCard reason={syncError} />;
    }

    return (
      <div className="flex min-h-[260px] flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
        <div className="size-7 animate-spin rounded-full border-2 border-muted border-t-primary" />
        <p className="text-sm text-muted-foreground">
          Syncing your clinic account…
        </p>
      </div>
    );
  }

  if (user.role === "super_admin" && !overrideClinicId) {
    return (
      <div className="mx-auto my-12 max-w-md px-4">
        <Alert className="p-6">
          <Building2 className="size-4" />
          <AlertTitle>Select a clinic to inspect</AlertTitle>
          <AlertDescription className="mt-2 space-y-4">
            <p>
              You are signed in as a <strong>Super Admin</strong> ({user.email}
              ). Open the Clinics directory and choose{" "}
              <strong>View As Clinic</strong> to inspect a tenant&apos;s{" "}
              <code>/admin</code> workspace.
            </p>
            <Button
              className="w-full"
              render={<Link href="/super-admin/clinics" />}
            >
              Open Super Admin Clinics
            </Button>
          </AlertDescription>
        </Alert>
      </div>
    );
  }

  if (!canAccessAdmin) {
    return (
      <div className="mx-auto my-12 max-w-md px-4">
        <Alert variant="destructive" className="p-6">
          <ShieldAlert className="size-4" />
          <AlertTitle>Clinic Admin access required</AlertTitle>
          <AlertDescription className="mt-2 space-y-4">
            <p>
              Your signed-in account (<code>{user.email}</code>) currently has
              the{" "}
              <strong className="capitalize">
                {user.role.replace("_", " ")}
              </strong>{" "}
              role
              {user.role === "clinic_admin" && !user.clinicId
                ? " without an assigned clinic"
                : ""}{" "}
              and cannot open <code>/admin</code>.
            </p>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" render={<Link href="/post-login" />}>
                Go to My Workspace
              </Button>
              <Button size="sm" variant="outline" render={<Link href="/" />}>
                Back to Home
              </Button>
            </div>
          </AlertDescription>
        </Alert>
      </div>
    );
  }

  const buildHref = (path: string) => buildClinicHref(path, overrideClinicId);

  return (
    <ClinicAdminContext.Provider
      value={{
        overrideClinicId,
        isReadOnly: workspace?.isReadOnly ?? false,
        readOnlyReason: workspace?.readOnlyReason ?? null,
        isSuperAdminOverride: workspace?.isSuperAdminOverride ?? false,
        buildHref,
      }}
    >
      {workspace?.announcements && workspace.announcements.length > 0 ? (
        <div className="space-y-2">
          {workspace.announcements.slice(0, 2).map((ann) => (
            <Alert
              key={ann._id}
              variant={ann.severity === "critical" ? "destructive" : "default"}
            >
              <Megaphone className="size-4" />
              <AlertTitle>{ann.title}</AlertTitle>
              <AlertDescription>{ann.message}</AlertDescription>
            </Alert>
          ))}
        </div>
      ) : null}
      {children}
    </ClinicAdminContext.Provider>
  );
}

export function ClinicAdminEnvGate({ children }: { children: ReactNode }) {
  const { isConfigured } = useEnvConfig();

  if (!isConfigured) {
    return (
      <Alert className="max-w-2xl">
        <ShieldCheck className="size-4" />
        <AlertTitle>Connect Clerk &amp; Smile API to activate Clinic Admin</AlertTitle>
        <AlertDescription>
          Populate <code>NEXT_PUBLIC_API_URL</code>,{" "}
          <code>NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY</code>, and{" "}
          <code>CLERK_SECRET_KEY</code> in <code>.env.local</code>, then run{" "}
          <code>npm run dev:api</code> to manage your clinic&apos;s dentists,
          operatory chairs, dental services, and operating hours.
        </AlertDescription>
      </Alert>
    );
  }

  return (
    <Suspense fallback={<ClinicAdminPageSkeleton />}>
      <ClinicAdminPageGuard>{children}</ClinicAdminPageGuard>
    </Suspense>
  );
}

function SidebarWorkspaceLinks({
  buildHref,
  clinicSlug,
  onNavigate,
  mobile = false,
}: {
  buildHref: (p: string) => string;
  clinicSlug?: string;
  onNavigate?: () => void;
  mobile?: boolean;
}) {
  const linkClass = mobile
    ? "flex h-10 w-full items-center gap-2.5 rounded-xl px-3 text-sm font-medium text-slate-700 transition-colors hover:bg-white"
    : "flex h-9 w-full items-center gap-2.5 rounded-xl px-3 text-sm font-medium text-slate-600 transition-colors hover:bg-[#EDF1F7] hover:text-slate-950";

  return (
    <>
      <Link href={buildHref("/front-desk")} onClick={onNavigate} className={linkClass}>
        <Kanban className="size-4 shrink-0 text-slate-500" aria-hidden="true" />
        <span className="truncate">Front Desk</span>
      </Link>
      <Link href={buildHref("/staff")} onClick={onNavigate} className={linkClass}>
        <Stethoscope className="size-4 shrink-0 text-slate-500" aria-hidden="true" />
        <span className="truncate">Dentist Workspace</span>
      </Link>
      {clinicSlug ? (
        <Link
          href={`/c/${clinicSlug}`}
          target="_blank"
          onClick={onNavigate}
          className={linkClass}
        >
          <ExternalLink
            className="size-4 shrink-0 text-slate-500"
            aria-hidden="true"
          />
          <span className="truncate">Public Booking</span>
        </Link>
      ) : null}
      <Link href="/" onClick={onNavigate} className={linkClass}>
        <Home className="size-4 shrink-0 text-slate-500" aria-hidden="true" />
        <span className="truncate">Smile Home</span>
      </Link>
    </>
  );
}

function SidebarChromeContent({ pathname }: { pathname: string }) {
  const overrideClinicId = useViewAsClinicId();
  const { isAuthenticated } = useApiAuth();
  const user = useQuery(api.users.current, isAuthenticated ? {} : "skip");
  const workspace = useActiveWorkspace(overrideClinicId);
  const buildHref = (path: string) => buildClinicHref(path, overrideClinicId);
  const roleLabel = workspace?.isSuperAdminOverride ? "Owner" : "Clinic Admin";

  return (
    <>
      <div className="w-[228px] space-y-5">
        <SidebarDesktopBrandHeader
          href={buildHref("/admin")}
          roleLabel={roleLabel}
        />

        {/* Active Clinic Identity Pill */}
        <Link
          href={buildHref("/admin")}
          className="flex items-center gap-2.5 rounded-2xl border border-slate-200/70 bg-white px-3 py-2.5 transition-colors hover:border-slate-300"
        >
          <span
            className="flex size-8 shrink-0 items-center justify-center rounded-xl text-xs font-bold text-white"
            style={{
              backgroundColor: workspace?.clinic.primaryColorHex ?? "#6C5CE7",
            }}
          >
            {(workspace?.clinic.name ?? "S").slice(0, 1).toUpperCase()}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-bold text-slate-950">
              {workspace?.clinic.name ?? "Clinic Admin"}
            </p>
            <p className="truncate text-[11px] text-slate-500">
              {workspace?.clinic.city
                ? `${workspace.clinic.city}, ${workspace.clinic.province}`
                : "Clinic Workspace"}
            </p>
          </div>
        </Link>

        <div className="space-y-1.5">
          <p className="px-3 text-xs font-medium text-slate-500">
            Clinic Management
          </p>
          <NavLinks pathname={pathname} buildHref={buildHref} />
        </div>

        <div className="space-y-1.5 pt-1">
          <p className="px-3 text-xs font-medium text-slate-500">Workspaces</p>
          <SidebarWorkspaceLinks
            buildHref={buildHref}
            clinicSlug={workspace?.clinic.slug}
          />
        </div>
      </div>

      <div className="w-[228px] space-y-3 pt-4">
        {workspace?.plan ? (
          <Link
            href={buildHref("/admin/billing")}
            className="block space-y-1 rounded-2xl border border-slate-200/70 bg-white p-3 text-xs transition-colors hover:border-slate-300"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="truncate font-semibold text-slate-900">
                {workspace.plan.name}
              </span>
              <ClinicStatusBadge status={workspace.clinic.status} />
            </div>
            <p className="text-[11px] text-slate-500">
              Renews {formatDate(workspace.clinic.subscriptionEndsAt)}
            </p>
          </Link>
        ) : (
          <div className="rounded-2xl border border-slate-200/70 bg-white p-3 text-xs text-slate-500">
            Clinic Setup Portal
          </div>
        )}

        <div className="rounded-2xl border border-slate-200/70 bg-white p-3">
          <div className="flex items-center gap-2.5">
            <UserButton />
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-bold text-slate-950">
                {user
                  ? `${user.firstName} ${user.lastName}`.trim() || "Clinic Admin"
                  : "Loading…"}
              </p>
              <p className="truncate text-[11px] text-slate-500">
                {user?.email ?? roleLabel}
              </p>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}

function SidebarChromeFallback({ pathname }: { pathname: string }) {
  return (
    <>
      <div className="w-[228px] space-y-5">
        <SidebarDesktopBrandHeader href="/admin" roleLabel="Clinic Admin" />
        <div className="space-y-1.5">
          <p className="px-3 text-xs font-medium text-slate-500">
            Clinic Management
          </p>
          <NavLinks pathname={pathname} buildHref={(p) => p} />
        </div>
        <div className="space-y-1.5 pt-1">
          <p className="px-3 text-xs font-medium text-slate-500">Workspaces</p>
          <SidebarWorkspaceLinks buildHref={(p) => p} />
        </div>
      </div>
      <div className="w-[228px] pt-4">
        <div className="rounded-2xl border border-slate-200/70 bg-white p-3 text-xs text-slate-500">
          Clinic Setup Portal
        </div>
      </div>
    </>
  );
}

function TopStatusBanners() {
  const overrideClinicId = useViewAsClinicId();
  const workspace = useActiveWorkspace(overrideClinicId);
  if (!workspace) return null;

  const buildHref = (path: string) => buildClinicHref(path, overrideClinicId);
  const { isReadOnly, readOnlyReason, isSuperAdminOverride } = workspace;

  return (
    <>
      {/* Super Admin Read-Only Banner */}
      {isSuperAdminOverride ? (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-sky-500/30 bg-sky-500/10 px-4 py-2 text-xs text-sky-900 dark:text-sky-200 lg:px-6">
          <div className="flex items-center gap-2">
            <Eye className="size-4 shrink-0" />
            <span>
              <strong>Super Admin View-As-Clinic (Read-Only):</strong>{" "}
              Inspecting{" "}
              <span className="font-semibold">{workspace.clinic.name}</span>.
              All write actions are disabled.
            </span>
          </div>
          <Button
            size="sm"
            variant="outline"
            className="h-7 text-xs"
            render={<Link href="/super-admin/clinics" />}
          >
            <ArrowLeft className="mr-1 size-3.5" />
            Back to Super Admin
          </Button>
        </div>
      ) : null}

      {/* Past Due Renewal Banner (Law #4 — inside grace period) */}
      {workspace.clinic.status === "past_due" && !isReadOnly ? (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-500/30 bg-amber-500/10 px-4 py-2 text-xs text-amber-900 dark:text-amber-200 lg:px-6">
          <div className="flex items-center gap-2">
            <AlertTriangle className="size-4 shrink-0" />
            <span>
              <strong>Subscription Past Due:</strong> Your clinic is in its
              3-day grace period
              {workspace.clinic.gracePeriodEndsAt
                ? ` (ends ${formatDate(workspace.clinic.gracePeriodEndsAt)})`
                : ""}
              . Renew now to avoid automatic Read-Only suspension.
            </span>
          </div>
          <Button
            size="sm"
            variant="outline"
            className="h-7 text-xs"
            render={<Link href={buildHref("/admin/billing")} />}
          >
            View Billing
          </Button>
        </div>
      ) : null}

      {/* Suspended, Archived, Expired Trial, Expired Active, or Grace-Expired Read-Only Banner (Law #4) */}
      {isReadOnly && !isSuperAdminOverride ? (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-rose-500/30 bg-rose-500/10 px-4 py-2 text-xs text-rose-900 dark:text-rose-200 lg:px-6">
          <div className="flex items-center gap-2">
            <ShieldAlert className="size-4 shrink-0" />
            <span>
              <strong>
                Read-Only Mode ({workspace.clinic.status.replace("_", " ")}):
              </strong>{" "}
              {readOnlyReason ??
                "Existing records remain accessible, while editing and public bookings are paused until renewal."}{" "}
              (<code>/c/{workspace.clinic.slug}</code> paused)
            </span>
          </div>
          <Button
            size="sm"
            variant="outline"
            className="h-7 text-xs"
            render={<Link href={buildHref("/admin/billing")} />}
          >
            View Billing &amp; Invoices
          </Button>
        </div>
      ) : null}
    </>
  );
}

function MobileDrawerNav({
  pathname,
  onNavigate,
}: {
  pathname: string;
  onNavigate: () => void;
}) {
  const overrideClinicId = useViewAsClinicId();
  const workspace = useActiveWorkspace(overrideClinicId);
  const buildHref = (path: string) => buildClinicHref(path, overrideClinicId);
  const roleLabel = workspace?.isSuperAdminOverride ? "Owner" : "Clinic Admin";

  return (
    <>
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
        <SidebarSheetHeader
          href={buildHref("/admin")}
          roleLabel={roleLabel}
          onNavigate={onNavigate}
        />
        <div className="space-y-5 p-4">
          {workspace?.clinic ? (
            <Link
              href={buildHref("/admin")}
              onClick={onNavigate}
              className="flex items-center gap-2.5 rounded-2xl border border-slate-200/70 bg-white px-3 py-2.5"
            >
              <span
                className="flex size-8 shrink-0 items-center justify-center rounded-xl text-xs font-bold text-white"
                style={{
                  backgroundColor: workspace.clinic.primaryColorHex ?? "#6C5CE7",
                }}
              >
                {workspace.clinic.name.slice(0, 1).toUpperCase()}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-bold text-slate-950">
                  {workspace.clinic.name}
                </p>
                <p className="truncate text-[11px] text-slate-500">
                  {workspace.clinic.city}, {workspace.clinic.province}
                </p>
              </div>
            </Link>
          ) : null}

          <NavLinks
            pathname={pathname}
            buildHref={buildHref}
            onNavigate={onNavigate}
          />

          <div className="space-y-1 border-t border-slate-200/70 pt-4">
            <SidebarWorkspaceLinks
              buildHref={buildHref}
              clinicSlug={workspace?.clinic.slug}
              onNavigate={onNavigate}
              mobile
            />
          </div>
        </div>
      </div>

      {workspace?.plan ? (
        <div className="border-t border-slate-200/70 p-4">
          <Link
            href={buildHref("/admin/billing")}
            onClick={onNavigate}
            className="block space-y-1 rounded-2xl border border-slate-200/70 bg-white p-3 text-xs"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="truncate font-semibold text-slate-900">
                {workspace.plan.name}
              </span>
              <ClinicStatusBadge status={workspace.clinic.status} />
            </div>
            <p className="text-[11px] text-slate-500">
              Renews {formatDate(workspace.clinic.subscriptionEndsAt)}
            </p>
          </Link>
        </div>
      ) : null}
    </>
  );
}

function ConnectedHeaderIdentity() {
  const { isAuthenticated } = useApiAuth();
  const user = useQuery(api.users.current, isAuthenticated ? {} : "skip");

  return (
    <div className="flex items-center gap-2.5">
      {user?.isActive ? (
        <div className="hidden text-right sm:block">
          <p className="text-xs font-semibold leading-tight text-slate-950">
            {`${user.firstName} ${user.lastName}`.trim() || user.email}
          </p>
          <p className="text-[11px] capitalize text-slate-500">
            {user.role.replace("_", " ")}
          </p>
        </div>
      ) : null}
      <UserButton />
    </div>
  );
}

function ConnectedClinicAdminDeactivatedGate({
  children,
}: {
  children: ReactNode;
}) {
  const { isAuthenticated } = useApiAuth();
  const user = useQuery(api.users.current, isAuthenticated ? {} : "skip");

  if (user && !user.isActive) {
    return <AccountDeactivatedCard />;
  }

  return <>{children}</>;
}

function ClinicAdminShellLayout({
  children,
  isConfigured,
}: {
  children: ReactNode;
  isConfigured: boolean;
}) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const { sidebarOpen, toggleSidebar } = useSidebarState(SIDEBAR_STORAGE_KEY);
  const sectionTitle = getPageBreadcrumb(pathname);

  return (
    <div className="flex min-h-screen w-full bg-[#F6F8FB] text-slate-950">
      {/* Desktop Toggleable Sidebar */}
      <aside
        aria-label="Clinic Admin sidebar"
        aria-hidden={!sidebarOpen}
        className={cn(
          "hidden shrink-0 flex-col justify-between overflow-hidden transition-[width,opacity,padding] duration-200 ease-out lg:flex",
          sidebarOpen
            ? "w-[260px] p-4 opacity-100"
            : "pointer-events-none w-0 p-0 opacity-0"
        )}
      >
        {isConfigured ? (
          <Suspense fallback={<SidebarChromeFallback pathname={pathname} />}>
            <SidebarChromeContent pathname={pathname} />
          </Suspense>
        ) : (
          <SidebarChromeFallback pathname={pathname} />
        )}
      </aside>

      {/* Main Column — Inset White Sheet on Desktop */}
      <div
        className={cn(
          "flex min-w-0 flex-1 flex-col transition-[padding] duration-200 lg:py-2.5 lg:pr-2.5",
          !sidebarOpen && "lg:pl-2.5"
        )}
      >
        <div className="flex min-h-screen flex-1 flex-col bg-white lg:min-h-[calc(100vh-1.25rem)] lg:rounded-[24px] lg:border lg:border-slate-200/80">
          {/* Unified Sticky Top Bar */}
          <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b border-slate-200/75 bg-white/95 px-4 backdrop-blur-md lg:rounded-t-[24px] lg:px-6">
            <div className="flex min-w-0 items-center gap-2.5">
              <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
                <SidebarMobileMenuTrigger ariaLabel="Open clinic admin navigation" />
                <SheetContent
                  side="left"
                  showCloseButton={false}
                  className="flex w-[84vw] max-w-[300px] flex-col justify-between bg-[#F6F8FB] p-0"
                >
                  <Suspense
                    fallback={
                      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
                        <SidebarSheetHeader
                          href="/admin"
                          roleLabel="Clinic Admin"
                          onNavigate={() => setMobileOpen(false)}
                        />
                        <div className="space-y-5 p-4">
                          <NavLinks
                            pathname={pathname}
                            buildHref={(p) => p}
                            onNavigate={() => setMobileOpen(false)}
                          />
                        </div>
                      </div>
                    }
                  >
                    <MobileDrawerNav
                      pathname={pathname}
                      onNavigate={() => setMobileOpen(false)}
                    />
                  </Suspense>
                </SheetContent>
              </Sheet>

              <SidebarDesktopToggleButton
                sidebarOpen={sidebarOpen}
                onToggle={toggleSidebar}
              />

              {!sidebarOpen ? (
                <Link
                  href="/admin"
                  className="hidden items-center lg:inline-flex"
                >
                  <SmileLogo markClassName="size-7" textClassName="text-xs" />
                </Link>
              ) : null}

              <div className="flex min-w-0 items-center gap-2 text-sm">
                {!sidebarOpen ? (
                  <span className="hidden text-slate-300 lg:inline">/</span>
                ) : null}
                <span className="truncate font-semibold text-slate-950">
                  {sectionTitle}
                </span>
                <span className="hidden text-xs text-slate-400 sm:inline">
                  · Clinic Administration
                </span>
              </div>
            </div>

            {isConfigured ? (
              <ConnectedHeaderIdentity />
            ) : (
              <Badge variant="outline">Setup Mode</Badge>
            )}
          </header>

          {isConfigured ? (
            <Suspense fallback={null}>
              <TopStatusBanners />
            </Suspense>
          ) : null}

          <main className="mx-auto flex w-full max-w-[1280px] flex-1 flex-col gap-6 px-4 py-5 sm:px-6 sm:py-7 lg:px-8 lg:py-8">
            {children}
          </main>
        </div>
      </div>
    </div>
  );
}

export function ClinicAdminShell({ children }: { children: ReactNode }) {
  const { isConfigured } = useEnvConfig();

  if (isConfigured) {
    return (
      <ConnectedClinicAdminDeactivatedGate>
        <ClinicAdminShellLayout isConfigured={true}>
          {children}
        </ClinicAdminShellLayout>
      </ConnectedClinicAdminDeactivatedGate>
    );
  }

  return (
    <ClinicAdminShellLayout isConfigured={false}>
      {children}
    </ClinicAdminShellLayout>
  );
}
