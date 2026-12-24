import { CurrentUserProvider } from "@/components/auth/current-user-provider";
import { Sidebar } from "@/components/layout/sidebar";
import { Topbar } from "@/components/layout/topbar";
import { ServerStatusNotice } from "@/components/server-status-notice";

// Shell for every signed-in page. "(dashboard)" is a route group:
// it shares this layout without adding a segment to the URL.
export default function DashboardLayout({ children }: LayoutProps<"/">) {
  return (
    <>
      <CurrentUserProvider>
        <div className="flex flex-1">
          <Sidebar />
          <div className="flex min-w-0 flex-1 flex-col">
            <Topbar />
            <main className="mx-auto w-full max-w-[1200px] flex-1 px-4 py-5 md:px-8 md:py-8">{children}</main>
          </div>
        </div>
      </CurrentUserProvider>
      {/* Outside the provider: the first request, GET /auth/me, is the one that wakes the server. */}
      <div className="pointer-events-none fixed inset-x-4 bottom-4 z-60 mx-auto max-w-md">
        <ServerStatusNotice className="pointer-events-auto shadow-lg" />
      </div>
    </>
  );
}
