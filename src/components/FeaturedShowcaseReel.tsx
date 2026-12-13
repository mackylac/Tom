import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  MoveHorizontal,
  Sparkles,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type {
  FeaturedReelItem,
  LightingMode,
  Project,
} from '../types/portfolio';

interface FeaturedShowcaseReelProps {
  items?: FeaturedReelItem[];
  fallbackProjects: Project[];
  enabled?: boolean;
  title?: string;
  speedSeconds?: number;
  lightingMode: LightingMode;
  onSelectProject: (projectId: string) => void;
}

/**
 * Wraps any horizontal offset smoothly into the seamless half-track interval [-halfWidth, 0).
 */
function wrapOffset(value: number, halfWidth: number): number {
  if (halfWidth <= 0) return 0;
  let wrapped = value % halfWidth;
  if (wrapped > 0) wrapped -= halfWidth;
  if (wrapped <= -halfWidth) wrapped += halfWidth;
  return wrapped;
}

export const FeaturedShowcaseReel: React.FC<FeaturedShowcaseReelProps> = ({
  items,
  fallbackProjects,
  enabled = true,
  title = 'DỰ ÁN TIÊU BIỂU · CURATED SHOWCASE REEL',
  speedSeconds = 38,
  lightingMode,
  onSelectProject,
}) => {
  const viewportRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const firstHalfRef = useRef<HTMLDivElement>(null);

  // Interactive animation & physics refs (zero React re-renders per frame -> locked 60fps)
  const offsetRef = useRef<number>(0);
  const halfWidthRef = useRef<number>(0);
  const isHoveredRef = useRef<boolean>(false);
  const isDraggingRef = useRef<boolean>(false);
  const pointerIdRef = useRef<number | null>(null);
  const dragStartXRef = useRef<number>(0);
  const dragStartOffsetRef = useRef<number>(0);
  const lastPointerXRef = useRef<number>(0);
  const lastPointerTimeRef = useRef<number>(0);
  const velocityRef = useRef<number>(0);
  const totalDragDistanceRef = useRef<number>(0);
  const suppressNextClickRef = useRef<boolean>(false);

  // Expanded Frame Lightbox State
  const [isDraggingUI, setIsDraggingUI] = useState(false);
  const [expandedIndex, setExpandedIndex] = useState<number | null>(null);
  const [isZoomed, setIsZoomed] = useState(false);
  const modalSwipeStartXRef = useRef<number | null>(null);

  // Resolve reel items: custom admin-managed items if provided, else live fallback from visible projects
  const resolvedItems = useMemo<FeaturedReelItem[]>(() => {
    if (Array.isArray(items) && items.length > 0) {
      return items.filter((item) => Boolean(item.imageUrl?.trim()));
    }
    return fallbackProjects.map((project) => ({
      id: `fallback-${project.id}`,
      imageUrl: project.coverImage,
      title: project.title,
      subtitle: `${project.category} · ${project.year}`,
      projectId: project.id,
    }));
  }, [items, fallbackProjects]);

  // Repeat base items enough times to guarantee a full seamless width even when only 1-3 photos are added
  const halfTrackItems = useMemo<FeaturedReelItem[]>(() => {
    if (resolvedItems.length === 0) return [];
    const minItemsPerHalf = 6;
    const repeats = Math.max(
      1,
      Math.ceil(minItemsPerHalf / resolvedItems.length)
    );
    const list: FeaturedReelItem[] = [];
    for (let r = 0; r < repeats; r++) {
      for (const item of resolvedItems) {
        list.push(item);
      }
    }
    return list;
  }, [resolvedItems]);

  const clampedDuration = Math.max(14, Math.min(90, speedSeconds || 38));
  const isModalOpen = expandedIndex !== null;
  const activeModalItem =
    expandedIndex !== null && resolvedItems.length > 0
      ? resolvedItems[
          ((expandedIndex % resolvedItems.length) + resolvedItems.length) %
            resolvedItems.length
        ]
      : null;

  const closeModal = useCallback(() => {
    setExpandedIndex(null);
    setIsZoomed(false);
  }, []);

  const stepModal = useCallback(
    (delta: number) => {
      if (resolvedItems.length <= 1) return;
      setIsZoomed(false);
      setExpandedIndex((prev) => {
        if (prev === null) return null;
        return (
          (((prev + delta) % resolvedItems.length) + resolvedItems.length) %
          resolvedItems.length
        );
      });
    },
    [resolvedItems.length]
  );

  // Keyboard shortcuts (Escape / ArrowLeft / ArrowRight) & Body Scroll Lock while enlarged modal is open
  useEffect(() => {
    if (!isModalOpen) return;

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        closeModal();
      } else if (e.key === 'ArrowRight') {
        stepModal(1);
      } else if (e.key === 'ArrowLeft') {
        stepModal(-1);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isModalOpen, closeModal, stepModal]);

  const applyTransform = useCallback(() => {
    const trackEl = trackRef.current;
    if (!trackEl) return;
    trackEl.style.transform = `translate3d(${offsetRef.current}px, 0, 0)`;
  }, []);

  // Measure the seamless half-track width & keep it synced on resize
  useEffect(() => {
    if (!enabled || halfTrackItems.length === 0) return;

    const measureHalfWidth = () => {
      const halfEl = firstHalfRef.current;
      if (!halfEl) return;
      const measured = halfEl.getBoundingClientRect().width;
      if (measured > 0) {
        halfWidthRef.current = measured;
        if (offsetRef.current === 0) {
          offsetRef.current = -measured * 0.5;
        } else {
          offsetRef.current = wrapOffset(offsetRef.current, measured);
        }
        applyTransform();
      }
    };

    measureHalfWidth();
    const ro = new ResizeObserver(measureHalfWidth);
    if (firstHalfRef.current) {
      ro.observe(firstHalfRef.current);
    }

    return () => {
      ro.disconnect();
    };
  }, [enabled, halfTrackItems.length, applyTransform]);

  // Continuous 60fps Left-to-Right Auto-Glide + Touch-like Drag Momentum Inertia
  useEffect(() => {
    if (!enabled || halfTrackItems.length === 0) return;

    const reducedMotionQuery = window.matchMedia(
      '(prefers-reduced-motion: reduce)'
    );
    let rafId = 0;
    let lastTimestamp = performance.now();

    const tick = (now: number) => {
      const dt = Math.min((now - lastTimestamp) / 1000, 0.05);
      lastTimestamp = now;

      const halfWidth = halfWidthRef.current;
      if (halfWidth > 0 && !isDraggingRef.current && expandedIndex === null) {
        if (Math.abs(velocityRef.current) > 8) {
          offsetRef.current = wrapOffset(
            offsetRef.current + velocityRef.current * dt,
            halfWidth
          );
          const friction = Math.pow(0.925, dt * 60);
          velocityRef.current *= friction;
          applyTransform();
        } else {
          velocityRef.current = 0;
          if (!isHoveredRef.current && !reducedMotionQuery.matches) {
            const autoSpeedPxPerSec = halfWidth / clampedDuration;
            offsetRef.current = wrapOffset(
              offsetRef.current + autoSpeedPxPerSec * dt,
              halfWidth
            );
            applyTransform();
          }
        }
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [enabled, halfTrackItems.length, clampedDuration, expandedIndex, applyTransform]);

  // Pointer Drag Handlers (Mouse Left-Click Drag & Touch Horizontal Swipe)
  // NOTE: Pointer capture is deferred until movement exceeds 5px so normal clicks
  // always reach the child frame card cleanly without being retargeted to the viewport.
  const handlePointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      if (halfWidthRef.current <= 0) return;

      isDraggingRef.current = true;
      pointerIdRef.current = e.pointerId;
      dragStartXRef.current = e.clientX;
      dragStartOffsetRef.current = offsetRef.current;
      lastPointerXRef.current = e.clientX;
      lastPointerTimeRef.current = performance.now();
      velocityRef.current = 0;
      totalDragDistanceRef.current = 0;
      suppressNextClickRef.current = false;
    },
    []
  );

  const handlePointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (!isDraggingRef.current || pointerIdRef.current !== e.pointerId) {
        return;
      }

      const halfWidth = halfWidthRef.current;
      if (halfWidth <= 0) return;

      const dxFromStart = e.clientX - dragStartXRef.current;
      totalDragDistanceRef.current = Math.max(
        totalDragDistanceRef.current,
        Math.abs(dxFromStart)
      );

      // Only enter active drag mode & capture pointer after moving past 5px threshold
      if (totalDragDistanceRef.current <= 5) {
        return;
      }

      if (!suppressNextClickRef.current) {
        suppressNextClickRef.current = true;
        setIsDraggingUI(true);
        try {
          if (!e.currentTarget.hasPointerCapture(e.pointerId)) {
            e.currentTarget.setPointerCapture(e.pointerId);
          }
        } catch {
          // Ignore if pointer capture is unavailable
        }
      }

      const now = performance.now();
      const stepDx = e.clientX - lastPointerXRef.current;
      const stepDt = Math.max((now - lastPointerTimeRef.current) / 1000, 0.004);

      const instantVelocity = Math.max(-2400, Math.min(2400, stepDx / stepDt));
      velocityRef.current = velocityRef.current * 0.55 + instantVelocity * 0.45;

      lastPointerXRef.current = e.clientX;
      lastPointerTimeRef.current = now;

      offsetRef.current = wrapOffset(
        dragStartOffsetRef.current + dxFromStart,
        halfWidth
      );
      applyTransform();
    },
    [applyTransform]
  );

  const endPointerDrag = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDraggingRef.current || pointerIdRef.current !== e.pointerId) return;

    const didActuallyDrag = totalDragDistanceRef.current > 5;
    isDraggingRef.current = false;
    pointerIdRef.current = null;
    setIsDraggingUI(false);

    if (!didActuallyDrag || performance.now() - lastPointerTimeRef.current > 90) {
      velocityRef.current = 0;
    }

    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore capture release error
    }

    if (didActuallyDrag) {
      window.setTimeout(() => {
        suppressNextClickRef.current = false;
      }, 60);
    } else {
      suppressNextClickRef.current = false;
    }
  }, []);

  const handleCardSelect = useCallback((resolvedIdx: number) => {
    if (suppressNextClickRef.current) return;
    setIsZoomed(false);
    setExpandedIndex(resolvedIdx);
  }, []);

  if (!enabled || halfTrackItems.length === 0) {
    return null;
  }

  const matboardBgClass =
    lightingMode === 'spotlight'
      ? 'bg-[#1D1C19] border-[#DFBE88]/28'
      : 'bg-[#FAF9F5] border-[#DFDCD3]';

  const renderFrameCard = (
    item: FeaturedReelItem,
    keyPrefix: string,
    idx: number
  ) => {
    const resolvedIdx = idx % resolvedItems.length;
    const frameIndexLabel = String(resolvedIdx + 1).padStart(2, '0');

    return (
      <div
        key={`${keyPrefix}-${item.id}-${idx}`}
        role="button"
        tabIndex={0}
        onClick={() => handleCardSelect(resolvedIdx)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            handleCardSelect(resolvedIdx);
          }
        }}
        aria-label={`Phóng to xem chi tiết khung tranh ${item.title}`}
        className={`group/card relative w-[236px] shrink-0 transition-all duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] sm:w-[280px] lg:w-[316px] ${
          isDraggingUI
            ? 'cursor-grabbing'
            : 'cursor-pointer hover:z-30 hover:-translate-y-1.5 hover:scale-[1.07]'
        }`}
      >
        {/* Outer Architectural Frame Molding */}
        <div
          className={`border p-[5px] transition-all duration-500 ${
            lightingMode === 'spotlight'
              ? 'border-[#DFBE88]/55 bg-[#171614] shadow-[0_14px_34px_-10px_rgba(0,0,0,0.85),0_0_24px_-4px_rgba(223,190,136,0.32)] group-hover/card:border-[#F0D5A2] group-hover/card:shadow-[0_24px_52px_-10px_rgba(0,0,0,0.92),0_0_38px_-2px_rgba(223,190,136,0.52)]'
              : 'border-[#252422] bg-[#1B1A18] shadow-[0_14px_30px_-14px_rgba(18,17,15,0.28)] group-hover/card:border-[var(--accent-gallery)] group-hover/card:shadow-[0_24px_46px_-12px_rgba(18,17,15,0.38)]'
          }`}
        >
          {/* Inner Archival Matboard */}
          <div
            className={`border p-2.5 transition-colors duration-500 sm:p-3 ${matboardBgClass}`}
          >
            {/* Beveled Artwork Window */}
            <div className="artwork-window-bevel relative aspect-[4/3] w-full overflow-hidden bg-neutral-900">
              <img
                src={item.imageUrl}
                alt={item.title}
                loading="lazy"
                draggable={false}
                className="pointer-events-none h-full w-full object-cover object-center transition-transform duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover/card:scale-[1.08]"
              />

              {/* Subtle Museum Overhead Glass Sheen on Hover */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-gradient-to-tr from-black/25 via-transparent to-white/15 opacity-0 transition-opacity duration-500 group-hover/card:opacity-100"
              />

              {/* Top-left Index Badge */}
              <span className="pointer-events-none absolute top-2 left-2 bg-black/70 px-1.5 py-0.5 font-mono-plaque text-[8.5px] tracking-[0.18em] text-[#E4CAA2] uppercase backdrop-blur-xs">
                № {frameIndexLabel}
              </span>

              {/* Top-right Expand Icon on Hover */}
              {!isDraggingUI && (
                <span className="pointer-events-none absolute top-2 right-2 flex h-6 w-6 items-center justify-center border border-white/25 bg-black/65 text-[#FAF9F5] opacity-0 transition-all duration-300 group-hover/card:opacity-100">
                  <ZoomIn className="h-3.5 w-3.5" strokeWidth={1.6} />
                </span>
              )}
            </div>

            {/* Minimal Plaque Label inside the Matboard Footer */}
            <div className="mt-2.5 flex items-baseline justify-between gap-2">
              <div className="min-w-0">
                <div className="truncate font-serif-gallery text-base leading-tight font-medium text-[var(--text-primary)] transition-colors duration-300 group-hover/card:text-[var(--accent-gallery)] sm:text-lg">
                  {item.title}
                </div>
                {item.subtitle && (
                  <div className="mt-0.5 truncate font-mono-plaque text-[8.5px] tracking-[0.16em] text-[var(--text-muted)] uppercase">
                    {item.subtitle}
                  </div>
                )}
              </div>
              {!isDraggingUI && (
                <span className="shrink-0 font-mono-plaque text-[8.5px] tracking-[0.15em] text-[var(--accent-gallery)] uppercase opacity-0 transition-opacity duration-300 group-hover/card:opacity-100">
                  Phóng to
                </span>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  };

  // Enlarged Museum Detail Frame Overlay (Rendered via Portal for flawless PC & Mobile stacking)
  const expandedModal =
    typeof document !== 'undefined'
      ? createPortal(
          <AnimatePresence>
            {activeModalItem && expandedIndex !== null && (
              <motion.div
                key="featured-reel-expanded-overlay"
                role="dialog"
                aria-modal="true"
                aria-label={`Xem phóng to ${activeModalItem.title}`}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
                onClick={closeModal}
                className="fixed inset-0 z-[90] flex items-center justify-center bg-[#090908]/92 p-3 backdrop-blur-xl sm:p-6 md:p-10"
              >
                {/* Refined Top-Right Close Button (X) — Always crisp & thumb-reachable on PC & Mobile */}
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    closeModal();
                  }}
                  aria-label="Đóng khung xem ảnh phóng to"
                  title="Đóng (Esc)"
                  className="pt-safe fixed top-4 right-4 z-[100] flex h-11 w-11 items-center justify-center rounded-full border border-white/20 bg-black/55 text-[#FAF9F5] shadow-[0_12px_32px_rgba(0,0,0,0.55)] backdrop-blur-xl transition-all duration-300 hover:rotate-90 hover:border-[#C8A97E] hover:bg-[#C8A97E] hover:text-[#0E0E0E] active:scale-95 sm:top-6 sm:right-6 sm:h-12 sm:w-12"
                >
                  <X className="h-5 w-5" strokeWidth={1.6} />
                </button>

                {/* Subtle PC Previous / Next Navigation Arrows */}
                {resolvedItems.length > 1 && (
                  <>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        stepModal(-1);
                      }}
                      aria-label="Ảnh tiêu biểu trước"
                      className="fixed top-1/2 left-3 z-[95] hidden h-12 w-12 -translate-y-1/2 items-center justify-center rounded-full border border-white/15 bg-black/45 text-[#FAF9F5] backdrop-blur-md transition-all duration-300 hover:border-[#C8A97E] hover:text-[#C8A97E] active:scale-95 md:flex lg:left-6"
                    >
                      <ChevronLeft className="h-5 w-5" strokeWidth={1.5} />
                    </button>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        stepModal(1);
                      }}
                      aria-label="Ảnh tiêu biểu tiếp theo"
                      className="fixed top-1/2 right-3 z-[95] hidden h-12 w-12 -translate-y-1/2 items-center justify-center rounded-full border border-white/15 bg-black/45 text-[#FAF9F5] backdrop-blur-md transition-all duration-300 hover:border-[#C8A97E] hover:text-[#C8A97E] active:scale-95 md:flex lg:right-6"
                    >
                      <ChevronRight className="h-5 w-5" strokeWidth={1.5} />
                    </button>
                  </>
                )}

                {/* Enlarged Museum Picture Frame Container */}
                <motion.div
                  key={activeModalItem.id}
                  initial={{ opacity: 0, scale: 0.9, y: 18 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.94, y: 12 }}
                  transition={{ duration: 0.36, ease: [0.16, 1, 0.3, 1] }}
                  onClick={(e) => e.stopPropagation()}
                  onTouchStart={(e) => {
                    if (!isZoomed) {
                      modalSwipeStartXRef.current = e.touches[0]?.clientX ?? null;
                    }
                  }}
                  onTouchEnd={(e) => {
                    if (isZoomed || modalSwipeStartXRef.current === null) return;
                    const endX = e.changedTouches[0]?.clientX ?? null;
                    if (endX !== null) {
                      const delta = endX - modalSwipeStartXRef.current;
                      if (delta > 55) stepModal(-1);
                      else if (delta < -55) stepModal(1);
                    }
                    modalSwipeStartXRef.current = null;
                  }}
                  className="relative flex max-h-[90dvh] w-full max-w-[95vw] flex-col border border-[#DFBE88]/45 bg-[#141413] p-2 shadow-[0_32px_90px_rgba(0,0,0,0.85),0_0_34px_-6px_rgba(223,190,136,0.28)] sm:max-w-[86vw] sm:p-3 lg:max-w-5xl"
                >
                  {/* Inner Archival Matboard Shell */}
                  <div className="flex min-h-0 flex-1 flex-col border border-[#DFBE88]/20 bg-[#191918] p-2.5 sm:p-4">
                    {/* Large Uncropped Detail Image Canvas (Tap / Click to toggle 1.85x Detail Zoom) */}
                    <div
                      onClick={() => setIsZoomed((z) => !z)}
                      className={`relative flex min-h-0 flex-1 items-center justify-center overflow-auto bg-[#0D0D0C] ${
                        isZoomed ? 'cursor-zoom-out' : 'cursor-zoom-in'
                      }`}
                    >
                      <img
                        src={activeModalItem.imageUrl}
                        alt={activeModalItem.title}
                        draggable={false}
                        className={`transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] select-none ${
                          isZoomed
                            ? 'max-h-none w-[175%] max-w-none sm:w-[155%]'
                            : 'max-h-[64dvh] w-auto max-w-full object-contain sm:max-h-[72dvh]'
                        }`}
                      />
                    </div>

                    {/* Bottom Museum Plaque & Controls Bar (Responsive PC & Mobile) */}
                    <div className="mt-3 flex flex-col justify-between gap-3 border-t border-white/10 pt-3 sm:flex-row sm:items-center">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2 font-mono-plaque text-[9.5px] tracking-[0.2em] text-[#C8A97E] uppercase">
                          <span>
                            №{' '}
                            {String(
                              (((expandedIndex % resolvedItems.length) +
                                resolvedItems.length) %
                                resolvedItems.length) +
                                1
                            ).padStart(2, '0')}{' '}
                            / {String(resolvedItems.length).padStart(2, '0')}
                          </span>
                          {activeModalItem.subtitle && (
                            <>
                              <span className="opacity-45">·</span>
                              <span className="truncate text-neutral-400">
                                {activeModalItem.subtitle}
                              </span>
                            </>
                          )}
                        </div>
                        <h3 className="mt-0.5 truncate font-serif-gallery text-xl font-normal text-[#FAF9F5] sm:text-2xl">
                          {activeModalItem.title}
                        </h3>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 sm:justify-end">
                        {/* Mobile Prev / Next Buttons */}
                        {resolvedItems.length > 1 && (
                          <div className="flex items-center gap-1.5 md:hidden">
                            <button
                              type="button"
                              onClick={() => stepModal(-1)}
                              aria-label="Ảnh trước"
                              className="flex h-9 w-9 items-center justify-center border border-white/15 bg-white/5 text-[#FAF9F5] active:scale-95"
                            >
                              <ChevronLeft className="h-4 w-4" strokeWidth={1.5} />
                            </button>
                            <button
                              type="button"
                              onClick={() => stepModal(1)}
                              aria-label="Ảnh tiếp theo"
                              className="flex h-9 w-9 items-center justify-center border border-white/15 bg-white/5 text-[#FAF9F5] active:scale-95"
                            >
                              <ChevronRight className="h-4 w-4" strokeWidth={1.5} />
                            </button>
                          </div>
                        )}

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setIsZoomed((z) => !z)}
                            className="flex h-9 items-center gap-1.5 border border-white/15 bg-white/5 px-3 font-mono-plaque text-[10px] tracking-[0.15em] text-[#FAF9F5] uppercase transition-colors hover:border-[#C8A97E] hover:text-[#C8A97E] active:scale-95"
                          >
                            {isZoomed ? (
                              <>
                                <ZoomOut className="h-3.5 w-3.5" strokeWidth={1.5} />
                                <span>Thu Nhỏ</span>
                              </>
                            ) : (
                              <>
                                <ZoomIn className="h-3.5 w-3.5" strokeWidth={1.5} />
                                <span>Soi Chi Tiết</span>
                              </>
                            )}
                          </button>

                          {activeModalItem.projectId && (
                            <button
                              type="button"
                              onClick={() => {
                                const targetId = activeModalItem.projectId;
                                closeModal();
                                if (targetId) onSelectProject(targetId);
                              }}
                              className="flex h-9 items-center gap-1.5 border border-[#C8A97E] bg-[#C8A97E] px-3.5 font-mono-plaque text-[10px] tracking-[0.16em] text-[#0E0E0E] uppercase transition-opacity hover:opacity-90 active:scale-95"
                            >
                              <span>Vào Phòng Tranh</span>
                              <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={1.7} />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )
      : null;

  return (
    <>
      <section
        aria-label="Dải tranh dự án tiêu biểu lướt ngang"
        className="relative border-b border-[var(--border-hairline)] pt-6 pb-4 sm:pt-8 sm:pb-6"
      >
        {/* Curatorial Ribbon Header */}
        <div className="mb-1 flex flex-wrap items-center justify-between gap-2 font-mono-plaque text-[9.5px] tracking-[0.2em] text-[var(--text-muted)] uppercase sm:text-[10px]">
          <div className="flex items-center gap-2">
            <Sparkles
              className="h-3 w-3 text-[var(--accent-gallery)]"
              strokeWidth={1.6}
            />
            <span>{title}</span>
          </div>
          <span className="hidden items-center gap-1.5 text-[var(--text-muted)]/85 sm:inline-flex">
            <MoveHorizontal
              className="h-3 w-3 text-[var(--accent-gallery)]"
              strokeWidth={1.6}
            />
            <span>
              KÉO LƯỚT TRÁI / PHẢI · NHẤN VÀO KHUNG ĐỂ PHÓNG TO CHI TIẾT ·{' '}
              {resolvedItems.length} TÁC PHẨM
            </span>
          </span>
        </div>

        {/* Interactive Pointer-Draggable Infinite Left-to-Right Viewport */}
        <div
          ref={viewportRef}
          onPointerEnter={(e) => {
            if (e.pointerType === 'mouse') {
              isHoveredRef.current = true;
            }
          }}
          onPointerLeave={(e) => {
            if (e.pointerType === 'mouse') {
              isHoveredRef.current = false;
            }
          }}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={endPointerDrag}
          onPointerCancel={endPointerDrag}
          onDragStart={(e) => e.preventDefault()}
          className={`relative -mx-4 overflow-hidden py-6 select-none touch-pan-y sm:-mx-10 sm:py-8 lg:-mx-16 ${
            isDraggingUI ? 'cursor-grabbing' : 'cursor-grab'
          }`}
        >
          {/* Left Wall Fade Mask */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 left-0 z-20 w-10 bg-gradient-to-r from-[var(--bg-wall)] to-transparent sm:w-20 lg:w-28"
          />
          {/* Right Wall Fade Mask */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 right-0 z-20 w-10 bg-gradient-to-l from-[var(--bg-wall)] to-transparent sm:w-20 lg:w-28"
          />

          {/* Seamless 2-Half Track Driven by 60fps rAF + Pointer Drag + Momentum Inertia */}
          <div
            ref={trackRef}
            className="flex w-max items-center will-change-transform"
          >
            {/* First Half */}
            <div
              ref={firstHalfRef}
              className="flex shrink-0 items-center gap-5 pr-5 sm:gap-7 sm:pr-7"
            >
              {halfTrackItems.map((item, idx) =>
                renderFrameCard(item, 'a', idx)
              )}
            </div>

            {/* Identical Second Half for Seamless Infinite Left & Right Wrapping */}
            <div
              aria-hidden="true"
              className="flex shrink-0 items-center gap-5 pr-5 sm:gap-7 sm:pr-7"
            >
              {halfTrackItems.map((item, idx) =>
                renderFrameCard(item, 'b', idx)
              )}
            </div>
          </div>
        </div>
      </section>

      {expandedModal}
    </>
  );
};
