"use client";

import { Sidebar } from "./sidebar";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

interface AppShellProps {
  children: React.ReactNode;
  userRole: string;
  userName: string;
}

export function AppShell({ children, userRole, userName }: AppShellProps) {
  const pathname = usePathname();

  const pageTitles: Record<string, string> = {
    "/dashboard": "Dashboard",
    "/orders": "Orders",
    "/restaurants": "Restaurants",
    "/rentals": "Material Rent",
    "/reports": "Reports",
    "/admin": "Admin Settings",
  };

  const currentTitle =
    Object.entries(pageTitles).find(([path]) => pathname.startsWith(path))?.[1] || "Dashboard";

  return (
    <div className="min-h-screen bg-gray-50">
      <Sidebar userRole={userRole} userName={userName} />

      <div className="lg:pl-72">
        {/* Top bar */}
        <header className="sticky top-0 z-30 flex h-16 items-center gap-4 border-b-2 border-gray-200 bg-white/80 px-4 backdrop-blur-sm sm:px-8 lg:pl-8">
          <div className="hidden lg:block">
            <h2 className="text-lg font-bold text-black">{currentTitle}</h2>
          </div>
          <div className="lg:hidden" />
        </header>

        {/* Main content */}
        <main className={cn("p-4 sm:p-8")}>
          {children}
        </main>
      </div>
    </div>
  );
}
