import React, { useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ImagePlus,
  Link2,
  Plus,
  RefreshCw,
  Trash2,
  Upload,
} from 'lucide-react';
import { processUploadedImageFile } from '../services/portfolioStorageService';
import type {
  FeaturedReelItem,
  Project,
  SiteSettings,
} from '../types/portfolio';

interface AdminFeaturedReelEditorProps {
  siteSettings: SiteSettings;
  projects: Project[];
  updateSiteSettings: (
    updater: Partial<SiteSettings> | ((prev: SiteSettings) => SiteSettings)
  ) => void;
  showToast: (msg: string) => void;
  isBusy: boolean;
  setIsBusy: (busy: boolean) => void;
}

export const AdminFeaturedReelEditor: React.FC<
  AdminFeaturedReelEditorProps
> = ({
  siteSettings,
  projects,
  updateSiteSettings,
  showToast,
  isBusy,
  setIsBusy,
}) => {
  const batchUploadRef = useRef<HTMLInputElement>(null);
  const replaceFileInputRef = useRef<HTMLInputElement>(null);
  const [replacingItemId, setReplacingItemId] = useState<string | null>(null);
  const [newUrlInput, setNewUrlInput] = useState('');
  const [newTitleInput, setNewTitleInput] = useState('');

  const customItems = siteSettings.featuredReelItems ?? [];
  const isUsingAutoFallback = customItems.length === 0;

  const ensureEditableItems = (): FeaturedReelItem[] => {
    if (customItems.length > 0) return customItems;
    return projects
      .filter((p) => !p.hidden)
      .map((p) => ({
        id: `reel-${p.id}`,
        imageUrl: p.coverImage,
        title: p.title,
        subtitle: `${p.category} · ${p.year}`,
        projectId: p.id,
      }));
  };

  const setReelItems = (nextItems: FeaturedReelItem[]) => {
    updateSiteSettings({ featuredReelItems: nextItems });
  };

  const handleBatchUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    setIsBusy(true);
    try {
      const uploaded: FeaturedReelItem[] = [];
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        const { dataUrl } = await processUploadedImageFile(
          file,
          'featured-reel'
        );
        const cleanTitle = file.name
          .replace(/\.[^/.]+$/, '')
          .replace(/[-_]+/g, ' ')
          .trim();
        uploaded.push({
          id: `reel-${Date.now()}-${i}`,
          imageUrl: dataUrl,
          title: cleanTitle || `Tác Phẩm Tiêu Biểu ${i + 1}`,
          subtitle: 'Featured Exhibit',
          projectId: '',
        });
      }
      const base = ensureEditableItems();
      setReelItems([...uploaded, ...base]);
      showToast(
        `Đã tải lên ${uploaded.length} ảnh vào Dải Tranh Tiêu Biểu & đồng bộ Cloud!`
      );
    } catch (err) {
      showToast(
        err instanceof Error
          ? err.message
          : 'Không thể tải ảnh lên Supabase Storage.'
      );
    } finally {
      setIsBusy(false);
      e.target.value = '';
    }
  };

  const handleReplaceSingleImage = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file || !replacingItemId) return;
    setIsBusy(true);
    try {
      const { dataUrl } = await processUploadedImageFile(
        file,
        'featured-reel'
      );
      const base = ensureEditableItems();
      setReelItems(
        base.map((item) =>
          item.id === replacingItemId ? { ...item, imageUrl: dataUrl } : item
        )
      );
      showToast('Đã thay ảnh khung tranh tiêu biểu lên Supabase Storage!');
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Lỗi khi thay ảnh khung tranh.'
      );
    } finally {
      setIsBusy(false);
      setReplacingItemId(null);
      e.target.value = '';
    }
  };

  const handleAddByUrl = () => {
    const trimmedUrl = newUrlInput.trim();
    if (!trimmedUrl) return;
    const base = ensureEditableItems();
    const nextItem: FeaturedReelItem = {
      id: `reel-url-${Date.now()}`,
      imageUrl: trimmedUrl,
      title: newTitleInput.trim() || `Tác Phẩm Tiêu Biểu #${base.length + 1}`,
      subtitle: 'Curated Showcase',
      projectId: '',
    };
    setReelItems([nextItem, ...base]);
    setNewUrlInput('');
    setNewTitleInput('');
    showToast('Đã thêm khung ảnh mới vào Dải Tranh Tiêu Biểu.');
  };

  const handleSyncFromProjects = () => {
    const fromProjects: FeaturedReelItem[] = projects
      .filter((p) => !p.hidden)
      .map((p) => ({
        id: `reel-${p.id}-${Date.now().toString(36)}`,
        imageUrl: p.coverImage,
        title: p.title,
        subtitle: `${p.category} · ${p.year}`,
        projectId: p.id,
      }));
    setReelItems(fromProjects);
    showToast(
      `Đã đồng bộ ${fromProjects.length} dự án hiện có vào Dải Tranh Tiêu Biểu.`
    );
  };

  const handleUpdateItem = (
    itemId: string,
    patch: Partial<FeaturedReelItem>
  ) => {
    const base = ensureEditableItems();
    setReelItems(
      base.map((item) => (item.id === itemId ? { ...item, ...patch } : item))
    );
  };

  const handleMoveItem = (index: number, direction: -1 | 1) => {
    const base = [...ensureEditableItems()];
    const target = index + direction;
    if (target < 0 || target >= base.length) return;
    const [moved] = base.splice(index, 1);
    base.splice(target, 0, moved);
    setReelItems(base);
  };

  const handleDeleteItem = (itemId: string) => {
    const base = ensureEditableItems();
    setReelItems(base.filter((item) => item.id !== itemId));
    showToast('Đã xoá khung ảnh khỏi Dải Tranh Tiêu Biểu.');
  };

  const displayItems = ensureEditableItems();

  return (
    <section
      id="featured-reel-editor"
      className="scroll-mt-44 space-y-5 border border-[var(--accent-gallery)] bg-[var(--bg-plaque)] p-5 sm:p-7"
    >
      <input
        ref={batchUploadRef}
        type="file"
        accept="image/*"
        multiple
        onChange={handleBatchUpload}
        className="hidden"
      />
      <input
        ref={replaceFileInputRef}
        type="file"
        accept="image/*"
        onChange={handleReplaceSingleImage}
        className="hidden"
      />

      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <span className="font-mono-plaque text-[10px] tracking-[0.2em] text-[var(--accent-gallery)] uppercase">
            PHẦN 00B · DẢI TRANH TIÊU BIỂU LƯỚT NGANG TRÁI → PHẢI (SHOWCASE REEL)
          </span>
          <h2 className="font-serif-gallery text-2xl">
            Quản Lý Khung Tranh Dự Án Tiêu Biểu Dưới Thanh Lọc
          </h2>
          <p className="mt-1 text-xs text-[var(--text-muted)]">
            Cập nhật ảnh hiển thị trong dải tranh lướt ngang từ trái sang phải ngay dưới bộ lọc danh mục (hỗ trợ zoom nhẹ khi rê chuột & tự động lưu lên Supabase Cloud).
          </p>
        </div>

        <label className="flex cursor-pointer items-center gap-2 border border-[var(--border-hairline)] bg-[var(--bg-wall)] px-3 py-2 font-mono-plaque text-[10px] tracking-[0.15em] uppercase">
          <input
            type="checkbox"
            checked={siteSettings.featuredReelEnabled !== false}
            onChange={(e) =>
              updateSiteSettings({ featuredReelEnabled: e.target.checked })
            }
            className="h-4 w-4 accent-[var(--accent-gallery)]"
          />
          <span>Hiển thị trên Sảnh Chính</span>
        </label>
      </div>

      {/* Title & Speed Controls */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-12">
        <div className="space-y-1.5 sm:col-span-8">
          <label className="block font-mono-plaque text-[10px] tracking-[0.15em] text-[var(--text-muted)] uppercase">
            Nhãn Tiêu Đề Dải Tranh Tiêu Biểu
          </label>
          <input
            type="text"
            value={
              siteSettings.featuredReelTitle ??
              'DỰ ÁN TIÊU BIỂU · CURATED SHOWCASE REEL'
            }
            onChange={(e) =>
              updateSiteSettings({ featuredReelTitle: e.target.value })
            }
            className="w-full border border-[var(--border-hairline)] bg-[var(--bg-wall)] px-3.5 py-2 font-mono-plaque text-xs text-[var(--text-primary)] focus:border-[var(--accent-gallery)] focus:outline-none"
          />
        </div>

        <div className="space-y-1.5 sm:col-span-4">
          <label className="block font-mono-plaque text-[10px] tracking-[0.15em] text-[var(--text-muted)] uppercase">
            Tốc Độ Lướt (Trái → Phải)
          </label>
          <select
            value={siteSettings.featuredReelSpeedSeconds ?? 38}
            onChange={(e) =>
              updateSiteSettings({
                featuredReelSpeedSeconds: Number(e.target.value),
              })
            }
            className="w-full border border-[var(--border-hairline)] bg-[var(--bg-wall)] px-3 py-2 font-mono-plaque text-xs text-[var(--text-primary)] focus:border-[var(--accent-gallery)] focus:outline-none"
          >
            <option value={56}>Chậm Thư Thái (56s / vòng)</option>
            <option value={38}>Vừa Triển Lãm (38s / vòng)</option>
            <option value={24}>Nhanh Năng Động (24s / vòng)</option>
            <option value={16}>Rất Nhanh (16s / vòng)</option>
          </select>
        </div>
      </div>

      {/* Quick Action Buttons: Batch Upload + Sync from Projects */}
      <div className="flex flex-wrap items-center gap-2.5 border-y border-[var(--border-hairline)] py-3.5">
        <button
          type="button"
          disabled={isBusy}
          onClick={() => batchUploadRef.current?.click()}
          className="flex items-center gap-2 border border-[var(--accent-gallery)] bg-[var(--accent-gallery)] px-4 py-2.5 font-mono-plaque text-[10.5px] tracking-[0.15em] text-[#FAF9F5] uppercase transition-opacity hover:opacity-90 disabled:opacity-50"
        >
          <ImagePlus className="h-3.5 w-3.5" strokeWidth={1.5} />
          <span>+ Tải Nhiều Ảnh Vào Dải Tranh (Supabase Storage)</span>
        </button>

        <button
          type="button"
          disabled={isBusy}
          onClick={handleSyncFromProjects}
          className="flex items-center gap-2 border border-[var(--border-strong)] bg-[var(--bg-wall)] px-3.5 py-2.5 font-mono-plaque text-[10.5px] tracking-[0.14em] text-[var(--text-primary)] uppercase transition-colors hover:border-[var(--accent-gallery)] disabled:opacity-50"
        >
          <RefreshCw className="h-3.5 w-3.5" strokeWidth={1.5} />
          <span>Nạp Từ {projects.filter((p) => !p.hidden).length} Dự Án Hiện Có</span>
        </button>
      </div>

      {/* Add via Direct Image URL */}
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-12">
        <input
          type="text"
          value={newUrlInput}
          onChange={(e) => setNewUrlInput(e.target.value)}
          placeholder="Hoặc dán URL ảnh (https://...)..."
          className="border border-[var(--border-hairline)] bg-[var(--bg-wall)] px-3 py-2 font-mono-plaque text-xs text-[var(--text-primary)] focus:border-[var(--accent-gallery)] focus:outline-none sm:col-span-6"
        />
        <input
          type="text"
          value={newTitleInput}
          onChange={(e) => setNewTitleInput(e.target.value)}
          placeholder="Tên tác phẩm tiêu biểu..."
          className="border border-[var(--border-hairline)] bg-[var(--bg-wall)] px-3 py-2 text-xs text-[var(--text-primary)] focus:border-[var(--accent-gallery)] focus:outline-none sm:col-span-4"
        />
        <button
          type="button"
          disabled={!newUrlInput.trim()}
          onClick={handleAddByUrl}
          className="flex items-center justify-center gap-1.5 border border-[var(--border-strong)] bg-[var(--bg-wall)] px-3 py-2 font-mono-plaque text-[10px] tracking-[0.15em] text-[var(--text-primary)] uppercase transition-colors hover:border-[var(--accent-gallery)] hover:bg-[var(--accent-gallery)] hover:text-[#FAF9F5] disabled:opacity-40 sm:col-span-2"
        >
          <Plus className="h-3.5 w-3.5" strokeWidth={1.5} />
          <span>Thêm</span>
        </button>
      </div>

      {/* Status Hint if using automatic fallback */}
      {isUsingAutoFallback && (
        <div className="border border-[var(--border-hairline)] bg-[var(--bg-wall)] px-3.5 py-2.5 font-mono-plaque text-[10px] text-[var(--text-muted)]">
          Đang tự động hiển thị ảnh bìa của các dự án hiện có. Ngay khi bạn tải ảnh lên hoặc chỉnh sửa bất kỳ khung nào bên dưới, danh sách riêng sẽ được lưu lên Supabase Cloud.
        </div>
      )}

      {/* Editable Frames List */}
      <div className="space-y-3">
        {displayItems.map((item, idx) => (
          <div
            key={item.id}
            className="flex flex-col gap-3 border border-[var(--border-hairline)] bg-[var(--bg-wall)] p-3 sm:flex-row sm:items-center"
          >
            {/* Thumbnail + Quick Replace Button */}
            <div className="flex items-center gap-3">
              <div className="relative h-18 w-24 shrink-0 overflow-hidden border border-[var(--border-strong)] bg-neutral-900">
                <img
                  src={item.imageUrl}
                  alt={item.title}
                  className="h-full w-full object-cover"
                />
                <span className="absolute top-1 left-1 bg-black/80 px-1.5 py-0.5 font-mono-plaque text-[8.5px] text-[#E4CAA2]">
                  #{String(idx + 1).padStart(2, '0')}
                </span>
              </div>

              <button
                type="button"
                disabled={isBusy}
                onClick={() => {
                  setReplacingItemId(item.id);
                  replaceFileInputRef.current?.click();
                }}
                className="flex items-center gap-1.5 border border-[var(--border-hairline)] bg-[var(--bg-plaque)] px-2.5 py-1.5 font-mono-plaque text-[9.5px] tracking-[0.14em] text-[var(--text-primary)] uppercase transition-colors hover:border-[var(--accent-gallery)] disabled:opacity-50 sm:hidden"
              >
                <Upload className="h-3 w-3" strokeWidth={1.5} />
                <span>Đổi Ảnh</span>
              </button>
            </div>

            {/* Editable Metadata */}
            <div className="grid flex-1 grid-cols-1 gap-2 sm:grid-cols-2">
              <input
                type="text"
                value={item.title}
                onChange={(e) =>
                  handleUpdateItem(item.id, { title: e.target.value })
                }
                placeholder="Tên tác phẩm hiển thị trên khung"
                className="border border-[var(--border-hairline)] bg-[var(--bg-plaque)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-primary)] focus:border-[var(--accent-gallery)] focus:outline-none"
              />
              <input
                type="text"
                value={item.subtitle ?? ''}
                onChange={(e) =>
                  handleUpdateItem(item.id, { subtitle: e.target.value })
                }
                placeholder="Nhãn phụ (VD: Branding · 2026)"
                className="border border-[var(--border-hairline)] bg-[var(--bg-plaque)] px-2.5 py-1.5 font-mono-plaque text-[11px] text-[var(--text-secondary)] focus:border-[var(--accent-gallery)] focus:outline-none"
              />
              <input
                type="text"
                value={item.imageUrl}
                onChange={(e) =>
                  handleUpdateItem(item.id, { imageUrl: e.target.value })
                }
                placeholder="URL ảnh (Supabase Storage / HTTPS)"
                className="border border-[var(--border-hairline)] bg-[var(--bg-plaque)] px-2.5 py-1.5 font-mono-plaque text-[10.5px] text-[var(--text-muted)] focus:border-[var(--accent-gallery)] focus:outline-none"
              />
              <div className="flex items-center gap-1.5">
                <Link2
                  className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]"
                  strokeWidth={1.5}
                />
                <select
                  value={item.projectId ?? ''}
                  onChange={(e) =>
                    handleUpdateItem(item.id, { projectId: e.target.value })
                  }
                  aria-label="Liên kết tới dự án chi tiết"
                  className="w-full border border-[var(--border-hairline)] bg-[var(--bg-plaque)] px-2 py-1.5 font-mono-plaque text-[10.5px] text-[var(--text-primary)] focus:border-[var(--accent-gallery)] focus:outline-none"
                >
                  <option value="">Chỉ xem ảnh (Không mở trang con)</option>
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      Mở Dự Án: № {p.exhibitNumber} — {p.title}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Frame Actions: Replace Image, Move Up/Down, Delete */}
            <div className="flex shrink-0 items-center justify-end gap-1.5">
              <button
                type="button"
                disabled={isBusy}
                onClick={() => {
                  setReplacingItemId(item.id);
                  replaceFileInputRef.current?.click();
                }}
                title="Tải ảnh mới thay thế cho khung này"
                className="hidden h-8 items-center gap-1 border border-[var(--border-hairline)] bg-[var(--bg-plaque)] px-2.5 font-mono-plaque text-[9.5px] tracking-[0.14em] text-[var(--text-primary)] uppercase transition-colors hover:border-[var(--accent-gallery)] disabled:opacity-50 sm:flex"
              >
                <Upload className="h-3 w-3" strokeWidth={1.5} />
                <span>Đổi Ảnh</span>
              </button>

              <button
                type="button"
                disabled={idx === 0}
                onClick={() => handleMoveItem(idx, -1)}
                title="Đẩy lên trước"
                className="flex h-8 w-8 items-center justify-center border border-[var(--border-hairline)] bg-[var(--bg-plaque)] text-[var(--text-secondary)] hover:border-[var(--accent-gallery)] disabled:opacity-35"
              >
                <ArrowUp className="h-3.5 w-3.5" strokeWidth={1.5} />
              </button>

              <button
                type="button"
                disabled={idx === displayItems.length - 1}
                onClick={() => handleMoveItem(idx, 1)}
                title="Đẩy xuống sau"
                className="flex h-8 w-8 items-center justify-center border border-[var(--border-hairline)] bg-[var(--bg-plaque)] text-[var(--text-secondary)] hover:border-[var(--accent-gallery)] disabled:opacity-35"
              >
                <ArrowDown className="h-3.5 w-3.5" strokeWidth={1.5} />
              </button>

              <button
                type="button"
                onClick={() => handleDeleteItem(item.id)}
                title="Xoá khung khỏi dải tranh tiêu biểu"
                className="flex h-8 w-8 items-center justify-center border border-[var(--border-hairline)] bg-[var(--bg-plaque)] text-[var(--text-muted)] hover:border-red-600 hover:text-red-500"
              >
                <Trash2 className="h-3.5 w-3.5" strokeWidth={1.5} />
              </button>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
};
