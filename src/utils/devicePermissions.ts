export type MobilePlatformType = 'android' | 'ios' | 'desktop';

export type DeviceFeatureKey =
  | 'camera'
  | 'microphone'
  | 'geolocation'
  | 'media'
  | 'notifications';

export type DevicePermissionStatus =
  | 'granted'
  | 'denied'
  | 'prompt'
  | 'unsupported'
  | 'insecure';

export interface DeviceAccessPrefs {
  camera: boolean;
  microphone: boolean;
  geolocation: boolean;
  media: boolean;
  notifications: boolean;
}

const PREFS_STORAGE_KEY = 'bunawan_device_access_prefs_v1';

export const DEFAULT_DEVICE_ACCESS_PREFS: DeviceAccessPrefs = {
  camera: true,
  microphone: true,
  geolocation: true,
  media: true,
  notifications: false,
};

export function detectMobilePlatform(): MobilePlatformType {
  if (typeof navigator === 'undefined') return 'desktop';
  const ua = navigator.userAgent.toLowerCase();
  if (/iphone|ipad|ipod/.test(ua)) return 'ios';
  // iPadOS 13+ desktop mode detection
  if (
    navigator.platform === 'MacIntel' &&
    typeof navigator.maxTouchPoints === 'number' &&
    navigator.maxTouchPoints > 1
  ) {
    return 'ios';
  }
  if (/android/.test(ua)) return 'android';
  return 'desktop';
}

export function loadDeviceAccessPrefs(): DeviceAccessPrefs {
  if (typeof window === 'undefined') return DEFAULT_DEVICE_ACCESS_PREFS;
  try {
    const raw = localStorage.getItem(PREFS_STORAGE_KEY);
    if (!raw) return DEFAULT_DEVICE_ACCESS_PREFS;
    const parsed = JSON.parse(raw) as Partial<DeviceAccessPrefs>;
    return {
      camera: typeof parsed.camera === 'boolean' ? parsed.camera : true,
      microphone: typeof parsed.microphone === 'boolean' ? parsed.microphone : true,
      geolocation: typeof parsed.geolocation === 'boolean' ? parsed.geolocation : true,
      media: typeof parsed.media === 'boolean' ? parsed.media : true,
      notifications: typeof parsed.notifications === 'boolean' ? parsed.notifications : false,
    };
  } catch {
    return DEFAULT_DEVICE_ACCESS_PREFS;
  }
}

export function saveDeviceAccessPrefs(prefs: DeviceAccessPrefs): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // ignore storage errors
  }
}

async function querySinglePermission(
  name: 'camera' | 'microphone' | 'geolocation' | 'notifications'
): Promise<DevicePermissionStatus> {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return 'unsupported';
  }
  if (!window.isSecureContext && name !== 'notifications') {
    return 'insecure';
  }

  if (name === 'notifications') {
    if (typeof Notification === 'undefined') return 'unsupported';
    if (Notification.permission === 'granted') return 'granted';
    if (Notification.permission === 'denied') return 'denied';
    return 'prompt';
  }

  if (name === 'geolocation' && !('geolocation' in navigator)) {
    return 'unsupported';
  }
  if ((name === 'camera' || name === 'microphone') && !navigator.mediaDevices?.getUserMedia) {
    return 'unsupported';
  }

  if (navigator.permissions && typeof navigator.permissions.query === 'function') {
    try {
      const status = await navigator.permissions.query({
        name: name as PermissionName,
      });
      if (status.state === 'granted' || status.state === 'denied' || status.state === 'prompt') {
        return status.state;
      }
    } catch {
      // Safari / older WebViews throw for camera/microphone PermissionName; fall back to 'prompt'
    }
  }
  return 'prompt';
}

export async function queryAllDevicePermissions(): Promise<
  Record<DeviceFeatureKey, DevicePermissionStatus>
> {
  const [camera, microphone, geolocation, notifications] = await Promise.all([
    querySinglePermission('camera'),
    querySinglePermission('microphone'),
    querySinglePermission('geolocation'),
    querySinglePermission('notifications'),
  ]);

  const mediaSupported =
    typeof window !== 'undefined' && typeof FileReader !== 'undefined' && typeof Blob !== 'undefined';

  return {
    camera,
    microphone,
    geolocation,
    media: mediaSupported ? 'granted' : 'unsupported',
    notifications,
  };
}

export async function requestDeviceFeaturePermission(feature: DeviceFeatureKey): Promise<{
  status: DevicePermissionStatus;
  message: string;
}> {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return { status: 'unsupported', message: 'Lingkungan browser tidak mendukung API perangkat.' };
  }

  if (feature === 'media') {
    return {
      status: 'granted',
      message: 'Akses galeri foto, file audio MP3/WAV, dan unduhan QRIS siap digunakan.',
    };
  }

  if (!window.isSecureContext && feature !== 'notifications') {
    return {
      status: 'insecure',
      message: 'Akses perangkat keras memerlukan koneksi HTTPS yang aman.',
    };
  }

  if (feature === 'camera') {
    if (!navigator.mediaDevices?.getUserMedia) {
      return {
        status: 'unsupported',
        message: 'Kamera langsung tidak tersedia; gunakan pemilih galeri/kamera file bawaan.',
      };
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
      });
      stream.getTracks().forEach((t) => t.stop());
      return {
        status: 'granted',
        message: 'Akses kamera Android/iOS aktif untuk QR Scanner, Post Trip & foto produk.',
      };
    } catch (err) {
      const name = err instanceof Error ? err.name : '';
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        return {
          status: 'denied',
          message:
            'Izin kamera ditolak. Buka Pengaturan Browser/Perangkat > Situs Web > Kamera lalu pilih Izinkan.',
        };
      }
      return {
        status: 'prompt',
        message: 'Kamera tidak terdeteksi atau sedang dipakai aplikasi lain.',
      };
    }
  }

  if (feature === 'microphone') {
    if (!navigator.mediaDevices?.getUserMedia) {
      return {
        status: 'unsupported',
        message: 'Mikrofon tidak didukung di browser ini.',
      };
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach((t) => t.stop());
      return {
        status: 'granted',
        message: 'Akses mikrofon aktif untuk AI Stylist Balqis & Live Voice Call.',
      };
    } catch (err) {
      const name = err instanceof Error ? err.name : '';
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        return {
          status: 'denied',
          message:
            'Izin mikrofon ditolak. Aktifkan izin Mikrofon pada Setelan Chrome (Android) atau Pengaturan Safari (iOS).',
        };
      }
      return {
        status: 'prompt',
        message: 'Mikrofon tidak terdeteksi pada perangkat saat ini.',
      };
    }
  }

  if (feature === 'geolocation') {
    if (!('geolocation' in navigator)) {
      return {
        status: 'unsupported',
        message: 'GPS tidak tersedia di perangkat ini.',
      };
    }
    return new Promise((resolve) => {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          resolve({
            status: 'granted',
            message: `GPS aktif (${pos.coords.latitude.toFixed(4)}, ${pos.coords.longitude.toFixed(4)}) untuk Post Trip & Pengiriman.`,
          });
        },
        (err) => {
          if (err.code === err.PERMISSION_DENIED) {
            resolve({
              status: 'denied',
              message:
                'Izin lokasi GPS ditolak. Aktifkan Lokasi di Setelan Aplikasi/Browser Android atau Pengaturan Privasi iOS.',
            });
          } else {
            resolve({
              status: 'prompt',
              message: 'Sinyal GPS belum terkunci saat ini. Coba di area terbuka atau ulangi.',
            });
          }
        },
        { enableHighAccuracy: false, timeout: 8000, maximumAge: 60000 }
      );
    });
  }

  // notifications
  if (typeof Notification === 'undefined') {
    return {
      status: 'unsupported',
      message: 'Notifikasi Web tersedia di iOS 16.4+ setelah aplikasi ditambahkan ke Layar Utama.',
    };
  }
  try {
    const res = await Notification.requestPermission();
    return {
      status: res === 'granted' ? 'granted' : res === 'denied' ? 'denied' : 'prompt',
      message:
        res === 'granted'
          ? 'Izin notifikasi perangkat diaktifkan.'
          : 'Notifikasi belum diizinkan oleh browser.',
    };
  } catch {
    return {
      status: 'prompt',
      message: 'Gagal meminta izin notifikasi.',
    };
  }
}
