import { useState } from "react";
import Link from "next/link";
import { CircleCheck, History } from "lucide-react";
import { ActivityTimeline } from "@/components/activity-timeline";
import { CaseLine, HeaderLink, RowTitle } from "@/components/dashboard/dashboard-rows";
import { DocumentStatusBadge } from "@/components/documents/document-status-badge";
import { EmptyState } from "@/components/empty-state";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { Dashboard } from "@/lib/types";
import { useMediaQuery } from "@/lib/use-media-query";
import { cn } from "@/lib/utils";

/** Before "Voir les … dernières actions". */
const PHONE_ENTRIES = 3;
const FIRST_ENTRIES = 5;

/** What happened lately, and what the AI is still working on. */
export function DashboardActivity({ data: { activity, pendingDocuments } }: { data: Dashboard }) {
  const isPhone = useMediaQuery("(max-width: 767px)");
  const [allShown, setAllShown] = useState(false);
  const entries = allShown ? activity : activity.slice(0, isPhone ? PHONE_ENTRIES : FIRST_ENTRIES);
  const hidden = pendingDocuments.total - pendingDocuments.items.length;
  return (
    <section aria-labelledby="dashboard-activity" className="flex flex-col gap-3">
      <h2 id="dashboard-activity" className="title-section">
        Activité récente
      </h2>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader>
            <CardTitle>Dernières actions</CardTitle>
            <CardDescription>Clients, et dossiers auxquels vous avez accès</CardDescription>
          </CardHeader>
          <CardContent>
            {activity.length === 0 ? (
              <EmptyState
                icon={<History />}
                title="Aucune activité"
                action={
                  <Button asChild variant="outline" size="sm">
                    <Link href="/clients">Voir les clients</Link>
                  </Button>
                }
              >
                Les créations et modifications s&apos;affichent ici.
              </EmptyState>
            ) : (
              <>
                <ActivityTimeline entries={entries} />
                {entries.length < activity.length && (
                  <Button variant="outline" size="sm" className="mt-4 w-full md:w-auto" onClick={() => setAllShown(true)}>
                    Voir les {activity.length} dernières actions
                  </Button>
                )}
              </>
            )}
          </CardContent>
        </Card>

        <Card className={cn(pendingDocuments.total === 0 && "max-md:hidden")}>
          <CardHeader>
            <CardTitle>Documents en cours d&apos;analyse</CardTitle>
            <CardDescription>
              {pendingDocuments.total > 0 ? "L'IA les lit un par un, dans cet ordre" : "Lecture par l'IA après chaque ajout"}
            </CardDescription>
            <CardAction>
              <HeaderLink href="/documents">Documents</HeaderLink>
            </CardAction>
          </CardHeader>
          <CardContent>
            {pendingDocuments.items.length === 0 ? (
              <EmptyState
                icon={<CircleCheck />}
                title="Aucune analyse en attente"
                action={
                  <Button asChild variant="outline" size="sm">
                    <Link href="/documents">Voir les documents</Link>
                  </Button>
                }
              >
                Les documents ajoutés s&apos;affichent ici pendant leur analyse.
              </EmptyState>
            ) : (
              <ul className="divide-y">
                {pendingDocuments.items.map((document) => (
                  <li key={document.id}>
                    <Link
                      href={`/documents/${document.id}`}
                      className="-mx-2 flex items-start gap-3 rounded-md px-2 py-3 hover:bg-muted/50"
                    >
                      <div className="min-w-0 flex-1">
                        <RowTitle>{document.title}</RowTitle>
                        <CaseLine kase={document.case} />
                      </div>
                      <DocumentStatusBadge status={document.processingStatus} />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
            {hidden > 0 && <p className="pt-2 text-xs text-muted-foreground">Et {hidden} de plus en attente.</p>}
          </CardContent>
        </Card>
      </div>
    </section>
  );
}
