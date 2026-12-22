"use client"

import * as React from "react"
import Link from "next/link"
import { LifeBuoy } from "lucide-react"

import { NavMain } from "@/components/nav-main"
import { NavSecondary } from "@/components/nav-secondary"
import { NavUser } from "@/components/nav-user"
import { LinkStatusPill } from "@/components/dashboard/shell/link-status-pill"
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
} from "@/components/ui/sidebar"
import { useAuth } from "@/components/auth/auth-provider"
import { useBetaStatus } from "@/hooks/use-beta-status"
import { useIsAdmin } from "@/hooks/use-is-admin"
import { ADMIN_NAV_GROUP, DASHBOARD_NAV, resolveNavItems } from "@/lib/navigation/dashboard-nav"

const SECONDARY_NAV = [{ title: "Support", url: "/contact", icon: LifeBuoy }]

export function AppSidebar({ ...props }: React.ComponentProps<typeof Sidebar>) {
  const { user } = useAuth()

  const displayUser = React.useMemo(
    () => ({
      name: user?.username || "Driver",
      email: user?.email || "",
      avatar: user?.avatar || "/basic-avatar.webp",
    }),
    [user],
  )

  const isAdmin = useIsAdmin()
  const betaAccepted = useBetaStatus() === "accepted"

  const groups = React.useMemo(() => {
    // Admin sits above "More", which stays the last group.
    const base = isAdmin
      ? [...DASHBOARD_NAV.filter((g) => g.id !== "more"), ADMIN_NAV_GROUP, ...DASHBOARD_NAV.filter((g) => g.id === "more")]
      : DASHBOARD_NAV
    return resolveNavItems(base, user?.username, { betaAccepted })
  }, [isAdmin, user?.username, betaAccepted])

  return (
    <Sidebar variant="inset" collapsible="icon" {...props}>
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton size="lg" asChild tooltip="Turn One">
              <Link href="/">
                <div className="flex aspect-square size-8 items-center justify-center">
                  {/* eslint-disable-next-line @next/next/no-img-element -- tiny static logo */}
                  <img src="/logo.png" alt="" className="size-8 object-contain" />
                </div>
                <div className="grid flex-1 text-left leading-none">
                  <span className="font-display truncate text-lg">
                    Turn <span className="text-primary">One</span>
                  </span>
                  <span className="eyebrow truncate text-[10px]">Sim racing telemetry</span>
                </div>
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
        <LinkStatusPill />
      </SidebarHeader>
      <SidebarContent>
        <NavMain groups={groups} />
        <NavSecondary items={SECONDARY_NAV} className="mt-auto" />
      </SidebarContent>
      <SidebarFooter>
        <NavUser user={displayUser} />
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  )
}
