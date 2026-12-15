import React, { useEffect, useState } from 'react';
import { Film, Trash2, Upload, Video, Wrench } from 'lucide-react';
import {
  DEFAULT_REPAIR_BANNER_SETTINGS,
  DEFAULT_REPAIR_PARTS,
  type RepairBannerSettings,
  type RepairPartConfig,
  type StoreSettings,
} from '../types.ts';

interface AdminRepairControlCardProps {
  adminToken: string;
  settings: StoreSettings;
  onSettingsUpdated: (settings: StoreSettings) => void;
}

export const AdminRepairControlCard: React.FC<AdminRepairControlCardProps> = ({
  adminToken,
  settings,
  onSettingsUpdated,
}) => {
  const initial: RepairBannerSettings = {
    ...DEFAULT_REPAIR_BANNER_SETTINGS,
    ...(settings.repairBanner ?? {}),
    parts:
      settings.repairBanner?.parts && settings.repairBanner.parts.length > 0
        ? settings.repairBanner.parts
        : DEFAULT_REPAIR_PARTS,
  };

  const [enabled, setEnabled] = useState(initial.enabled);
  const [badgeText, setBadgeText] = useState(initial.badgeText);
  const [title, setTitle] = useState(initial.title);
  const [subtitle, setSubtitle] = useState(initial.subtitle);
  const [whatsappPhone, setWhatsappPhone] = useState(initial.whatsappPhone);
  const [videoEnabled, setVideoEnabled] = useState(initial.videoEnabled);
  const [videoUrl, setVideoUrl] = useState(initial.videoUrl);
  const [videoTitle, setVideoTitle] = useState(initial.videoTitle);
  const [parts, setParts] = useState<RepairPartConfig[]>(initial.parts);

  const [uploadingVideo, setUploadingVideo] = useState(false);
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [confirmAction, setConfirmAction] = useState<'video' | 'card' | null>(
    null,
  );

  useEffect(() => {
    const next: RepairBannerSettings = {
      ...DEFAULT_REPAIR_BANNER_SETTINGS,
      ...(settings.repairBanner ?? {}),
      parts:
        settings.repairBanner?.parts && settings.repairBanner.parts.length > 0
          ? settings.repairBanner.parts
          : DEFAULT_REPAIR_PARTS,
    };
    setEnabled(next.enabled);
    setBadgeText(next.badgeText);
    setTitle(next.title);
    setSubtitle(next.subtitle);
    setWhatsappPhone(next.whatsappPhone);
    setVideoEnabled(next.videoEnabled);
    setVideoUrl(next.videoUrl);
    setVideoTitle(next.videoTitle);
    setParts(next.parts);
  }, [settings.repairBanner]);

  const persistRepairBanner = async (override?: Partial<RepairBannerSettings>) => {
    const payload: RepairBannerSettings = {
      enabled,
      badgeText,
      title,
      subtitle,
      whatsappPhone,
      videoEnabled,
      videoUrl,
      videoTitle,
      parts,
      ...override,
    };
    const res = await fetch('/api/admin/settings', {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ repairBanner: payload }),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Could not save repairing settings.');
    }
    onSettingsUpdated(data.settings);
    return data.settings as StoreSettings;
  };

  const handleVideoFileChange = async (
    e: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (file.size > 50 * 1024 * 1024) {
      setStatusMsg('Video file size must be 50MB or smaller.');
      return;
    }

    const nameExt = file.name.split('.').pop()?.toLowerCase() || 'mp4';
    const safeExt = ['mp4', 'webm', 'mov', 'm4v'].includes(nameExt)
      ? nameExt
      : 'mp4';

    setUploadingVideo(true);
    setStatusMsg('Uploading 9:16 video...');
    try {
      const uploadRes = await fetch('/api/admin/upload-video', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${adminToken}`,
          'Content-Type': file.type || 'application/octet-stream',
          'x-video-ext': safeExt,
        },
        body: file,
      });
      const uploadData = await uploadRes.json();
      if (!uploadRes.ok) {
        setStatusMsg(uploadData.error || 'Video upload failed.');
        return;
      }
      const nextUrl = String(uploadData.videoUrl || '');
      setVideoUrl(nextUrl);
      setVideoEnabled(true);
      await persistRepairBanner({ videoUrl: nextUrl, videoEnabled: true });
      setStatusMsg('9:16 Repair Video uploaded & published live!');
    } catch (err) {
      setStatusMsg(
        err instanceof Error ? err.message : 'Network error uploading video.',
      );
    } finally {
      setUploadingVideo(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setStatusMsg('');
    try {
      await persistRepairBanner();
      setStatusMsg('Mobile Repairing section & 9:16 Video settings saved live!');
    } catch (err) {
      setStatusMsg(
        err instanceof Error ? err.message : 'Network error saving changes.',
      );
    } finally {
      setSaving(false);
    }
  };

  const handleRemoveVideo = async () => {
    setSaving(true);
    setStatusMsg('');
    try {
      setVideoUrl('');
      await persistRepairBanner({ videoUrl: '' });
      setConfirmAction(null);
      setStatusMsg('9:16 Video deleted. Default preview shown.');
    } catch (err) {
      setStatusMsg(
        err instanceof Error ? err.message : 'Could not remove video.',
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteRepairCard = async () => {
    setSaving(true);
    setStatusMsg('');
    try {
      setEnabled(false);
      setVideoUrl('');
      setVideoEnabled(false);
      await persistRepairBanner({
        enabled: false,
        videoUrl: '',
        videoEnabled: false,
      });
      setConfirmAction(null);
      setStatusMsg('Mobile Repairing card hidden & video cleared live!');
    } catch (err) {
      setStatusMsg(
        err instanceof Error ? err.message : 'Could not delete repair card.',
      );
    } finally {
      setSaving(false);
    }
  };

  const updatePart = (idx: number, patch: Partial<RepairPartConfig>) => {
    setParts((prev) =>
      prev.map((item, i) => (i === idx ? { ...item, ...patch } : item)),
    );
  };

  return (
    <form
      onSubmit={handleSave}
      className="p-5 rounded-3xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-display text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Wrench className="w-4 h-4 text-orange-600" />
            <span>Mobile Repairing &amp; 9:16 Video Controller</span>
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Upload a 9:16 vertical repair reel (6th slab) &amp; customize repair
            cards, badge, and helpline.
          </p>
        </div>

        <label className="inline-flex items-center gap-2 text-xs font-bold cursor-pointer px-3 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
          <input
            type="checkbox"
            checked={enabled}
            onChange={(e) => setEnabled(e.target.checked)}
            className="rounded text-rose-600"
          />
          <span>Show Repair Section</span>
        </label>
      </div>

      {/* 9:16 Video Uploader & Preview */}
      <div className="p-4 rounded-2xl bg-white dark:bg-slate-950 border border-cyan-500/30 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
            <Video className="w-4 h-4 text-cyan-600" />
            <span>9:16 Vertical Video Slab (Slot 6)</span>
          </div>
          <label className="inline-flex items-center gap-1.5 text-xs font-semibold cursor-pointer">
            <input
              type="checkbox"
              checked={videoEnabled}
              onChange={(e) => setVideoEnabled(e.target.checked)}
              className="rounded text-cyan-600"
            />
            <span>Show Video Slab</span>
          </label>
        </div>

        <div className="flex flex-col sm:flex-row items-start gap-4">
          {/* 9:16 Preview Box */}
          <div className="aspect-[9/16] w-24 rounded-xl bg-slate-950 border border-slate-300 dark:border-slate-700 overflow-hidden flex items-center justify-center shrink-0">
            {videoUrl ? (
              <video
                src={videoUrl}
                muted
                loop
                playsInline
                autoPlay
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="text-center p-2 space-y-1">
                <Film className="w-5 h-5 text-cyan-400 mx-auto" />
                <div className="text-[9px] font-bold text-slate-300">
                  9:16 Empty
                </div>
              </div>
            )}
          </div>

          <div className="flex-1 w-full space-y-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <label className="min-h-[38px] px-3.5 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-700 text-white text-xs font-bold cursor-pointer inline-flex items-center gap-1.5 transition-colors">
                <Upload className="w-3.5 h-3.5" />
                <span>
                  {uploadingVideo
                    ? 'Uploading Video...'
                    : 'Upload 9:16 Video (MP4/WebM)'}
                </span>
                <input
                  type="file"
                  accept="video/mp4,video/webm,video/quicktime,video/x-m4v"
                  onChange={handleVideoFileChange}
                  disabled={uploadingVideo}
                  className="hidden"
                />
              </label>

              {videoUrl && (
                <button
                  type="button"
                  onClick={() => setConfirmAction('video')}
                  disabled={saving || uploadingVideo}
                  className="min-h-[38px] px-3 py-2 rounded-xl bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-800 text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete Video</span>
                </button>
              )}
            </div>

            <div className="grid sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                  Video Slab Title
                </label>
                <input
                  type="text"
                  value={videoTitle}
                  onChange={(e) => setVideoTitle(e.target.value)}
                  placeholder="लाइव रिपेयरिंग वीडियो (9:16)"
                  className="w-full h-9 px-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                  Or Direct MP4 / WebM URL
                </label>
                <input
                  type="text"
                  value={videoUrl}
                  onChange={(e) => setVideoUrl(e.target.value)}
                  placeholder="/uploads/repair_video_...mp4 or https://..."
                  className="w-full h-9 px-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-mono text-slate-900 dark:text-white"
                />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Banner Badge, Heading, Subtitle & Helpline */}
      <div className="grid sm:grid-cols-2 gap-3">
        <div>
          <label className="block text-[11px] font-semibold text-slate-500 mb-1">
            Top Gold Badge Text
          </label>
          <input
            type="text"
            value={badgeText}
            onChange={(e) => setBadgeText(e.target.value)}
            className="w-full h-9 px-3 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
          />
        </div>
        <div>
          <label className="block text-[11px] font-semibold text-slate-500 mb-1">
            WhatsApp / Call Number
          </label>
          <input
            type="tel"
            value={whatsappPhone}
            onChange={(e) => setWhatsappPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
            className="w-full h-9 px-3 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-mono text-slate-900 dark:text-white"
          />
        </div>
        <div>
          <label className="block text-[11px] font-semibold text-slate-500 mb-1">
            Custom Heading (Blank = Auto Language)
          </label>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Auto based on Hindi / English / Hinglish"
            className="w-full h-9 px-3 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
          />
        </div>
        <div>
          <label className="block text-[11px] font-semibold text-slate-500 mb-1">
            Custom Subtitle (Blank = Auto Language)
          </label>
          <input
            type="text"
            value={subtitle}
            onChange={(e) => setSubtitle(e.target.value)}
            placeholder="Auto based on Hindi / English / Hinglish"
            className="w-full h-9 px-3 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
          />
        </div>
      </div>

      {/* 5 Repair Hardware Cards Editor */}
      <div className="space-y-2">
        <div className="text-xs font-bold text-slate-700 dark:text-slate-300">
          Repair Service Slabs (5 Hardware Cards)
        </div>
        <div className="space-y-2">
          {parts.map((part, idx) => (
            <div
              key={part.key}
              className="p-2.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 grid grid-cols-1 sm:grid-cols-12 gap-2 items-center"
            >
              <label className="sm:col-span-2 inline-flex items-center gap-1.5 text-[11px] font-bold text-slate-800 dark:text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={part.enabled}
                  onChange={(e) =>
                    updatePart(idx, { enabled: e.target.checked })
                  }
                  className="rounded text-rose-600"
                />
                <span className="uppercase">{part.key}</span>
              </label>

              <input
                type="text"
                value={part.hindiTitle}
                onChange={(e) =>
                  updatePart(idx, { hindiTitle: e.target.value })
                }
                placeholder="Hindi Label"
                className="sm:col-span-3 h-8 px-2.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-900 dark:text-white"
              />
              <input
                type="text"
                value={part.englishTitle}
                onChange={(e) =>
                  updatePart(idx, { englishTitle: e.target.value })
                }
                placeholder="English Title"
                className="sm:col-span-3 h-8 px-2.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
              />
              <input
                type="text"
                value={part.detail}
                onChange={(e) => updatePart(idx, { detail: e.target.value })}
                placeholder="Detail"
                className="sm:col-span-2 h-8 px-2.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
              />
              <input
                type="text"
                value={part.serviceTag}
                onChange={(e) =>
                  updatePart(idx, { serviceTag: e.target.value })
                }
                placeholder="Tag"
                className="sm:col-span-2 h-8 px-2.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-emerald-700 dark:text-emerald-300"
              />
            </div>
          ))}
        </div>
      </div>

      {confirmAction && (
        <div className="p-3.5 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-300 dark:border-rose-800 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs font-semibold text-rose-800 dark:text-rose-200">
            Are you sure you want to delete this? (
            {confirmAction === 'video'
              ? 'Remove 9:16 Repair Video'
              : 'Delete & Hide Mobile Repairing Card'}
            )
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setConfirmAction(null)}
              disabled={saving}
              className="h-8 px-3 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() =>
                void (confirmAction === 'video'
                  ? handleRemoveVideo()
                  : handleDeleteRepairCard())
              }
              className="h-8 px-3 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold"
            >
              {saving ? 'Deleting...' : 'Yes, Delete'}
            </button>
          </div>
        </div>
      )}

      {statusMsg && (
        <p className="text-xs font-semibold text-blue-700 dark:text-blue-400">
          {statusMsg}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-2.5">
        <button
          type="submit"
          disabled={saving || uploadingVideo}
          className="min-h-[42px] px-5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs sm:text-sm font-semibold transition-colors"
        >
          {saving ? 'Saving...' : 'Save Mobile Repairing & Video'}
        </button>

        <button
          type="button"
          disabled={saving || uploadingVideo}
          onClick={() => setConfirmAction('card')}
          className="min-h-[42px] px-4 rounded-xl bg-rose-50 dark:bg-rose-950/50 hover:bg-rose-100 dark:hover:bg-rose-950 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-800 text-xs font-semibold inline-flex items-center gap-1.5"
        >
          <Trash2 className="w-3.5 h-3.5" />
          <span>Delete Repair Card</span>
        </button>
      </div>
    </form>
  );
};
