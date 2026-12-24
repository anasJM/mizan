"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { RefreshCw } from "lucide-react";
import { CopyButton } from "@/components/copy-button";
import { MarkedText } from "@/components/marked-text";
import { SegmentedControl } from "@/components/segmented-control";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { api, ApiError } from "@/lib/api";
import type { DocumentText, DocumentView } from "@/lib/types";
import { useMediaQuery } from "@/lib/use-media-query";

type View = "file" | "text";
const VIEWS = [
  { value: "file", label: "Aperçu" },
  { value: "text", label: "Texte" },
] as const;

/** Nearly the height of the screen, so a page of the file can be read next to the AI's summary. */
const HEIGHT = "h-[70dvh] min-h-96 xl:h-[calc(100dvh-14rem)]";

/**
 * The document itself: the file (a PDF in the browser's own viewer, a DOCX converted to HTML), or the
 * text read from it. `passage`: opened from a citation or a search result, on the text, with that
 * passage highlighted. A phone has no PDF viewer inside pages: it gets the text, and "Ouvrir".
 */
export function DocumentViewer({
  document,
  passage,
  footer,
}: {
  document: DocumentView;
  passage: number | null;
  footer: ReactNode;
}) {
  const wide = useMediaQuery("(min-width: 48rem)");
  const canPreview = document.fileType === "DOCX" || (wide && navigator.pdfViewerEnabled);
  const hasText = document.textLength > 0;
  const [chosen, setChosen] = useState<View | null>(null);
  const wanted: View = chosen ?? (passage !== null && hasText ? "text" : "file");
  const view: View = !hasText ? "file" : !canPreview ? "text" : wanted;

  return (
    <Card className="gap-0 pb-0">
      <CardHeader className="border-b pb-3">
        <div className="flex min-h-8 flex-wrap items-center justify-between gap-2">
          <CardTitle>{view === "text" ? "Texte du document" : "Document"}</CardTitle>
          {canPreview && hasText && (
            <SegmentedControl label="Affichage du document" options={VIEWS} value={view} onChange={setChosen} />
          )}
        </div>
      </CardHeader>
      <CardContent className="px-0">
        {view === "text" ? (
          <TextView documentId={document.id} passage={passage} />
        ) : !canPreview ? (
          <Message>L&apos;aperçu n&apos;est pas disponible sur cet appareil : utilisez « Ouvrir » ou « Télécharger ».</Message>
        ) : document.fileType === "PDF" ? (
          <PdfView documentId={document.id} title={document.title} />
        ) : (
          <DocxView documentId={document.id} title={document.title} />
        )}
      </CardContent>
      <CardFooter className="border-t bg-transparent py-3 text-xs text-muted-foreground">{footer}</CardFooter>
    </Card>
  );
}

type LoadState<T> = { kind: "loading" } | { kind: "error"; message: string } | { kind: "ready"; value: T };

/** Loads once per `key`; `load` gets a signal aborted when the view closes. */
function useLoaded<T>(key: string, load: (signal: AbortSignal) => Promise<T>) {
  const [state, setState] = useState<{ key: string; result: LoadState<T> } | null>(null);
  const [retryKey, setRetryKey] = useState(0);
  const loader = useRef(load);

  useEffect(() => {
    loader.current = load;
  });

  useEffect(() => {
    const controller = new AbortController();
    loader
      .current(controller.signal)
      .then((value) => {
        if (!controller.signal.aborted) setState({ key, result: { kind: "ready", value } });
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        const message = error instanceof ApiError ? error.message : "Le fichier n'a pas pu être chargé.";
        setState({ key, result: { kind: "error", message } });
      });
    return () => controller.abort();
  }, [key, retryKey]);

  const result: LoadState<T> = state?.key === key ? state.result : { kind: "loading" };
  return {
    state: result,
    retry: () => {
      setState(null);
      setRetryKey((current) => current + 1);
    },
  };
}

function Message({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-3 px-4 py-16 text-center text-sm text-muted-foreground">{children}</div>
  );
}

function LoadError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <Message>
      <p>{message}</p>
      <Button variant="outline" size="sm" onClick={onRetry}>
        <RefreshCw data-icon="inline-start" aria-hidden="true" />
        Réessayer
      </Button>
    </Message>
  );
}

function LoadingPage() {
  return (
    <div className={`flex flex-col gap-3 p-6 ${HEIGHT}`} aria-busy="true" aria-label="Chargement du document">
      <Skeleton className="h-5 w-1/2" />
      <Skeleton className="h-3 w-full" />
      <Skeleton className="h-3 w-11/12" />
      <Skeleton className="h-3 w-4/5" />
    </div>
  );
}

/**
 * The file is private and its link lasts 5 minutes: it is downloaded once and shown from the browser's
 * memory. Always typed as a PDF, whatever the file holds, so it can never run as a web page here.
 */
function PdfView({ documentId, title }: { documentId: string; title: string }) {
  const { state, retry } = useLoaded(documentId, async (signal) => {
    const { url } = await api<{ url: string }>(`/documents/${documentId}/file?download=false`, { signal });
    const response = await fetch(url, { signal });
    if (!response.ok) throw new Error(`File: ${response.status}`);
    return new Blob([await response.arrayBuffer()], { type: "application/pdf" });
  });
  const blob = state.kind === "ready" ? state.value : null;
  const frame = useRef<HTMLIFrameElement>(null);

  // The address of the file in memory, given back when the view closes.
  useEffect(() => {
    if (!blob || !frame.current) return;
    const url = URL.createObjectURL(blob);
    frame.current.src = `${url}#navpanes=0&view=FitH`;
    return () => URL.revokeObjectURL(url);
  }, [blob]);

  if (state.kind === "loading") return <LoadingPage />;
  if (state.kind === "error") return <LoadError message={state.message} onRetry={retry} />;
  return <iframe ref={frame} title={`Aperçu de « ${title} »`} className={`w-full ${HEIGHT}`} />;
}

/**
 * The HTML comes from a file somebody uploaded: the frame has no script, no form and no access to the
 * page (`sandbox`), and loads nothing from the network (`Content-Security-Policy`).
 */
function docxPage(html: string): string {
  return `<!doctype html><html><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'">
<style>
  body { font: 15px/1.6 system-ui, sans-serif; color: #1c1917; max-width: 46rem; margin: 0 auto; padding: 1.5rem; overflow-wrap: anywhere; }
  p, h1, h2, h3, h4, h5, h6, li, td, th { unicode-bidi: plaintext; text-align: start; }
  h1 { font-size: 1.35rem; } h2 { font-size: 1.15rem; } h3, h4, h5, h6 { font-size: 1rem; }
  table { border-collapse: collapse; width: 100%; } td, th { border: 1px solid #e7e5e4; padding: .35rem .6rem; vertical-align: top; }
  img { max-width: 100%; height: auto; } a { color: inherit; pointer-events: none; }
</style></head><body>${html}</body></html>`;
}

function DocxView({ documentId, title }: { documentId: string; title: string }) {
  const { state, retry } = useLoaded(documentId, (signal) =>
    api<{ html: string }>(`/documents/${documentId}/preview`, { signal }),
  );
  if (state.kind === "loading") return <LoadingPage />;
  if (state.kind === "error") return <LoadError message={state.message} onRetry={retry} />;
  return (
    <iframe
      sandbox=""
      srcDoc={docxPage(state.value.html)}
      title={`Aperçu de « ${title} »`}
      className={`w-full bg-white ${HEIGHT}`}
    />
  );
}

function TextView({ documentId, passage }: { documentId: string; passage: number | null }) {
  const query = passage === null ? "" : `?passage=${passage}`;
  const { state, retry } = useLoaded(`${documentId}${query}`, (signal) =>
    api<DocumentText>(`/documents/${documentId}/text${query}`, { signal }),
  );
  const mark = useRef<HTMLElement>(null);
  const range = state.kind === "ready" ? state.value.passage : null;

  useEffect(() => {
    if (range) mark.current?.scrollIntoView({ block: "center" });
  }, [range]);

  if (state.kind === "loading") return <LoadingPage />;
  if (state.kind === "error") return <LoadError message={state.message} onRetry={retry} />;
  const { text } = state.value;
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-1.5 text-xs text-muted-foreground">
        <span>
          {passage === null
            ? `${text.length.toLocaleString("fr-FR")} caractères, sans la mise en page du fichier`
            : range
              ? `Passage ${passage + 1} surligné`
              : "Ce passage n'a pas été retrouvé dans le texte."}
        </span>
        <CopyButton text={text} label="Copier tout le texte">
          Copier
        </CopyButton>
      </div>
      {/* Each paragraph in its own direction: French and Arabic can be in one document. */}
      <div
        className={`overflow-y-auto px-4 py-4 text-sm leading-relaxed break-words whitespace-pre-line [unicode-bidi:plaintext] ${HEIGHT}`}
        tabIndex={0}
        role="region"
        aria-label="Texte du document"
      >
        <MarkedText text={text} ranges={range ? [range] : []} firstRef={mark} />
      </div>
    </>
  );
}
