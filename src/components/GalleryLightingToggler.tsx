import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { flushSync } from 'react-dom';
import { Magnetic } from '@animate-ui/react/primitives/effects/magnetic';
import { Shine } from '@animate-ui/react/primitives/effects/shine';
import { AnimatePresence, motion } from 'framer-motion';
import { LampCeiling, SunMedium } from 'lucide-react';
import type { LightingMode } from '../types/portfolio';

interface GalleryLightingTogglerProps {
  lightingMode: LightingMode;
  onChangeLightingMode: (mode: LightingMode) => void;
  variant?: 'full' | 'compact' | 'dock';
}

interface LampPulseState {
  id: number;
  targetMode: LightingMode;
  originX: number;
  originY: number;
  maxRadius: number;
}

export const GalleryLightingToggler: React.FC<GalleryLightingTogglerProps> = ({
  lightingMode,
  onChangeLightingMode,
  variant = 'full',
}) => {
  const [lampPulse, setLampPulse] = useState<LampPulseState | null>(null);
  const pulseTimeoutRef = useRef<number | null>(null);
  const isTransitioningRef = useRef<boolean>(false);

  useEffect(() => {
    return () => {
      if (pulseTimeoutRef.current !== null) {
        window.clearTimeout(pulseTimeoutRef.current);
      }
      document.documentElement.classList.remove(
        'gallery-lamp-turning-on',
        'gallery-lamp-turning-off'
      );
    };
  }, []);

  const triggerLampSwitch = useCallback(
    (e: React.MouseEvent<HTMLButtonElement>) => {
      if (isTransitioningRef.current) return;

      const nextMode: LightingMode =
        lightingMode === 'spotlight' ? 'daylight' : 'spotlight';
      const isTurningOn = nextMode === 'daylight';

      const rect = e.currentTarget.getBoundingClientRect();
      const originX = rect.left + rect.width / 2;
      const originY = rect.top + rect.height / 2;
      const maxRadius = Math.hypot(
        Math.max(originX, window.innerWidth - originX),
        Math.max(originY, window.innerHeight - originY)
      );

      const reduceMotion = window.matchMedia(
        '(prefers-reduced-motion: reduce)'
      ).matches;

      const applyThemeDomAndState = () => {
        document.documentElement.setAttribute('data-lighting', nextMode);
        document.documentElement.classList.toggle(
          'dark',
          nextMode === 'spotlight'
        );
        onChangeLightingMode(nextMode);
      };

      if (reduceMotion) {
        applyThemeDomAndState();
        return;
      }

      // Trigger artistic physical lamp light-wash & tungsten filament pulse overlay
      const pulseId = Date.now();
      setLampPulse({
        id: pulseId,
        targetMode: nextMode,
        originX,
        originY,
        maxRadius,
      });

      if (pulseTimeoutRef.current !== null) {
        window.clearTimeout(pulseTimeoutRef.current);
      }
      pulseTimeoutRef.current = window.setTimeout(() => {
        setLampPulse((prev) => (prev?.id === pulseId ? null : prev));
      }, 1050);

      const docWithTransition = document as Document & {
        startViewTransition?: (cb: () => void) => {
          ready: Promise<void>;
          finished: Promise<void>;
        };
      };

      if (typeof docWithTransition.startViewTransition !== 'function') {
        applyThemeDomAndState();
        return;
      }

      isTransitioningRef.current = true;
      const htmlEl = document.documentElement;
      htmlEl.classList.remove(
        'gallery-lamp-turning-on',
        'gallery-lamp-turning-off'
      );
      htmlEl.classList.add(
        isTurningOn ? 'gallery-lamp-turning-on' : 'gallery-lamp-turning-off'
      );

      const transition = docWithTransition.startViewTransition(() => {
        flushSync(() => {
          applyThemeDomAndState();
        });
      });

      transition.ready
        .then(() => {
          const fullCircle = `circle(${Math.ceil(maxRadius)}px at ${originX}px ${originY}px)`;
          const zeroCircle = `circle(0px at ${originX}px ${originY}px)`;

          if (isTurningOn) {
            // Lights ON: Warm daylight floods outward radially from the switch like museum skylights igniting
            document.documentElement.animate(
              {
                clipPath: [zeroCircle, fullCircle],
              },
              {
                duration: 820,
                easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
                pseudoElement: '::view-transition-new(root)',
              }
            );
          } else {
            // Lights OFF -> Spotlight Velvet: Daylight dims & recedes smoothly inward into the switch
            document.documentElement.animate(
              {
                clipPath: [fullCircle, zeroCircle],
              },
              {
                duration: 780,
                easing: 'cubic-bezier(0.32, 0, 0.2, 1)',
                pseudoElement: '::view-transition-old(root)',
              }
            );
          }
        })
        .catch(() => {
          // Ignore aborted view transitions
        });

      transition.finished.finally(() => {
        htmlEl.classList.remove(
          'gallery-lamp-turning-on',
          'gallery-lamp-turning-off'
        );
        isTransitioningRef.current = false;
      });
    },
    [lightingMode, onChangeLightingMode]
  );

  const isSpotlight = lightingMode === 'spotlight';

  // Physical Lamp Light-Bloom & Overhead Gallery Track-Spotlight Overlay
  const lampAtmospherePortal =
    typeof document !== 'undefined'
      ? createPortal(
          <AnimatePresence>
            {lampPulse && (
              <div
                key={lampPulse.id}
                aria-hidden="true"
                className="pointer-events-none fixed inset-0 z-[9999] overflow-hidden"
              >
                {lampPulse.targetMode === 'daylight' ? (
                  <>
                    {/* 1. Real Lamp Ignition Flash: Warm golden-white filament spark flooding from the switch */}
                    <motion.div
                      initial={{ opacity: 0, scale: 0.12 }}
                      animate={{
                        opacity: [0, 0.92, 0.45, 0],
                        scale: [0.12, 1.05, 1.35],
                      }}
                      transition={{
                        duration: 0.88,
                        times: [0, 0.22, 0.58, 1],
                        ease: [0.22, 1, 0.36, 1],
                      }}
                      style={{
                        position: 'fixed',
                        left: lampPulse.originX - lampPulse.maxRadius,
                        top: lampPulse.originY - lampPulse.maxRadius,
                        width: lampPulse.maxRadius * 2,
                        height: lampPulse.maxRadius * 2,
                        background:
                          'radial-gradient(circle, rgba(255, 250, 232, 0.92) 0%, rgba(246, 224, 174, 0.42) 28%, rgba(255, 248, 228, 0.14) 55%, rgba(255, 255, 255, 0) 76%)',
                        mixBlendMode: 'screen',
                      }}
                    />

                    {/* 2. Subtle Luminous Wavefront Rim expanding along the light flood */}
                    <motion.div
                      initial={{ opacity: 0.85, scale: 0.04 }}
                      animate={{ opacity: [0.85, 0.5, 0], scale: 1.04 }}
                      transition={{
                        duration: 0.82,
                        ease: [0.22, 1, 0.36, 1],
                      }}
                      style={{
                        position: 'fixed',
                        left: lampPulse.originX - lampPulse.maxRadius,
                        top: lampPulse.originY - lampPulse.maxRadius,
                        width: lampPulse.maxRadius * 2,
                        height: lampPulse.maxRadius * 2,
                        borderRadius: '9999px',
                        border: '2px solid rgba(255, 240, 200, 0.65)',
                        boxShadow:
                          '0 0 42px 8px rgba(245, 214, 152, 0.42), inset 0 0 36px rgba(255, 248, 226, 0.3)',
                      }}
                    />
                  </>
                ) : (
                  <>
                    {/* 1. Incandescent Dim-Down Filament Afterglow collapsing into the switch */}
                    <motion.div
                      initial={{ opacity: 0.72, scale: 1.02 }}
                      animate={{ opacity: [0.72, 0.45, 0], scale: 0.02 }}
                      transition={{
                        duration: 0.78,
                        ease: [0.32, 0, 0.2, 1],
                      }}
                      style={{
                        position: 'fixed',
                        left: lampPulse.originX - lampPulse.maxRadius,
                        top: lampPulse.originY - lampPulse.maxRadius,
                        width: lampPulse.maxRadius * 2,
                        height: lampPulse.maxRadius * 2,
                        borderRadius: '9999px',
                        border: '2px solid rgba(235, 194, 122, 0.6)',
                        boxShadow:
                          '0 0 48px 10px rgba(214, 162, 82, 0.36), inset 0 0 28px rgba(255, 226, 168, 0.22)',
                      }}
                    />

                    {/* 2. Overhead Gallery Halogen Track-Spotlights warming up from the museum ceiling */}
                    <motion.div
                      initial={{ opacity: 0, y: -36 }}
                      animate={{ opacity: [0, 0.85, 0], y: 0 }}
                      transition={{
                        duration: 0.96,
                        delay: 0.08,
                        times: [0, 0.42, 1],
                        ease: [0.16, 1, 0.3, 1],
                      }}
                      className="fixed inset-0"
                      style={{
                        background:
                          'radial-gradient(48% 58% at 28% 0%, rgba(238, 202, 142, 0.34) 0%, rgba(200, 162, 102, 0.1) 46%, transparent 78%), radial-gradient(48% 58% at 72% 0%, rgba(238, 202, 142, 0.34) 0%, rgba(200, 162, 102, 0.1) 46%, transparent 78%)',
                        mixBlendMode: 'screen',
                      }}
                    />

                    {/* 3. Subtle Amber Switch Filament Spark */}
                    <motion.div
                      initial={{ opacity: 0.9, scale: 0.5 }}
                      animate={{ opacity: 0, scale: 2.6 }}
                      transition={{ duration: 0.55, ease: 'easeOut' }}
                      style={{
                        position: 'fixed',
                        left: lampPulse.originX - 44,
                        top: lampPulse.originY - 44,
                        width: 88,
                        height: 88,
                        borderRadius: '9999px',
                        background:
                          'radial-gradient(circle, rgba(255, 222, 152, 0.95) 0%, rgba(218, 168, 92, 0.38) 45%, transparent 72%)',
                      }}
                    />
                  </>
                )}
              </div>
            )}
          </AnimatePresence>,
          document.body
        )
      : null;

  const animatedLampIcon = (sizeClass: string, strokeWidth: number) => (
    <span className="relative flex items-center justify-center">
      <AnimatePresence mode="wait" initial={false}>
        {!isSpotlight ? (
          <motion.span
            key="lamp-daylight"
            initial={{ rotate: -45, scale: 0.65, opacity: 0 }}
            animate={{ rotate: 0, scale: 1, opacity: 1 }}
            exit={{ rotate: 45, scale: 0.65, opacity: 0 }}
            transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
            className="flex items-center justify-center"
          >
            <SunMedium
              className={`${sizeClass} text-[var(--accent-gallery)] drop-shadow-[0_0_6px_rgba(223,190,136,0.45)]`}
              strokeWidth={strokeWidth}
            />
          </motion.span>
        ) : (
          <motion.span
            key="lamp-spotlight"
            initial={{ y: -4, scale: 0.7, opacity: 0 }}
            animate={{ y: 0, scale: 1, opacity: 1 }}
            exit={{ y: 4, scale: 0.7, opacity: 0 }}
            transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
            className="flex items-center justify-center"
          >
            <LampCeiling
              className={`${sizeClass} text-[var(--accent-gallery)] drop-shadow-[0_0_8px_rgba(235,204,148,0.75)]`}
              strokeWidth={strokeWidth}
            />
          </motion.span>
        )}
      </AnimatePresence>
    </span>
  );

  if (variant === 'dock') {
    return (
      <>
        <button
          type="button"
          onClick={triggerLampSwitch}
          aria-label="Đổi chế độ ánh sáng phòng tranh"
          className="flex min-h-12 w-full flex-col items-center justify-center gap-1 px-1 py-1.5 text-[var(--text-primary)] transition-all active:scale-95"
        >
          {animatedLampIcon('h-4 w-4', 1.6)}
          <span className="font-mono-plaque text-[9px] tracking-wider uppercase">
            {!isSpotlight ? 'Đèn Sáng' : 'Đèn Rọi'}
          </span>
        </button>
        {lampAtmospherePortal}
      </>
    );
  }

  if (variant === 'compact') {
    return (
      <>
        <Magnetic strength={0.2} disableOnTouch>
          <button
            type="button"
            onClick={triggerLampSwitch}
            title="Bật / Tắt ánh sáng phòng tranh"
            aria-label="Đổi chế độ ánh sáng phòng tranh"
            className="flex h-10 w-10 items-center justify-center border border-[var(--border-strong)] bg-[var(--bg-plaque)] text-[var(--text-primary)] backdrop-blur-md transition-all duration-300 hover:border-[var(--accent-gallery)] hover:shadow-[0_0_18px_-4px_rgba(223,190,136,0.45)] active:scale-95"
          >
            {animatedLampIcon('h-4 w-4', 1.5)}
          </button>
        </Magnetic>
        {lampAtmospherePortal}
      </>
    );
  }

  return (
    <>
      <Magnetic strength={0.18} disableOnTouch>
        <Shine
          enableOnHover
          color="rgba(223, 190, 136, 0.38)"
          opacity={0.45}
          duration={900}
          asChild
        >
          <button
            type="button"
            onClick={triggerLampSwitch}
            aria-label="Chuyển đổi chế độ ánh sáng phòng tranh"
            className="flex h-10 shrink-0 items-center gap-2 border border-[var(--border-strong)] bg-[var(--bg-plaque)] px-2.5 font-mono-plaque text-[10px] tracking-[0.15em] whitespace-nowrap text-[var(--text-primary)] uppercase backdrop-blur-md transition-all duration-300 hover:border-[var(--accent-gallery)] hover:shadow-[0_0_20px_-4px_rgba(223,190,136,0.38)] active:scale-[0.97] sm:px-3.5"
          >
            {animatedLampIcon('h-3.5 w-3.5', 1.6)}
            {!isSpotlight ? (
              <>
                <span className="hidden sm:inline">Daylight Paper</span>
                <span className="text-[var(--text-muted)]">#F7F6F2</span>
              </>
            ) : (
              <>
                <span className="hidden sm:inline">Spotlight Velvet</span>
                <span className="text-[var(--text-secondary)]">#0E0E0E</span>
              </>
            )}
          </button>
        </Shine>
      </Magnetic>
      {lampAtmospherePortal}
    </>
  );
};
