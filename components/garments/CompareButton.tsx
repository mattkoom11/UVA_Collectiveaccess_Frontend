"use client";

import { Scale } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { MAX_COMPARE, addCompareId, readStoredCompareIds, writeStoredCompareIds } from "@/lib/compareList";

interface CompareButtonProps {
  garmentId: string;
  variant?: "icon" | "button";
  className?: string;
}

type Status = "idle" | "added" | "in-list" | "full";

export default function CompareButton({ garmentId, variant = "icon", className = "" }: CompareButtonProps) {
  const router = useRouter();
  const [status, setStatus] = useState<Status>("idle");

  // Reflect the stored list after mount (localStorage isn't readable during SSR).
  useEffect(() => {
    const ids = readStoredCompareIds();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time sync from storage
    if (ids.includes(garmentId)) setStatus("in-list");
  }, [garmentId]);

  const handleClick = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();

    const current = readStoredCompareIds();
    if (!current.includes(garmentId) && current.length >= MAX_COMPARE) {
      // Full: open the page so the visitor can make room, and say why.
      setStatus("full");
      setTimeout(() => router.push(`/compare?ids=${current.join(",")}`), 900);
      return;
    }
    const next = addCompareId(current, garmentId);
    writeStoredCompareIds(next);
    setStatus(next === current ? "in-list" : "added");
    setTimeout(() => router.push(`/compare?ids=${next.join(",")}`), next === current ? 0 : 300);
  };

  const label =
    status === "added" ? "Added" : status === "in-list" ? "View comparison" : status === "full" ? `Comparing ${MAX_COMPARE} already` : "Compare";

  if (variant === "button") {
    return (
      <button
        onClick={handleClick}
        className={`compare-button flex items-center gap-2 text-xs uppercase tracking-[0.2em] font-light transition-colors border border-archive-border px-4 py-2 hover:border-archive-border-hover ${
          status === "idle" ? "text-archive-muted hover:text-archive-fg" : "text-archive-fg border-archive-border-hover"
        } ${className}`}
        aria-label={status === "idle" ? "Add to comparison" : label}
      >
        <Scale className="w-4 h-4" aria-hidden />
        <span aria-live="polite">{label}</span>
      </button>
    );
  }

  return (
    <button
      onClick={handleClick}
      className={`compare-button p-2 rounded-full transition-all text-archive-muted hover:text-archive-muted-subtle hover:bg-archive-surface/50 ${className}`}
      aria-label={status === "idle" ? "Add to comparison" : label}
      title={label}
    >
      <Scale className="w-5 h-5" aria-hidden />
    </button>
  );
}
