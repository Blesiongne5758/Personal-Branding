import React, { useMemo, useState } from 'react';
import type {
  AiAgentCharacterProfile,
  AiAgentId,
  AiAgentRoleJob,
  AiAssistantVoiceName,
  AiCharacterArchetype,
  AiVoicePace,
} from '../types/atelier';
import {
  AI_CHARACTER_ARCHETYPES,
  AI_VOICE_PACE_OPTIONS,
  buildAgentVoiceStyleHint,
  DEFAULT_AI_AGENT_PROFILES,
  getVoicePaceMeta,
  normalizeAiAgentProfiles,
} from '../lib/aiAgentProfiles';
import { DEFAULT_CASUAL_TTS_STYLE, speakWithGeminiOrBrowser } from '../utils/stylistSpeech';

interface AiAgentProfilesPanelProps {
  profiles?: Partial<Record<AiAgentId, AiAgentCharacterProfile>>;
  onSaveProfiles: (nextProfiles: Record<AiAgentId, AiAgentCharacterProfile>) => void;
  showToast?: (msg: string) => void;
}

const VOICE_OPTIONS: { id: AiAssistantVoiceName; label: string }[] = [
  { id: 'Zephyr', label: 'Zephyr — Halus, Hangat & Bersahabat (Rekomendasi Buna)' },
  { id: 'Kore', label: 'Kore — Lembut, Anggun & Menenangkan' },
  { id: 'Puck', label: 'Puck — Ceria, Ringan & Ramah' },
  { id: 'Charon', label: 'Charon — Kalem, Teduh & Santai' },
  { id: 'Fenrir', label: 'Fenrir — Jelas, Tegas & Sigap' },
];

const AGENT_TABS: { id: AiAgentId; label: string; engine: string; icon: string }[] = [
  { id: 'buna', label: 'BUNA · AI Stylist', engine: 'Google Gemini', icon: 'graphic_eq' },
  { id: 'balqis', label: 'BALQIS · AI Sales', engine: 'OpenRouter.ai', icon: 'support_agent' },
  { id: 'whatsapp', label: 'Bunawan Support · WA', engine: 'xAI Grok', icon: 'chat' },
];

export function AiAgentProfilesPanel({
  profiles,
  onSaveProfiles,
  showToast,
}: AiAgentProfilesPanelProps) {
  const [drafts, setDrafts] = useState<Record<AiAgentId, AiAgentCharacterProfile>>(() =>
    normalizeAiAgentProfiles(profiles)
  );
  const [activeAgent, setActiveAgent] = useState<AiAgentId>('buna');
  const [newJobTitle, setNewJobTitle] = useState('');
  const [newJobDesc, setNewJobDesc] = useState('');
  const [savedFlag, setSavedFlag] = useState(false);
  const [testingVoice, setTestingVoice] = useState(false);

  // Sync draft when server snapshot changes externally and user isn't mid-edit
  const incomingSignature = useMemo(
    () => JSON.stringify(normalizeAiAgentProfiles(profiles)),
    [profiles]
  );
  const [lastSyncedSig, setLastSyncedSig] = useState(incomingSignature);
  if (incomingSignature !== lastSyncedSig) {
    setLastSyncedSig(incomingSignature);
    setDrafts(JSON.parse(incomingSignature) as Record<AiAgentId, AiAgentCharacterProfile>);
  }

  const current = drafts[activeAgent];

  const updateCurrent = (patch: Partial<AiAgentCharacterProfile>) => {
    setDrafts((prev) => ({
      ...prev,
      [activeAgent]: {
        ...prev[activeAgent],
        ...patch,
      },
    }));
  };

  const handleToggleJob = (jobId: string, enabled: boolean) => {
    updateCurrent({
      roleJobs: current.roleJobs.map((job) => (job.id === jobId ? { ...job, enabled } : job)),
    });
  };

  const handleEditJob = (jobId: string, patch: Partial<AiAgentRoleJob>) => {
    updateCurrent({
      roleJobs: current.roleJobs.map((job) => (job.id === jobId ? { ...job, ...patch } : job)),
    });
  };

  const handleDeleteJob = (jobId: string) => {
    if (current.roleJobs.length <= 1) {
      showToast?.('Minimal satu role job tetap harus tersedia untuk setiap agent.');
      return;
    }
    updateCurrent({
      roleJobs: current.roleJobs.filter((job) => job.id !== jobId),
    });
  };

  const handleAddRoleJob = () => {
    const cleanTitle = newJobTitle.trim().slice(0, 90);
    const cleanDesc = newJobDesc.trim().slice(0, 320);
    if (!cleanTitle) {
      showToast?.('Judul role job baru wajib diisi.');
      return;
    }
    const newJob: AiAgentRoleJob = {
      id: `${activeAgent}-custom-${Date.now().toString(36)}`,
      title: cleanTitle,
      description: cleanDesc,
      enabled: true,
      isCustom: true,
    };
    updateCurrent({
      roleJobs: [...current.roleJobs, newJob],
    });
    setNewJobTitle('');
    setNewJobDesc('');
    showToast?.(`Role job "${cleanTitle}" ditambahkan. Klik Simpan untuk menerapkan.`);
  };

  const handleResetAgent = () => {
    setDrafts((prev) => ({
      ...prev,
      [activeAgent]: {
        ...DEFAULT_AI_AGENT_PROFILES[activeAgent],
        roleJobs: DEFAULT_AI_AGENT_PROFILES[activeAgent].roleJobs.map((j) => ({ ...j })),
      },
    }));
    showToast?.(`Karakter & role job ${current.displayName} dikembalikan ke default.`);
  };

  const handleSaveAll = () => {
    const normalized = normalizeAiAgentProfiles(drafts);
    onSaveProfiles(normalized);
    setDrafts(normalized);
    setLastSyncedSig(JSON.stringify(normalized));
    setSavedFlag(true);
    window.setTimeout(() => setSavedFlag(false), 2600);
  };

  const handleTestBunaVoice = async () => {
    if (testingVoice) return;
    setTestingVoice(true);
    try {
      const sampleText =
        current.greetingStyle?.trim() ||
        'Hai, salam hangat dari Buna. Senang sekali bisa ngobrol santai bareng kamu hari ini, ada yang lagi ingin kita cari?';
      const paceMeta = getVoicePaceMeta(current.voicePace);
      const styleHint = buildAgentVoiceStyleHint(current, DEFAULT_CASUAL_TTS_STYLE);
      speakWithGeminiOrBrowser({
        text: sampleText,
        voiceName: current.voiceName || 'Zephyr',
        rate: paceMeta.baseRate,
        style: styleHint,
        preferGemini: true,
        onEnd: () => setTestingVoice(false),
        onPlaybackBlocked: () => setTestingVoice(false),
      });
    } catch {
      setTestingVoice(false);
    }
    window.setTimeout(() => setTestingVoice(false), 8500);
  };

  const activeCount = current.roleJobs.filter((j) => j.enabled).length;

  return (
    <section
      aria-label="Pengaturan Karakter Manusia dan Role Job Agent AI"
      className="rounded-xl bg-light-surface-container-low border border-light-outline-variant/70 p-4 flex flex-col gap-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-body text-title-md font-semibold text-light-on-surface flex items-center gap-2">
            <span className="material-symbols-outlined text-[20px] text-light-primary" aria-hidden="true">
              psychology_alt
            </span>
            <span>Karakter Manusia &amp; Role Job Masing-Masing Agent AI</span>
          </h2>
          <p className="font-body text-xs text-light-on-surface-variant mt-0.5 max-w-2xl">
            Atur sifat manusiawi, kehalusan nada bicara, sapaan, serta tambah atau sesuaikan role job untuk BUNA, BALQIS, dan Bunawan Customer Support WhatsApp.
          </p>
        </div>
        <button
          type="button"
          onClick={handleSaveAll}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-light-primary text-light-on-primary font-body text-xs font-semibold hover:bg-light-primary-container transition-colors shadow-sm"
        >
          <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
            {savedFlag ? 'check_circle' : 'save'}
          </span>
          <span>{savedFlag ? 'Tersimpan' : 'Simpan Semua Karakter & Role'}</span>
        </button>
      </div>

      {/* 3-Agent Selector */}
      <div
        role="tablist"
        aria-label="Pilih Agent AI"
        className="grid grid-cols-1 sm:grid-cols-3 gap-2"
      >
        {AGENT_TABS.map((tab) => {
          const isActive = activeAgent === tab.id;
          const prof = drafts[tab.id];
          const jobCount = prof.roleJobs.filter((j) => j.enabled).length;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setActiveAgent(tab.id)}
              className={`text-left rounded-lg border p-3 transition-all flex items-start gap-2.5 ${
                isActive
                  ? 'bg-light-primary-container/25 border-light-primary ring-1 ring-light-primary/40 shadow-sm'
                  : 'bg-light-surface-container-lowest border-light-outline-variant/70 hover:border-light-primary/50'
              }`}
            >
              <span
                className={`material-symbols-outlined text-[20px] shrink-0 mt-0.5 ${
                  isActive ? 'text-light-primary' : 'text-light-on-surface-variant'
                }`}
                aria-hidden="true"
              >
                {tab.icon}
              </span>
              <div className="min-w-0 flex-1">
                <p className="font-body text-sm font-semibold text-light-on-surface truncate">
                  {prof.displayName || tab.label}
                </p>
                <p className="font-body text-[11px] text-light-primary font-medium truncate">
                  {tab.engine}
                </p>
                <p className="font-body text-[10.5px] text-light-on-surface-variant truncate mt-0.5">
                  {jobCount} role job aktif
                </p>
              </div>
            </button>
          );
        })}
      </div>

      {/* Editor Body */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Left: Human Character Settings */}
        <div className="lg:col-span-6 rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/70 p-3.5 flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-body text-sm font-semibold text-light-on-surface">
              Pengaturan Karakter Manusia
            </h3>
            <button
              type="button"
              onClick={handleResetAgent}
              className="text-[11px] font-body font-medium text-light-on-surface-variant hover:text-light-primary underline underline-offset-2"
            >
              Reset Default
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div className="flex flex-col gap-1">
              <label
                htmlFor={`agent-name-${activeAgent}`}
                className="font-body text-[11px] font-medium text-light-on-surface-variant"
              >
                Nama Panggilan Agent
              </label>
              <input
                id={`agent-name-${activeAgent}`}
                type="text"
                maxLength={60}
                value={current.displayName}
                onChange={(e) => updateCurrent({ displayName: e.target.value })}
                className="w-full rounded-md bg-light-surface border border-light-outline-variant px-2.5 py-1.5 font-body text-xs text-light-on-surface focus:border-light-primary focus:outline-none"
              />
            </div>

            <div className="flex flex-col gap-1">
              <label
                htmlFor={`agent-arch-${activeAgent}`}
                className="font-body text-[11px] font-medium text-light-on-surface-variant"
              >
                Karakter Manusia Utama
              </label>
              <select
                id={`agent-arch-${activeAgent}`}
                value={current.archetype}
                onChange={(e) =>
                  updateCurrent({ archetype: e.target.value as AiCharacterArchetype })
                }
                className="w-full rounded-md bg-light-surface border border-light-outline-variant px-2.5 py-1.5 font-body text-xs text-light-on-surface focus:border-light-primary focus:outline-none"
              >
                {AI_CHARACTER_ARCHETYPES.map((arch) => (
                  <option key={arch.id} value={arch.id}>
                    {arch.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex flex-col gap-1">
            <label
              htmlFor={`agent-speaking-${activeAgent}`}
              className="font-body text-[11px] font-medium text-light-on-surface-variant"
            >
              Gaya &amp; Nada Bicara Manusia
            </label>
            <textarea
              id={`agent-speaking-${activeAgent}`}
              rows={3}
              maxLength={650}
              value={current.speakingStyle}
              onChange={(e) => updateCurrent({ speakingStyle: e.target.value })}
              placeholder="Contoh: halus, hangat, bersahabat, santai seperti teman dekat..."
              className="w-full rounded-md bg-light-surface border border-light-outline-variant px-2.5 py-1.5 font-body text-xs text-light-on-surface focus:border-light-primary focus:outline-none leading-relaxed"
            />
          </div>

          <div className="flex flex-col gap-1">
            <label
              htmlFor={`agent-traits-${activeAgent}`}
              className="font-body text-[11px] font-medium text-light-on-surface-variant"
            >
              Sifat &amp; Kebiasaan Ramah
            </label>
            <textarea
              id={`agent-traits-${activeAgent}`}
              rows={2}
              maxLength={500}
              value={current.characterTraits}
              onChange={(e) => updateCurrent({ characterTraits: e.target.value })}
              placeholder="Contoh: pendengar sabar, murah senyum, solutif..."
              className="w-full rounded-md bg-light-surface border border-light-outline-variant px-2.5 py-1.5 font-body text-xs text-light-on-surface focus:border-light-primary focus:outline-none leading-relaxed"
            />
          </div>

          <div className="flex flex-col gap-1">
            <label
              htmlFor={`agent-greeting-${activeAgent}`}
              className="font-body text-[11px] font-medium text-light-on-surface-variant"
            >
              Contoh Kalimat Sapaan Alami
            </label>
            <input
              id={`agent-greeting-${activeAgent}`}
              type="text"
              maxLength={320}
              value={current.greetingStyle || ''}
              onChange={(e) => updateCurrent({ greetingStyle: e.target.value })}
              className="w-full rounded-md bg-light-surface border border-light-outline-variant px-2.5 py-1.5 font-body text-xs text-light-on-surface focus:border-light-primary focus:outline-none"
            />
          </div>

          {/* Voice Tuning Controls (Buna · Google Gemini) */}
          {activeAgent === 'buna' && (
            <div className="pt-2 border-t border-light-outline-variant/50 flex flex-col gap-2.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div className="flex flex-col gap-1">
                  <label
                    htmlFor="buna-voice-select"
                    className="font-body text-[11px] font-medium text-light-on-surface-variant"
                  >
                    Pilihan Suara Manusia Buna
                  </label>
                  <select
                    id="buna-voice-select"
                    value={current.voiceName || 'Zephyr'}
                    onChange={(e) =>
                      updateCurrent({ voiceName: e.target.value as AiAssistantVoiceName })
                    }
                    className="w-full rounded-md bg-light-surface border border-light-outline-variant px-2.5 py-1.5 font-body text-xs text-light-on-surface focus:border-light-primary focus:outline-none"
                  >
                    {VOICE_OPTIONS.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex flex-col gap-1">
                  <label
                    htmlFor="buna-pace-select"
                    className="font-body text-[11px] font-medium text-light-on-surface-variant"
                  >
                    Tempo &amp; Kehalusan Suara
                  </label>
                  <select
                    id="buna-pace-select"
                    value={current.voicePace || 'halus-pelan'}
                    onChange={(e) => updateCurrent({ voicePace: e.target.value as AiVoicePace })}
                    className="w-full rounded-md bg-light-surface border border-light-outline-variant px-2.5 py-1.5 font-body text-xs text-light-on-surface focus:border-light-primary focus:outline-none"
                  >
                    {AI_VOICE_PACE_OPTIONS.map((pace) => (
                      <option key={pace.id} value={pace.id}>
                        {pace.label} — {pace.shortDesc}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <button
                type="button"
                disabled={testingVoice}
                onClick={() => void handleTestBunaVoice()}
                className="w-fit inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-champagne-cream text-on-champagne-cream font-body text-xs font-semibold hover:opacity-90 disabled:opacity-60"
              >
                <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                  {testingVoice ? 'graphic_eq' : 'volume_up'}
                </span>
                <span>{testingVoice ? 'Memutar Suara Buna...' : 'Dengar Contoh Suara Buna'}</span>
              </button>
            </div>
          )}
        </div>

        {/* Right: Role Job Manager (Toggle, Edit, Delete, Add New) */}
        <div className="lg:col-span-6 rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/70 p-3.5 flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-body text-sm font-semibold text-light-on-surface">
              Role Job &amp; Tanggung Jawab ({activeCount}/{current.roleJobs.length} aktif)
            </h3>
          </div>

          <div className="flex flex-col gap-2 max-h-[340px] overflow-y-auto pr-1">
            {current.roleJobs.map((job) => (
              <div
                key={job.id}
                className={`rounded-lg border p-2.5 flex flex-col gap-1.5 transition-colors ${
                  job.enabled
                    ? 'bg-light-surface border-light-outline-variant/70'
                    : 'bg-light-surface-container-high/50 border-light-outline-variant/40 opacity-75'
                }`}
              >
                <div className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={job.enabled}
                    onChange={(e) => handleToggleJob(job.id, e.target.checked)}
                    aria-label={`Aktifkan role job ${job.title}`}
                    className="rounded border-light-outline text-light-primary focus:ring-light-primary shrink-0"
                  />
                  <input
                    type="text"
                    maxLength={90}
                    value={job.title}
                    onChange={(e) => handleEditJob(job.id, { title: e.target.value })}
                    aria-label="Judul role job"
                    className="flex-1 min-w-0 bg-transparent border-b border-transparent focus:border-light-primary font-body text-xs font-semibold text-light-on-surface focus:outline-none py-0.5"
                  />
                  {job.isCustom && (
                    <span className="px-1.5 py-0.5 rounded bg-light-primary-container/40 text-light-primary font-body text-[9.5px] font-semibold shrink-0">
                      Kustom
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => handleDeleteJob(job.id)}
                    aria-label={`Hapus role job ${job.title}`}
                    className="w-6 h-6 rounded flex items-center justify-center text-light-on-surface-variant hover:text-rose-700 hover:bg-rose-500/10 shrink-0"
                  >
                    <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                      delete
                    </span>
                  </button>
                </div>
                <textarea
                  rows={2}
                  maxLength={320}
                  value={job.description}
                  onChange={(e) => handleEditJob(job.id, { description: e.target.value })}
                  aria-label={`Deskripsi role job ${job.title}`}
                  placeholder="Deskripsi tugas role job..."
                  className="w-full rounded bg-light-surface-container-lowest/80 border border-light-outline-variant/40 px-2 py-1 font-body text-[11px] text-light-on-surface-variant focus:text-light-on-surface focus:border-light-primary focus:outline-none leading-snug"
                />
              </div>
            ))}
          </div>

          {/* Add New Role Job Form */}
          <div className="pt-2.5 border-t border-light-outline-variant/60 flex flex-col gap-2">
            <p className="font-body text-xs font-semibold text-light-on-surface flex items-center gap-1.5">
              <span className="material-symbols-outlined text-[16px] text-light-primary" aria-hidden="true">
                add_task
              </span>
              <span>Tambah Role Job Baru untuk {current.displayName}</span>
            </p>
            <input
              type="text"
              maxLength={90}
              value={newJobTitle}
              onChange={(e) => setNewJobTitle(e.target.value)}
              placeholder="Judul role job baru (mis. Konsultan Kado & Hampers)"
              className="w-full rounded-md bg-light-surface border border-light-outline-variant px-2.5 py-1.5 font-body text-xs text-light-on-surface focus:border-light-primary focus:outline-none"
            />
            <textarea
              rows={2}
              maxLength={320}
              value={newJobDesc}
              onChange={(e) => setNewJobDesc(e.target.value)}
              placeholder="Deskripsi singkat tugas & cara agent melayani role job ini..."
              className="w-full rounded-md bg-light-surface border border-light-outline-variant px-2.5 py-1.5 font-body text-xs text-light-on-surface focus:border-light-primary focus:outline-none"
            />
            <button
              type="button"
              onClick={handleAddRoleJob}
              className="w-fit inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-light-surface-container-high hover:bg-light-primary hover:text-light-on-primary border border-light-outline-variant font-body text-xs font-semibold text-light-on-surface transition-colors"
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                add
              </span>
              <span>Tambah Role Job</span>
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
