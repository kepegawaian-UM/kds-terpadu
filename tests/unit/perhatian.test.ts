import { describe, expect, it } from "vitest";

import { type MasukanPerhatian, susunPerhatian } from "@/lib/laporan/perhatian";

const dasar: MasukanPerhatian = { sekarang: { bulan: 12, tahun: 2026 }, nominatifTerakhir: { bulan: 12, tahun: 2026 }, rekapTerakhir: { bulan: 11, tahun: 2026 }, review: null };

describe("susunPerhatian", () => {
  it("tidak ada yang menunggu: daftar kosong", () => {
    expect(susunPerhatian(dasar)).toEqual([]);
  });

  it("Review menunggu: penting, mengarah ke Review batch terbaru, dan paling atas", () => {
    const h = susunPerhatian({ ...dasar, nominatifTerakhir: { bulan: 11, tahun: 2026 }, review: { jumlah: 16, jumlahBatch: 1, batchId: 94, periode: { bulan: 11, tahun: 2026 } } });
    expect(h[0]).toMatchObject({ tingkat: "penting", href: "/standarisasi/94/review", aksi: "Buka Review" });
    expect(h[0].teks).toContain("16 baris");
    expect(h[0].teks).toContain("November 2026");
    expect(susunPerhatian({ ...dasar, review: { jumlah: 20, jumlahBatch: 2, batchId: 5, periode: { bulan: 12, tahun: 2026 } } })[0].teks).toContain("2 batch");
  });

  it("Absensi: yang dinanti adalah bulan setelah Absensi terakhir, selama sebelum bulan Nominatif terbaru", () => {
    // Nominatif Desember -> Absensi Oktober sudah dinanti saat Absensi terakhir September; 2 bulan tertinggal = penting
    const h = susunPerhatian({ ...dasar, rekapTerakhir: { bulan: 9, tahun: 2026 } });
    expect(h[0]).toMatchObject({ tingkat: "penting", href: "/rekap-kehadiran/upload" });
    expect(h[0].teks).toContain("Oktober 2026");
    expect(h[0].teks).toContain("1 bulan sesudahnya");
    // tertinggal 1 bulan = info saja
    const satu = susunPerhatian({ ...dasar, rekapTerakhir: { bulan: 10, tahun: 2026 } });
    expect(satu).toHaveLength(1);
    expect(satu[0]).toMatchObject({ tingkat: "info" });
    expect(satu[0].teks).toBe("Absensi November 2026 belum diunggah");
  });

  it("lintas tahun dan belum ada Absensi sama sekali", () => {
    const h = susunPerhatian({ ...dasar, sekarang: { bulan: 1, tahun: 2027 }, nominatifTerakhir: { bulan: 1, tahun: 2027 }, rekapTerakhir: { bulan: 11, tahun: 2026 } });
    expect(h.find((x) => x.href === "/rekap-kehadiran/upload")!.teks).toBe("Absensi Desember 2026 belum diunggah");
    expect(susunPerhatian({ ...dasar, rekapTerakhir: null })[0].teks).toBe("Belum ada Absensi yang diunggah");
  });

  it("Nominatif bulan berjalan belum diunggah: info, di bawah yang penting", () => {
    const h = susunPerhatian({ ...dasar, sekarang: { bulan: 12, tahun: 2026 }, nominatifTerakhir: { bulan: 11, tahun: 2026 }, rekapTerakhir: { bulan: 8, tahun: 2026 }, review: { jumlah: 3, jumlahBatch: 1, batchId: 1, periode: { bulan: 11, tahun: 2026 } } });
    expect(h.map((x) => x.tingkat)).toEqual(["penting", "penting", "info"]);
    expect(h[2].teks).toContain("Nominatif Desember 2026 belum diunggah");
    expect(susunPerhatian({ ...dasar, nominatifTerakhir: null, rekapTerakhir: null })[0].teks).toBe("Belum ada Nominatif yang diunggah");
  });
});
