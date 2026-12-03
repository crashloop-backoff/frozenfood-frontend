/**
 * Kamus terpusat untuk menerjemahkan nilai enum pengiriman/perjalanan dari backend
 * ke label Bahasa Indonesia yang ramah pengguna beserta kelas warna lencana
 * dan teks tooltip. Kontrak API & nilai enum backend tidak diubah.
 */

export interface LabelInfo {
  label: string;
  badgeClass: string;
  tooltip?: string;
}

const DEFAULT_BADGE_CLASS =
  'bg-[#F1F3F8] text-[#4B5068] border-[#CBD5E1]';

function formatFallbackEnum(raw: string | null | undefined): string {
  if (!raw || !raw.trim()) return '-';
  const words = raw
    .trim()
    .toLowerCase()
    .split(/[_\s-]+/)
    .filter(Boolean);
  if (words.length === 0) return '-';
  return (
    words[0].charAt(0).toUpperCase() +
    words[0].slice(1) +
    (words.length > 1 ? ` ${words.slice(1).join(' ')}` : '')
  );
}

/** Status perjalanan (DeliveryTrip.status) */
export const LABEL_STATUS_TRIP: Record<string, LabelInfo> = {
  RENCANA: {
    label: 'Menunggu persetujuan',
    badgeClass: 'bg-[#FEF3C7] text-[#92400E] border-[#D97706]/35',
  },
  DISETUJUI: {
    label: 'Siap berangkat',
    badgeClass: 'bg-[#E7EFFF] text-[#3529BF] border-[#4737FF]/25',
  },
  BERJALAN: {
    label: 'Sedang mengantar',
    badgeClass: 'bg-[#FFEDD5] text-[#C2410C] border-[#F75C03]/30',
  },
  SELESAI: {
    label: 'Selesai',
    badgeClass: 'bg-[#ECFDF5] text-[#0F5132] border-[#159A68]/30',
  },
  DIBATALKAN: {
    label: 'Dibatalkan',
    badgeClass: 'bg-[#F1F3F8] text-[#4B5068] border-[#CBD5E1]',
  },
};

/** Status pengiriman pesanan (Delivery.statusDelivery) — pola soft badge + teks gelap WCAG AA */
export const LABEL_STATUS_DELIVERY: Record<string, LabelInfo> = {
  MENUNGGU_KONFIRMASI_ADMIN: {
    label: 'Perlu konfirmasi ongkir',
    badgeClass: 'bg-[#FEF3C7] text-[#92400E] border-[#D97706]/35',
  },
  MENUNGGU_PICKUP: {
    label: 'Menunggu diambil kurir',
    badgeClass: 'bg-[#DBEAFE] text-[#1E40AF] border-[#2563EB]/30',
  },
  DISIAPKAN: {
    label: 'Disiapkan',
    badgeClass: 'bg-[#E7EFFF] text-[#3529BF] border-[#4737FF]/25',
  },
  DALAM_PERJALANAN: {
    label: 'Sedang diantar',
    badgeClass: 'bg-[#FFEDD5] text-[#C2410C] border-[#F75C03]/30',
  },
  TERKIRIM: {
    label: 'Terkirim',
    badgeClass: 'bg-[#ECFDF5] text-[#0F5132] border-[#159A68]/30',
  },
  GAGAL_KIRIM: {
    label: 'Gagal kirim',
    badgeClass: 'bg-[#FEE2E2] text-[#B91C1C] border-[#E5484D]/40',
  },
  DIBATALKAN: {
    label: 'Dibatalkan',
    badgeClass: 'bg-[#F1F3F8] text-[#4B5068] border-[#CBD5E1]',
  },
};

/** Label tombol aksi transisi status pengiriman di tabel admin */
export const LABEL_AKSI_STATUS_DELIVERY: Record<string, string> = {
  DISIAPKAN: 'Tandai Disiapkan',
  DALAM_PERJALANAN: 'Mulai Antar',
  TERKIRIM: 'Tandai Terkirim',
  GAGAL_KIRIM: 'Tandai Gagal',
  DIBATALKAN: 'Batalkan',
};

/** Sumber jarak / rute (OSRM vs Haversine fallback) */
export const LABEL_SUMBER_RUTE: Record<string, LabelInfo> = {
  RUTE_ASLI: {
    label: 'Jarak via jalan',
    badgeClass: 'bg-[#E7EFFF] text-[#3529BF] border-[#D1CDFF]',
    tooltip: 'Jarak dan jalur dihitung mengikuti rute jalan raya sebenarnya.',
  },
  PERKIRAAN: {
    label: 'Estimasi garis lurus',
    badgeClass: 'bg-[#FEF3C7] text-[#92400E] border-[#D97706]/35',
    tooltip:
      'Layanan peta jalan tidak aktif atau sedang sibuk, sehingga jarak diperkirakan dari garis lurus dikalikan faktor jalan.',
  },
};

/** Pelaksana pengiriman */
export const LABEL_PELAKSANA: Record<string, LabelInfo> = {
  MOTOR_TOKO: {
    label: 'Kurir toko (motor)',
    badgeClass: 'bg-[#E7EFFF] text-[#3529BF] border-[#D1CDFF]',
  },
  PIHAK_KETIGA: {
    label: 'Kurir pihak ketiga',
    badgeClass: 'bg-[#FFF7ED] text-[#C2410C] border-[#FED7AA]',
  },
};

/** Metode pengiriman */
export const LABEL_METODE_DELIV: Record<string, LabelInfo> = {
  SAMEDAY: {
    label: 'Kirim hari ini',
    badgeClass: 'bg-[#E7EFFF] text-[#3529BF] border-[#D1CDFF]',
  },
  TERJADWAL: {
    label: 'Terjadwal',
    badgeClass: 'bg-[#F1F3F8] text-[#4B5068] border-[#CBD5E1]',
  },
  PIHAK_KETIGA: {
    label: 'Kurir pihak ketiga',
    badgeClass: 'bg-[#FFF7ED] text-[#C2410C] border-[#FED7AA]',
  },
};

/** Kode alasan dua perjalanan berdekatan tidak digabung */
export const LABEL_KODE_TIDAK_DIGABUNG: Record<string, LabelInfo> = {
  SLOT_BEDA_WAKTU: {
    label: 'Beda slot waktu',
    badgeClass: 'bg-[#FEF3C7] text-[#92400E] border-[#D97706]/35',
  },
  RANTAI_DINGIN: {
    label: 'Batas aman produk beku',
    badgeClass: 'bg-[#FEE2E2] text-[#B91C1C] border-[#E5484D]/40',
  },
  KAPASITAS: {
    label: 'Kapasitas motor penuh',
    badgeClass: 'bg-[#FEF3C7] text-[#92400E] border-[#D97706]/35',
  },
  MAKS_STOP: {
    label: 'Batas jumlah titik antar',
    badgeClass: 'bg-[#FEF3C7] text-[#92400E] border-[#D97706]/35',
  },
  TUNDA_TERLALU_LAMA: {
    label: 'Penundaan terlalu lama',
    badgeClass: 'bg-[#FEF3C7] text-[#92400E] border-[#D97706]/35',
  },
};

/** Alasan pengiriman tidak masuk jadwal otomatis */
export const INFO_TIDAK_TERJADWAL: Record<
  string,
  { judul: string; penjelasan: string; saran: string }
> = {
  KOORDINAT_KOSONG: {
    judul: 'Titik lokasi belum lengkap',
    penjelasan: 'Alamat tujuan belum memiliki titik lokasi peta yang valid.',
    saran: 'Lengkapi titik lokasi pengiriman lalu susun rencana ulang.',
  },
  KAPASITAS_TERLAMPAUI: {
    judul: 'Muatan melebihi kapasitas motor',
    penjelasan:
      'Berat atau volume satu pesanan ini melebihi batas angkut satu motor toko.',
    saran: 'Gunakan kurir pihak ketiga atau pecah pengiriman.',
  },
  RANTAI_DINGIN: {
    judul: 'Waktu tempuh terlalu lama untuk produk beku',
    penjelasan:
      'Waktu tempuh langsung dari toko melewati batas aman rantai dingin.',
    saran: 'Gunakan pengiriman berpendingin atau kurir pihak ketiga.',
  },
  SLOT_TIDAK_TERPENUHI: {
    judul: 'Slot waktu pelanggan tidak terkejar',
    penjelasan:
      'Jadwal kurir yang tersedia tidak sempat tiba sebelum batas akhir slot pelanggan.',
    saran: 'Hubungi pelanggan untuk penyesuaian slot atau atur lewat rute manual.',
  },
  DITUNDA_BATAS_PERENCANAAN: {
    judul: 'Antre untuk perencanaan berikutnya',
    penjelasan:
      'Jumlah pesanan melebihi batas maksimal titik dalam sekali penyusunan rencana.',
    saran:
      'Setujui rencana saat ini terlebih dahulu, lalu jalankan rencana ulang.',
  },
};

/** Rentang jam kalibrasi perkiraan tiba */
export const LABEL_BUCKET_JAM: Record<string, string> = {
  PAGI: 'Pagi (05.00 - 09.59 WIB)',
  SIANG: 'Siang (10.00 - 15.59 WIB)',
  SORE: 'Sore (16.00 - 19.59 WIB)',
  MALAM: 'Malam (20.00 - 04.59 WIB)',
};

export function getTripStatusInfo(status: string | null | undefined): LabelInfo {
  const key = (status ?? '').trim().toUpperCase();
  return (
    LABEL_STATUS_TRIP[key] ?? {
      label: formatFallbackEnum(status),
      badgeClass: DEFAULT_BADGE_CLASS,
    }
  );
}

export function getDeliveryStatusInfo(
  status: string | null | undefined
): LabelInfo {
  const key = (status ?? '').trim().toUpperCase();
  return (
    LABEL_STATUS_DELIVERY[key] ?? {
      label: formatFallbackEnum(status),
      badgeClass: DEFAULT_BADGE_CLASS,
    }
  );
}

export function getDeliveryNextActionLabel(nextStatus: string): string {
  const key = nextStatus.trim().toUpperCase();
  return LABEL_AKSI_STATUS_DELIVERY[key] ?? getDeliveryStatusInfo(key).label;
}

export function getSumberRuteInfo(sumber: string | null | undefined): LabelInfo {
  const key = (sumber ?? '').trim().toUpperCase();
  return (
    LABEL_SUMBER_RUTE[key] ?? {
      label: formatFallbackEnum(sumber),
      badgeClass: DEFAULT_BADGE_CLASS,
    }
  );
}

export function getPelaksanaInfo(
  pelaksana: string | null | undefined
): LabelInfo {
  const key = (pelaksana ?? '').trim().toUpperCase();
  return (
    LABEL_PELAKSANA[key] ?? {
      label: formatFallbackEnum(pelaksana),
      badgeClass: DEFAULT_BADGE_CLASS,
    }
  );
}

export function getMetodeDelivInfo(
  metode: string | null | undefined
): LabelInfo {
  const key = (metode ?? '').trim().toUpperCase();
  return (
    LABEL_METODE_DELIV[key] ?? {
      label: formatFallbackEnum(metode),
      badgeClass: DEFAULT_BADGE_CLASS,
    }
  );
}

export function getKodeTidakDigabungInfo(
  kode: string | null | undefined
): LabelInfo {
  const key = (kode ?? '').trim().toUpperCase();
  return (
    LABEL_KODE_TIDAK_DIGABUNG[key] ?? {
      label: formatFallbackEnum(kode),
      badgeClass: DEFAULT_BADGE_CLASS,
    }
  );
}

export function getBucketJamLabel(bucket: string | null | undefined): string {
  const key = (bucket ?? '').trim().toUpperCase();
  return LABEL_BUCKET_JAM[key] ?? formatFallbackEnum(bucket);
}
