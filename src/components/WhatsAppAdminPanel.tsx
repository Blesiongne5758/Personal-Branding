import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useAtelier } from '../context/AtelierContext';
import { formatRp } from '../data/initialData';
import type {
  ShippingCourier,
  WhatsAppComplaintCategory,
  WhatsAppComplaintPriority,
  WhatsAppComplaintReportSummary,
  WhatsAppComplaintStatus,
  WhatsAppComplaintTicket,
  WhatsAppConversation,
  WhatsAppCustomerRecord,
  WhatsAppEnvStatus,
  WhatsAppGatewayProvider,
  WhatsAppGatewayStatusPayload,
  WhatsAppPaymentProof,
  WhatsAppProductRecommendation,
  WhatsAppSettings,
} from '../types/atelier';
import { buildSafeWaMeLink, formatWaDisplayPhone } from '../lib/whatsappBalqisEngine';
import { WhatsAppComplaintsTab } from './WhatsAppComplaintsTab';
import { WhatsAppCustomersTab } from './WhatsAppCustomersTab';

type WaSubView = 'browser' | 'inbox' | 'proofs' | 'complaints' | 'customers' | 'simulator';

interface WaPaymentSummary {
  bankName: string;
  rekNo: string;
  rekHolder: string;
  qrisFilename?: string;
  qrisImageUrl?: string;
}

interface WaStateResponse {
  settings: WhatsAppSettings;
  envStatus: WhatsAppEnvStatus;
  webhookUrl: string;
  gatewayWebhookUrl?: string;
  resolvedBaseUrl: string;
  conversations: WhatsAppConversation[];
  proofs: WhatsAppPaymentProof[];
  customers?: WhatsAppCustomerRecord[];
  complaints?: WhatsAppComplaintTicket[];
  complaintReport?: WhatsAppComplaintReportSummary;
  products: WhatsAppProductRecommendation[];
  couriers: ShippingCourier[];
  paymentInfo: WaPaymentSummary;
}

function readProofFileAsDataUrl(file: File, onDone: (dataUrl: string, name: string) => void) {
  const reader = new FileReader();
  reader.onload = () => {
    if (typeof reader.result !== 'string') return;
    const rawUrl = reader.result;
    const img = new Image();
    img.onload = () => {
      const maxDim = 1000;
      const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
      const w = Math.max(1, Math.round(img.width * scale));
      const h = Math.max(1, Math.round(img.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(img, 0, 0, w, h);
        onDone(canvas.toDataURL('image/jpeg', 0.82), file.name);
      } else {
        onDone(rawUrl, file.name);
      }
    };
    img.onerror = () => onDone(rawUrl, file.name);
    img.src = rawUrl;
  };
  reader.readAsDataURL(file);
}

function safeDisplayHref(url?: string): string {
  if (!url) return '#';
  const trimmed = url.trim();
  if (trimmed.startsWith('/?')) return trimmed;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') return parsed.toString();
  } catch {
    return '#';
  }
  return '#';
}

export function WhatsAppAdminPanel() {
  const { getAdminAuthHeaders, showToast } = useAtelier();
  const [subView, setSubView] = useState<WaSubView>('browser');
  const [loading, setLoading] = useState(true);
  const [savingSettings, setSavingSettings] = useState(false);
  const [busyAction, setBusyAction] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [stateData, setStateData] = useState<WaStateResponse | null>(null);
  const [businessPhone, setBusinessPhone] = useState('');
  const [publicBaseUrl, setPublicBaseUrl] = useState('');
  const [welcomeNote, setWelcomeNote] = useState('');
  const [gatewayProvider, setGatewayProvider] = useState<WhatsAppGatewayProvider>('waha');
  const [gatewaySessionName, setGatewaySessionName] = useState('default');

  // Open-source QR gateway live state
  const [gatewayStatus, setGatewayStatus] = useState<WhatsAppGatewayStatusPayload | null>(null);
  const [gatewayBusy, setGatewayBusy] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [qrPairingCode, setQrPairingCode] = useState<string | null>(null);
  const [qrError, setQrError] = useState<string | null>(null);
  const [logoutConfirmOpen, setLogoutConfirmOpen] = useState(false);
  const [dockerGuideTab, setDockerGuideTab] = useState<'waha' | 'evolution'>('waha');

  const [searchConv, setSearchConv] = useState('');
  const [selectedPhone, setSelectedPhone] = useState<string>('');
  const [replyText, setReplyText] = useState('');
  const [productPickerOpen, setProductPickerOpen] = useState(false);
  const [deleteConfirmPhone, setDeleteConfirmPhone] = useState<string | null>(null);

  const [proofFilter, setProofFilter] = useState<'all' | 'menunggu' | 'valid' | 'ditolak'>('all');
  const [previewProof, setPreviewProof] = useState<WhatsAppPaymentProof | null>(null);
  const [rejectReasonMap, setRejectReasonMap] = useState<Record<string, string>>({});

  // Simulator state
  const [simPhone, setSimPhone] = useState('081234567890');
  const [simName, setSimName] = useState('Rani Putri');
  const [simText, setSimText] = useState('');
  const [simProofUrl, setSimProofUrl] = useState<string | null>(null);
  const [simProofName, setSimProofName] = useState('');

  const fetchGatewayQr = useCallback(async () => {
    setQrError(null);
    try {
      const res = await fetch('/api/admin/whatsapp/gateway/qr', {
        credentials: 'same-origin',
        headers: { ...getAdminAuthHeaders() },
      });
      const json = (await res.json().catch(() => ({}))) as {
        qrDataUrl?: string;
        pairingCode?: string;
        error?: string;
      };
      if (!res.ok || !json.qrDataUrl) {
        setQrDataUrl(null);
        setQrPairingCode(null);
        setQrError(json.error || 'QR code belum tersedia.');
        return;
      }
      setQrDataUrl(json.qrDataUrl);
      setQrPairingCode(json.pairingCode || null);
    } catch {
      setQrError('Koneksi pengambilan QR code sedang sibuk.');
    }
  }, [getAdminAuthHeaders]);

  const fetchGatewayStatus = useCallback(
    async (opts?: { fetchQrIfNeeded?: boolean }) => {
      try {
        const res = await fetch('/api/admin/whatsapp/gateway/status', {
          credentials: 'same-origin',
          headers: { ...getAdminAuthHeaders() },
        });
        const json = (await res.json().catch(() => ({}))) as WhatsAppGatewayStatusPayload & {
          error?: string;
        };
        if (!res.ok || !json.state) return;
        setGatewayStatus(json);
        if (json.state === 'WORKING') {
          setQrDataUrl(null);
          setQrPairingCode(null);
          setQrError(null);
        } else if (json.state === 'SCAN_QR_CODE' && opts?.fetchQrIfNeeded) {
          void fetchGatewayQr();
        }
      } catch {
        // leave current status intact on transient polling error
      }
    },
    [fetchGatewayQr, getAdminAuthHeaders]
  );

  const fetchWaState = useCallback(async () => {
    setErrorMsg(null);
    try {
      const res = await fetch('/api/admin/whatsapp/state', {
        credentials: 'same-origin',
        headers: { ...getAdminAuthHeaders() },
      });
      const json = (await res.json().catch(() => ({}))) as WaStateResponse & { error?: string };
      if (!res.ok) {
        setErrorMsg(json.error || 'Gagal memuat data WhatsApp.');
        return;
      }
      setStateData(json);
      setBusinessPhone(json.settings.businessPhone || '');
      setPublicBaseUrl(json.settings.publicBaseUrl || json.resolvedBaseUrl || '');
      setWelcomeNote(json.settings.welcomeNote || '');
      setGatewayProvider(json.settings.gatewayProvider || 'waha');
      setGatewaySessionName(json.settings.gatewaySessionName || 'default');
      setSelectedPhone((prev) =>
        prev && json.conversations.some((c) => c.phone === prev)
          ? prev
          : json.conversations[0]?.phone || ''
      );
      void fetchGatewayStatus({ fetchQrIfNeeded: true });
    } catch {
      setErrorMsg('Koneksi ke server WhatsApp sedang sibuk.');
    } finally {
      setLoading(false);
    }
  }, [fetchGatewayStatus, getAdminAuthHeaders]);

  useEffect(() => {
    void fetchWaState();
  }, [fetchWaState]);

  // Auto-poll QR gateway status while scanning or starting session
  useEffect(() => {
    if (subView !== 'browser') return;
    if (
      !gatewayStatus ||
      (gatewayStatus.state !== 'SCAN_QR_CODE' && gatewayStatus.state !== 'STARTING')
    ) {
      return;
    }
    const timer = window.setInterval(() => {
      void fetchGatewayStatus({ fetchQrIfNeeded: gatewayStatus.state === 'SCAN_QR_CODE' });
    }, 5000);
    return () => window.clearInterval(timer);
  }, [fetchGatewayStatus, gatewayStatus, subView]);

  const handleSaveSettings = async (override?: Partial<WhatsAppSettings>) => {
    if (!stateData) return;
    setSavingSettings(true);
    try {
      const payload: Partial<WhatsAppSettings> = {
        autoReplyEnabled: stateData.settings.autoReplyEnabled,
        requireProofBeforeValidate: stateData.settings.requireProofBeforeValidate,
        autoCreateOrders: stateData.settings.autoCreateOrders,
        businessPhone,
        publicBaseUrl,
        welcomeNote,
        gatewayProvider,
        gatewaySessionName,
        ...override,
      };
      const res = await fetch('/api/admin/whatsapp/settings', {
        method: 'PUT',
        credentials: 'same-origin',
        headers: {
          'Content-Type': 'application/json',
          ...getAdminAuthHeaders(),
        },
        body: JSON.stringify(payload),
      });
      const json = (await res.json().catch(() => ({}))) as {
        settings?: WhatsAppSettings;
        error?: string;
      };
      if (!res.ok || !json.settings) {
        showToast(json.error || 'Gagal menyimpan pengaturan WhatsApp');
        return;
      }
      setStateData((prev) => (prev ? { ...prev, settings: json.settings! } : prev));
      setGatewayProvider(json.settings.gatewayProvider || 'waha');
      setGatewaySessionName(json.settings.gatewaySessionName || 'default');
      showToast(
        override && typeof override.autoReplyEnabled === 'boolean'
          ? override.autoReplyEnabled
            ? 'Balqis Kendali Penuh WhatsApp AKTIF'
            : 'Auto-Balas Balqis WhatsApp dijeda'
          : 'Pengaturan WhatsApp & Gateway disimpan'
      );
      if (override?.gatewayProvider || override?.gatewaySessionName) {
        setQrDataUrl(null);
        setQrPairingCode(null);
        void fetchGatewayStatus({ fetchQrIfNeeded: true });
      }
    } finally {
      setSavingSettings(false);
    }
  };

  const handleStartGatewaySession = async () => {
    if (gatewayBusy) return;
    setGatewayBusy(true);
    setQrError(null);
    setLogoutConfirmOpen(false);
    try {
      // Persist selected provider/session before starting
      await fetch('/api/admin/whatsapp/settings', {
        method: 'PUT',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json', ...getAdminAuthHeaders() },
        body: JSON.stringify({
          gatewayProvider,
          gatewaySessionName,
        }),
      });
      const res = await fetch('/api/admin/whatsapp/gateway/start', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json', ...getAdminAuthHeaders() },
      });
      const json = (await res.json().catch(() => ({}))) as WhatsAppGatewayStatusPayload & {
        qrDataUrl?: string;
        pairingCode?: string;
        error?: string;
      };
      if (!res.ok) {
        setQrError(json.error || 'Gagal memulai sesi QR gateway.');
        showToast(json.error || 'Gagal memulai sesi QR gateway');
        return;
      }
      setGatewayStatus(json);
      if (json.qrDataUrl) {
        setQrDataUrl(json.qrDataUrl);
        setQrPairingCode(json.pairingCode || null);
      } else if (json.state !== 'WORKING') {
        await fetchGatewayQr();
      }
      showToast('Sesi QR Gateway dimulai — silakan scan QR dari WhatsApp ponsel toko');
    } finally {
      setGatewayBusy(false);
    }
  };

  const handleLogoutGatewaySession = async () => {
    if (gatewayBusy) return;
    setGatewayBusy(true);
    try {
      const res = await fetch('/api/admin/whatsapp/gateway/logout', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json', ...getAdminAuthHeaders() },
      });
      const json = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!res.ok) {
        showToast(json.error || 'Gagal memutuskan sesi WhatsApp');
        return;
      }
      setLogoutConfirmOpen(false);
      setQrDataUrl(null);
      setQrPairingCode(null);
      setQrError(null);
      showToast('Sesi WhatsApp berhasil diputuskan');
      await fetchGatewayStatus();
    } finally {
      setGatewayBusy(false);
    }
  };

  const handleSelectConversation = async (phone: string) => {
    setSelectedPhone(phone);
    setProductPickerOpen(false);
    setDeleteConfirmPhone(null);
    const target = stateData?.conversations.find((c) => c.phone === phone);
    if (target && target.unreadCount > 0) {
      const res = await fetch(`/api/admin/whatsapp/conversations/${encodeURIComponent(phone)}/reply`, {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json', ...getAdminAuthHeaders() },
        body: JSON.stringify({ markRead: true }),
      });
      if (res.ok) {
        setStateData((prev) =>
          prev
            ? {
                ...prev,
                conversations: prev.conversations.map((c) =>
                  c.phone === phone ? { ...c, unreadCount: 0 } : c
                ),
              }
            : prev
        );
      }
    }
  };

  const handleSendManualReply = async (customText?: string, sendAs: 'admin' | 'balqis' = 'admin') => {
    const textToSend = (customText ?? replyText).trim();
    if (!selectedPhone || !textToSend || busyAction) return;
    setBusyAction(true);
    try {
      const res = await fetch(
        `/api/admin/whatsapp/conversations/${encodeURIComponent(selectedPhone)}/reply`,
        {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json', ...getAdminAuthHeaders() },
          body: JSON.stringify({ text: textToSend, sendAs }),
        }
      );
      const json = (await res.json().catch(() => ({}))) as {
        conversation?: WhatsAppConversation;
        error?: string;
      };
      if (!res.ok || !json.conversation) {
        showToast(json.error || 'Gagal mengirim balasan');
        return;
      }
      setReplyText('');
      setStateData((prev) =>
        prev
          ? {
              ...prev,
              conversations: prev.conversations
                .map((c) => (c.phone === selectedPhone ? json.conversation! : c))
                .sort((a, b) => (b.lastTimestamp || 0) - (a.lastTimestamp || 0)),
            }
          : prev
      );
      showToast('Pesan tercatat & diproses ke nomor pelanggan');
    } finally {
      setBusyAction(false);
    }
  };

  const handleToggleThreadPause = async (conv: WhatsAppConversation) => {
    const res = await fetch(
      `/api/admin/whatsapp/conversations/${encodeURIComponent(conv.phone)}/reply`,
      {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json', ...getAdminAuthHeaders() },
        body: JSON.stringify({ balqisPaused: !conv.balqisPaused }),
      }
    );
    const json = (await res.json().catch(() => ({}))) as { conversation?: WhatsAppConversation };
    if (res.ok && json.conversation) {
      setStateData((prev) =>
        prev
          ? {
              ...prev,
              conversations: prev.conversations.map((c) =>
                c.phone === conv.phone ? json.conversation! : c
              ),
            }
          : prev
      );
      showToast(
        json.conversation.balqisPaused
          ? 'Balqis dijeda untuk nomor ini (Mode Manual Admin)'
          : 'Balqis kembali aktif merespon nomor ini'
      );
    }
  };

  const handleSendProductLink = async (productId: number) => {
    if (!selectedPhone || busyAction) return;
    setBusyAction(true);
    try {
      const res = await fetch(
        `/api/admin/whatsapp/conversations/${encodeURIComponent(selectedPhone)}/send-product`,
        {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json', ...getAdminAuthHeaders() },
          body: JSON.stringify({ productId }),
        }
      );
      const json = (await res.json().catch(() => ({}))) as {
        conversation?: WhatsAppConversation;
        error?: string;
      };
      if (!res.ok || !json.conversation) {
        showToast(json.error || 'Gagal mengirim tautan produk');
        return;
      }
      setProductPickerOpen(false);
      setStateData((prev) =>
        prev
          ? {
              ...prev,
              conversations: prev.conversations
                .map((c) => (c.phone === selectedPhone ? json.conversation! : c))
                .sort((a, b) => (b.lastTimestamp || 0) - (a.lastTimestamp || 0)),
            }
          : prev
      );
      showToast('Rekomendasi & tautan produk berhasil dikirim');
    } finally {
      setBusyAction(false);
    }
  };

  const handleDeleteConversation = async (phone: string) => {
    const res = await fetch(`/api/admin/whatsapp/conversations/${encodeURIComponent(phone)}`, {
      method: 'DELETE',
      credentials: 'same-origin',
      headers: { ...getAdminAuthHeaders() },
    });
    if (res.ok) {
      setDeleteConfirmPhone(null);
      setStateData((prev) => {
        if (!prev) return prev;
        const remaining = prev.conversations.filter((c) => c.phone !== phone);
        if (selectedPhone === phone) setSelectedPhone(remaining[0]?.phone || '');
        return { ...prev, conversations: remaining };
      });
      showToast('Percakapan dihapus');
    }
  };

  const handleValidateProof = async (proofId: string, decision: 'valid' | 'ditolak') => {
    if (busyAction) return;
    setBusyAction(true);
    try {
      const rejectionReason = rejectReasonMap[proofId]?.trim();
      const res = await fetch(
        `/api/admin/whatsapp/proofs/${encodeURIComponent(proofId)}/validate`,
        {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json', ...getAdminAuthHeaders() },
          body: JSON.stringify({ decision, rejectionReason }),
        }
      );
      const json = (await res.json().catch(() => ({}))) as {
        proof?: WhatsAppPaymentProof;
        conversation?: WhatsAppConversation;
        error?: string;
      };
      if (!res.ok || !json.proof) {
        showToast(json.error || 'Gagal memvalidasi bukti pembayaran');
        return;
      }
      setStateData((prev) =>
        prev
          ? {
              ...prev,
              proofs: prev.proofs.map((p) => (p.id === proofId ? json.proof! : p)),
              conversations: json.conversation
                ? prev.conversations.map((c) =>
                    c.phone === json.conversation!.phone ? json.conversation! : c
                  )
                : prev.conversations,
            }
          : prev
      );
      if (previewProof?.id === proofId) setPreviewProof(json.proof);
      showToast(
        decision === 'valid'
          ? 'Pembayaran LUNAS & bukti validasi terkirim ke WhatsApp pelanggan'
          : 'Permintaan upload ulang bukti bayar dikirim ke pelanggan'
      );
    } finally {
      setBusyAction(false);
    }
  };

  const handleSimulateInbound = async (overrideText?: string) => {
    const textToSend = (overrideText ?? simText).trim();
    if (!simPhone.trim() || (!textToSend && !simProofUrl) || busyAction) return;
    setBusyAction(true);
    try {
      const res = await fetch('/api/admin/whatsapp/simulate-inbound', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json', ...getAdminAuthHeaders() },
        body: JSON.stringify({
          phone: simPhone,
          customerName: simName,
          text: textToSend,
          proofImageUrl: simProofUrl || undefined,
          proofFileName: simProofName || undefined,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        conversation?: WhatsAppConversation;
        proof?: WhatsAppPaymentProof;
        createdOrderId?: string;
        complaintTicket?: WhatsAppComplaintTicket;
        error?: string;
      };
      if (!res.ok || !json.conversation) {
        showToast(json.error || 'Gagal memproses pesan uji');
        return;
      }
      setSimText('');
      setSimProofUrl(null);
      setSimProofName('');
      await fetchWaState();
      setSelectedPhone(json.conversation.phone);
      setSubView(json.complaintTicket ? 'complaints' : 'inbox');
      showToast(
        json.complaintTicket
          ? `Tiket keluhan ${json.complaintTicket.ticketId} tercatat & Balqis langsung membalas!`
          : json.proof
            ? 'Bukti bayar tersimpan & Balqis langsung membalas!'
            : json.createdOrderId
              ? `Order ${json.createdOrderId} dibuat & bukti pemesanan dikirim!`
              : 'Balqis langsung merespon pesan pelanggan!'
      );
    } finally {
      setBusyAction(false);
    }
  };

  const handleTransitionComplaint = async (
    ticketId: string,
    payload: {
      status: Exclude<WhatsAppComplaintStatus, 'baru'>;
      note?: string;
      resolutionSummary?: string;
      notifyWhatsApp: boolean;
    }
  ) => {
    setBusyAction(true);
    try {
      const res = await fetch(
        `/api/admin/whatsapp/complaints/${encodeURIComponent(ticketId)}/transition`,
        {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json', ...getAdminAuthHeaders() },
          body: JSON.stringify(payload),
        }
      );
      const json = (await res.json().catch(() => ({}))) as {
        ticket?: WhatsAppComplaintTicket;
        report?: WhatsAppComplaintReportSummary;
        conversation?: WhatsAppConversation;
        error?: string;
      };
      if (!res.ok || !json.ticket) {
        showToast(json.error || 'Gagal memperbarui status tiket komplain');
        return;
      }
      setStateData((prev) =>
        prev
          ? {
              ...prev,
              complaints: (prev.complaints || []).map((t) =>
                t.ticketId === ticketId ? json.ticket! : t
              ),
              complaintReport: json.report || prev.complaintReport,
              conversations: json.conversation
                ? prev.conversations.map((c) =>
                    c.phone === json.conversation!.phone ? json.conversation! : c
                  )
                : prev.conversations,
            }
          : prev
      );
      showToast(`Tiket ${ticketId} diperbarui ke ${payload.status.toUpperCase()}`);
    } finally {
      setBusyAction(false);
    }
  };

  const handleCreateManualComplaint = async (payload: {
    phone: string;
    customerName: string;
    orderId?: string;
    category: WhatsAppComplaintCategory;
    priority: WhatsAppComplaintPriority;
    subject: string;
    description: string;
    notifyWhatsApp: boolean;
  }): Promise<boolean> => {
    setBusyAction(true);
    try {
      const res = await fetch('/api/admin/whatsapp/complaints', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json', ...getAdminAuthHeaders() },
        body: JSON.stringify(payload),
      });
      const json = (await res.json().catch(() => ({}))) as {
        ticket?: WhatsAppComplaintTicket;
        error?: string;
      };
      if (!res.ok || !json.ticket) {
        showToast(json.error || 'Gagal mencatat tiket keluhan');
        return false;
      }
      await fetchWaState();
      showToast(`Tiket keluhan ${json.ticket.ticketId} berhasil dicatat`);
      return true;
    } finally {
      setBusyAction(false);
    }
  };

  const handleSaveCustomer = async (payload: {
    phone: string;
    name: string;
    address?: string;
    notes?: string;
    isEdit: boolean;
  }): Promise<boolean> => {
    setBusyAction(true);
    try {
      const url = payload.isEdit
        ? `/api/admin/whatsapp/customers/${encodeURIComponent(payload.phone)}`
        : '/api/admin/whatsapp/customers';
      const res = await fetch(url, {
        method: payload.isEdit ? 'PUT' : 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json', ...getAdminAuthHeaders() },
        body: JSON.stringify({
          phone: payload.phone,
          name: payload.name,
          address: payload.address,
          notes: payload.notes,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        customer?: WhatsAppCustomerRecord;
        error?: string;
      };
      if (!res.ok || !json.customer) {
        showToast(json.error || 'Gagal menyimpan data pelanggan');
        return false;
      }
      await fetchWaState();
      showToast(`Data pelanggan ${json.customer.name} tersimpan`);
      return true;
    } finally {
      setBusyAction(false);
    }
  };

  const handleDeleteCustomer = async (phone: string) => {
    setBusyAction(true);
    try {
      const res = await fetch(`/api/admin/whatsapp/customers/${encodeURIComponent(phone)}`, {
        method: 'DELETE',
        credentials: 'same-origin',
        headers: { ...getAdminAuthHeaders() },
      });
      if (res.ok) {
        setStateData((prev) =>
          prev
            ? { ...prev, customers: (prev.customers || []).filter((c) => c.phone !== phone) }
            : prev
        );
        showToast('Data pelanggan dihapus');
      }
    } finally {
      setBusyAction(false);
    }
  };

  const filteredConversations = useMemo(() => {
    const q = searchConv.trim().toLowerCase();
    const list = stateData?.conversations || [];
    if (!q) return list;
    return list.filter(
      (c) =>
        c.customerName.toLowerCase().includes(q) ||
        c.phone.includes(q) ||
        c.lastMessagePreview.toLowerCase().includes(q) ||
        (c.activeOrderId || '').toLowerCase().includes(q)
    );
  }, [searchConv, stateData?.conversations]);

  const activeConversation = useMemo(
    () => (stateData?.conversations || []).find((c) => c.phone === selectedPhone) || null,
    [selectedPhone, stateData?.conversations]
  );

  const filteredProofs = useMemo(() => {
    const list = stateData?.proofs || [];
    if (proofFilter === 'all') return list;
    return list.filter((p) => p.status === proofFilter);
  }, [proofFilter, stateData?.proofs]);

  const pendingProofCount = useMemo(
    () => (stateData?.proofs || []).filter((p) => p.status === 'menunggu').length,
    [stateData?.proofs]
  );

  const totalUnread = useMemo(
    () => (stateData?.conversations || []).reduce((sum, c) => sum + (c.unreadCount || 0), 0),
    [stateData?.conversations]
  );

  const copyText = (value: string, label: string) => {
    navigator.clipboard?.writeText(value).then(
      () => showToast(`${label} disalin`),
      () => showToast(`Gagal menyalin ${label}`)
    );
  };

  if (loading) {
    return (
      <section className="rounded-xl bg-light-surface-container-lowest border border-light-outline-variant p-8 text-center">
        <p className="font-body text-sm text-light-on-surface-variant">
          Memuat ruang WhatsApp Business &amp; Balqis CS...
        </p>
      </section>
    );
  }

  if (errorMsg || !stateData) {
    return (
      <section className="rounded-xl bg-light-surface-container-lowest border border-rose-200 p-6 flex flex-col items-start gap-3">
        <p className="font-body text-sm text-rose-700">{errorMsg || 'Data WhatsApp belum tersedia.'}</p>
        <button
          type="button"
          onClick={() => void fetchWaState()}
          className="px-4 py-2 rounded-lg bg-light-primary text-light-on-primary font-body text-xs font-semibold"
        >
          Muat Ulang
        </button>
      </section>
    );
  }

  const quickShippingText = `Pilihan pengiriman resmi Bunawan Atelier:\n${stateData.couriers
    .map((c, i) => `${i + 1}. ${c.name} (${c.serviceName}) — ${c.rate === 0 ? 'GRATIS' : formatRp(c.rate)} (${c.estimatedDays})`)
    .join('\n')}\nKakak ingin memilih kurir yang mana?`;

  const quickPaymentText = `Metode pembayaran *Non-Tunai* Bunawan Atelier:\n• Transfer Bank ${stateData.paymentInfo.bankName}: *${stateData.paymentInfo.rekNo}* a.n. ${stateData.paymentInfo.rekHolder}\n• QRIS Resmi: ${stateData.paymentInfo.rekHolder}\n\nSilakan kirim foto bukti bayar ke chat ini setelah transfer agar kami simpan & validasi menjadi LUNAS ya Kak.`;

  const quickAskProofText = `Kak, mohon bantu kirim/upload *foto bukti transfer atau screenshot QRIS* yang jelas ke chat WhatsApp ini ya. Setelah diterima, bukti bayar otomatis tersimpan dan segera kami validasi menjadi *LUNAS*.`;

  return (
    <section className="flex flex-col gap-4">
      {/* Header & Master Balqis Control */}
      <div className="rounded-xl bg-light-surface-container-lowest border border-light-outline-variant p-4 md:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="material-symbols-outlined text-[24px] text-emerald-700" aria-hidden="true">
              chat
            </span>
            <h2 className="font-headline text-title-lg font-semibold text-light-on-surface">
              WhatsApp Browser &amp; Bunawan Customer Support
            </h2>
            <span
              className={`px-2 py-0.5 rounded-md font-body text-[11px] font-semibold ${
                stateData.settings.autoReplyEnabled
                  ? 'bg-emerald-100 text-emerald-800'
                  : 'bg-amber-100 text-amber-800'
              }`}
            >
              {stateData.settings.autoReplyEnabled
                ? 'xAI Grok · Kendali Penuh Aktif'
                : 'Mode Manual Admin'}
            </span>
          </div>
          <p className="font-body text-xs text-light-on-surface-variant mt-1 max-w-2xl">
            Ditenagai <strong>xAI Grok</strong> sebagai <strong>Bunawan Customer Support</strong> (AI Customer Experience &amp; Marketing) di WhatsApp dengan layanan terpadu, penanganan tiket komplain &amp; eskalasi manusia, kepatuhan opt-out marketing, bantuan pesanan non-tunai, serta koordinasi ke <strong>BUNA</strong> &amp; <strong>BALQIS</strong>.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <label className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface cursor-pointer select-none">
            <input
              type="checkbox"
              checked={stateData.settings.autoReplyEnabled}
              disabled={savingSettings}
              onChange={(e) => void handleSaveSettings({ autoReplyEnabled: e.target.checked })}
              className="rounded border-light-outline text-emerald-700 focus:ring-emerald-600"
            />
            <span className="font-body text-xs font-semibold text-light-on-surface">
              Auto-Respon Semua Nomor Masuk
            </span>
          </label>
          <a
            href="https://web.whatsapp.com/"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-body text-xs font-semibold shadow-sm transition-colors"
          >
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
              open_in_new
            </span>
            <span>Buka WhatsApp Web</span>
          </a>
          <button
            type="button"
            onClick={() => void fetchWaState()}
            className="inline-flex items-center gap-1 px-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface hover:bg-light-surface-container-low text-light-on-surface font-body text-xs font-semibold"
          >
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
              refresh
            </span>
            <span>Segarkan</span>
          </button>
        </div>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-light-outline-variant pb-2">
        {(
          [
            { id: 'browser', label: 'Browser & Koneksi', icon: 'language' },
            {
              id: 'inbox',
              label: `Inbox Pelanggan${totalUnread > 0 ? ` (${totalUnread})` : ''}`,
              icon: 'forum',
            },
            {
              id: 'proofs',
              label: `Bukti Bayar & Kasir${pendingProofCount > 0 ? ` (${pendingProofCount})` : ''}`,
              icon: 'receipt_long',
            },
            {
              id: 'complaints',
              label: `Tiket Komplain${
                (stateData.complaintReport?.pendingCount || 0) > 0
                  ? ` (${stateData.complaintReport?.pendingCount})`
                  : ''
              }`,
              icon: 'support_agent',
            },
            {
              id: 'customers',
              label: `Data Pelanggan${
                (stateData.customers?.length || 0) > 0
                  ? ` (${stateData.customers?.length})`
                  : ''
              }`,
              icon: 'contacts',
            },
            { id: 'simulator', label: 'Uji Chat Customer Support', icon: 'science' },
          ] as Array<{ id: WaSubView; label: string; icon: string }>
        ).map((tab) => {
          const active = subView === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubView(tab.id)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg font-body text-xs font-semibold transition-colors ${
                active
                  ? 'bg-light-primary text-light-on-primary shadow-sm'
                  : 'bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface hover:bg-light-surface-container-low'
              }`}
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                {tab.icon}
              </span>
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* SUB-VIEW 1: BROWSER & KONEKSI (OPEN-SOURCE QR REST GATEWAY) */}
      {subView === 'browser' && (() => {
        const gwWebhookUrl =
          stateData.gatewayWebhookUrl ||
          `${stateData.resolvedBaseUrl || ''}/api/whatsapp/gateway-webhook`;
        const wahaDockerSnippet = `docker run -d --name waha -p 3001:3000 \\
  -e WAHA_API_KEY=\${WHATSAPP_GATEWAY_API_KEY} \\
  -e WHATSAPP_DEFAULT_ENGINE=NOWEB \\
  -e WHATSAPP_HOOK_URL=${gwWebhookUrl} \\
  -e WHATSAPP_HOOK_EVENTS=message \\
  devlikeapro/waha`;
        const evoDockerSnippet = `docker run -d --name evolution -p 8080:8080 \\
  -e AUTHENTICATION_API_KEY=\${WHATSAPP_GATEWAY_API_KEY} \\
  -e WEBHOOK_GLOBAL_ENABLED=true \\
  -e WEBHOOK_GLOBAL_URL=${gwWebhookUrl} \\
  -e WEBHOOK_EVENTS_MESSAGES_UPSERT=true \\
  atendai/evolution-api:latest`;

        const gwState = gatewayStatus?.state || (stateData.envStatus.gatewayConfigured ? 'STOPPED' : 'unconfigured');
        const stateLabel =
          gwState === 'WORKING'
            ? 'Terhubung (Aktif)'
            : gwState === 'SCAN_QR_CODE'
              ? 'Menunggu Scan QR'
              : gwState === 'STARTING'
                ? 'Memulai Sesi...'
                : gwState === 'FAILED'
                  ? 'Gagal Terhubung'
                  : gwState === 'unconfigured'
                    ? 'Belum Dikonfigurasi'
                    : 'Siap Dimulai';
        const stateBadgeClass =
          gwState === 'WORKING'
            ? 'bg-emerald-100 text-emerald-800 border-emerald-200'
            : gwState === 'SCAN_QR_CODE' || gwState === 'STARTING'
              ? 'bg-amber-100 text-amber-800 border-amber-200'
              : gwState === 'FAILED'
                ? 'bg-rose-100 text-rose-800 border-rose-200'
                : 'bg-light-surface-container-low text-light-on-surface-variant border-light-outline-variant';

        return (
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
            {/* Live QR Code Gateway Login Console */}
            <div className="xl:col-span-7 flex flex-col gap-4">
              <div className="rounded-xl border border-light-outline-variant bg-light-surface-container-lowest overflow-hidden flex flex-col">
                <div className="px-4 py-3 bg-light-surface-container-low border-b border-light-outline-variant flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="material-symbols-outlined text-[20px] text-emerald-700" aria-hidden="true">
                      qr_code_scanner
                    </span>
                    <h3 className="font-headline text-sm font-semibold text-light-on-surface truncate">
                      Koneksi WhatsApp Biasa via QR Code (Open-Source REST Gateway)
                    </h3>
                  </div>
                  <span className={`px-2 py-0.5 rounded-md border font-body text-[11px] font-semibold shrink-0 ${stateBadgeClass}`}>
                    {stateLabel}
                  </span>
                </div>

                {/* Provider & Session Controls */}
                <div className="p-4 border-b border-light-outline-variant grid grid-cols-1 sm:grid-cols-12 gap-3 bg-light-surface">
                  <label className="sm:col-span-7 flex flex-col gap-1">
                    <span className="font-body text-[11px] font-semibold text-light-on-surface">
                      Pilih Gateway REST API
                    </span>
                    <select
                      value={gatewayProvider}
                      onChange={(e) => {
                        const next = e.target.value as WhatsAppGatewayProvider;
                        setGatewayProvider(next);
                        void handleSaveSettings({ gatewayProvider: next });
                      }}
                      className="rounded-lg border border-light-outline-variant bg-white px-3 py-2 font-body text-xs text-light-on-surface focus:outline-none focus:border-light-primary"
                    >
                      <option value="waha">WAHA — WhatsApp HTTP API (QR Open-Source)</option>
                      <option value="evolution">Evolution API — Baileys REST (QR Open-Source)</option>
                      <option value="generic">Generic QR REST Gateway</option>
                      <option value="meta-cloud">Meta WhatsApp Business Cloud API (Opsional)</option>
                    </select>
                  </label>
                  <label className="sm:col-span-5 flex flex-col gap-1">
                    <span className="font-body text-[11px] font-semibold text-light-on-surface">
                      Nama Sesi / Instance
                    </span>
                    <input
                      type="text"
                      value={gatewaySessionName}
                      onChange={(e) => setGatewaySessionName(e.target.value.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48))}
                      placeholder="default"
                      className="rounded-lg border border-light-outline-variant bg-white px-3 py-2 font-mono text-xs text-light-on-surface focus:outline-none focus:border-light-primary"
                    />
                  </label>
                </div>

                {/* QR Scanner / Connected Area */}
                <div className="p-6 flex flex-col items-center justify-center text-center gap-4 min-h-[300px] bg-gradient-to-b from-emerald-50/60 to-light-surface">
                  {gatewayProvider === 'meta-cloud' ? (
                    <>
                      <div className="w-14 h-14 rounded-2xl bg-sky-700 text-white flex items-center justify-center shadow">
                        <span className="material-symbols-outlined text-[30px]" aria-hidden="true">
                          cloud_done
                        </span>
                      </div>
                      <div className="max-w-md space-y-1">
                        <h4 className="font-headline text-sm font-semibold text-light-on-surface">
                          Mode Meta WhatsApp Business Cloud API
                        </h4>
                        <p className="font-body text-xs text-light-on-surface-variant">
                          Mode ini tidak memerlukan scan QR. Atur <span className="font-mono">WHATSAPP_ACCESS_TOKEN</span> dan <span className="font-mono">WHATSAPP_PHONE_NUMBER_ID</span> di env server, lalu arahkan webhook ke <span className="font-mono">/api/whatsapp/webhook</span>.
                        </p>
                      </div>
                    </>
                  ) : gwState === 'WORKING' ? (
                    <>
                      <div className="w-16 h-16 rounded-2xl bg-emerald-700 text-white flex items-center justify-center shadow-md">
                        <span className="material-symbols-outlined text-[34px]" aria-hidden="true">
                          verified
                        </span>
                      </div>
                      <div className="space-y-1 max-w-md">
                        <h4 className="font-headline text-base font-semibold text-emerald-900">
                          WhatsApp Terhubung &amp; Balqis Siaga!
                        </h4>
                        <p className="font-body text-xs text-light-on-surface-variant">
                          {gatewayStatus?.connectedName ? `${gatewayStatus.connectedName} ` : ''}
                          {gatewayStatus?.connectedPhone
                            ? `(${formatWaDisplayPhone(gatewayStatus.connectedPhone)}) `
                            : ''}
                          terhubung melalui sesi <span className="font-mono">{gatewayStatus?.sessionName || gatewaySessionName}</span>. Semua pesan masuk otomatis diproses oleh Balqis CS, Sales &amp; Kasir Non-Tunai.
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center justify-center gap-2">
                        <button
                          type="button"
                          onClick={() => void fetchGatewayStatus()}
                          className="px-4 py-2 rounded-lg border border-light-outline-variant bg-white font-body text-xs font-semibold text-light-on-surface hover:bg-light-surface-container-low"
                        >
                          Cek Status Koneksi
                        </button>
                        {logoutConfirmOpen ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={gatewayBusy}
                              onClick={() => void handleLogoutGatewaySession()}
                              className="px-3 py-2 rounded-lg bg-rose-600 text-white font-body text-xs font-semibold"
                            >
                              Ya, Putuskan Sesi
                            </button>
                            <button
                              type="button"
                              onClick={() => setLogoutConfirmOpen(false)}
                              className="px-3 py-2 rounded-lg border border-light-outline-variant bg-white font-body text-xs"
                            >
                              Batal
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setLogoutConfirmOpen(true)}
                            className="px-4 py-2 rounded-lg border border-rose-200 bg-rose-50 text-rose-700 font-body text-xs font-semibold hover:bg-rose-100"
                          >
                            Logout / Putuskan WhatsApp
                          </button>
                        )}
                      </div>
                    </>
                  ) : qrDataUrl ? (
                    <>
                      <div className="p-3 rounded-xl bg-white border-2 border-emerald-600 shadow-md">
                        <img
                          src={qrDataUrl}
                          alt="QR Code Login WhatsApp"
                          className="w-56 h-56 object-contain"
                        />
                      </div>
                      {qrPairingCode && (
                        <p className="font-mono text-xs font-semibold text-emerald-900 bg-emerald-100 px-3 py-1 rounded-md">
                          Pairing Code: {qrPairingCode}
                        </p>
                      )}
                      <div className="max-w-sm space-y-1">
                        <p className="font-body text-xs font-semibold text-light-on-surface">
                          Buka WhatsApp di ponsel → Perangkat Tertaut → Tautkan Perangkat
                        </p>
                        <p className="font-body text-[11px] text-light-on-surface-variant">
                          Status diperiksa otomatis setiap 5 detik setelah QR dipindai.
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center justify-center gap-2">
                        <button
                          type="button"
                          onClick={() => void fetchGatewayQr()}
                          className="px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-body text-xs font-semibold"
                        >
                          Muat Ulang QR
                        </button>
                        <button
                          type="button"
                          onClick={() => void fetchGatewayStatus({ fetchQrIfNeeded: true })}
                          className="px-3.5 py-2 rounded-lg border border-light-outline-variant bg-white font-body text-xs font-semibold text-light-on-surface"
                        >
                          Cek Status
                        </button>
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="w-16 h-16 rounded-2xl bg-emerald-700 text-white flex items-center justify-center shadow-lg">
                        <span className="material-symbols-outlined text-[34px]" aria-hidden="true">
                          qr_code_2
                        </span>
                      </div>
                      <div className="max-w-md space-y-1.5">
                        <h4 className="font-headline text-title-md font-semibold text-light-on-surface">
                          Scan QR Langsung untuk Akun WhatsApp Biasa
                        </h4>
                        <p className="font-body text-xs text-light-on-surface-variant leading-relaxed">
                          {gatewayStatus?.message ||
                            'Hubungkan gateway open-source (WAHA / Evolution API / REST QR) di server env untuk menampilkan QR Code login WhatsApp standar tepat di panel admin ini — tanpa perlu Meta Business API.'}
                        </p>
                        {qrError && (
                          <p className="font-body text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2 mt-2">
                            {qrError}
                          </p>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center justify-center gap-2.5">
                        <button
                          type="button"
                          disabled={gatewayBusy || !stateData.envStatus.gatewayConfigured}
                          onClick={() => void handleStartGatewaySession()}
                          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white font-body text-xs font-semibold shadow-sm"
                        >
                          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                            qr_code_scanner
                          </span>
                          <span>{gatewayBusy ? 'Menghubungkan...' : 'Mulai Sesi & Tampilkan QR'}</span>
                        </button>
                        <button
                          type="button"
                          disabled={gatewayBusy || !stateData.envStatus.gatewayConfigured}
                          onClick={() => void fetchGatewayStatus({ fetchQrIfNeeded: true })}
                          className="px-4 py-2.5 rounded-lg border border-light-outline-variant bg-white text-light-on-surface font-body text-xs font-semibold disabled:opacity-50"
                        >
                          Cek Status
                        </button>
                        <a
                          href="https://web.whatsapp.com/"
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg border border-emerald-700/40 bg-white text-emerald-800 font-body text-xs font-semibold hover:bg-emerald-50"
                        >
                          <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                            open_in_new
                          </span>
                          <span>Buka WA Web</span>
                        </a>
                      </div>
                      {stateData.settings.businessPhone && (
                        <a
                          href={buildSafeWaMeLink(stateData.settings.businessPhone)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="font-body text-[11px] font-semibold text-emerald-800 underline underline-offset-4"
                        >
                          Test chat nomor toko {formatWaDisplayPhone(stateData.settings.businessPhone)}
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() => setSubView('simulator')}
                        className="font-body text-xs font-semibold text-light-primary underline underline-offset-4"
                      >
                        Atau uji alur Balqis CS, pemesanan &amp; upload bukti bayar sekarang →
                      </button>
                    </>
                  )}
                </div>
              </div>

              {/* Copyable Docker Quick-Start for Open-Source QR Gateways */}
              <div className="rounded-xl border border-light-outline-variant bg-light-surface-container-lowest p-4 flex flex-col gap-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-headline text-sm font-semibold text-light-on-surface flex items-center gap-1.5">
                    <span className="material-symbols-outlined text-[18px] text-light-primary" aria-hidden="true">
                      terminal
                    </span>
                    Quick-Start Gateway Open-Source (Docker)
                  </h3>
                  <div className="inline-flex rounded-lg border border-light-outline-variant overflow-hidden">
                    <button
                      type="button"
                      onClick={() => setDockerGuideTab('waha')}
                      className={`px-3 py-1 font-body text-[11px] font-semibold ${
                        dockerGuideTab === 'waha'
                          ? 'bg-light-primary text-light-on-primary'
                          : 'bg-white text-light-on-surface'
                      }`}
                    >
                      WAHA
                    </button>
                    <button
                      type="button"
                      onClick={() => setDockerGuideTab('evolution')}
                      className={`px-3 py-1 font-body text-[11px] font-semibold ${
                        dockerGuideTab === 'evolution'
                          ? 'bg-light-primary text-light-on-primary'
                          : 'bg-white text-light-on-surface'
                      }`}
                    >
                      Evolution API
                    </button>
                  </div>
                </div>
                <div className="relative rounded-lg bg-slate-900 text-slate-100 p-3 font-mono text-[11px] overflow-x-auto whitespace-pre leading-relaxed">
                  {dockerGuideTab === 'waha' ? wahaDockerSnippet : evoDockerSnippet}
                  <button
                    type="button"
                    onClick={() =>
                      copyText(
                        dockerGuideTab === 'waha' ? wahaDockerSnippet : evoDockerSnippet,
                        `Perintah Docker ${dockerGuideTab === 'waha' ? 'WAHA' : 'Evolution API'}`
                      )
                    }
                    className="mt-2 sm:mt-0 sm:absolute sm:top-2 sm:right-2 px-2.5 py-1 rounded bg-slate-700 hover:bg-slate-600 text-white font-body text-[10px] font-semibold"
                  >
                    Salin
                  </button>
                </div>
                <p className="font-body text-[11px] text-light-on-surface-variant">
                  Setelah container berjalan, simpan URL publik gateway ke secret server <span className="font-mono">WHATSAPP_GATEWAY_URL</span> dan API key yang sama ke <span className="font-mono">WHATSAPP_GATEWAY_API_KEY</span>.
                </p>
              </div>
            </div>

            {/* Connection Status & Settings */}
            <div className="xl:col-span-5 flex flex-col gap-4">
              <div className="rounded-xl border border-light-outline-variant bg-light-surface-container-lowest p-4 flex flex-col gap-3">
                <h3 className="font-headline text-sm font-semibold text-light-on-surface flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-[18px] text-light-primary" aria-hidden="true">
                    webhook
                  </span>
                  Status Env Gateway &amp; Webhook
                </h3>

                <div className="rounded-lg bg-light-surface-container-low border border-light-outline-variant p-2.5 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-body text-[10px] uppercase tracking-wider text-light-on-surface-variant">
                      Webhook URL (WAHA / Evolution / Generic QR)
                    </p>
                    <p className="font-mono text-[11px] text-light-on-surface truncate">
                      {gwWebhookUrl}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => copyText(gwWebhookUrl, 'Gateway Webhook URL')}
                    className="px-2.5 py-1 rounded-md bg-light-primary text-light-on-primary font-body text-[11px] font-semibold shrink-0"
                  >
                    Salin
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2 text-[11px] font-body">
                  {[
                    { label: 'Gateway URL Server', ok: stateData.envStatus.gatewayUrlSet },
                    { label: 'Gateway API Key', ok: stateData.envStatus.gatewayApiKeySet },
                    { label: 'Webhook Secret', ok: stateData.envStatus.gatewayWebhookSecretSet },
                    { label: 'Default Session Env', ok: stateData.envStatus.gatewaySessionSet },
                  ].map((item) => (
                    <div
                      key={item.label}
                      className={`px-2.5 py-1.5 rounded-lg border flex items-center justify-between gap-2 ${
                        item.ok
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                          : 'bg-light-surface border-light-outline-variant text-light-on-surface-variant'
                      }`}
                    >
                      <span className="truncate">{item.label}</span>
                      <span className="font-semibold shrink-0">{item.ok ? 'Siap' : 'Belum'}</span>
                    </div>
                  ))}
                </div>

                {stateData.envStatus.gatewayHostMasked && (
                  <p className="font-body text-[11px] text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-2.5 py-1.5">
                    Target Gateway aktif: <span className="font-mono font-semibold">{stateData.envStatus.gatewayHostMasked}</span>
                  </p>
                )}

                <p className="font-body text-[11px] text-light-on-surface-variant">
                  Kredensial disimpan aman di env server saja (Secrets: <span className="font-mono">WHATSAPP_GATEWAY_URL</span>, <span className="font-mono">WHATSAPP_GATEWAY_API_KEY</span>, <span className="font-mono">WHATSAPP_GATEWAY_SESSION</span>, <span className="font-mono">WHATSAPP_GATEWAY_WEBHOOK_SECRET</span>).
                </p>

                <details className="rounded-lg border border-light-outline-variant bg-light-surface p-2.5">
                  <summary className="cursor-pointer font-body text-[11px] font-semibold text-light-on-surface">
                    Opsi Cadangan: Meta WhatsApp Business Cloud API
                  </summary>
                  <div className="mt-2 space-y-2">
                    <div className="rounded bg-white border border-light-outline-variant p-2 flex items-center justify-between gap-2">
                      <p className="font-mono text-[10px] text-light-on-surface truncate">
                        {stateData.webhookUrl}
                      </p>
                      <button
                        type="button"
                        onClick={() => copyText(stateData.webhookUrl, 'Meta Webhook URL')}
                        className="px-2 py-0.5 rounded bg-light-surface-container-low border border-light-outline-variant font-body text-[10px] font-semibold shrink-0"
                      >
                        Salin
                      </button>
                    </div>
                    <div className="grid grid-cols-2 gap-1.5 text-[10px] font-body">
                      {[
                        { label: 'Access Token', ok: stateData.envStatus.accessTokenSet },
                        { label: 'Phone Number ID', ok: stateData.envStatus.phoneNumberIdSet },
                        { label: 'Verify Token', ok: stateData.envStatus.verifyTokenSet },
                        { label: 'App Secret', ok: stateData.envStatus.appSecretSet },
                      ].map((item) => (
                        <div
                          key={item.label}
                          className="px-2 py-1 rounded border border-light-outline-variant bg-white flex items-center justify-between"
                        >
                          <span className="truncate">{item.label}</span>
                          <span className={item.ok ? 'text-emerald-700 font-semibold' : 'text-light-on-surface-variant'}>
                            {item.ok ? 'Siap' : 'Belum'}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </details>
              </div>

              <div className="rounded-xl border border-light-outline-variant bg-light-surface-container-lowest p-4 flex flex-col gap-3">
                <h3 className="font-headline text-sm font-semibold text-light-on-surface">
                  Pengaturan Toko &amp; Kasir Non-Tunai
                </h3>
                <label className="flex flex-col gap-1">
                  <span className="font-body text-[11px] font-semibold text-light-on-surface">
                    Nomor WhatsApp Toko (contoh: 081234567890)
                  </span>
                  <input
                    type="text"
                    value={businessPhone}
                    onChange={(e) => setBusinessPhone(e.target.value)}
                    placeholder="62812..."
                    className="rounded-lg border border-light-outline-variant bg-white px-3 py-2 font-mono text-xs text-light-on-surface focus:outline-none focus:border-light-primary"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-body text-[11px] font-semibold text-light-on-surface">
                    URL Publik Toko (untuk tautan rekomendasi produk)
                  </span>
                  <input
                    type="url"
                    value={publicBaseUrl}
                    onChange={(e) => setPublicBaseUrl(e.target.value)}
                    placeholder="https://tokoanda.com"
                    className="rounded-lg border border-light-outline-variant bg-white px-3 py-2 font-mono text-xs text-light-on-surface focus:outline-none focus:border-light-primary"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-body text-[11px] font-semibold text-light-on-surface">
                    Catatan Sapaan Awal Balqis
                  </span>
                  <textarea
                    rows={2}
                    value={welcomeNote}
                    onChange={(e) => setWelcomeNote(e.target.value)}
                    className="rounded-lg border border-light-outline-variant bg-white px-3 py-2 font-body text-xs text-light-on-surface focus:outline-none focus:border-light-primary"
                  />
                </label>
                <div className="flex flex-col gap-1.5 font-body text-xs text-light-on-surface">
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={stateData.settings.autoCreateOrders}
                      onChange={(e) =>
                        setStateData((prev) =>
                          prev
                            ? { ...prev, settings: { ...prev.settings, autoCreateOrders: e.target.checked } }
                            : prev
                        )
                      }
                    />
                    <span>Izinkan Balqis membuat pesanan &amp; bukti pemesanan otomatis</span>
                  </label>
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={stateData.settings.requireProofBeforeValidate}
                      onChange={(e) =>
                        setStateData((prev) =>
                          prev
                            ? {
                                ...prev,
                                settings: {
                                  ...prev.settings,
                                  requireProofBeforeValidate: e.target.checked,
                                },
                              }
                            : prev
                        )
                      }
                    />
                    <span>Wajib upload &amp; simpan bukti bayar sebelum validasi LUNAS</span>
                  </label>
                </div>
                <button
                  type="button"
                  disabled={savingSettings}
                  onClick={() => void handleSaveSettings()}
                  className="self-start px-4 py-2 rounded-lg bg-light-primary text-light-on-primary font-body text-xs font-semibold hover:opacity-95 disabled:opacity-60"
                >
                  {savingSettings ? 'Menyimpan...' : 'Simpan Pengaturan WhatsApp'}
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* SUB-VIEW 2: INBOX PELANGGAN */}
      {subView === 'inbox' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 min-h-[540px]">
          {/* Conversation List */}
          <div className="lg:col-span-4 rounded-xl border border-light-outline-variant bg-light-surface-container-lowest overflow-hidden flex flex-col">
            <div className="p-3 border-b border-light-outline-variant">
              <input
                type="search"
                value={searchConv}
                onChange={(e) => setSearchConv(e.target.value)}
                placeholder="Cari nomor, nama, atau No. Order..."
                className="w-full rounded-lg border border-light-outline-variant bg-light-surface px-3 py-2 font-body text-xs text-light-on-surface focus:outline-none focus:border-light-primary"
              />
            </div>
            <div className="flex-1 overflow-y-auto divide-y divide-light-outline-variant max-h-[560px]">
              {filteredConversations.length === 0 ? (
                <div className="p-6 text-center space-y-2">
                  <p className="font-body text-xs text-light-on-surface-variant">
                    Belum ada percakapan WhatsApp masuk.
                  </p>
                  <button
                    type="button"
                    onClick={() => setSubView('simulator')}
                    className="px-3 py-1.5 rounded-lg bg-light-primary text-light-on-primary font-body text-[11px] font-semibold"
                  >
                    Uji Pesan Masuk
                  </button>
                </div>
              ) : (
                filteredConversations.map((conv) => {
                  const selected = conv.phone === selectedPhone;
                  return (
                    <button
                      key={conv.phone}
                      type="button"
                      onClick={() => void handleSelectConversation(conv.phone)}
                      className={`w-full text-left p-3 transition-colors ${
                        selected ? 'bg-emerald-50 border-l-4 border-l-emerald-700' : 'hover:bg-light-surface-container-low'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="font-body text-xs font-semibold text-light-on-surface truncate">
                            {conv.customerName}
                          </p>
                          <p className="font-mono text-[10px] text-light-on-surface-variant">
                            {formatWaDisplayPhone(conv.phone)}
                          </p>
                        </div>
                        <div className="flex flex-col items-end gap-1 shrink-0">
                          <span className="font-body text-[10px] text-light-on-surface-variant">
                            {conv.lastMessageAt}
                          </span>
                          {conv.unreadCount > 0 && (
                            <span className="px-1.5 py-0.5 rounded-full bg-emerald-700 text-white font-body text-[10px] font-semibold leading-none">
                              {conv.unreadCount}
                            </span>
                          )}
                        </div>
                      </div>
                      <p className="font-body text-[11px] text-light-on-surface-variant truncate mt-1">
                        {conv.lastMessagePreview}
                      </p>
                      <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                            conv.balqisPaused
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-emerald-100 text-emerald-800'
                          }`}
                        >
                          {conv.balqisPaused ? 'Manual Admin' : 'Balqis Auto'}
                        </span>
                        {conv.activeOrderId && (
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] font-mono font-semibold ${
                              conv.activeOrderStatus === 'Lunas'
                                ? 'bg-sky-100 text-sky-800'
                                : 'bg-rose-100 text-rose-800'
                            }`}
                          >
                            {conv.activeOrderId} · {conv.activeOrderStatus || 'Booking'}
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* Active Chat Pane */}
          <div className="lg:col-span-8 rounded-xl border border-light-outline-variant bg-light-surface-container-lowest overflow-hidden flex flex-col">
            {!activeConversation ? (
              <div className="flex-1 flex items-center justify-center p-8 text-center">
                <p className="font-body text-sm text-light-on-surface-variant">
                  Pilih salah satu nomor pelanggan di sebelah kiri untuk melihat &amp; membalas pesan.
                </p>
              </div>
            ) : (
              <>
                {/* Thread Header */}
                <div className="px-4 py-3 border-b border-light-outline-variant bg-light-surface-container-low flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="font-body text-sm font-semibold text-light-on-surface truncate">
                      {activeConversation.customerName}{' '}
                      <span className="font-mono text-xs font-normal text-light-on-surface-variant">
                        ({formatWaDisplayPhone(activeConversation.phone)})
                      </span>
                    </h3>
                    {activeConversation.activeOrderId && (
                      <p className="font-body text-[11px] text-light-on-surface-variant">
                        Pesanan aktif: <strong className="font-mono">{activeConversation.activeOrderId}</strong> · Status:{' '}
                        <strong>{activeConversation.activeOrderStatus || 'Booking'}</strong>
                      </p>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => void handleToggleThreadPause(activeConversation)}
                      className={`px-2.5 py-1 rounded-md border font-body text-[11px] font-semibold ${
                        activeConversation.balqisPaused
                          ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                          : 'bg-amber-50 border-amber-300 text-amber-800'
                      }`}
                    >
                      {activeConversation.balqisPaused ? 'Aktifkan Balqis' : 'Ambil Alih Manual'}
                    </button>
                    <a
                      href={buildSafeWaMeLink(activeConversation.phone)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-2.5 py-1 rounded-md bg-emerald-700 text-white font-body text-[11px] font-semibold hover:bg-emerald-800"
                    >
                      Chat di WA Web
                    </a>
                    {deleteConfirmPhone === activeConversation.phone ? (
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => void handleDeleteConversation(activeConversation.phone)}
                          className="px-2 py-1 rounded-md bg-rose-600 text-white font-body text-[11px] font-semibold"
                        >
                          Ya, Hapus
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteConfirmPhone(null)}
                          className="px-2 py-1 rounded-md border border-light-outline-variant font-body text-[11px]"
                        >
                          Batal
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setDeleteConfirmPhone(activeConversation.phone)}
                        className="px-2 py-1 rounded-md border border-light-outline-variant text-rose-700 font-body text-[11px] hover:bg-rose-50"
                        aria-label="Hapus percakapan"
                      >
                        Hapus
                      </button>
                    )}
                  </div>
                </div>

                {/* Messages */}
                <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-[#efeae2]/50 max-h-[410px]">
                  {activeConversation.messages.map((msg) => {
                    const isIncoming = msg.sender === 'customer';
                    const linkedProof = msg.proofId
                      ? stateData.proofs.find((p) => p.id === msg.proofId)
                      : undefined;
                    return (
                      <div
                        key={msg.id}
                        className={`flex flex-col ${isIncoming ? 'items-start' : 'items-end'}`}
                      >
                        <div
                          className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 shadow-sm border ${
                            isIncoming
                              ? 'bg-white border-light-outline-variant text-light-on-surface rounded-tl-sm'
                              : msg.sender === 'admin'
                                ? 'bg-sky-50 border-sky-200 text-slate-900 rounded-tr-sm'
                                : 'bg-emerald-50 border-emerald-200 text-slate-900 rounded-tr-sm'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-3 mb-1">
                            <span className="font-body text-[10px] font-semibold uppercase tracking-wide text-light-on-surface-variant">
                              {msg.sender === 'customer'
                                ? activeConversation.customerName
                                : msg.sender === 'admin'
                                  ? 'Admin'
                                  : 'Balqis CS & Sales'}
                            </span>
                            <span className="font-body text-[10px] text-light-on-surface-variant">
                              {msg.createdAt}
                            </span>
                          </div>
                          {msg.mediaUrl && (
                            <div className="mb-2 space-y-1.5">
                              <img
                                src={msg.mediaUrl}
                                alt="Bukti pembayaran WhatsApp"
                                className="max-h-52 rounded-lg border border-light-outline-variant object-contain bg-white"
                              />
                              {linkedProof && (
                                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                                  <span
                                    className={`px-2 py-0.5 rounded font-body text-[10px] font-semibold ${
                                      linkedProof.status === 'valid'
                                        ? 'bg-emerald-100 text-emerald-800'
                                        : linkedProof.status === 'ditolak'
                                          ? 'bg-rose-100 text-rose-800'
                                          : 'bg-amber-100 text-amber-800'
                                    }`}
                                  >
                                    Bukti Bayar: {linkedProof.status.toUpperCase()}
                                  </span>
                                  {linkedProof.status !== 'valid' && (
                                    <button
                                      type="button"
                                      disabled={busyAction}
                                      onClick={() => void handleValidateProof(linkedProof.id, 'valid')}
                                      className="px-2 py-0.5 rounded bg-emerald-700 text-white font-body text-[10px] font-semibold"
                                    >
                                      Validasi LUNAS
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => setPreviewProof(linkedProof)}
                                    className="px-2 py-0.5 rounded border border-light-outline-variant bg-white font-body text-[10px] font-semibold"
                                  >
                                    Perbesar
                                  </button>
                                </div>
                              )}
                            </div>
                          )}
                          <p className="font-body text-xs whitespace-pre-wrap leading-relaxed">
                            {msg.text}
                          </p>
                          {msg.complaintTicketId && (
                            <div className="mt-2 pt-1.5 border-t border-rose-200/70 flex items-center justify-between gap-2">
                              <span className="font-mono text-[10px] font-semibold text-rose-800 bg-rose-50 px-2 py-0.5 rounded border border-rose-200">
                                Tiket: {msg.complaintTicketId}
                              </span>
                              <button
                                type="button"
                                onClick={() => setSubView('complaints')}
                                className="font-body text-[10px] font-semibold text-light-primary underline"
                              >
                                Proses di Tiket Komplain →
                              </button>
                            </div>
                          )}
                          {msg.recommendedProducts && msg.recommendedProducts.length > 0 && (
                            <div className="mt-2 space-y-1.5 border-t border-emerald-200/70 pt-2">
                              {msg.recommendedProducts.map((prod) => (
                                <div
                                  key={prod.id}
                                  className="flex items-center gap-2 p-2 rounded-lg bg-white border border-light-outline-variant"
                                >
                                  {prod.img && (
                                    <img
                                      src={prod.img}
                                      alt={prod.name}
                                      className="w-10 h-10 rounded object-cover shrink-0 border border-light-outline-variant"
                                    />
                                  )}
                                  <div className="min-w-0 flex-1">
                                    <p className="font-body text-[11px] font-semibold text-light-on-surface truncate">
                                      {prod.name}
                                    </p>
                                    <p className="font-mono text-[10px] text-light-primary">
                                      {formatRp(prod.price)}
                                    </p>
                                  </div>
                                  <a
                                    href={safeDisplayHref(prod.url)}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="px-2 py-1 rounded bg-light-primary text-light-on-primary font-body text-[10px] font-semibold shrink-0"
                                  >
                                    Link
                                  </a>
                                </div>
                              ))}
                            </div>
                          )}
                          {msg.deliveryNote && !isIncoming && (
                            <p className="mt-1 font-body text-[10px] text-light-on-surface-variant italic">
                              {msg.deliveryStatus === 'sent' ? '✓ ' : '• '}
                              {msg.deliveryNote}
                            </p>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Quick Cashier Actions */}
                <div className="px-3 py-2 border-t border-light-outline-variant bg-light-surface flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setProductPickerOpen((o) => !o)}
                    className="px-2.5 py-1 rounded-md border border-light-outline-variant bg-white font-body text-[11px] font-semibold hover:bg-light-surface-container-low"
                  >
                    + Kirim Produk &amp; Link
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleSendManualReply(quickShippingText, 'balqis')}
                    className="px-2.5 py-1 rounded-md border border-light-outline-variant bg-white font-body text-[11px] font-semibold hover:bg-light-surface-container-low"
                  >
                    Kirim Pilihan Kurir
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleSendManualReply(quickPaymentText, 'balqis')}
                    className="px-2.5 py-1 rounded-md border border-light-outline-variant bg-white font-body text-[11px] font-semibold hover:bg-light-surface-container-low"
                  >
                    Kirim Transfer &amp; QRIS
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleSendManualReply(quickAskProofText, 'balqis')}
                    className="px-2.5 py-1 rounded-md border border-amber-300 bg-amber-50 text-amber-900 font-body text-[11px] font-semibold hover:bg-amber-100"
                  >
                    Minta Bukti Bayar
                  </button>
                </div>

                {productPickerOpen && (
                  <div className="px-3 py-2 border-t border-light-outline-variant bg-light-surface-container-low max-h-44 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                    {stateData.products.slice(0, 16).map((prod) => (
                      <button
                        key={prod.id}
                        type="button"
                        onClick={() => void handleSendProductLink(prod.id)}
                        className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-white border border-light-outline-variant hover:border-light-primary text-left"
                      >
                        <div className="min-w-0">
                          <p className="font-body text-[11px] font-semibold truncate">{prod.name}</p>
                          <p className="font-mono text-[10px] text-light-on-surface-variant">
                            {formatRp(prod.price)}
                          </p>
                        </div>
                        <span className="font-body text-[10px] font-semibold text-emerald-700 shrink-0">
                          Kirim →
                        </span>
                      </button>
                    ))}
                  </div>
                )}

                {/* Manual Reply Composer */}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void handleSendManualReply();
                  }}
                  className="p-3 border-t border-light-outline-variant bg-white flex items-center gap-2"
                >
                  <input
                    type="text"
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    placeholder="Tulis balasan manual ke nomor pelanggan..."
                    className="flex-1 min-w-0 rounded-lg border border-light-outline-variant bg-light-surface px-3 py-2 font-body text-xs text-light-on-surface focus:outline-none focus:border-light-primary"
                  />
                  <button
                    type="submit"
                    disabled={busyAction || !replyText.trim()}
                    className="px-4 py-2 rounded-lg bg-light-primary text-light-on-primary font-body text-xs font-semibold disabled:opacity-50"
                  >
                    Kirim
                  </button>
                </form>
              </>
            )}
          </div>
        </div>
      )}

      {/* SUB-VIEW 3: BUKTI BAYAR & KASIR NON-TUNAI */}
      {subView === 'proofs' && (
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'all', label: `Semua (${stateData.proofs.length})` },
                  { id: 'menunggu', label: `Menunggu Validasi (${pendingProofCount})` },
                  {
                    id: 'valid',
                    label: `Valid / Lunas (${stateData.proofs.filter((p) => p.status === 'valid').length})`,
                  },
                  {
                    id: 'ditolak',
                    label: `Minta Ulang (${stateData.proofs.filter((p) => p.status === 'ditolak').length})`,
                  },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setProofFilter(f.id)}
                  className={`px-3 py-1.5 rounded-lg font-body text-xs font-semibold ${
                    proofFilter === f.id
                      ? 'bg-light-primary text-light-on-primary'
                      : 'bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {filteredProofs.length === 0 ? (
            <div className="rounded-xl border border-light-outline-variant bg-light-surface-container-lowest p-8 text-center">
              <p className="font-body text-sm text-light-on-surface-variant">
                Belum ada bukti pembayaran tersimpan pada filter ini.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {filteredProofs.map((proof) => (
                <article
                  key={proof.id}
                  className="rounded-xl border border-light-outline-variant bg-light-surface-container-lowest overflow-hidden flex flex-col"
                >
                  <button
                    type="button"
                    onClick={() => setPreviewProof(proof)}
                    className="h-44 w-full bg-light-surface-container-low border-b border-light-outline-variant flex items-center justify-center overflow-hidden"
                  >
                    <img
                      src={proof.imageUrl}
                      alt={`Bukti bayar ${proof.orderId}`}
                      className="w-full h-full object-contain"
                    />
                  </button>
                  <div className="p-3.5 flex-1 flex flex-col gap-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-mono text-xs font-semibold text-light-primary truncate">
                          {proof.orderId}
                        </p>
                        <p className="font-body text-xs font-semibold text-light-on-surface truncate">
                          {proof.customerName}
                        </p>
                        <p className="font-mono text-[10px] text-light-on-surface-variant">
                          {formatWaDisplayPhone(proof.phone)}
                        </p>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded font-body text-[10px] font-semibold shrink-0 ${
                          proof.status === 'valid'
                            ? 'bg-emerald-100 text-emerald-800'
                            : proof.status === 'ditolak'
                              ? 'bg-rose-100 text-rose-800'
                              : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {proof.status === 'valid'
                          ? 'LUNAS'
                          : proof.status === 'ditolak'
                            ? 'Ditolak'
                            : 'Menunggu'}
                      </span>
                    </div>
                    <div className="font-body text-[11px] text-light-on-surface-variant space-y-0.5">
                      <p>
                        Nominal:{' '}
                        <strong className="font-mono text-light-on-surface">
                          {proof.amount > 0 ? formatRp(proof.amount) : 'Cek manual'}
                        </strong>
                      </p>
                      <p>Metode: {proof.paymentMethod}</p>
                      <p>Diunggah: {proof.uploadedAt}</p>
                      {proof.validatedBy && (
                        <p>
                          Divalidasi: {proof.validatedBy} ({proof.validatedAt})
                        </p>
                      )}
                    </div>
                    {proof.status !== 'valid' && (
                      <div className="mt-auto pt-2 flex flex-col gap-1.5 border-t border-light-outline-variant">
                        <input
                          type="text"
                          value={rejectReasonMap[proof.id] || ''}
                          onChange={(e) =>
                            setRejectReasonMap((m) => ({ ...m, [proof.id]: e.target.value }))
                          }
                          placeholder="Catatan jika minta upload ulang (opsional)"
                          className="rounded-md border border-light-outline-variant bg-light-surface px-2.5 py-1 font-body text-[11px]"
                        />
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={busyAction}
                            onClick={() => void handleValidateProof(proof.id, 'valid')}
                            className="flex-1 px-2.5 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-body text-[11px] font-semibold disabled:opacity-60"
                          >
                            Validasi LUNAS
                          </button>
                          <button
                            type="button"
                            disabled={busyAction}
                            onClick={() => void handleValidateProof(proof.id, 'ditolak')}
                            className="flex-1 px-2.5 py-1.5 rounded-lg border border-rose-300 bg-rose-50 hover:bg-rose-100 text-rose-800 font-body text-[11px] font-semibold disabled:opacity-60"
                          >
                            Minta Ulang
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      )}

      {/* SUB-VIEW 3B: TIKET KOMPLAIN & LAPORAN */}
      {subView === 'complaints' && (
        <WhatsAppComplaintsTab
          complaints={stateData.complaints || []}
          report={
            stateData.complaintReport || {
              total: 0,
              byStatus: { baru: 0, diproses: 0, terverifikasi: 0, selesai: 0, ditolak: 0 },
              byCategory: { produk: 0, pengiriman: 0, pembayaran: 0, pelayanan: 0, lainnya: 0 },
              byPriority: { rendah: 0, sedang: 0, tinggi: 0 },
              pendingCount: 0,
              resolvedCount: 0,
              resolutionRate: 0,
            }
          }
          busyAction={busyAction}
          onTransition={handleTransitionComplaint}
          onCreateManual={handleCreateManualComplaint}
          onOpenChat={(phone) => {
            void handleSelectConversation(phone);
            setSubView('inbox');
          }}
        />
      )}

      {/* SUB-VIEW 3C: DATABASE DATA PELANGGAN */}
      {subView === 'customers' && (
        <WhatsAppCustomersTab
          customers={stateData.customers || []}
          busyAction={busyAction}
          onSaveCustomer={handleSaveCustomer}
          onDeleteCustomer={handleDeleteCustomer}
          onOpenChat={(phone) => {
            void handleSelectConversation(phone);
            setSubView('inbox');
          }}
        />
      )}

      {/* SUB-VIEW 4: UJI CHAT BALQIS (SIMULATOR END-TO-END) */}
      {subView === 'simulator' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-7 rounded-xl border border-light-outline-variant bg-light-surface-container-lowest p-5 flex flex-col gap-3">
            <div>
              <h3 className="font-headline text-sm font-semibold text-light-on-surface">
                Uji Pesan WhatsApp Pelanggan Masuk → Balqis Full Control
              </h3>
              <p className="font-body text-xs text-light-on-surface-variant mt-0.5">
                Simulasikan chat dari nomor WhatsApp mana pun untuk menguji rekomendasi &amp; tautan produk, pembuatan pesanan, pilihan kurir, instruksi Transfer/QRIS, upload bukti bayar, serta validasi LUNAS.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="flex flex-col gap-1">
                <span className="font-body text-[11px] font-semibold">No. WhatsApp Pelanggan</span>
                <input
                  type="text"
                  value={simPhone}
                  onChange={(e) => setSimPhone(e.target.value)}
                  placeholder="081234567890"
                  className="rounded-lg border border-light-outline-variant bg-white px-3 py-2 font-mono text-xs"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-body text-[11px] font-semibold">Nama Pelanggan</span>
                <input
                  type="text"
                  value={simName}
                  onChange={(e) => setSimName(e.target.value)}
                  placeholder="Rani Putri"
                  className="rounded-lg border border-light-outline-variant bg-white px-3 py-2 font-body text-xs"
                />
              </label>
            </div>
            <label className="flex flex-col gap-1">
              <span className="font-body text-[11px] font-semibold">Isi Pesan Masuk</span>
              <textarea
                rows={3}
                value={simText}
                onChange={(e) => setSimText(e.target.value)}
                placeholder="Contoh: Halo Balqis, rekomendasi tas yang ready dong plus link produknya..."
                className="rounded-lg border border-light-outline-variant bg-white px-3 py-2 font-body text-xs"
              />
            </label>
            <div className="flex flex-wrap items-center gap-3">
              <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-light-outline-variant bg-light-surface hover:bg-light-surface-container-low cursor-pointer font-body text-xs font-semibold">
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  upload_file
                </span>
                <span>{simProofName ? `Bukti: ${simProofName}` : 'Lampirkan Foto Bukti Bayar'}</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="sr-only"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    readProofFileAsDataUrl(file, (dataUrl, name) => {
                      setSimProofUrl(dataUrl);
                      setSimProofName(name);
                    });
                  }}
                />
              </label>
              {simProofUrl && (
                <button
                  type="button"
                  onClick={() => {
                    setSimProofUrl(null);
                    setSimProofName('');
                  }}
                  className="font-body text-xs text-rose-700 underline"
                >
                  Hapus lampiran
                </button>
              )}
            </div>
            <button
              type="button"
              disabled={busyAction || (!simText.trim() && !simProofUrl)}
              onClick={() => void handleSimulateInbound()}
              className="self-start inline-flex items-center gap-1.5 px-5 py-2.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-body text-xs font-semibold disabled:opacity-50"
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                send
              </span>
              <span>{busyAction ? 'Balqis sedang memproses...' : 'Kirim & Respon dengan Balqis'}</span>
            </button>
          </div>

          <div className="lg:col-span-5 rounded-xl border border-light-outline-variant bg-light-surface-container-lowest p-5 flex flex-col gap-2.5">
            <h3 className="font-headline text-sm font-semibold text-light-on-surface">
              Skenario Uji Cepat (1 Klik)
            </h3>
            {[
              {
                label: '1. Tanya Rekomendasi Produk + Tautan Link',
                text: 'Halo Balqis, tolong rekomendasikan produk yang ready dan kirim link produknya dong.',
              },
              {
                label: '2. Tanya Pilihan Pengiriman & Ongkir',
                text: 'Kak ada pilihan kurir pengiriman apa saja dan berapa ongkirnya?',
              },
              {
                label: '3. Tanya Metode Pembayaran Non-Tunai',
                text: 'Pembayarannya bisa transfer bank atau QRIS apa saja ya Kak?',
              },
              {
                label: '4. Langsung Pesan Produk & Buat Bukti Pemesanan',
                text: 'Saya mau pesan 1 produk ready pakai QRIS, tolong buatkan bukti pemesanannya ya.',
              },
              {
                label: '5. Cek Status Pesanan Terakhir',
                text: 'Kak boleh cek status pesanan saya apakah sudah lunas?',
              },
              {
                label: '6. Simpan Nama Pelanggan ke Database',
                text: 'Halo Balqis, perkenalkan nama saya Siti Rahma, salam kenal ya.',
              },
              {
                label: '7. Komplain Barang Rusak → Buat Tiket Keluhan',
                text: 'Kak saya mau komplain, paket baru sampai tapi tasnya sobek di bagian samping. Tolong dibantu ya.',
              },
            ].map((sc) => (
              <button
                key={sc.label}
                type="button"
                disabled={busyAction}
                onClick={() => void handleSimulateInbound(sc.text)}
                className="w-full text-left px-3.5 py-2.5 rounded-lg border border-light-outline-variant bg-light-surface hover:border-emerald-600 hover:bg-emerald-50/50 transition-colors"
              >
                <p className="font-body text-xs font-semibold text-light-on-surface">{sc.label}</p>
                <p className="font-body text-[11px] text-light-on-surface-variant truncate mt-0.5">
                  “{sc.text}”
                </p>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Proof Preview Modal */}
      {previewProof && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Pratinjau Bukti Pembayaran"
          className="fixed inset-0 z-[90] bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setPreviewProof(null)}
        >
          <div
            className="w-full max-w-xl rounded-2xl bg-white border border-light-outline-variant overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-light-outline-variant flex items-center justify-between gap-2">
              <div>
                <p className="font-mono text-xs font-semibold text-light-primary">{previewProof.orderId}</p>
                <p className="font-body text-xs text-light-on-surface-variant">
                  {previewProof.customerName} ({formatWaDisplayPhone(previewProof.phone)})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewProof(null)}
                className="w-8 h-8 rounded-full border border-light-outline-variant flex items-center justify-center"
                aria-label="Tutup pratinjau"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  close
                </span>
              </button>
            </div>
            <div className="bg-light-surface-container-low p-4 flex items-center justify-center max-h-[60vh] overflow-auto">
              <img
                src={previewProof.imageUrl}
                alt={`Bukti bayar ${previewProof.orderId}`}
                className="max-h-[55vh] rounded-lg object-contain"
              />
            </div>
            <div className="px-4 py-3 border-t border-light-outline-variant flex flex-wrap items-center justify-between gap-2">
              <span className="font-body text-xs text-light-on-surface-variant">
                Status: <strong>{previewProof.status.toUpperCase()}</strong>
              </span>
              {previewProof.status !== 'valid' && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={busyAction}
                    onClick={() => void handleValidateProof(previewProof.id, 'valid')}
                    className="px-4 py-1.5 rounded-lg bg-emerald-700 text-white font-body text-xs font-semibold"
                  >
                    Validasi LUNAS
                  </button>
                  <button
                    type="button"
                    disabled={busyAction}
                    onClick={() => void handleValidateProof(previewProof.id, 'ditolak')}
                    className="px-4 py-1.5 rounded-lg border border-rose-300 bg-rose-50 text-rose-800 font-body text-xs font-semibold"
                  >
                    Minta Upload Ulang
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
