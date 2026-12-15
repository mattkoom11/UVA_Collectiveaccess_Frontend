"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import { X, Plus, FileText, FileSpreadsheet, File, GitCompare, Search, Check } from "lucide-react";
import { Garment } from "@/types/garment";
import { WINGS, getPreviewModelUrl } from "@/lib/museum";
import {
  MAX_COMPARE,
  addCompareId,
  allSame,
  parseCompareIds,
  readStoredCompareIds,
  removeCompareId,
  searchCompareCandidates,
  writeStoredCompareIds,
} from "@/lib/compareList";
import EmptyState from "./EmptyState";
import Garment3DViewer from "./Garment3DViewer";
import ErrorBoundary from "./ErrorBoundary";
import { exportToCSV, exportToJSON, exportToPDF } from "@/lib/exportUtils";
import { getAnalytics } from "@/lib/analytics";

interface ComparePageClientProps {
  allGarments: Garment[];
}

const ERA_LABELS = new Map(WINGS.map((w) => [w.era, w.label]));

function title(g: Garment): string {
  return g.name || g.label || g.editorial_title || "Untitled garment";
}

function thumbSrc(g: Garment): string | undefined {
  return g.thumbnailUrl || g.imageUrl || g.images?.[0] || undefined;
}

function dateText(g: Garment): string {
  if (g.date) return g.date;
  if (g.decade) return g.decade;
  if (g.yearApprox) return `c. ${g.yearApprox}`;
  return "";
}

function listText(v: string[] | string | undefined): string {
  if (!v) return "";
  return Array.isArray(v) ? v.join(", ") : v;
}

interface Row {
  label: string;
  value: (g: Garment) => string;
  render?: (g: Garment) => React.ReactNode;
}

const ROWS: Row[] = [
  { label: "Accession no.", value: (g) => g.accessionNumber ?? "" },
  { label: "Date", value: dateText },
  { label: "Era", value: (g) => (g.era ? ERA_LABELS.get(g.era) ?? g.era : "") },
  { label: "Type", value: (g) => g.work_type || g.type || "" },
  { label: "Maker", value: (g) => g.maker ?? "" },
  {
    label: "Colors",
    value: (g) => listText(g.colors),
    render: (g) => (
      <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
        {(g.colors ?? []).map((c) => (
          <span key={c} className="inline-flex items-center gap-1.5">
            <span className="h-3 w-3 shrink-0 rounded-full border border-archive-border" style={{ backgroundColor: c }} aria-hidden />
            {c}
          </span>
        ))}
      </span>
    ),
  },
  { label: "Materials", value: (g) => listText(g.materials) },
  { label: "Function", value: (g) => listText(g.function) },
  { label: "Gender", value: (g) => g.gender ?? "" },
  { label: "Dimensions", value: (g) => g.dimensions ?? "" },
  { label: "Condition", value: (g) => g.condition ?? "" },
  { label: "Collection", value: (g) => g.collection ?? "" },
];

function Thumb({ garment, sizes }: { garment: Garment; sizes: string }) {
  const src = thumbSrc(garment);
  const [failed, setFailed] = useState(false);
  return (
    <div className="relative aspect-[3/4] overflow-hidden bg-archive-surface-muted">
      {src && !failed ? (
        <Image src={src} alt={title(garment)} fill sizes={sizes} className="object-cover" onError={() => setFailed(true)} />
      ) : (
        <div className="absolute inset-0 flex items-center justify-center px-2 text-center text-[10px] uppercase tracking-widest text-archive-muted">
          {garment.accessionNumber || "No photo"}
        </div>
      )}
    </div>
  );
}

const exportBtn =
  "text-xs uppercase tracking-[0.2em] text-archive-muted hover:text-archive-fg transition-colors border border-archive-border px-4 py-2 hover:border-archive-border-hover flex items-center gap-2";

export default function ComparePageClient({ allGarments }: ComparePageClientProps) {
  const searchParams = useSearchParams();
  const router = useRouter();
  const [query, setQuery] = useState("");

  // The URL is the one source of truth, so a comparison can be shared or
  // bookmarked; localStorage only mirrors it for CompareButton.
  const compareIds = useMemo(() => parseCompareIds(searchParams.get("ids")), [searchParams]);

  const setCompareIds = useCallback(
    (ids: string[]) => {
      writeStoredCompareIds(ids);
      router.replace(ids.length > 0 ? `/compare?ids=${ids.map(encodeURIComponent).join(",")}` : "/compare", {
        scroll: false,
      });
    },
    [router],
  );

  // Opened without ?ids= (e.g. from the nav): pick up the stored list. With
  // ?ids= (a shared link, or the collection's bulk compare), adopt the URL.
  useEffect(() => {
    if (compareIds.length === 0) {
      const stored = readStoredCompareIds();
      if (stored.length > 0) setCompareIds(stored);
    } else {
      writeStoredCompareIds(compareIds);
    }
    // Only on first load; later changes go through setCompareIds.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Resolve from the server-provided list: in the browser, lib/garments only
  // sees the static JSON, not the CA cache that carries the 3D model files.
  const byId = useMemo(() => new Map(allGarments.map((g) => [g.id, g])), [allGarments]);
  const compareGarments = useMemo(
    () => compareIds.map((id) => byId.get(id)).filter((g): g is Garment => g !== undefined),
    [byId, compareIds],
  );
  const missingCount = compareIds.length - compareGarments.length;

  const candidates = useMemo(
    () => searchCompareCandidates(allGarments, query, compareIds, 12),
    [allGarments, query, compareIds],
  );

  // Hide rows nobody has a value for; they'd be a column of dashes.
  const rows = useMemo(
    () => ROWS.filter((r) => compareGarments.some((g) => r.value(g) !== "")),
    [compareGarments],
  );
  const anyModel = compareGarments.some((g) => getPreviewModelUrl(g));
  const isFull = compareIds.length >= MAX_COMPARE;

  const add = (id: string) => setCompareIds(addCompareId(compareIds, id));
  const remove = (id: string) => setCompareIds(removeCompareId(compareIds, id));
  const clear = () => setCompareIds([]);

  const stamp = () => `garment-comparison-${Date.now()}`;
  const exportJSON = () => {
    exportToJSON(compareGarments, `${stamp()}.json`);
    getAnalytics().trackExport("json", compareGarments.length);
  };
  const exportCSV = () => {
    exportToCSV(compareGarments, `${stamp()}.csv`);
    getAnalytics().trackExport("csv", compareGarments.length);
  };
  const exportPDF = async () => {
    await exportToPDF(compareGarments, `${stamp()}.pdf`);
    getAnalytics().trackExport("pdf", compareGarments.length);
  };

  return (
    <div className="min-h-screen bg-archive-bg text-archive-fg">
      <div className="max-w-7xl mx-auto px-4 py-12 md:py-20">
        <div className="mb-12 md:mb-16 text-center">
          <h1 className="text-3xl md:text-4xl lg:text-5xl font-light tracking-tight mb-4">Compare Garments</h1>
          <p className="text-sm md:text-base text-archive-muted font-light max-w-2xl mx-auto">
            Choose up to {MAX_COMPARE} garments to see side by side. Rows where every garment matches are marked.
          </p>
        </div>

        {missingCount > 0 && (
          <p role="status" className="print-hide mb-6 border border-archive-border px-4 py-3 text-sm text-archive-muted">
            {missingCount === 1 ? "One garment in this link is" : `${missingCount} garments in this link are`} no longer in
            the public collection.
          </p>
        )}

        {/* Picker */}
        {!isFull && (
          <section className="print-hide mb-10 border border-archive-border bg-archive-surface/30 p-4 md:p-6" aria-labelledby="compare-add">
            <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <h2 id="compare-add" className="text-sm uppercase tracking-[0.2em] text-archive-muted">
                Add garments · {compareIds.length} of {MAX_COMPARE}
              </h2>
              <label className="relative block w-full sm:w-80">
                <span className="sr-only">Search garments to add</span>
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-archive-muted" aria-hidden />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Name, accession no., type…"
                  className="w-full border border-archive-border bg-archive-bg py-2 pl-9 pr-3 text-sm text-archive-fg placeholder:text-archive-muted focus:border-archive-border-hover focus:outline-none"
                />
              </label>
            </div>

            {candidates.length > 0 ? (
              <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
                {candidates.map((garment) => (
                  <li key={garment.id}>
                    <button
                      onClick={() => add(garment.id)}
                      className="group flex h-full w-full flex-col border border-archive-border text-left transition-colors hover:border-archive-border-hover"
                      aria-label={`Add ${title(garment)} to comparison`}
                    >
                      <Thumb garment={garment} sizes="(max-width: 640px) 50vw, 16vw" />
                      <span className="flex flex-1 flex-col gap-1 p-2">
                        <span className="line-clamp-2 text-xs text-archive-muted-subtle group-hover:text-archive-fg">
                          {title(garment)}
                        </span>
                        <span className="mt-auto flex items-center gap-1 text-[11px] text-archive-muted">
                          <Plus className="h-3 w-3" aria-hidden /> Add
                        </span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="py-6 text-center text-sm text-archive-muted">No garments match “{query}”.</p>
            )}

            <div className="mt-4 text-center">
              <Link href="/collection" className="text-xs uppercase tracking-[0.2em] text-archive-muted hover:text-archive-fg transition-colors">
                Browse the full collection →
              </Link>
            </div>
          </section>
        )}

        {compareGarments.length === 0 ? (
          <EmptyState
            icon={GitCompare}
            title="Nothing to compare yet"
            description={`Add garments above, use the Compare button on any garment page, or select 2–${MAX_COMPARE} garments in the collection.`}
            actionLabel="Browse collection"
            actionHref="/collection"
          />
        ) : (
          <div className="space-y-6">
            <div className="print-hide flex flex-wrap items-center justify-between gap-3">
              <button onClick={clear} className="text-xs uppercase tracking-[0.2em] text-archive-muted hover:text-archive-fg transition-colors">
                Clear all
              </button>
              <div className="flex flex-wrap gap-2">
                <button onClick={exportJSON} className={exportBtn} title="Export as JSON">
                  <FileText className="w-4 h-4" aria-hidden /> JSON
                </button>
                <button onClick={exportCSV} className={exportBtn} title="Export as CSV">
                  <FileSpreadsheet className="w-4 h-4" aria-hidden /> CSV
                </button>
                <button onClick={exportPDF} className={exportBtn} title="Export as PDF">
                  <File className="w-4 h-4" aria-hidden /> PDF
                </button>
              </div>
            </div>

            {compareGarments.length === 1 && (
              <p className="print-hide text-sm text-archive-muted">Add at least one more garment to compare.</p>
            )}

            <div className="overflow-x-auto" id="comparison-table">
              <table className="w-full table-fixed border-collapse" style={{ minWidth: `${140 + compareGarments.length * 200}px` }}>
                <colgroup>
                  <col className="w-[140px]" />
                  {compareGarments.map((g) => (
                    <col key={g.id} />
                  ))}
                </colgroup>
                <thead>
                  <tr className="border-b border-archive-border">
                    <th scope="col" className="p-4 text-left align-bottom text-xs uppercase tracking-[0.2em] text-archive-muted font-light">
                      <span className="sr-only">Property</span>
                    </th>
                    {compareGarments.map((garment) => (
                      <th key={garment.id} scope="col" className="p-4 text-left align-top font-normal">
                        <div className="relative max-w-[220px]">
                          <button
                            onClick={() => remove(garment.id)}
                            className="print-hide absolute right-1 top-1 z-10 rounded-full bg-archive-bg/80 p-1.5 text-archive-muted transition-colors hover:text-archive-fg"
                            aria-label={`Remove ${title(garment)} from comparison`}
                          >
                            <X className="w-4 h-4" />
                          </button>
                          <Link href={`/garments/${garment.slug}`} className="group block">
                            <Thumb garment={garment} sizes="(max-width: 768px) 50vw, 25vw" />
                            <span className="mt-3 block text-sm font-light leading-snug text-archive-muted-subtle group-hover:text-archive-fg">
                              {title(garment)}
                            </span>
                          </Link>
                        </div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => {
                    const values = compareGarments.map(row.value);
                    const shared = allSame(values);
                    return (
                      <tr key={row.label} className={`border-b border-archive-border ${shared ? "bg-archive-surface/40" : ""}`}>
                        <th scope="row" className="p-4 text-left align-top text-xs font-normal uppercase tracking-[0.1em] text-archive-muted">
                          {row.label}
                          {shared && (
                            <span className="mt-1 flex items-center gap-1 normal-case tracking-normal text-[11px] text-archive-muted-subtle">
                              <Check className="h-3 w-3" aria-hidden /> Same for all
                            </span>
                          )}
                        </th>
                        {compareGarments.map((garment, i) => (
                          <td key={garment.id} className="p-4 align-top text-sm text-archive-muted-subtle break-words">
                            {values[i] === "" ? (
                              <span className="text-archive-muted" aria-label="Not recorded">—</span>
                            ) : row.render ? (
                              row.render(garment)
                            ) : (
                              values[i]
                            )}
                          </td>
                        ))}
                      </tr>
                    );
                  })}
                  {anyModel && (
                    <tr className="print-hide">
                      <th scope="row" className="p-4 text-left align-top text-xs font-normal uppercase tracking-[0.1em] text-archive-muted">
                        3D scan
                      </th>
                      {compareGarments.map((garment) => {
                        const modelUrl = getPreviewModelUrl(garment);
                        return (
                          <td key={garment.id} className="p-4 align-top">
                            <div className="h-80 border border-archive-border">
                              {modelUrl ? (
                                <ErrorBoundary
                                  fallback={
                                    <div className="flex h-full w-full items-center justify-center">
                                      <p className="text-xs uppercase tracking-[0.15em] text-archive-muted">3D view unavailable</p>
                                    </div>
                                  }
                                >
                                  <Garment3DViewer garment={garment} garmentId={garment.id} modelUrl={modelUrl} compact />
                                </ErrorBoundary>
                              ) : (
                                <div className="flex h-full w-full items-center justify-center">
                                  <p className="text-xs uppercase tracking-[0.15em] text-archive-muted">Not scanned yet</p>
                                </div>
                              )}
                            </div>
                          </td>
                        );
                      })}
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
