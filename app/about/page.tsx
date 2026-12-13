import PageLayout from "@/components/layout/PageLayout";

export default function AboutPage() {
  return (
    <PageLayout>
      <div className="max-w-4xl mx-auto px-4 py-12 md:py-20">
        {/* Page Header */}
        <div className="mb-12 md:mb-16 text-center">
          <h1 className="text-3xl md:text-4xl lg:text-5xl font-light tracking-tight mb-4 text-archive-fg">
            About UVA Fashion
          </h1>
          <p className="text-sm md:text-base text-archive-muted font-light max-w-[min(42rem,70ch)] mx-auto leading-[1.7]">
            Exploring the intersection of fashion history, digital preservation, and cultural heritage
          </p>
        </div>

        {/* Main Content — comfortable measure for long reading */}
        <div className="prose-measure mx-auto space-y-10 md:space-y-14">
          {/* UVA Fashion Project */}
          <section className="space-y-4">
            <h2 className="text-2xl md:text-3xl font-light tracking-tight text-archive-fg">
              The UVA Fashion Project
            </h2>
            <div className="space-y-4 text-archive-muted font-light leading-[1.7]">
              <p>
                UVA Fashion is the online home of the University of Virginia&apos;s Historic Clothing Collection.
                It brings the collection&apos;s catalogue, photography and 3D scans together in one place, so anyone
                can study the garments without handling them.
              </p>
              <p>
                Visitors can walk a virtual museum hall, wing by wing from the eighteenth century to the present,
                or browse and search the full collection. Each garment tells a story: of fashion and design, and
                of the people who wore it and the era it comes from.
              </p>
            </div>
          </section>

          {/* Ornament Divider */}
          <div className="flex items-center justify-center gap-3 py-10 md:py-14">
            <div className="h-px w-12 bg-archive-border" />
            <div className="w-1 h-1 rounded-full bg-archive-border" />
            <div className="h-px w-12 bg-archive-border" />
          </div>

          {/* Historic Clothing Collection */}
          <section className="space-y-4">
            <h2 className="text-2xl md:text-3xl font-light tracking-tight text-archive-fg">
              The Historic Clothing Collection
            </h2>
            <div className="space-y-4 text-archive-muted font-light leading-[1.7]">
              <p>
                The University of Virginia&apos;s Historic Clothing Collection preserves dress from the 1770s to the
                1990s, American and international. Dresses, ensembles, outerwear, shirts and jackets sit alongside
                hundreds of accessories, and each piece captures the materials, techniques and tastes of its moment.
              </p>
              <p>
                The collection is a resource for researchers, students and anyone curious about dress. The garments
                document not only changing styles but the economic, social and cultural forces behind them.
              </p>
            </div>
          </section>

          {/* Ornament Divider */}
          <div className="flex items-center justify-center gap-3 py-10 md:py-14">
            <div className="h-px w-12 bg-archive-border" />
            <div className="w-1 h-1 rounded-full bg-archive-border" />
            <div className="h-px w-12 bg-archive-border" />
          </div>

          {/* The collection online */}
          <section className="space-y-4">
            <h2 className="text-2xl md:text-3xl font-light tracking-tight text-archive-fg">
              The Collection Online
            </h2>
            <div className="space-y-4 text-archive-muted font-light leading-[1.7]">
              <p>
                More than 1,300 garments are online, with over 6,000 photographs. Every photograph opens in a deep-zoom
                viewer, close enough to see the weave of the cloth and individual stitches.
              </p>
              <p>
                The records come from the collection&apos;s own catalogue, maintained in CollectiveAccess, so the site
                grows as cataloguing and photography continue. Thirty garments have also been scanned in 3D and stand
                on the runway of the virtual hall.
              </p>
            </div>
          </section>

          {/* Ornament Divider */}
          <div className="flex items-center justify-center gap-3 py-10 md:py-14">
            <div className="h-px w-12 bg-archive-border" />
            <div className="w-1 h-1 rounded-full bg-archive-border" />
            <div className="h-px w-12 bg-archive-border" />
          </div>

          {/* Photogrammetry and 3D Capture */}
          <section className="space-y-4">
            <h2 className="text-2xl md:text-3xl font-light tracking-tight text-archive-fg">
              Photogrammetry and 3D Capture
            </h2>
            <div className="space-y-4 text-archive-muted font-light leading-[1.7]">
              <p>
                This project leverages advanced photogrammetry techniques to create detailed 3D models of historic
                garments. Photogrammetry—the science of making measurements from photographs—allows us to capture
                the three-dimensional form, texture, and details of each piece with remarkable precision.
              </p>
              <p>
                By photographing each garment from multiple angles and processing these images through specialized
                software, we create digital models that preserve not just the visual appearance but the physical
                structure of these historic textiles. These 3D models enable virtual exploration that goes far beyond
                traditional photography, allowing users to rotate, zoom, and examine garments from every angle.
              </p>
              <p>
                This approach opens new possibilities for preservation, research, and public engagement. Fragile garments
                can be studied in detail without physical handling, and the collection becomes accessible to audiences
                worldwide, transcending the limitations of physical museum space.
              </p>
            </div>
          </section>

          {/* Ornament Divider */}
          <div className="flex items-center justify-center gap-3 py-10 md:py-14">
            <div className="h-px w-12 bg-archive-border" />
            <div className="w-1 h-1 rounded-full bg-archive-border" />
            <div className="h-px w-12 bg-archive-border" />
          </div>

          {/* Technology and Future */}
          <section className="space-y-4">
            <h2 className="text-2xl md:text-3xl font-light tracking-tight text-archive-fg">
              Looking Forward
            </h2>
            <div className="space-y-4 text-archive-muted font-light leading-[1.7]">
              <p>
                More garments will be photographed and scanned, and curated virtual exhibitions are on the way.
              </p>
              <p>
                Our goal is a living archive that grows with the collection, deepening what we know about these
                garments through ongoing research, new acquisitions and community engagement. We invite you to
                explore, discover and connect with the stories woven into every thread.
              </p>
            </div>
          </section>
        </div>
      </div>
    </PageLayout>
  );
}
