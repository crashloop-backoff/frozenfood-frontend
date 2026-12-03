export type TipeAkun = 'B2C' | 'B2B' | 'ADMIN';

// === AUTH DTO ===
export interface LoginRequest {
  email: string;
  password: string;
}

export interface RegisterRequest {
  nama: string;
  email: string;
  password: string;
  noTelp: string;
  alamat: string;
  tipeAkun: 'B2C' | 'B2B';
}

export interface AuthResponse {
  idUser: string;
  token: string;
  nama: string;
  email: string;
  tipeAkun: TipeAkun;
}

export interface TieringPriceItem {
  idTiering: string;
  minQty: number;
  maxQty: number;
  hargaPerUnit: number;
}

export interface BatchCatalogItem {
  idProdBatch: string;
  stokOnline: number;
  tanggalExp: string;
  sisaHariExpired: number;
  hargaEfektif: number;
  diskonPersen: number;
  isDeal: boolean;
  labelDeal: string | null;
}

// === PRODUK (KATALOG & CRUD) DTO ===
export interface ProductCatalogResponse {
  idProduk: string;
  namaProduk: string;
  deskripsiProduk: string;
  kategori: string;
  hargaEceran: number;
  berat: number;
  volume: number;
  gambar: string | null;
  isActive: boolean;
  totalStock?: number;
  totalStokOnline?: number;
  isClearance?: boolean;
  stokClearance?: number;
  hargaClearance?: number | null;
  hargaSetelahDiskon?: number | null;
  diskonPersen?: number;
  sisaHariExpired?: number | null;
  tipeDeal?: 'CLEARANCE' | 'FEFO_DEAL' | 'PROMO_BATCH' | string | null;
  labelDeal?: string | null;
  nearestExpDate?: string | null;
  tieringPrices?: TieringPriceItem[];
  activeBatches?: BatchCatalogItem[];
  createdAt?: string;
  updatedAt?: string;
}

// DTO produk khusus Admin (/api/admin/products) yang memuat hargaModal, hargaBeli, & keuntungan (tidak ada di katalog publik)
export interface AdminProductResponse extends ProductCatalogResponse {
  hargaBeli?: number | null;
  hargaModal?: number | null;
  keuntungan?: number | null;
}

export interface ExpiryAlertResponse {
  idAlert: string;
  idProdBatch: string;
  idProduk: string;
  namaProduk: string;
  tanggalExp: string;
  stokOnline: number;
  hargaEceran: number;
  hargaOverride: number | null;
  diskon: number | null;
  pesan: string;
  isResolved: boolean;
  createdAt: string;
}

// === INVENTORI BATCH FEFO DTO ===
export interface ProductBatchRequest {
  productId: string;
  stokAwal: number;
  tanggalExp: string;
  hargaOverride?: number | null;
  diskon?: number | null;
  hargaModal?: number | null;
}

export interface ProductBatchUpdateRequest {
  stokAwal?: number;
  stokOnline?: number;
  tanggalExp?: string;
  hargaOverride?: number | null;
  diskon?: number | null;
  hargaModal?: number | null;
}

export interface ProductBatchResponse {
  idProdBatch: string;
  productId: string;
  namaProduk: string;
  stokAwal: number;
  stokOnline: number;
  tanggalExp: string;
  hargaOverride: number | null;
  diskon: number | null;
  hargaModal?: number | null;
}

// === PELANGGAN (PROFIL & ADMIN CUSTOMER) DTO ===
export interface CustomerResponse {
  idUser: string;
  nama: string;
  email: string;
  noTelp: string;
  alamat: string;
  tipeAkun: TipeAkun;
  fotoProfil: string | null;
  createdAt: string | null;
  updatedAt: string | null;
  token?: string | null;
}

export interface CustomerUpdateRequest {
  nama?: string;
  email?: string;
  noTelp?: string;
  alamat?: string;
  passwordBaru?: string;
}

export interface ProductUpsertRequest {
  namaProduk: string;
  deskripsiProduk?: string;
  kategori: string;
  hargaEceran: number;
  hargaBeli?: number;
  hargaModal?: number | null;
  berat: number;
  volume?: number;
  gambar?: string | null;
  isActive?: boolean;
}

// === PESANAN ECERAN (B2C) DTO ===
export interface CreateRetailOrderRequest {
  idUser: string;
  items: {
    idProduk: string;
    quantity: number;
  }[];
  catatan?: string;
}

export interface OrderItemResponse {
  idOrderItem: string;
  idProduk: string;
  namaProduk: string;
  idProdBatch: string;
  quantity: number;
  hargaAsli?: number;
  hargaSatuanSnapshot: number;
  diskonPersen?: number;
  keteranganPromo?: string;
  subtotalItem: number;
}

export interface OrderResponse {
  idOrder: string;
  idUser: string;
  tipeOrder: 'B2C' | 'B2B';
  status: string;
  ongkir: number;
  totalTagihan: number;
  catatan: string | null;
  items: OrderItemResponse[];
  createdAt: string | null;
}

// === PENGIRIMAN (SMART DELIVERY) DTO ===
export type StatusDeliveryType =
  | 'MENUNGGU_KONFIRMASI_ADMIN'
  | 'MENUNGGU_PICKUP'
  | 'DISIAPKAN'
  | 'DALAM_PERJALANAN'
  | 'TERKIRIM'
  | 'GAGAL_KIRIM'
  | 'DIBATALKAN';

export interface DeliveryEstimateRequest {
  latitudeTujuan: number;
  longitudeTujuan: number;
  idOrder?: string;
  items?: {
    idProduk: string;
    quantity: number;
  }[];
}

export interface DeliveryEstimateResponse {
  jarakKm: number;
  sumberJarak: 'RUTE_ASLI' | 'PERKIRAAN';
  jarakDibulatkanKm: number;
  pelaksana: 'MOTOR_TOKO' | 'PIHAK_KETIGA';
  perluKonfirmasiAdmin: boolean;
  ongkir: number;
  ongkirBersifatEstimasi: boolean;
  jadwalHariIni: boolean;
  estimasiTiba: string;
  menitPerjalanan: number;
  beratMuatanKg: number;
  volumeMuatanLiter: number;
  alasan: string[];
  alasanMode?: string | null;
  peringatan: string[];
}

export interface CreateDeliveryRequest {
  idOrder: string;
  alamatTujuan: string;
  latitudeTujuan: number;
  longitudeTujuan: number;
  slotMulai?: string;
  slotSelesai?: string;
}

export interface DeliveryResponse {
  idDelivery: string;
  idOrder: string;
  alamatTujuan: string;
  jarak: number;
  metodeDeliv: 'SAMEDAY' | 'TERJADWAL' | 'PIHAK_KETIGA';
  statusDelivery: string;
  createdAt: string;
  updatedAt: string;
  pelaksana: string;
  ongkir: number;
  sumberJarak: string | null;
  estimasiTiba: string | null;
  namaPengantar: string | null;
  alasanKeputusan: string | null;
  latitudeTujuan: number | null;
  longitudeTujuan: number | null;
  alasanMode?: string | null;
}

export interface KoordinatTitik {
  latitude: number;
  longitude: number;
}

export interface GarisRute {
  type: 'LineString';
  coordinates: number[][];
}

export interface StopKurir {
  urutan: number;
  idDelivery: string;
  idOrder: string;
  alamatTujuan: string;
  latitude: number;
  longitude: number;
  jarakDariSebelumnyaKm: number;
  menitDariBerangkat: number;
  estimasiTiba: string;
}

export interface PerjalananKurir {
  perjalananKe: number;
  berangkatPerkiraan: string;
  pulangPerkiraan: string;
  totalJarakKm: number;
  totalMenit: number;
  beratMuatanKg: number;
  volumeMuatanLiter: number;
  melanggarRantaiDingin: boolean;
  garisRute: GarisRute | null;
  stops: StopKurir[];
}

export interface RuteKurirRequest {
  idDeliveries: string[];
}

export interface RuteKurirResponse {
  toko: KoordinatTitik;
  sumberRute: 'RUTE_ASLI' | 'PERKIRAAN';
  perjalanan: PerjalananKurir[];
  peringatan: string[];
}

// === SMART DELIVERY: TRIP, RENCANA OTOMATIS, METRIK & KALIBRASI (B1-B3) ===
export type TripStatusType =
  | 'RENCANA'
  | 'DISETUJUI'
  | 'BERJALAN'
  | 'SELESAI'
  | 'DIBATALKAN';

export type AlasanTidakTerjadwalType =
  | 'KOORDINAT_KOSONG'
  | 'KAPASITAS_TERLAMPAUI'
  | 'RANTAI_DINGIN'
  | 'SLOT_TIDAK_TERPENUHI'
  | 'DITUNDA_BATAS_PERENCANAAN';

export interface StopTrip {
  idDelivery: string;
  idOrder: string | null;
  urutanStop: number | null;
  statusDelivery: string;
  alamatTujuan: string;
  latitudeTujuan: number | null;
  longitudeTujuan: number | null;
  jarakRuasKm: number | null;
  menitEstimasiRuas: number | null;
  estimasiTiba: string | null;
  aktualTiba: string | null;
  slotMulai: string | null;
  slotSelesai: string | null;
  prioritas: number;
}

export type KodeAlasanTidakDigabungType =
  | 'SLOT_BEDA_WAKTU'
  | 'RANTAI_DINGIN'
  | 'KAPASITAS'
  | 'MAKS_STOP'
  | 'TUNDA_TERLALU_LAMA';

export interface AlasanTidakDigabung {
  idTripA: string;
  idTripB: string;
  kode: KodeAlasanTidakDigabungType | string;
  pesan: string;
}

export interface TripPengiriman {
  idTrip: string;
  nomorKurir: number;
  status: TripStatusType;
  berangkatPerkiraan: string | null;
  pulangPerkiraan: string | null;
  berangkatAktual: string | null;
  selesaiAktual: string | null;
  totalJarakKm: number | null;
  totalMenit: number | null;
  bebanKg: number | null;
  bebanLiter: number | null;
  sumberRute: 'RUTE_ASLI' | 'PERKIRAAN' | null;
  kmBaselineIndividual: number | null;
  kmBaselineUrutanMasuk: number | null;
  garisRute?: GarisRute | null;
  garisRuteJson?: string | null;
  dibuatPada: string | null;
  disetujuiOleh: string | null;
  disetujuiPada: string | null;
  stops: StopTrip[];
  peringatan: string[];
  alasanTidakDigabung?: AlasanTidakDigabung[];
}

export interface TidakTerjadwal {
  idDelivery: string;
  idOrder?: string | null;
  alasan: AlasanTidakTerjadwalType | string;
  keterangan?: string;
}

export interface RingkasanRencana {
  jumlahTrip: number;
  jumlahPengiriman: number;
  kmOptimasi: number;
  kmBaselineIndividual: number;
  kmBaselineUrutanMasuk: number;
  persenHemat: number;
}

export interface RencanaOtomatisResponse {
  trips: TripPengiriman[];
  tidakTerjadwal: TidakTerjadwal[];
  peringatan: string[];
  ringkasan: RingkasanRencana;
  alasanTidakDigabung?: AlasanTidakDigabung[];
}

export interface SetujuiSemuaResponse {
  jumlahDisetujui: number;
  trips: TripPengiriman[];
  peringatan: string[];
}

export interface SimulasiRantaiDinginItem {
  batasMenit: number;
  jumlahTrip: number;
  totalKm: number;
  paparanMaksMenit: number;
  jumlahTidakTerjadwal: number;
}

export interface KalibrasiBucket {
  bucket: 'PAGI' | 'SIANG' | 'SORE' | 'MALAM' | string;
  faktor: number;
  jumlahSampel: number;
  diperbaruiPada: string | null;
}

export interface DeliverySlot {
  slotMulai: string;
  slotSelesai: string;
  label: string;
  kapasitas: number;
  terpakai: number;
  sisaKuota: number;
  tersedia: boolean;
  alasanTidakTersedia: string | null;
}

export interface DeliverySelesaiResponse {
  idDelivery: string;
  statusDelivery: string;
  aktualTiba: string | null;
  idTrip: string;
  statusTrip: TripStatusType | string;
  selesaiAktualTrip: string | null;
  stops: StopTrip[];
  peringatan: string[];
}

export interface DeliveryTrackingResponse {
  statusDelivery: string;
  jenisKurir: string | null;
  slotMulai: string | null;
  slotSelesai: string | null;
  estimasiTiba: string | null;
  urutanStop: number | null;
  jumlahStopSebelumnya: number | null;
  aktualTiba: string | null;
  sumberRute: 'RUTE_ASLI' | 'PERKIRAAN' | string | null;
}

export interface MetrikPengiriman {
  periode: {
    dari: string;
    sampai: string;
  };
  jumlahTrip: number;
  jumlahPengiriman: number;
  kmOptimasi: number;
  kmBaselineIndividual: number;
  kmBaselineUrutanMasuk: number;
  persenHematVsIndividual: number | null;
  persenHematVsUrutanMasuk: number | null;
  menitRataRataPerPengiriman: number;
  tepatWaktuPersen: number | null;
  pelanggaranRantaiDinginTrip: number;
  maeEtaMenit: number;
  kalibrasi: {
    bucket: string;
    faktor: number;
    sampel: number;
  }[];
  perHari: {
    tanggal: string;
    trip: number;
    km: number;
    kmBaseline: number;
    tepatWaktuPersen: number | null;
  }[];
  rencana: {
    jumlahTrip: number;
    jumlahPengiriman: number;
    kmOptimasi: number;
    kmBaselineIndividual: number;
    kmBaselineUrutanMasuk: number;
    persenHematVsIndividual: number | null;
    persenHematVsUrutanMasuk: number | null;
  };
}

export interface DeliveryListResponse {
  content: DeliveryResponse[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
}

export interface AdminConfirmDeliveryRequest {
  ongkir: number;
  namaPengantar: string;
}

export interface UpdatePengantarRequest {
  namaPengantar: string;
}

// === PEMBAYARAN DTO ===
export interface CreatePaymentRequest {
  idOrder: string;
  metodePay: string;
}

export interface PaymentResponse {
  idPayment: string;
  idOrder: string;
  gatewayRef: string;
  midtransOrderId?: string | null;
  metodePay: string;
  jumlah: number;
  status: string;
  paidAt: string | null;
  expiredAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface SnapTokenResponse {
  idPayment: string;
  midtransOrderId: string;
  jumlah: number;
  token: string;
  redirectUrl: string | null;
}

// === LAPORAN (ADMIN) DTO ===
export interface ReportResponse {
  periodeMulai: string;
  periodeAkhir: string;
  totalOmzet: number;
  jumlahTransaksiLunas: number;
  rataRataTransaksi: number;
  totalOmzetB2C: number;
  totalOmzetB2B: number;
  hppTotal?: number;
  labaKotor?: number;
  marginPersen?: number | null;
  jumlahItemTanpaModal?: number;
  modalEstimasi?: boolean;
}

export interface ProdukTerlarisItem {
  idProduk: string;
  namaProduk: string;
  totalUnitTerjual: number;
  totalPenjualan: number;
  labaKotor?: number | null;
  marginPersen?: number | null;
}

export interface LaporanPenjualanResponse {
  periodeMulai: string;
  periodeAkhir: string;
  jumlahPesanan: number;
  totalUnitTerjual: number;
  jumlahPesananB2C: number;
  jumlahPesananB2B: number;
  unitTerjualB2C: number;
  unitTerjualB2B: number;
  produkTerlaris: ProdukTerlarisItem[];
}

export interface OmzetHarianItem {
  tanggal: string;
  omzetBersih: number;
  jumlahTransaksi: number;
  omzetB2C: number;
  omzetB2B: number;
  unitTerjual: number;
  labaKotor?: number;
}

export interface OmzetHarianResponse {
  periode: {
    dari: string;
    sampai: string;
  };
  harian: OmzetHarianItem[];
}