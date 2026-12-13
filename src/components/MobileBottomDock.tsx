import React from 'react';
import {
  Highlight,
  HighlightItem,
} from '@animate-ui/react/primitives/effects/highlight';
import { Filter, Frame, Mail } from 'lucide-react';
import { usePortfolio } from '../context/PortfolioContext';
import { GalleryLightingToggler } from './GalleryLightingToggler';

interface MobileBottomDockProps {
  activeSection: 'hall' | 'filter' | 'contact';
  onJumpToHall: () => void;
  onJumpToFilter: () => void;
  onJumpToContact: () => void;
}

export const MobileBottomDock: React.FC<MobileBottomDockProps> = ({
  activeSection,
  onJumpToHall,
  onJumpToFilter,
  onJumpToContact,
}) => {
  const { lightingMode, setLightingMode } = usePortfolio();

  return (
    <nav
      aria-label="Thanh điều hướng nổi di động (Liquid Glass Thumb-Zone Dock)"
      className="bottom-safe-offset fixed inset-x-3 z-40 mx-auto max-w-md md:hidden"
    >
      <div className="liquid-glass-dock grid grid-cols-4 items-center border border-[var(--border-strong)] p-1">
        <Highlight
          mode="parent"
          controlledItems
          value={activeSection}
          className="bg-[var(--accent-gallery-soft)] border border-[var(--accent-gallery)]/35"
          containerClassName="col-span-3 grid grid-cols-3 items-center"
          transition={{ type: 'spring', stiffness: 360, damping: 32 }}
        >
          {/* 1. Sảnh Tranh */}
          <HighlightItem value="hall" asChild>
            <button
              type="button"
              onClick={onJumpToHall}
              className={`relative z-10 flex min-h-12 w-full flex-col items-center justify-center gap-1 px-1 py-1.5 transition-colors active:scale-95 ${
                activeSection === 'hall'
                  ? 'font-medium text-[var(--accent-gallery)]'
                  : 'text-[var(--text-secondary)]'
              }`}
            >
              <Frame className="h-4 w-4" strokeWidth={1.6} />
              <span className="font-mono-plaque text-[9px] tracking-wider uppercase">
                Sảnh Tranh
              </span>
            </button>
          </HighlightItem>

          {/* 2. Bộ Lọc */}
          <HighlightItem value="filter" asChild>
            <button
              type="button"
              onClick={onJumpToFilter}
              className={`relative z-10 flex min-h-12 w-full flex-col items-center justify-center gap-1 px-1 py-1.5 transition-colors active:scale-95 ${
                activeSection === 'filter'
                  ? 'font-medium text-[var(--accent-gallery)]'
                  : 'text-[var(--text-secondary)]'
              }`}
            >
              <Filter className="h-4 w-4" strokeWidth={1.6} />
              <span className="font-mono-plaque text-[9px] tracking-wider uppercase">
                Bộ Lọc
              </span>
            </button>
          </HighlightItem>

          {/* 3. Liên Hệ */}
          <HighlightItem value="contact" asChild>
            <button
              type="button"
              onClick={onJumpToContact}
              className={`relative z-10 flex min-h-12 w-full flex-col items-center justify-center gap-1 px-1 py-1.5 transition-colors active:scale-95 ${
                activeSection === 'contact'
                  ? 'font-medium text-[var(--accent-gallery)]'
                  : 'text-[var(--text-secondary)]'
              }`}
            >
              <Mail className="h-4 w-4" strokeWidth={1.6} />
              <span className="font-mono-plaque text-[9px] tracking-wider uppercase">
                Liên Hệ
              </span>
            </button>
          </HighlightItem>
        </Highlight>

        {/* 4. Đổi Ánh Sáng (Animate UI View Transition Curtain Toggler) */}
        <div className="border-l border-[var(--border-hairline)]">
          <GalleryLightingToggler
            lightingMode={lightingMode}
            onChangeLightingMode={setLightingMode}
            variant="dock"
          />
        </div>
      </div>
    </nav>
  );
};
