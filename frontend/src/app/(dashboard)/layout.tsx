import { CurrentUserProvider } from "@/components/auth/current-user-provider";
import { DashboardPreload } from "@/components/dashboard/dashboard-preload";
import { QuickCreateProvider } from "@/components/layout/quick-create";
import { Sidebar } from "@/components/layout/sidebar";
import { CONTENT_ID, SkipLink } from "@/components/layout/skip-link";
import { Topbar } from "@/components/layout/topbar";
import { ServerStatusNotice } from "@/components/server-status-notice";

// Shell for every signed-in page. "(dashboard)" is a route group:
// it shares this layout without adding a segment to the URL.
export default function DashboardLayout({ children }: LayoutProps<"/">) {
  return (
    <>
      <DashboardPreload />
      <CurrentUserProvider>
        <QuickCreateProvider>
          <SkipLink />
          <div className="flex flex-1">
            <Sidebar />
            <div className="flex min-w-0 flex-1 flex-col">
              <Topbar />
              {/* tabIndex: the skip link moves the focus here. scroll-mt: below the sticky top bar. */}
              <main
                id={CONTENT_ID}
                tabIndex={-1}
                className="mx-auto w-full max-w-[1200px] flex-1 scroll-mt-16 px-4 py-5 outline-none md:px-8 md:py-8"
              >
                {children}
              </main>
            </div>
          </div>
        </QuickCreateProvider>
      </CurrentUserProvider>
      {/* Outside the provider: the first request, GET /auth/me, is the one that wakes the server. */}
      <div className="pointer-events-none fixed inset-x-4 bottom-4 z-60 mx-auto max-w-md">
        <ServerStatusNotice className="pointer-events-auto shadow-lg" />
      </div>
    </>
  );
}
