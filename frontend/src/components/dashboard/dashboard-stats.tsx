import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { CASE_STATUS_LABELS, CASE_STATUSES } from "@/lib/labels";
import type { DashboardStats } from "@/lib/types";
import { cn } from "@/lib/utils";

/** The firm's figures, for admins: four numbers and the cases by status. */
export function DashboardStatsSection({ stats, overdueCount }: { stats: DashboardStats; overdueCount: number }) {
  const { casesByStatus: cases, documentsByStatus: documents } = stats;
  const ongoing = cases.OPEN + cases.IN_PROGRESS + cases.AWAITING_HEARING;
  const totalDocuments = documents.UPLOADED + documents.PROCESSING + documents.READY + documents.FAILED;
  // One scale for every bar; at least 1 so an empty firm doesn't divide by zero.
  const largest = Math.max(1, ...CASE_STATUSES.map((status) => cases[status]));

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div className="grid grid-cols-2 gap-4">
        <Stat label="Dossiers en cours" value={ongoing} />
        <Stat label="Clients actifs" value={stats.activeClients} />
        <Stat
          label="Documents analysés"
          value={documents.READY}
          detail={`sur ${totalDocuments}${documents.FAILED > 0 ? ` · ${documents.FAILED} en échec` : ""}`}
        />
        <Stat label="Échéances en retard" value={overdueCount} alert={overdueCount > 0} />
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Dossiers par statut</CardTitle>
        </CardHeader>
        <CardContent>
          {/* One measure, so one colour. Every bar has its number: nothing to read from its length alone. */}
          <dl className="flex flex-col gap-2.5">
            {CASE_STATUSES.map((status) => (
              <div key={status} className="grid grid-cols-[9.5rem_minmax(0,1fr)_2rem] items-center gap-3 text-sm">
                <dt className="text-muted-foreground">{CASE_STATUS_LABELS[status]}</dt>
                <dd className="contents">
                  <span className="h-2" aria-hidden="true">
                    {cases[status] > 0 && (
                      <span
                        className="block h-2 min-w-1 rounded-r-[4px] bg-primary"
                        style={{ width: `${(cases[status] / largest) * 100}%` }}
                      />
                    )}
                  </span>
                  <span className="text-right font-medium tabular-nums">{cases[status]}</span>
                </dd>
              </div>
            ))}
          </dl>
        </CardContent>
      </Card>
    </div>
  );
}

function Stat({ label, value, detail, alert }: { label: string; value: number; detail?: string; alert?: boolean }) {
  return (
    <Card>
      <CardContent className="flex flex-col gap-1">
        <p className="text-sm text-muted-foreground">{label}</p>
        <p className={cn("text-3xl font-semibold", alert && "text-destructive")}>{value.toLocaleString("fr-FR")}</p>
        {detail && <p className="text-xs text-muted-foreground">{detail}</p>}
      </CardContent>
    </Card>
  );
}
