import Link from "next/link";
import { getAllGarments } from "@/lib/garments";
import PageLayout from "@/components/layout/PageLayout";
import ExhibitionsPageClient from "@/components/garments/ExhibitionsPageClient";
import { sampleExhibitions } from "@/data/exhibitions";

export default function ExhibitionsPage() {
  if (sampleExhibitions.length === 0) {
    return (
      <PageLayout>
        <div className="max-w-3xl mx-auto px-4 py-20 md:py-28 text-center">
          <h1 className="text-3xl md:text-4xl lg:text-5xl font-light tracking-tight mb-6 text-archive-fg">
            Virtual Exhibitions
          </h1>
          <p className="eyebrow mb-6">More to come</p>
          <p className="text-sm md:text-base text-archive-muted font-light leading-[1.7] max-w-xl mx-auto mb-10">
            Curated exhibitions exploring themes, eras and stories from the collection are in the works.
            In the meantime, walk the galleries or browse every garment in the collection.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-8">
            <Link href="/" className="text-xs uppercase tracking-[0.16em] text-archive-fg border-b border-archive-signal pb-1">
              Enter the galleries →
            </Link>
            <Link href="/collection" className="text-xs uppercase tracking-[0.16em] text-archive-muted hover:text-archive-fg pb-1">
              Browse the collection
            </Link>
          </div>
        </div>
      </PageLayout>
    );
  }
  const allGarments = getAllGarments();
  return (
    <PageLayout>
      <ExhibitionsPageClient allGarments={allGarments} exhibitions={sampleExhibitions} />
    </PageLayout>
  );
}
