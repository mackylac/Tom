import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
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

interface DimmerVeilState {
  id: number;
  targetMode: LightingMode;
}

export const GalleryLightingToggler: React.FC<GalleryLightingTogglerProps> = ({
  lightingMode,
  onChangeLightingMode,
  variant = 'full',
}) => {
  const [dimmerVeil, setDimmerVeil] = useState<DimmerVeilState | null>(null);
  const switchTimerRef = useRef<number | null>(null);
  const cleanupTimerRef = useRef<number | null>(null);
  const isTransitioningRef = useRef<boolean>(false);

  useEffect(() => {
    return () => {
      if (switchTimerRef.current !== null) {
        window.clearTimeout(switchTimerRef.current);
      }
      if (cleanupTimerRef.current !== null) {
        window.clearTimeout(cleanupTimerRef.current);
      }
      document.documentElement.classList.remove('gallery-dimmer-active');
    };
  }, []);

  const triggerLampSwitch = useCallback(() => {
    if (isTransitioningRef.current) return;

    const nextMode: LightingMode =
      lightingMode === 'spotlight' ? 'daylight' : 'spotlight';

    const reduceMotion = window.matchMedia(
      '(prefers-reduced-motion: reduce)'
    ).matches;

    const applyTheme = () => {
      document.documentElement.setAttribute('data-lighting', nextMode);
      document.documentElement.classList.toggle(
        'dark',
        nextMode === 'spotlight'
      );
      onChangeLightingMode(nextMode);
    };

    if (reduceMotion) {
      applyTheme();
      return;
    }

    isTransitioningRef.current = true;
    const veilId = Date.now();
    const htmlEl = document.documentElement;

    // Enable synchronized GPU-friendly color/surface dimmer crossfade
    htmlEl.classList.add('gallery-dimmer-active');
    setDimmerVeil({ id: veilId, targetMode: nextMode });

    // Switch lighting mode smoothly right as the optical dimmer veil peaks (~110ms)
    if (switchTimerRef.current !== null) {
      window.clearTimeout(switchTimerRef.current);
    }
    switchTimerRef.current = window.setTimeout(() => {
      applyTheme();
    }, 110);

    // Clean up veil & transition lock smoothly once the light settles
    if (cleanupTimerRef.current !== null) {
      window.clearTimeout(cleanupTimerRef.current);
    }
    cleanupTimerRef.current = window.setTimeout(() => {
      htmlEl.classList.remove('gallery-dimmer-active');
      setDimmerVeil((prev) => (prev?.id === veilId ? null : prev));
      isTransitioningRef.current = false;
    }, 680);
  }, [lightingMode, onChangeLightingMode]);

  const isSpotlight = lightingMode === 'spotlight';

  // Pure GPU-composited (opacity-only) Architectural Gallery Dimmer Veil
  // Zero full-screen snapshot hitch, locked 60/120fps on PC & Mobile
  const dimmerVeilPortal =
    typeof document !== 'undefined'
      ? createPortal(
          <AnimatePresence>
            {dimmerVeil && (
              <motion.div
                key={dimmerVeil.id}
                aria-hidden="true"
                initial={{ opacity: 0 }}
                animate={{
                  opacity:
                    dimmerVeil.targetMode === 'daylight'
                      ? [0, 0.42, 0]
                      : [0, 0.48, 0],
                }}
                exit={{ opacity: 0 }}
                transition={{
                  duration: 0.64,
                  times: [0, 0.28, 1],
                  ease: [0.22, 1, 0.36, 1],
                }}
                className="pointer-events-none fixed inset-0 z-[9999] will-change-[opacity]"
                style={{
                  background:
                    dimmerVeil.targetMode === 'daylight'
                      ? 'radial-gradient(120% 90% at 50% 0%, rgba(255, 250, 232, 0.92) 0%, rgba(247, 242, 226, 0.55) 48%, rgba(247, 246, 242, 0.2) 100%)'
                      : 'radial-gradient(65% 60% at 50% 0%, rgba(223, 190, 136, 0.26) 0%, rgba(18, 16, 14, 0.62) 48%, rgba(8, 8, 8, 0.85) 100%)',
                }}
              />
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
            initial={{ rotate: -35, scale: 0.72, opacity: 0 }}
            animate={{ rotate: 0, scale: 1, opacity: 1 }}
            exit={{ rotate: 35, scale: 0.72, opacity: 0 }}
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            className="flex items-center justify-center"
          >
            <SunMedium
              className={`${sizeClass} text-[var(--accent-gallery)]`}
              strokeWidth={strokeWidth}
            />
          </motion.span>
        ) : (
          <motion.span
            key="lamp-spotlight"
            initial={{ y: -3, scale: 0.75, opacity: 0 }}
            animate={{ y: 0, scale: 1, opacity: 1 }}
            exit={{ y: 3, scale: 0.75, opacity: 0 }}
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            className="flex items-center justify-center"
          >
            <LampCeiling
              className={`${sizeClass} text-[var(--accent-gallery)] drop-shadow-[0_0_8px_rgba(235,204,148,0.7)]`}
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
        {dimmerVeilPortal}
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
        {dimmerVeilPortal}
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
            className="flex h-10 min-w-10 shrink-0 items-center justify-center gap-2 border border-[var(--border-strong)] bg-[var(--bg-plaque)] px-2.5 font-mono-plaque text-[10px] tracking-[0.15em] whitespace-nowrap text-[var(--text-primary)] uppercase backdrop-blur-md transition-all duration-300 hover:border-[var(--accent-gallery)] hover:shadow-[0_0_20px_-4px_rgba(223,190,136,0.38)] active:scale-[0.97] sm:px-3.5"
          >
            {animatedLampIcon('h-3.5 w-3.5', 1.6)}
            {!isSpotlight ? (
              <>
                <span className="hidden sm:inline">Daylight Paper</span>
                <span className="hidden text-[var(--text-muted)] md:inline">
                  #F7F6F2
                </span>
              </>
            ) : (
              <>
                <span className="hidden sm:inline">Spotlight Velvet</span>
                <span className="hidden text-[var(--text-secondary)] md:inline">
                  #0E0E0E
                </span>
              </>
            )}
          </button>
        </Shine>
      </Magnetic>
      {dimmerVeilPortal}
    </>
  );
};
