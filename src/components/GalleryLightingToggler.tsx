import React from 'react';
import { Magnetic } from '@animate-ui/react/primitives/effects/magnetic';
import { Shine } from '@animate-ui/react/primitives/effects/shine';
import {
  ThemeToggler,
  type ThemeSelection,
} from '@animate-ui/react/primitives/effects/theme-toggler';
import { LampCeiling, SunMedium } from 'lucide-react';
import type { LightingMode } from '../types/portfolio';

interface GalleryLightingTogglerProps {
  lightingMode: LightingMode;
  onChangeLightingMode: (mode: LightingMode) => void;
  variant?: 'full' | 'compact' | 'dock';
}

export const GalleryLightingToggler: React.FC<GalleryLightingTogglerProps> = ({
  lightingMode,
  onChangeLightingMode,
  variant = 'full',
}) => {
  const currentTheme: ThemeSelection =
    lightingMode === 'spotlight' ? 'dark' : 'light';

  const handleSetTheme = (next: ThemeSelection) => {
    const nextMode: LightingMode = next === 'dark' ? 'spotlight' : 'daylight';
    onChangeLightingMode(nextMode);
  };

  return (
    <ThemeToggler
      theme={currentTheme}
      resolvedTheme={currentTheme}
      setTheme={handleSetTheme}
      direction="ltr"
      onImmediateChange={(next) => {
        const nextMode: LightingMode =
          next === 'dark' ? 'spotlight' : 'daylight';
        document.documentElement.setAttribute('data-lighting', nextMode);
      }}
    >
      {({ resolved, toggleTheme }) => {
        const isSpotlight = resolved === 'dark';
        const triggerToggle = () => {
          toggleTheme(isSpotlight ? 'light' : 'dark');
        };

        if (variant === 'dock') {
          return (
            <button
              type="button"
              onClick={triggerToggle}
              aria-label="Đổi chế độ ánh sáng phòng tranh"
              className="flex min-h-12 w-full flex-col items-center justify-center gap-1 px-1 py-1.5 text-[var(--text-primary)] transition-all active:scale-95"
            >
              {!isSpotlight ? (
                <SunMedium
                  className="h-4 w-4 text-[var(--accent-gallery)]"
                  strokeWidth={1.6}
                />
              ) : (
                <LampCeiling
                  className="h-4 w-4 text-[var(--accent-gallery)]"
                  strokeWidth={1.6}
                />
              )}
              <span className="font-mono-plaque text-[9px] tracking-wider uppercase">
                {!isSpotlight ? 'Đèn Sáng' : 'Đèn Rọi'}
              </span>
            </button>
          );
        }

        if (variant === 'compact') {
          return (
            <Magnetic strength={0.2} disableOnTouch>
              <button
                type="button"
                onClick={triggerToggle}
                title="Đổi chế độ ánh sáng phòng tranh"
                aria-label="Đổi chế độ ánh sáng phòng tranh"
                className="flex h-10 w-10 items-center justify-center border border-[var(--border-hairline)] bg-[var(--bg-plaque)]/85 text-[var(--text-primary)] backdrop-blur-md transition-colors hover:border-[var(--accent-gallery)]"
              >
                {!isSpotlight ? (
                  <SunMedium
                    className="h-4 w-4 text-[var(--accent-gallery)]"
                    strokeWidth={1.5}
                  />
                ) : (
                  <LampCeiling
                    className="h-4 w-4 text-[var(--accent-gallery)]"
                    strokeWidth={1.5}
                  />
                )}
              </button>
            </Magnetic>
          );
        }

        return (
          <Magnetic strength={0.18} disableOnTouch>
            <Shine
              enableOnHover
              color="rgba(200, 169, 126, 0.35)"
              opacity={0.4}
              duration={900}
              asChild
            >
              <button
                type="button"
                onClick={triggerToggle}
                aria-label="Chuyển đổi chế độ ánh sáng phòng tranh"
                className="flex h-10 shrink-0 items-center gap-2 border border-[var(--border-hairline)] bg-[var(--bg-plaque)]/85 px-2.5 font-mono-plaque text-[10px] tracking-[0.15em] whitespace-nowrap text-[var(--text-primary)] uppercase backdrop-blur-md transition-all duration-300 hover:border-[var(--accent-gallery)] active:scale-[0.98] sm:px-3.5"
              >
                {!isSpotlight ? (
                  <>
                    <SunMedium
                      className="h-3.5 w-3.5 text-[var(--accent-gallery)]"
                      strokeWidth={1.5}
                    />
                    <span className="hidden sm:inline">Daylight Paper</span>
                    <span className="text-[var(--text-muted)]">#F7F6F2</span>
                  </>
                ) : (
                  <>
                    <LampCeiling
                      className="h-3.5 w-3.5 text-[var(--accent-gallery)]"
                      strokeWidth={1.5}
                    />
                    <span className="hidden sm:inline">Spotlight Velvet</span>
                    <span className="text-[var(--text-muted)]">#0E0E0E</span>
                  </>
                )}
              </button>
            </Shine>
          </Magnetic>
        );
      }}
    </ThemeToggler>
  );
};
