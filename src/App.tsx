import React from 'react';
import {
  ScrollProgress,
  ScrollProgressProvider,
} from '@animate-ui/react/primitives/scroll-progress';
import { AnimatePresence } from 'framer-motion';
import { MuseumAmbientCanvas } from './components/MuseumAmbientCanvas';
import { StudioManagerModal } from './components/StudioManagerModal';
import { PortfolioProvider, usePortfolio } from './context/PortfolioContext';
import { useGalleryRouter } from './hooks/useGalleryRouter';
import { AdminDashboard } from './pages/AdminDashboard';
import { ExhibitionHall } from './pages/ExhibitionHall';
import { ProjectRoom } from './pages/ProjectRoom';

const GalleryApplicationShell: React.FC = () => {
  const { projects, visibleProjects, lightingMode } = usePortfolio();
  const {
    routeMode,
    activeProjectId,
    navigateToProject,
    navigateToHall,
    navigateToAdmin,
  } = useGalleryRouter();

  if (routeMode === 'admin') {
    return (
      <AdminDashboard
        onBackToGallery={navigateToHall}
        onPreviewProject={navigateToProject}
      />
    );
  }

  const activeIndex = activeProjectId
    ? projects.findIndex((p) => p.id === activeProjectId)
    : -1;

  const activeProject = activeIndex >= 0 ? projects[activeIndex] : null;
  const pool = visibleProjects.length > 0 ? visibleProjects : projects;
  const currentInPoolIdx = activeProject
    ? pool.findIndex((p) => p.id === activeProject.id)
    : -1;
  const nextProject =
    currentInPoolIdx >= 0 && pool.length > 0
      ? pool[(currentInPoolIdx + 1) % pool.length]
      : pool[0];

  return (
    <ScrollProgressProvider global>
      {/* Museum Gold Reading & Scroll Progress Hairline (Animate UI) */}
      <ScrollProgress
        mode="scaleX"
        className="pointer-events-none fixed top-0 right-0 left-0 z-50 h-[2px] origin-left bg-[var(--accent-gallery)]"
      />

      {/* Ambient React Three Fiber Museum Light-Wash & Floating Dust Canvas */}
      <MuseumAmbientCanvas lightingMode={lightingMode} />

      <div
        style={{ perspective: '1400px' }}
        className="relative z-10 overflow-x-hidden"
      >
        <AnimatePresence mode="wait">
          {routeMode === 'project' && activeProject && nextProject ? (
            <ProjectRoom
              key={`room-${activeProject.id}`}
              project={activeProject}
              nextProject={nextProject}
              onBackToHall={navigateToHall}
              onSelectProject={navigateToProject}
              onOpenAdmin={navigateToAdmin}
            />
          ) : (
            <ExhibitionHall
              key="main-exhibition-hall"
              onSelectProject={navigateToProject}
              onOpenAdmin={navigateToAdmin}
            />
          )}
        </AnimatePresence>

        <StudioManagerModal />
      </div>
    </ScrollProgressProvider>
  );
};

export function App() {
  return (
    <PortfolioProvider>
      <GalleryApplicationShell />
    </PortfolioProvider>
  );
}

export default App;
