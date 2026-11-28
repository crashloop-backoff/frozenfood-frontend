'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/axios';
import type {
  DeliverySelesaiResponse,
  DeliverySlot,
  DeliveryTrackingResponse,
  KalibrasiBucket,
  MetrikPengiriman,
  RencanaOtomatisResponse,
  SetujuiSemuaResponse,
  SimulasiRantaiDinginItem,
  TripPengiriman,
} from '@/types/api';

function getTodayWibYmd(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

export const DELIVERY_PLANNING_KEYS = {
  tripsAll: ['admin-delivery-trips'] as const,
  trips: (status?: string, tanggal?: string) =>
    ['admin-delivery-trips', status ?? 'ALL', tanggal ?? 'ALL'] as const,
  metrikAll: ['admin-delivery-metrik'] as const,
  metrik: (dari?: string, sampai?: string) =>
    ['admin-delivery-metrik', dari ?? 'DEFAULT', sampai ?? 'DEFAULT'] as const,
  kalibrasi: ['admin-delivery-kalibrasi'] as const,
  slotsAll: ['delivery-slots'] as const,
  slots: (tanggal?: string) => ['delivery-slots', tanggal ?? 'TODAY'] as const,
  trackingAll: ['delivery-tracking'] as const,
  tracking: (idDelivery?: string | null) =>
    ['delivery-tracking', idDelivery ?? 'NONE'] as const,
};

export interface UseTripsOptions {
  refetchInterval?:
    | number
    | false
    | ((data: TripPengiriman[] | undefined) => number | false);
  refetchIntervalInBackground?: boolean;
  enabled?: boolean;
}

export function useTrips(
  status?: string,
  tanggal?: string,
  options?: UseTripsOptions
) {
  const refetchIntervalOption = options?.refetchInterval;
  return useQuery<TripPengiriman[]>({
    queryKey: DELIVERY_PLANNING_KEYS.trips(status, tanggal),
    queryFn: async () => {
      const params: Record<string, string> = {};
      if (status && status !== 'ALL') {
        params.status = status;
      }
      if (tanggal === 'TODAY_WIB') {
        params.tanggal = getTodayWibYmd();
      } else if (tanggal) {
        params.tanggal = tanggal;
      }
      const res = await api.get<TripPengiriman[]>('/api/deliveries/trips', {
        params,
      });
      return res.data;
    },
    enabled: options?.enabled ?? true,
    refetchInterval:
      typeof refetchIntervalOption === 'function'
        ? (query) => refetchIntervalOption(query.state.data)
        : (refetchIntervalOption ?? false),
    refetchIntervalInBackground: options?.refetchIntervalInBackground ?? false,
  });
}

export function useRencanaOtomatis() {
  const queryClient = useQueryClient();
  return useMutation<RencanaOtomatisResponse, unknown, void>({
    mutationFn: async () => {
      const res = await api.post<RencanaOtomatisResponse>(
        '/api/deliveries/rencana-otomatis'
      );
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: DELIVERY_PLANNING_KEYS.tripsAll });
      queryClient.invalidateQueries({ queryKey: DELIVERY_PLANNING_KEYS.metrikAll });
      queryClient.invalidateQueries({ queryKey: ['admin-deliveries-rute-candidates'] });
    },
  });
}

export function useSimulasiRantaiDingin() {
  return useMutation<SimulasiRantaiDinginItem[], unknown, string>({
    mutationFn: async (batasMenit: string) => {
      const res = await api.get<SimulasiRantaiDinginItem[]>(
        '/api/deliveries/rencana-otomatis/simulasi',
        {
          params: { batasMenit },
        }
      );
      return res.data;
    },
  });
}

export function useSetujuiTrip() {
  const queryClient = useQueryClient();
  return useMutation<TripPengiriman, unknown, string>({
    mutationFn: async (idTrip: string) => {
      const res = await api.post<TripPengiriman>(
        `/api/deliveries/trips/${idTrip}/setujui`
      );
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: DELIVERY_PLANNING_KEYS.tripsAll });
      queryClient.invalidateQueries({ queryKey: DELIVERY_PLANNING_KEYS.metrikAll });
    },
  });
}

export function useSetujuiSemua() {
  const queryClient = useQueryClient();
  return useMutation<SetujuiSemuaResponse, unknown, void>({
    mutationFn: async () => {
      const res = await api.post<SetujuiSemuaResponse>(
        '/api/deliveries/rencana-otomatis/setujui-semua'
      );
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: DELIVERY_PLANNING_KEYS.tripsAll });
      queryClient.invalidateQueries({ queryKey: DELIVERY_PLANNING_KEYS.metrikAll });
    },
  });
}

export function useBatalkanTrip() {
  const queryClient = useQueryClient();
  return useMutation<TripPengiriman, unknown, string>({
    mutationFn: async (idTrip: string) => {
      const res = await api.post<TripPengiriman>(
        `/api/deliveries/trips/${idTrip}/batalkan`
      );
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: DELIVERY_PLANNING_KEYS.tripsAll });
      queryClient.invalidateQueries({ queryKey: DELIVERY_PLANNING_KEYS.metrikAll });
      queryClient.invalidateQueries({ queryKey: ['admin-deliveries-rute-candidates'] });
    },
  });
}

export function useMetrikPengiriman(dari?: string, sampai?: string) {
  return useQuery<MetrikPengiriman>({
    queryKey: DELIVERY_PLANNING_KEYS.metrik(dari, sampai),
    queryFn: async () => {
      const params: Record<string, string> = {};
      if (dari) params.dari = dari;
      if (sampai) params.sampai = sampai;
      const res = await api.get<MetrikPengiriman>('/api/deliveries/metrik', {
        params,
      });
      return res.data;
    },
  });
}

export function useKalibrasi() {
  return useQuery<KalibrasiBucket[]>({
    queryKey: DELIVERY_PLANNING_KEYS.kalibrasi,
    queryFn: async () => {
      const res = await api.get<KalibrasiBucket[]>('/api/deliveries/kalibrasi');
      return res.data;
    },
  });
}

export function useHitungUlangKalibrasi() {
  const queryClient = useQueryClient();
  return useMutation<KalibrasiBucket[], unknown, void>({
    mutationFn: async () => {
      const res = await api.post<KalibrasiBucket[]>(
        '/api/deliveries/kalibrasi/hitung-ulang'
      );
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: DELIVERY_PLANNING_KEYS.kalibrasi });
      queryClient.invalidateQueries({ queryKey: DELIVERY_PLANNING_KEYS.metrikAll });
    },
  });
}

export function useMulaiTrip() {
  const queryClient = useQueryClient();
  return useMutation<TripPengiriman, unknown, string>({
    mutationFn: async (idTrip: string) => {
      const res = await api.post<TripPengiriman>(
        `/api/deliveries/trips/${idTrip}/mulai`
      );
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: DELIVERY_PLANNING_KEYS.tripsAll });
      queryClient.invalidateQueries({ queryKey: DELIVERY_PLANNING_KEYS.metrikAll });
    },
  });
}

export function useSelesaikanDelivery() {
  const queryClient = useQueryClient();
  return useMutation<DeliverySelesaiResponse, unknown, string>({
    mutationFn: async (idDelivery: string) => {
      const res = await api.post<DeliverySelesaiResponse>(
        `/api/deliveries/${idDelivery}/selesai`
      );
      return res.data;
    },
    onSuccess: (_data, idDelivery) => {
      queryClient.invalidateQueries({ queryKey: DELIVERY_PLANNING_KEYS.tripsAll });
      queryClient.invalidateQueries({ queryKey: DELIVERY_PLANNING_KEYS.metrikAll });
      queryClient.invalidateQueries({ queryKey: DELIVERY_PLANNING_KEYS.kalibrasi });
      queryClient.invalidateQueries({
        queryKey: DELIVERY_PLANNING_KEYS.tracking(idDelivery),
      });
    },
  });
}

export function useDeliverySlots(tanggal?: string, enabled = true) {
  return useQuery<DeliverySlot[]>({
    queryKey: DELIVERY_PLANNING_KEYS.slots(tanggal),
    queryFn: async () => {
      const params: Record<string, string> = {};
      if (tanggal) {
        params.tanggal = tanggal;
      }
      const res = await api.get<DeliverySlot[]>('/api/deliveries/slot', {
        params,
      });
      return res.data;
    },
    enabled,
    staleTime: 30_000,
    retry: false,
  });
}

export function useDeliveryTracking(
  idDelivery?: string | null,
  enabled = true
) {
  return useQuery<DeliveryTrackingResponse>({
    queryKey: DELIVERY_PLANNING_KEYS.tracking(idDelivery),
    queryFn: async () => {
      const res = await api.get<DeliveryTrackingResponse>(
        `/api/deliveries/${idDelivery}/tracking`
      );
      return res.data;
    },
    enabled: Boolean(idDelivery) && enabled,
    retry: false,
    refetchInterval: (query) =>
      query.state.data?.statusDelivery === 'DALAM_PERJALANAN' ? 60_000 : false,
    refetchIntervalInBackground: false,
  });
}
