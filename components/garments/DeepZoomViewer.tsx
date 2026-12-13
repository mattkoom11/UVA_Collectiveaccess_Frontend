"use client";

import { useEffect, useImperativeHandle, useRef, useState, type Ref } from "react";
import type OpenSeadragonType from "openseadragon";

export interface DeepZoomHandle {
  zoomIn(): void;
  zoomOut(): void;
  reset(): void;
}

interface DeepZoomViewerProps {
  /** The full photo; opened whole when there are no tiles or they fail to load. */
  url: string;
  /** Deep-zoom tile descriptor (.dzi) for the photo, when tiles have been made. */
  zoomUrl?: string | null;
  label: string;
  /** Zoom relative to the fitted photo: 1 = whole photo in view. */
  onZoomChange?: (relativeZoom: number) => void;
  ref?: Ref<DeepZoomHandle>;
}

const ZOOM_STEP = 1.5;

/**
 * One photo in OpenSeadragon. With tiles, the browser fetches only the part
 * of a 24-megapixel photo on screen at the current zoom; without them it
 * downloads the full photo once. Both zoom to the camera's own pixels.
 */
export default function DeepZoomViewer({ url, zoomUrl, label, onZoomChange, ref }: DeepZoomViewerProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const viewerRef = useRef<OpenSeadragonType.Viewer | null>(null);
  const onZoomRef = useRef(onZoomChange);
  const [status, setStatus] = useState<"loading" | "ready" | "failed">("loading");

  useEffect(() => {
    onZoomRef.current = onZoomChange;
  }, [onZoomChange]);

  useImperativeHandle(ref, () => ({
    zoomIn: () => viewerRef.current?.viewport.zoomBy(ZOOM_STEP).applyConstraints(),
    zoomOut: () => viewerRef.current?.viewport.zoomBy(1 / ZOOM_STEP).applyConstraints(),
    reset: () => viewerRef.current?.viewport.goHome(),
  }), []);

  useEffect(() => {
    let cancelled = false;
    let viewer: OpenSeadragonType.Viewer | null = null;
    const fullPhoto = { type: "image", url, buildPyramid: false };

    // OpenSeadragon touches window on import, so it loads only in the browser,
    // and only once someone opens a photo.
    import("openseadragon").then(({ default: OpenSeadragon }) => {
      if (cancelled || !containerRef.current) return;
      viewer = OpenSeadragon({
        element: containerRef.current,
        tileSources: zoomUrl || fullPhoto,
        // The canvas drawer shows photos from another host without CORS
        // headers; the WebGL drawer would need them.
        drawer: "canvas",
        crossOriginPolicy: false,
        showNavigationControl: false,
        showNavigator: true,
        navigatorPosition: "TOP_LEFT",
        maxZoomPixelRatio: 3,
        visibilityRatio: 0.6,
        animationTime: 0.6,
        gestureSettingsMouse: { clickToZoom: false, dblClickToZoom: true },
        gestureSettingsTouch: { pinchToZoom: true, flickEnabled: true },
      });
      viewerRef.current = viewer;

      const reportZoom = () => {
        const v = viewer?.viewport;
        if (v) onZoomRef.current?.(v.getZoom(true) / v.getHomeZoom());
      };
      viewer.addHandler("open", () => {
        setStatus("ready");
        reportZoom();
      });
      viewer.addHandler("zoom", reportZoom);
      // The gallery's own keyboard shortcuts handle + / - and the arrows;
      // without this they would also pan or zoom a second time.
      viewer.addHandler("canvas-key", (e) => {
        e.preventDefaultAction = true;
      });
      let triedFullPhoto = !zoomUrl;
      viewer.addHandler("open-failed", () => {
        if (!triedFullPhoto && viewer) {
          triedFullPhoto = true;
          viewer.open({ tileSource: fullPhoto });
          return;
        }
        setStatus("failed");
      });
    }).catch(() => {
      if (!cancelled) setStatus("failed");
    });

    return () => {
      cancelled = true;
      viewer?.destroy();
      viewerRef.current = null;
    };
  }, [url, zoomUrl]);

  return (
    <div className="relative w-full h-full">
      <div ref={containerRef} className="absolute inset-0" role="img" aria-label={label} />
      {status === "loading" && (
        <p className="pointer-events-none absolute inset-0 flex items-center justify-center text-sm text-archive-muted">
          Loading photo…
        </p>
      )}
      {status === "failed" && (
        <p className="absolute inset-0 flex items-center justify-center text-sm text-archive-muted">
          This photo could not be loaded.
        </p>
      )}
    </div>
  );
}
