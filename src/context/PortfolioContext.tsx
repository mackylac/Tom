import React, {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { DEFAULT_SITE_SETTINGS, SEED_PROJECTS } from '../data/seedProjects';
import {
  fetchPortfolioFromSupabaseStore,
  upsertPortfolioToSupabaseStore,
} from '../services/cloudSync';
import {
  buildCanonicalArchivePayload,
  clearAdminSession,
  exportPortfolioToJsonFile,
  isAdminSessionActive,
  loadLightingFromStorage,
  loadProjectsFromStorage,
  loadSiteSettingsFromStorage,
  normalizeExhibitNumbers,
  parseAndValidatePortfolioJson,
  resequenceExhibitNumbers,
  saveLightingToStorage,
  saveProjectsToStorage,
  saveSiteSettingsToStorage,
  verifyAndCreateAdminSession,
} from '../services/portfolioStorageService';
import type {
  CategoryFilter,
  LightingMode,
  PortfolioArchivePayload,
  Project,
  SiteSettings,
} from '../types/portfolio';

interface PortfolioContextValue {
  /** All projects (including hidden ones for /admin) */
  projects: Project[];
  /** Only visible projects (!p.hidden) for the public Main Exhibition Hall */
  visibleProjects: Project[];
  siteSettings: SiteSettings;
  updateSiteSettings: (
    updater: Partial<SiteSettings> | ((prev: SiteSettings) => SiteSettings)
  ) => void;
  renameCategoryAcrossPortfolio: (oldName: string, newName: string) => void;
  lightingMode: LightingMode;
  setLightingMode: (mode: LightingMode) => void;
  toggleLightingMode: () => void;
  activeCategory: CategoryFilter;
  setActiveCategory: (category: CategoryFilter) => void;
  isStudioManagerOpen: boolean;
  openStudioManager: (projectId?: string) => void;
  closeStudioManager: () => void;
  selectedManagerProjectId: string | null;
  setSelectedManagerProjectId: (id: string | null) => void;
  addProject: (project: Project) => void;
  updateProject: (project: Project) => void;
  deleteProject: (id: string) => void;
  toggleProjectVisibility: (id: string) => void;
  moveProjectOrder: (index: number, direction: -1 | 1) => void;
  resetToSeedData: () => void;
  saveAndApplyAllNow: () => Promise<{ ok: boolean; message: string }>;
  exportPortfolioJson: () => void;
  importPortfolioJson: (jsonText: string) => { ok: boolean; message: string };
  applyImportedArchive: (archive: PortfolioArchivePayload) => void;
  isAdminAuthenticated: boolean;
  loginAdmin: (pin: string) => boolean;
  logoutAdmin: () => void;
  lastSavedAt: string;
  isCloudHydrated: boolean;
  cloudStatus: 'loading' | 'saving' | 'synced' | 'error';
  cloudStatusMessage: string;
}

const PortfolioContext = createContext<PortfolioContextValue | undefined>(
  undefined
);

function mergeSiteSettingsWithDefaults(
  partial?: Partial<SiteSettings>
): SiteSettings {
  if (!partial) return DEFAULT_SITE_SETTINGS;
  return {
    ...DEFAULT_SITE_SETTINGS,
    ...partial,
    socialLinks: {
      ...DEFAULT_SITE_SETTINGS.socialLinks,
      ...(partial.socialLinks ?? {}),
    },
    categories:
      Array.isArray(partial.categories) && partial.categories.length > 0
        ? partial.categories
        : DEFAULT_SITE_SETTINGS.categories,
  };
}

export const PortfolioProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [siteSettings, setSiteSettings] = useState<SiteSettings>(() =>
    loadSiteSettingsFromStorage()
  );

  const [projects, setProjects] = useState<Project[]>(() =>
    loadProjectsFromStorage()
  );

  const [lightingMode, setLightingModeState] = useState<LightingMode>(() =>
    loadLightingFromStorage(siteSettings.defaultLightingMode)
  );

  const [activeCategory, setActiveCategory] =
    useState<CategoryFilter>('All Works');
  const [isStudioManagerOpen, setIsStudioManagerOpen] = useState(false);
  const [selectedManagerProjectId, setSelectedManagerProjectId] = useState<
    string | null
  >(() => projects[0]?.id ?? null);

  const [isAdminAuthenticated, setIsAdminAuthenticated] = useState<boolean>(
    () => isAdminSessionActive()
  );

  const [lastSavedAt, setLastSavedAt] = useState<string>(() =>
    new Date().toLocaleTimeString('vi-VN', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    })
  );

  const [isCloudHydrated, setIsCloudHydrated] = useState<boolean>(false);
  const [cloudStatus, setCloudStatus] = useState<
    'loading' | 'saving' | 'synced' | 'error'
  >('loading');
  const [cloudStatusMessage, setCloudStatusMessage] = useState<string>(
    'Đang đồng bộ dữ liệu từ Supabase Cloud...'
  );

  // Prevents auto-upsert from running before the initial cloud fetch completes
  const hasHydratedFromCloudRef = useRef<boolean>(false);
  const skipNextAutoSyncRef = useRef<boolean>(false);

  const visibleProjects = useMemo(
    () => projects.filter((p) => !p.hidden),
    [projects]
  );

  // ============================================================================
  // 1. INITIAL LOAD FROM SUPABASE (`public.portfolio_store`, id = 'main')
  // ============================================================================
  useEffect(() => {
    let isMounted = true;

    async function hydrateFromSupabase() {
      setCloudStatus('loading');
      const res = await fetchPortfolioFromSupabaseStore();
      if (!isMounted) return;

      if (res.ok && res.exists && res.projects && res.projects.length > 0) {
        // Row 'main' exists on Supabase with projects -> Always prioritize Cloud data!
        const normalizedCloudProjects = normalizeExhibitNumbers(res.projects);
        const mergedCloudSettings = mergeSiteSettingsWithDefaults(
          res.siteSettings
        );

        skipNextAutoSyncRef.current = true;
        setProjects(normalizedCloudProjects);
        setSiteSettings(mergedCloudSettings);
        saveProjectsToStorage(normalizedCloudProjects);
        saveSiteSettingsToStorage(mergedCloudSettings);

        setSelectedManagerProjectId((prevId) => {
          if (
            prevId &&
            normalizedCloudProjects.some((p) => p.id === prevId)
          ) {
            return prevId;
          }
          return normalizedCloudProjects[0]?.id ?? null;
        });

        hasHydratedFromCloudRef.current = true;
        setIsCloudHydrated(true);
        setCloudStatus('synced');
        setCloudStatusMessage('Đã đồng bộ từ Supabase Cloud');
      } else if (res.ok && !res.exists) {
        // Row 'main' does not exist yet on Supabase -> Initialize row 'main' with default data
        const initialProjects = loadProjectsFromStorage();
        const initialSettings = loadSiteSettingsFromStorage();
        const seedRes = await upsertPortfolioToSupabaseStore(
          initialProjects,
          initialSettings
        );
        if (!isMounted) return;

        if (seedRes.ok) {
          skipNextAutoSyncRef.current = true;
          setProjects(seedRes.projects);
          setSiteSettings(seedRes.siteSettings);
          saveProjectsToStorage(seedRes.projects);
          saveSiteSettingsToStorage(seedRes.siteSettings);
        }

        hasHydratedFromCloudRef.current = true;
        setIsCloudHydrated(true);
        setCloudStatus(seedRes.ok ? 'synced' : 'error');
        setCloudStatusMessage(
          seedRes.ok
            ? 'Đã khởi tạo dữ liệu lên Supabase Cloud'
            : seedRes.message
        );
      } else {
        // Network error or offline -> keep local cache, enable future saves
        hasHydratedFromCloudRef.current = true;
        setIsCloudHydrated(true);
        setCloudStatus('error');
        setCloudStatusMessage(res.message);
      }
    }

    hydrateFromSupabase();

    return () => {
      isMounted = false;
    };
  }, []);

  // ============================================================================
  // 2. LOCAL CACHE & FAVICON SYNC
  // ============================================================================
  useEffect(() => {
    saveProjectsToStorage(projects);
  }, [projects]);

  useEffect(() => {
    saveSiteSettingsToStorage(siteSettings);
    document.title = `${siteSettings.brandName} — Digital Art Gallery`;

    if (siteSettings.brandAvatar) {
      let iconLink =
        document.querySelector<HTMLLinkElement>("link[rel~='icon']");
      if (!iconLink) {
        iconLink = document.createElement('link');
        iconLink.rel = 'icon';
        document.head.appendChild(iconLink);
      }
      iconLink.href = siteSettings.brandAvatar;

      const appleTouchIcon = document.querySelector<HTMLLinkElement>(
        "link[rel='apple-touch-icon']"
      );
      if (appleTouchIcon) {
        appleTouchIcon.href = siteSettings.brandAvatar;
      }
    }
  }, [siteSettings]);

  // ============================================================================
  // 3. AUTO-UPSERT TO SUPABASE WHEN ADMIN MODIFIES PROJECTS OR SITE SETTINGS
  // ============================================================================
  useEffect(() => {
    if (!hasHydratedFromCloudRef.current) return;
    if (skipNextAutoSyncRef.current) {
      skipNextAutoSyncRef.current = false;
      return;
    }

    setCloudStatus('saving');
    setCloudStatusMessage('Đang lưu lên Supabase Cloud...');

    const timer = window.setTimeout(async () => {
      const res = await upsertPortfolioToSupabaseStore(projects, siteSettings);
      if (res.ok) {
        setCloudStatus('synced');
        setCloudStatusMessage('Đã lưu lên Cloud thành công!');
        setLastSavedAt(
          new Date().toLocaleTimeString('vi-VN', {
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
          })
        );
      } else {
        setCloudStatus('error');
        setCloudStatusMessage(res.message);
      }

      // In local development, also mirror to src/data/portfolio-data.json
      if (import.meta.env.DEV) {
        fetch('/__sync_portfolio_data', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(
            buildCanonicalArchivePayload(res.projects, res.siteSettings)
          ),
        }).catch(() => {
          // Ignore dev sync network errors
        });
      }
    }, 600);

    return () => window.clearTimeout(timer);
  }, [projects, siteSettings]);

  useEffect(() => {
    document.documentElement.setAttribute('data-lighting', lightingMode);
    document.documentElement.classList.toggle(
      'dark',
      lightingMode === 'spotlight'
    );
    saveLightingToStorage(lightingMode);
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute(
        'content',
        lightingMode === 'spotlight' ? '#0E0E0E' : '#F7F6F2'
      );
    }
  }, [lightingMode]);

  const setLightingMode = (mode: LightingMode) => {
    setLightingModeState(mode);
  };

  const toggleLightingMode = () => {
    setLightingModeState((prev) =>
      prev === 'daylight' ? 'spotlight' : 'daylight'
    );
  };

  const updateSiteSettings = (
    updater: Partial<SiteSettings> | ((prev: SiteSettings) => SiteSettings)
  ) => {
    setSiteSettings((prev) => {
      const next =
        typeof updater === 'function' ? updater(prev) : { ...prev, ...updater };
      if (next.defaultLightingMode !== prev.defaultLightingMode) {
        setLightingModeState(next.defaultLightingMode);
      }
      return next;
    });
  };

  const renameCategoryAcrossPortfolio = (oldName: string, newName: string) => {
    const trimmed = newName.trim();
    if (!trimmed || oldName === trimmed) return;

    setSiteSettings((prev) => ({
      ...prev,
      categories: prev.categories.map((c) => (c === oldName ? trimmed : c)),
    }));

    setProjects((prev) =>
      prev.map((p) => (p.category === oldName ? { ...p, category: trimmed } : p))
    );

    if (activeCategory === oldName) {
      setActiveCategory(trimmed);
    }
  };

  const openStudioManager = (projectId?: string) => {
    if (projectId) {
      setSelectedManagerProjectId(projectId);
    } else if (!selectedManagerProjectId && projects.length > 0) {
      setSelectedManagerProjectId(projects[0].id);
    }
    setIsStudioManagerOpen(true);
  };

  const closeStudioManager = () => {
    setIsStudioManagerOpen(false);
  };

  const addProject = (newProject: Project) => {
    setProjects((prev) => {
      const updated = normalizeExhibitNumbers([newProject, ...prev]);
      return updated;
    });
    setSelectedManagerProjectId(newProject.id);
  };

  const updateProject = (updatedProject: Project) => {
    setProjects((prev) =>
      prev.map((item) =>
        item.id === updatedProject.id ? updatedProject : item
      )
    );
  };

  const deleteProject = (id: string) => {
    setProjects((prev) => {
      const filtered = prev.filter((item) => item.id !== id);
      const nextList = resequenceExhibitNumbers(filtered);
      if (selectedManagerProjectId === id) {
        setSelectedManagerProjectId(nextList[0]?.id ?? null);
      }
      return nextList;
    });
  };

  const toggleProjectVisibility = (id: string) => {
    setProjects((prev) =>
      prev.map((item) =>
        item.id === id ? { ...item, hidden: !item.hidden } : item
      )
    );
  };

  const moveProjectOrder = (index: number, direction: -1 | 1) => {
    setProjects((prev) => {
      const targetIndex = index + direction;
      if (targetIndex < 0 || targetIndex >= prev.length) return prev;
      const copy = [...prev];
      const [moved] = copy.splice(index, 1);
      copy.splice(targetIndex, 0, moved);
      return resequenceExhibitNumbers(copy);
    });
  };

  const resetToSeedData = () => {
    setProjects(SEED_PROJECTS);
    setSiteSettings(DEFAULT_SITE_SETTINGS);
    setLightingModeState(DEFAULT_SITE_SETTINGS.defaultLightingMode);
    setSelectedManagerProjectId(SEED_PROJECTS[0]?.id ?? null);
  };

  /**
   * Immediately saves to localStorage AND upserts `projects` & `site_settings`
   * to `public.portfolio_store` (`id = 'main'`) on Supabase Cloud.
   */
  const saveAndApplyAllNow = async (): Promise<{
    ok: boolean;
    message: string;
  }> => {
    saveProjectsToStorage(projects);
    saveSiteSettingsToStorage(siteSettings);
    saveLightingToStorage(lightingMode);

    setCloudStatus('saving');
    setCloudStatusMessage('Đang lưu lên Supabase Cloud...');

    const cloudRes = await upsertPortfolioToSupabaseStore(
      projects,
      siteSettings
    );

    const nowStr = new Date().toLocaleTimeString('vi-VN', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    setLastSavedAt(nowStr);

    if (cloudRes.ok) {
      skipNextAutoSyncRef.current = true;
      setProjects(cloudRes.projects);
      setSiteSettings(cloudRes.siteSettings);
      saveProjectsToStorage(cloudRes.projects);
      saveSiteSettingsToStorage(cloudRes.siteSettings);

      setCloudStatus('synced');
      setCloudStatusMessage('Đã lưu lên Cloud thành công!');
      return {
        ok: true,
        message: 'Đã lưu lên Cloud thành công!',
      };
    }

    setCloudStatus('error');
    setCloudStatusMessage(cloudRes.message);
    return {
      ok: false,
      message: cloudRes.message,
    };
  };

  const exportPortfolioJson = () => {
    exportPortfolioToJsonFile(projects, siteSettings);
  };

  const importPortfolioJson = (
    jsonText: string
  ): { ok: boolean; message: string } => {
    const result = parseAndValidatePortfolioJson(jsonText);
    if (result.ok && result.projects) {
      setProjects(result.projects);
      setSelectedManagerProjectId(result.projects[0]?.id ?? null);
      if (result.siteSettings) {
        setSiteSettings(result.siteSettings);
        setLightingModeState(result.siteSettings.defaultLightingMode);
      }
    }
    return { ok: result.ok, message: result.message };
  };

  const applyImportedArchive = (archive: PortfolioArchivePayload) => {
    if (Array.isArray(archive.projects) && archive.projects.length > 0) {
      const normalized = normalizeExhibitNumbers(archive.projects);
      setProjects(normalized);
      setSelectedManagerProjectId(normalized[0]?.id ?? null);
    }
    if (archive.siteSettings) {
      setSiteSettings(mergeSiteSettingsWithDefaults(archive.siteSettings));
    }
  };

  const loginAdmin = (pin: string): boolean => {
    const ok = verifyAndCreateAdminSession(pin);
    if (ok) {
      setIsAdminAuthenticated(true);
    }
    return ok;
  };

  const logoutAdmin = () => {
    clearAdminSession();
    setIsAdminAuthenticated(false);
  };

  return (
    <PortfolioContext.Provider
      value={{
        projects,
        visibleProjects,
        siteSettings,
        updateSiteSettings,
        renameCategoryAcrossPortfolio,
        lightingMode,
        setLightingMode,
        toggleLightingMode,
        activeCategory,
        setActiveCategory,
        isStudioManagerOpen,
        openStudioManager,
        closeStudioManager,
        selectedManagerProjectId,
        setSelectedManagerProjectId,
        addProject,
        updateProject,
        deleteProject,
        toggleProjectVisibility,
        moveProjectOrder,
        resetToSeedData,
        saveAndApplyAllNow,
        exportPortfolioJson,
        importPortfolioJson,
        applyImportedArchive,
        isAdminAuthenticated,
        loginAdmin,
        logoutAdmin,
        lastSavedAt,
        isCloudHydrated,
        cloudStatus,
        cloudStatusMessage,
      }}
    >
      {children}
    </PortfolioContext.Provider>
  );
};

export function usePortfolio(): PortfolioContextValue {
  const ctx = useContext(PortfolioContext);
  if (!ctx) {
    throw new Error('usePortfolio must be used within a PortfolioProvider');
  }
  return ctx;
}
