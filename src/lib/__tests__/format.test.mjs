import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  formatRupiah,
  formatAngka,
  formatDesimal,
  formatTanggal,
  formatWaktu,
  formatTanggalWaktuWib,
} from '../format.ts';

describe('formatRupiah', () => {
  it('memformat nol dengan tepat', () => {
    assert.equal(formatRupiah(0), 'Rp 0');
    assert.equal(formatRupiah(-0), 'Rp 0');
    assert.equal(formatRupiah(-0.4), 'Rp 0');
  });

  it('memformat angka di bawah seribu tanpa pemisah ribuan', () => {
    assert.equal(formatRupiah(999), 'Rp 999');
  });

  it('memformat angka ribuan dan jutaan dengan pemisah titik dan satu spasi biasa', () => {
    assert.equal(formatRupiah(1000), 'Rp 1.000');
    assert.equal(formatRupiah(25000), 'Rp 25.000');
    assert.equal(formatRupiah(1234567), 'Rp 1.234.567');
  });

  it('memformat angka negatif dengan awalan -Rp', () => {
    assert.equal(formatRupiah(-999), '-Rp 999');
    assert.equal(formatRupiah(-25000), '-Rp 25.000');
    assert.equal(formatRupiah(-1234567), '-Rp 1.234.567');
  });

  it('membulatkan angka desimal ke bilangan bulat terdekat', () => {
    assert.equal(formatRupiah(25000.4), 'Rp 25.000');
    assert.equal(formatRupiah(25000.5), 'Rp 25.001');
    assert.equal(formatRupiah(25000.8), 'Rp 25.001');
    assert.equal(formatRupiah(-25000.6), '-Rp 25.001');
  });

  it('menangani nilai non-finite dengan aman', () => {
    assert.equal(formatRupiah(Number.NaN), 'Rp 0');
    assert.equal(formatRupiah(Number.POSITIVE_INFINITY), 'Rp 0');
  });

  it('tidak pernah mengandung karakter non-breaking space (\\u00A0)', () => {
    const samples = [0, 999, 1000, 25000, 1234567, -25000, 25000.75];
    for (const value of samples) {
      const formatted = formatRupiah(value);
      assert.equal(
        formatted.includes('\u00A0'),
        false,
        `Ditemukan NBSP pada formatRupiah(${value}): ${JSON.stringify(formatted)}`
      );
      assert.match(formatted, /^-?Rp [0-9.]+$/);
    }
  });
});

describe('formatAngka & formatDesimal', () => {
  it('memformat angka dan desimal secara deterministik tanpa Intl', () => {
    assert.equal(formatAngka(0), '0');
    assert.equal(formatAngka(1500), '1.500');
    assert.equal(formatDesimal(4.5, { minDecimals: 1, maxDecimals: 1 }), '4,5');
    assert.equal(formatDesimal(1.25, { maxDecimals: 2 }), '1,25');
    assert.equal(formatDesimal(2.0, { maxDecimals: 2 }), '2');
  });
});

describe('formatTanggal & formatWaktu (WIB deterministik)', () => {
  it('memformat tanggal kalender dan ISO WIB secara konsisten', () => {
    assert.equal(formatTanggal('2026-11-18'), '18 Nov 2026');
    assert.equal(
      formatTanggal('2026-12-08T08:15:00+07:00', {
        shortMonth: true,
        includeYear: false,
        padDay: true,
      }),
      '08 Des'
    );
    assert.equal(formatWaktu('2026-12-09T02:10:00Z'), '09.10');
    assert.equal(
      formatTanggalWaktuWib('2026-12-08T08:15:00+07:00'),
      '8 Des 2026, 08.15 WIB'
    );
  });
});
