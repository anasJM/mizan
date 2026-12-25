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

/**
 * The green side of the login page. Below `lg`, a short band: the form must be visible without scrolling.
 * The brand's gradient starts too light for small white text (4.35:1), and the pattern runs behind the
 * words: a dark green veil covers the side of the text, and fades so that the pattern shows on the other.
 */
export function BrandPanel() {
  return (
    <div className="bg-zellige-on-emerald text-white max-lg:bg-[url(/brand/pattern/zellige-on-emerald.svg)] lg:sticky lg:top-0 lg:h-svh">
      <div className="flex h-full flex-col gap-4 bg-linear-to-r from-brand-deep/95 via-brand-deep/85 via-60% to-brand-deep/10 px-6 py-6 lg:justify-between lg:gap-8 lg:overflow-y-auto lg:p-12 xl:p-16">
        <Logo tone="on-emerald" className="h-10 w-auto self-start lg:hidden" />
        <Logo variant="stacked" tone="on-emerald" className="h-28 w-auto self-start max-lg:hidden" />

        <div className="flex max-w-lg flex-col gap-10">
          <p className="text-base text-balance lg:font-display lg:text-3xl lg:leading-tight lg:font-extrabold lg:tracking-tight xl:text-4xl xl:leading-tight">
            La gestion de votre cabinet, assistée par l&apos;IA.
          </p>
          <ul className="hidden flex-col gap-6 lg:flex">
            {POINTS.map(({ icon: Icon, title, text }) => (
              <li key={title} className="flex gap-4">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-white/20 bg-brand-deep/70">
                  <Icon className="size-5" aria-hidden="true" />
                </span>
                <div>
                  <p className="font-medium">{title}</p>
                  <p className="mt-0.5 text-sm text-balance text-brand-tint">{text}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>

        <p className="hidden text-sm text-brand-tint lg:block">Les résultats de l&apos;IA sont à vérifier.</p>
      </div>
    </div>
  );
}
