import { NextResponse } from 'next/server';

interface NominatimAddress {
  road?: string;
  pedestrian?: string;
  footway?: string;
  residential?: string;
  path?: string;
  house_number?: string;
  amenity?: string;
  building?: string;
  shop?: string;
  tourism?: string;
  leisure?: string;
  village?: string;
  suburb?: string;
  quarter?: string;
  neighbourhood?: string;
  hamlet?: string;
  city_district?: string;
  subdistrict?: string;
  district?: string;
  municipality?: string;
  county?: string;
  regency?: string;
  city?: string;
  town?: string;
  state?: string;
  region?: string;
  postcode?: string;
}

interface NominatimReverseResponse {
  name?: string;
  display_name?: string;
  address?: NominatimAddress;
  error?: string;
}

interface ReverseGeocodeResult {
  alamat: string;
  ringkas: string;
}

interface CacheEntry extends ReverseGeocodeResult {
  expiresAt: number;
}

const CACHE_TTL_MS = 24 * 60 * 60 * 1000; // 24 jam
const MAX_CACHE_ENTRIES = 500;
const NOMINATIM_TIMEOUT_MS = 4000;
const NOMINATIM_USER_AGENT =
  'LezzatFrozenFood/1.0 (checkout-reverse-geocode)';

const reverseGeocodeCache = new Map<string, CacheEntry>();

function cleanPart(val: string | undefined | null): string {
  return typeof val === 'string' ? val.trim().replace(/\s+/g, ' ') : '';
}

function pushUniquePart(target: string[], raw: string | undefined | null) {
  const cleaned = cleanPart(raw);
  if (!cleaned) return;
  const normalized = cleaned.toLowerCase();
  const alreadyExists = target.some((existing) => {
    const existingNorm = existing.toLowerCase();
    return existingNorm === normalized;
  });
  if (!alreadyExists) {
    target.push(cleaned);
  }
}

function formatIndonesianAddress(
  data: NominatimReverseResponse
): ReverseGeocodeResult | null {
  const addr = data.address ?? {};

  const roadBase =
    cleanPart(addr.road) ||
    cleanPart(addr.pedestrian) ||
    cleanPart(addr.residential) ||
    cleanPart(addr.footway) ||
    cleanPart(addr.path);
  const houseNumber = cleanPart(addr.house_number);

  let streetLine = '';
  if (roadBase) {
    if (houseNumber) {
      streetLine = /^no\.?\s/i.test(houseNumber)
        ? `${roadBase} ${houseNumber}`
        : `${roadBase} No. ${houseNumber}`;
    } else {
      streetLine = roadBase;
    }
  } else {
    streetLine =
      cleanPart(addr.amenity) ||
      cleanPart(addr.building) ||
      cleanPart(addr.shop) ||
      cleanPart(addr.tourism) ||
      cleanPart(addr.leisure) ||
      cleanPart(data.name);
  }

  const kelurahan =
    cleanPart(addr.village) ||
    cleanPart(addr.suburb) ||
    cleanPart(addr.quarter) ||
    cleanPart(addr.neighbourhood) ||
    cleanPart(addr.hamlet);

  const kotaUtama =
    cleanPart(addr.city) || cleanPart(addr.town) || cleanPart(addr.regency);
  const county = cleanPart(addr.county);

  // Di Indonesia, Nominatim sering menaruh kecamatan di city_district/municipality
  // dan kabupaten di county (bila city/town kosong).
  const kecamatan =
    cleanPart(addr.city_district) ||
    cleanPart(addr.subdistrict) ||
    cleanPart(addr.district) ||
    cleanPart(addr.municipality) ||
    (kotaUtama && county && kotaUtama.toLowerCase() !== county.toLowerCase()
      ? county
      : '');

  const kotaAtauKabupaten = kotaUtama || county;
  const provinsi = cleanPart(addr.state) || cleanPart(addr.region);
  const kodePos = cleanPart(addr.postcode);

  const locationParts: string[] = [];
  pushUniquePart(locationParts, streetLine);
  pushUniquePart(locationParts, kelurahan);
  pushUniquePart(locationParts, kecamatan);
  pushUniquePart(locationParts, kotaAtauKabupaten);
  pushUniquePart(locationParts, provinsi);

  const fallbackDisplayName = cleanPart(data.display_name);
  let alamat = '';
  if (locationParts.length > 0) {
    const fullParts = [...locationParts];
    pushUniquePart(fullParts, kodePos);
    alamat = fullParts.join(', ');
  } else {
    alamat = fallbackDisplayName || kodePos;
  }

  if (!alamat) return null;

  const shortParts: string[] = [];
  pushUniquePart(shortParts, roadBase || streetLine);
  pushUniquePart(shortParts, kelurahan);
  if (shortParts.length < 2) {
    pushUniquePart(shortParts, kecamatan);
  }
  pushUniquePart(shortParts, kotaAtauKabupaten);

  const ringkas =
    shortParts.length > 0
      ? shortParts.slice(0, 3).join(', ')
      : alamat
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
          .slice(0, 3)
          .join(', ');

  return { alamat, ringkas };
}

function readCache(key: string): ReverseGeocodeResult | null {
  const entry = reverseGeocodeCache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    reverseGeocodeCache.delete(key);
    return null;
  }
  return { alamat: entry.alamat, ringkas: entry.ringkas };
}

function writeCache(key: string, value: ReverseGeocodeResult): void {
  if (reverseGeocodeCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = reverseGeocodeCache.keys().next().value;
    if (oldestKey !== undefined) {
      reverseGeocodeCache.delete(oldestKey);
    }
  }
  reverseGeocodeCache.set(key, {
    ...value,
    expiresAt: Date.now() + CACHE_TTL_MS,
  });
}

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const latRaw = searchParams.get('lat');
    const lngRaw = searchParams.get('lng');

    if (
      latRaw === null ||
      lngRaw === null ||
      latRaw.trim() === '' ||
      lngRaw.trim() === ''
    ) {
      return NextResponse.json(
        { message: 'Parameter koordinat lat dan lng wajib diisi.' },
        { status: 400 }
      );
    }

    const lat = Number(latRaw);
    const lng = Number(lngRaw);

    if (
      !Number.isFinite(lat) ||
      !Number.isFinite(lng) ||
      lat < -90 ||
      lat > 90 ||
      lng < -180 ||
      lng > 180
    ) {
      return NextResponse.json(
        { message: 'Koordinat lat atau lng tidak valid.' },
        { status: 400 }
      );
    }

    const cacheKey = `${lat.toFixed(4)},${lng.toFixed(4)}`;
    const cached = readCache(cacheKey);
    if (cached) {
      return NextResponse.json(cached);
    }

    const nominatimUrl = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(
      lat.toString()
    )}&lon=${encodeURIComponent(lng.toString())}&accept-language=id&addressdetails=1`;

    const response = await fetch(nominatimUrl, {
      method: 'GET',
      headers: {
        'User-Agent': NOMINATIM_USER_AGENT,
        Accept: 'application/json',
        'Accept-Language': 'id,en;q=0.5',
      },
      cache: 'no-store',
      signal: AbortSignal.timeout(NOMINATIM_TIMEOUT_MS),
    });

    if (!response.ok) {
      return NextResponse.json(
        { message: 'Layanan pencarian alamat sedang tidak tersedia.' },
        { status: 502 }
      );
    }

    const data = (await response.json()) as NominatimReverseResponse;
    if (!data || data.error) {
      return NextResponse.json(
        { message: 'Alamat tidak ditemukan untuk titik lokasi tersebut.' },
        { status: 404 }
      );
    }

    const formatted = formatIndonesianAddress(data);
    if (!formatted) {
      return NextResponse.json(
        { message: 'Alamat tidak ditemukan untuk titik lokasi tersebut.' },
        { status: 404 }
      );
    }

    writeCache(cacheKey, formatted);
    return NextResponse.json(formatted);
  } catch (error) {
    const isTimeout =
      error instanceof Error &&
      (error.name === 'TimeoutError' || error.name === 'AbortError');
    return NextResponse.json(
      {
        message: isTimeout
          ? 'Pencarian alamat melebihi batas waktu.'
          : 'Gagal mengambil alamat otomatis dari titik peta.',
      },
      { status: isTimeout ? 504 : 502 }
    );
  }
}
