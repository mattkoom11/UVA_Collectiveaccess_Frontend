"use client";

import { useState, useCallback, useEffect, useRef } from "react";
import { X, ChevronLeft, ChevronRight, ZoomIn, ZoomOut, Download, DownloadCloud } from "lucide-react";
import DeepZoomViewer, { type DeepZoomHandle } from "./DeepZoomViewer";

const FOCUSABLE_SELECTOR =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

interface ImageGalleryProps {
  images: string[];
  /** Deep-zoom tile descriptors aligned with images; null where none exist yet. */
  zoomImages?: (string | null)[];
  title?: string;
  startIndex?: number;
  onClose?: () => void;
}

export default function ImageGallery({
  images,
  zoomImages,
  title = "Image Gallery",
  startIndex = 0,
  onClose 
}: ImageGalleryProps) {
  const [currentIndex, setCurrentIndex] = useState(startIndex);
  // Zoom relative to the fitted photo, reported by the viewer: 1 = whole photo.
  const [zoomLevel, setZoomLevel] = useState(1);
  const [hintDismissed, setHintDismissed] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const viewerRef = useRef<DeepZoomHandle>(null);

  const currentImage = images[currentIndex];
  const currentZoomUrl = zoomImages?.[currentIndex] ?? null;
  const isZoomed = zoomLevel > 1.02;

  const handleNext = useCallback(() => {
    setCurrentIndex((prev) => (prev + 1) % images.length);
    setZoomLevel(1);
  }, [images.length]);

  const handlePrevious = useCallback(() => {
    setCurrentIndex((prev) => (prev - 1 + images.length) % images.length);
    setZoomLevel(1);
  }, [images.length]);

  const handleZoomIn = useCallback(() => viewerRef.current?.zoomIn(), []);
  const handleZoomOut = useCallback(() => viewerRef.current?.zoomOut(), []);

  // Focus the dialog on open and restore focus to whatever was focused
  // before it opened when it closes/unmounts.
  useEffect(() => {
    const previouslyFocused = document.activeElement as HTMLElement | null;
    closeButtonRef.current?.focus();
    return () => {
      previouslyFocused?.focus?.();
    };
  }, []);

  // Keyboard navigation + focus trap (Tab/Shift+Tab stay within the dialog)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && onClose) {
        onClose();
      } else if (e.key === "ArrowLeft") {
        handlePrevious();
      } else if (e.key === "ArrowRight") {
        handleNext();
      } else if (e.key === "+" || e.key === "=") {
        handleZoomIn();
      } else if (e.key === "-") {
        handleZoomOut();
      } else if (e.key === "Tab" && containerRef.current) {
        const focusable = Array.from(
          containerRef.current.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)
        );
        if (focusable.length === 0) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        const active = document.activeElement;
        if (e.shiftKey && active === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && active === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose, handlePrevious, handleNext, handleZoomIn, handleZoomOut]);

  const handleResetZoom = () => viewerRef.current?.reset();

  // The hint auto-dismisses after 3s. Which devices see it at all is decided
  // in CSS (`pointer-coarse:`) rather than here, so this effect never sets
  // state synchronously on mount (which would trigger a cascading render).
  useEffect(() => {
    const t = setTimeout(() => setHintDismissed(true), 3000);
    return () => clearTimeout(t);
  }, []);

  const handleDownload = () => {
    if (currentImage) {
      const link = document.createElement("a");
      link.href = currentImage;
      link.download = `garment-image-${currentIndex + 1}.jpg`;
      link.click();
    }
  };

  const handleDownloadAll = async () => {
    // Download all images as a zip (requires JSZip library for full implementation)
    // For now, download them sequentially
    for (let i = 0; i < images.length; i++) {
      if (images[i]) {
        const link = document.createElement("a");
        link.href = images[i];
        link.download = `garment-image-${i + 1}.jpg`;
        link.click();
        // Small delay between downloads
        await new Promise(resolve => setTimeout(resolve, 300));
      }
    }
  };

  if (images.length === 0) {
    return null;
  }

  return (
    <div
      ref={containerRef}
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-50 bg-black/95 flex items-center justify-center"
    >
      {/* Close button */}
      <button
        ref={closeButtonRef}
        onClick={onClose}
        className="absolute top-4 right-4 z-10 text-archive-muted-subtle hover:text-white transition-colors p-2 bg-black/50 rounded-full hover:bg-black/70"
        aria-label="Close gallery"
      >
        <X className="w-6 h-6" />
      </button>

      {/* Image container */}
      <div className="relative w-full h-full flex items-center justify-center p-4">
        {/* Previous button */}
        {images.length > 1 && (
          <button
            onClick={handlePrevious}
            className="absolute left-4 z-10 text-archive-muted-subtle hover:text-white transition-colors p-3 bg-black/50 rounded-full hover:bg-black/70"
            aria-label="Previous image"
          >
            <ChevronLeft className="w-6 h-6" />
          </button>
        )}

        {/* Photo: OpenSeadragon handles wheel, drag, pinch and double-tap zoom */}
        <div className="absolute inset-0 pb-24" onPointerDown={() => setHintDismissed(true)}>
          {currentImage ? (
            <DeepZoomViewer
              key={currentIndex}
              ref={viewerRef}
              url={currentImage}
              zoomUrl={currentZoomUrl}
              label={`${title} - Image ${currentIndex + 1}`}
              onZoomChange={setZoomLevel}
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center">
              <p className="text-archive-muted">Image {currentIndex + 1}</p>
            </div>
          )}
        </div>

        {/* Next button */}
        {images.length > 1 && (
          <button
            onClick={handleNext}
            className="absolute right-4 z-10 text-archive-muted-subtle hover:text-white transition-colors p-3 bg-black/50 rounded-full hover:bg-black/70"
            aria-label="Next image"
          >
            <ChevronRight className="w-6 h-6" />
          </button>
        )}
      </div>

      {/* Zoom hint — touch devices only (via CSS), auto-dismisses after 3s or on first touch */}
      {!hintDismissed && (
        <div className="pointer-events-none absolute bottom-16 inset-x-0 hidden pointer-coarse:flex justify-center z-10">
          <span className="bg-black/60 text-white/80 text-xs px-4 py-1.5 tracking-widest uppercase">
            pinch to zoom
          </span>
        </div>
      )}

      {/* Controls bar */}
      <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-10 bg-black/70 backdrop-blur-sm px-6 py-3 flex items-center gap-4">
        {/* Image counter */}
        <div className="text-sm text-archive-muted-subtle font-light whitespace-nowrap">
          {currentIndex + 1} / {images.length}
        </div>

        {/* Zoom controls */}
        <div className="flex items-center gap-2 border-l border-r border-archive-border px-4">
          <button
            onClick={handleZoomOut}
            disabled={!isZoomed}
            className="text-archive-muted-subtle hover:text-white transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
            aria-label="Zoom out"
          >
            <ZoomOut className="w-5 h-5" />
          </button>
          <span className="text-xs text-archive-muted min-w-[3rem] text-center" aria-live="polite">
            {Math.round(zoomLevel * 100)}%
          </span>
          <button
            onClick={handleZoomIn}
            className="text-archive-muted-subtle hover:text-white transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
            aria-label="Zoom in"
          >
            <ZoomIn className="w-5 h-5" />
          </button>
          {isZoomed && (
            <button
              onClick={handleResetZoom}
              className="ml-2 text-xs text-archive-muted hover:text-archive-fg transition-colors"
            >
              Reset
            </button>
          )}
        </div>

        {/* Download buttons */}
        <div className="flex items-center gap-2 border-l border-archive-border pl-4">
          <button
            onClick={handleDownload}
            className="text-archive-muted-subtle hover:text-white transition-colors"
            aria-label="Download current image"
            title="Download current image"
          >
            <Download className="w-5 h-5" />
          </button>
          {images.length > 1 && (
            <button
              onClick={handleDownloadAll}
              className="text-archive-muted-subtle hover:text-white transition-colors"
              aria-label="Download all images"
              title="Download all images"
            >
              <DownloadCloud className="w-5 h-5" />
            </button>
          )}
        </div>

        {/* Keyboard hints */}
        <div className="text-xs text-archive-muted font-light border-l border-archive-border pl-4">
          <span className="hidden md:inline">← → Navigate</span>
          <span className="hidden md:inline ml-2">+ - Zoom</span>
          <span className="hidden md:inline ml-2">ESC Close</span>
        </div>
      </div>

      {/* Thumbnail strip (optional, for many images) */}
      {images.length > 1 && images.length <= 10 && (
        <div className="absolute bottom-20 left-1/2 -translate-x-1/2 z-10 flex gap-2 max-w-4xl overflow-x-auto px-4">
          {images.map((img, index) => (
            <button
              key={index}
              onClick={() => {
                setCurrentIndex(index);
                handleResetZoom();
              }}
              className={`flex-shrink-0 w-16 h-16 border transition-all ${
 index === currentIndex
                  ? "border-archive-fg scale-110"
                  : "border-archive-border hover:border-archive-border-hover"
              }`}
            >
              {img ? (
                <img
                  src={img}
                  alt={`Thumbnail ${index + 1}`}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full bg-archive-surface-muted flex items-center justify-center text-xs text-archive-muted">
                  {index + 1}
                </div>
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

