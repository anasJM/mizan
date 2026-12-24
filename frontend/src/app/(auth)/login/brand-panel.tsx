import { FolderOpen, MessageSquareQuote, Sparkles, type LucideIcon } from "lucide-react";
import { Logo } from "@/components/brand/logo";

const POINTS: { icon: LucideIcon; title: string; text: string }[] = [
  {
    icon: FolderOpen,
    title: "Tout le cabinet au même endroit",
    text: "Clients, dossiers, audiences et échéances.",
  },
  {
    icon: Sparkles,
    title: "Des documents lus pour vous",
    text: "Résumés, classés, dates importantes repérées, en français et en arabe.",
  },
  {
    icon: MessageSquareQuote,
    title: "Des réponses avec leurs sources",
    text: "Posez une question sur vos dossiers, vérifiez dans le document.",
  },
];

/** The green side of the login page. Below `lg`, a short band: the form must be visible without scrolling. */
export function BrandPanel() {
  return (
    // From the logo's own green to --primary: white and emerald-50 text stay above 4.5:1 all along.
    <div className="relative isolate overflow-hidden bg-linear-to-br from-[#064e3b] to-primary text-white lg:sticky lg:top-0 lg:h-svh">
      <StarMotif />
      <div className="flex h-full flex-col gap-4 px-6 py-6 lg:justify-between lg:gap-8 lg:overflow-y-auto lg:p-12 xl:p-16">
        <Logo background="emerald" height={40} priority />

        <div className="flex max-w-lg flex-col gap-10">
          <p className="text-base text-balance lg:text-3xl lg:leading-tight lg:font-semibold xl:text-4xl xl:leading-tight">
            La gestion de votre cabinet, assistée par l&apos;IA.
          </p>
          <ul className="hidden flex-col gap-6 lg:flex">
            {POINTS.map(({ icon: Icon, title, text }) => (
              <li key={title} className="flex gap-4">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-white/20 bg-[#064e3b]/60">
                  <Icon className="size-5" aria-hidden="true" />
                </span>
                <div>
                  <p className="font-medium">{title}</p>
                  <p className="mt-0.5 text-sm text-balance text-emerald-50">{text}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>

        <p className="hidden text-sm text-emerald-50 lg:block">Les résultats de l&apos;IA sont à vérifier.</p>
      </div>
    </div>
  );
}

/** Eight-pointed stars side by side, as in Moroccan zellige: the space between them draws the crosses. */
function StarMotif() {
  return (
    <svg className="absolute inset-0 -z-10 size-full text-white/7" aria-hidden="true">
      <defs>
        <pattern id="login-stars" width="80" height="80" patternUnits="userSpaceOnUse">
          <path
            d="M40 0 51.72 11.72H68.28V28.28L80 40 68.28 51.72V68.28H51.72L40 80 28.28 68.28H11.72V51.72L0 40 11.72 28.28V11.72H28.28Z"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
          />
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill="url(#login-stars)" />
    </svg>
  );
}
