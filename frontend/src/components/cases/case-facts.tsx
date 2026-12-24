import type { ReactNode } from "react";
import { activityTitle } from "@/components/activity-timeline";
import { BidiText } from "@/components/bidi-text";
import type { OverviewState } from "@/components/cases/use-case-overview";
import { Skeleton } from "@/components/ui/skeleton";
import { firmDay, firmTime } from "@/lib/firm-time";
import { DEADLINE_STATE_STYLES, deadlineState, dueLabel, formatDay, formatRelative, relativeDay } from "@/lib/format";
import type { Case } from "@/lib/types";
import { cn } from "@/lib/utils";

const TEAM_SHOWN = 3;

/** Under the case's title, on every tab: next hearing, next deadline, team, last activity. */
export function CaseFacts({
  kase,
  overview,
  onOpenTab,
}: {
  kase: Case;
  overview: OverviewState;
  onOpenTab: (tab: "events" | "deadlines") => void;
}) {
  const team = [...kase.assignedLawyers, ...kase.assignedAssistants];
  const deadline = kase.deadlines.find((item) => !item.done);
  const fromOverview = (show: (ready: Extract<OverviewState, { kind: "ready" }>) => ReactNode) => {
    if (overview.kind === "loading") return <Skeleton className="h-9 w-36" />;
    if (overview.kind === "error") return <Muted>Indisponible</Muted>;
    return show(overview);
  };

  return (
    <dl className="grid grid-cols-2 gap-x-6 gap-y-4 rounded-lg border bg-card px-4 py-3 lg:grid-cols-4">
      <Fact label="Prochaine audience">
        {fromOverview(({ overview: { nextHearing } }) => {
          if (!nextHearing) return <Muted>Aucune prévue</Muted>;
          const day = firmDay(nextHearing.start);
          const today = firmDay(new Date().toISOString());
          // "Salle 4" alone doesn't say which court.
          const court = kase.court && !nextHearing.location?.includes(kase.court) ? kase.court : undefined;
          const place = [nextHearing.location, court].filter((part) => part !== undefined);
          return (
            <FactButton onClick={() => onOpenTab("events")}>
              <span className="block font-medium">
                {formatDay(day)} à <span className="tabular-nums">{firmTime(nextHearing.start)}</span>
              </span>
              <span className="block text-xs text-muted-foreground">
                {day < today ? "En cours" : relativeDay(day, today)}
                {place.map((part) => (
                  <span key={part}>
                    {" · "}
                    <BidiText>{part}</BidiText>
                  </span>
                ))}
              </span>
            </FactButton>
          );
        })}
      </Fact>

      <Fact label="Prochaine échéance">
        {deadline ? (
          <FactButton onClick={() => onOpenTab("deadlines")}>
            <span className={cn("block font-medium", deadlineState(deadline) !== "later" && DEADLINE_STATE_STYLES[deadlineState(deadline)])}>
              {dueLabel(deadline, deadlineState(deadline)) ?? formatDay(deadline.dueDate)}
            </span>
            <span className="block text-xs text-muted-foreground">
              <BidiText>{deadline.title}</BidiText>
            </span>
          </FactButton>
        ) : (
          <Muted>Aucune à faire</Muted>
        )}
      </Fact>

      <Fact label="Équipe">
        {team.length === 0 ? (
          <Muted>Personne</Muted>
        ) : (
          <>
            {team.slice(0, TEAM_SHOWN).map((person, index) => (
              <span key={person.id}>
                {index > 0 && ", "}
                <BidiText>{person.name}</BidiText>
              </span>
            ))}
            {team.length > TEAM_SHOWN && <span className="text-muted-foreground"> +{team.length - TEAM_SHOWN}</span>}
          </>
        )}
      </Fact>

      <Fact label="Dernière activité">
        {fromOverview(({ overview: { activity } }) => {
          const last = activity.at(0);
          if (!last) return <Muted>—</Muted>;
          return (
            <>
              <span className="block font-medium">{activityTitle(last)}</span>
              <span className="block text-xs text-muted-foreground">
                {formatRelative(last.createdAt)}
                {last.user && (
                  <>
                    {" · "}
                    <BidiText>{last.user.name}</BidiText>
                  </>
                )}
              </span>
            </>
          );
        })}
      </Fact>
    </dl>
  );
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="mb-0.5 text-xs text-muted-foreground">{label}</dt>
      <dd className="text-sm break-words">{children}</dd>
    </div>
  );
}

/** Opens the tab that holds it. */
function FactButton({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" className="-mx-1.5 rounded-md px-1.5 text-left hover:bg-muted" onClick={onClick}>
      {children}
    </button>
  );
}

function Muted({ children }: { children: string }) {
  return <span className="text-muted-foreground">{children}</span>;
}
