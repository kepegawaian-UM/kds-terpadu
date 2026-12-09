/**
 * Panel detail Dashboard Kinerja terhadap angka grafik pada data asli (salinan lokal PARITAS_DATABASE_URL, hanya membaca): tiap batang kategori izin, tiap batang unit dengan TK
 * tertinggi, KPI Total TK setahun, dan titik tren (semua kategori untuk Dosen+Tendik; TK dan S untuk Dosen dan Tendik) harus menjumlah persis angka yang tampil. Tidak mencetak isi data.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PrismaClient } from "@prisma/client";

import { dataDashboard } from "@/lib/laporan/dashboard";
import { detailKinerja, type JenisKinerja } from "@/lib/laporan/kinerjaDetail";

const url = process.env.PARITAS_DATABASE_URL;

describe.skipIf(!url)("panel detail Kinerja = angka dashboard (data asli lokal)", () => {
  let db: PrismaClient;
  beforeAll(() => {
    db = new PrismaClient({ datasourceUrl: url });
  });
  afterAll(async () => {
    await db?.$disconnect();
  });

  it("batang izin, batang unit, KPI TK, dan titik tren cocok", async () => {
    const d = await dataDashboard(db, {});
    const tahun = d.tahunKinerja;
    const per: [JenisKinerja, typeof d.dashboardKinerja][] = [["SEMUA", d.dashboardKinerja], ["DSN", d.kinerjaPerJenis.DSN], ["TDK", d.kinerjaPerJenis.TDK]];
    let diperiksa = 0;
    for (const [jenis, k] of per) {
      for (let i = 0; i < k.chartKategoriIzin.labels.length; i++) {
        const kode = k.chartTren.series.find((s) => s.label === k.chartKategoriIzin.labels[i])!.kode;
        const det = await detailKinerja(db, jenis, tahun, { tipe: "izin", kode });
        expect(det.total, `${jenis} izin ${kode}`).toBe(k.chartKategoriIzin.data[i]);
        diperiksa++;
      }
      for (let i = 0; i < k.chartUnitTk.labels.length; i++) {
        const det = await detailKinerja(db, jenis, tahun, { tipe: "unit", unitInduk: k.chartUnitTk.labels[i] });
        expect(det.total, `${jenis} unit TK ${i}`).toBe(k.chartUnitTk.data[i]);
        diperiksa++;
      }
      const tk = Number(k.kpi.find((x) => x.label === "Total TK setahun")!.value);
      expect((await detailKinerja(db, jenis, tahun, { tipe: "izin", kode: "TK" })).total, `${jenis} KPI TK`).toBe(tk);
      for (const s of k.chartTren.series.filter((x) => jenis === "SEMUA" || x.default)) {
        for (let b = 1; b <= 12; b++) {
          const det = await detailKinerja(db, jenis, tahun, { tipe: "tren", kode: s.kode, bulan: b });
          expect(det.total, `${jenis} tren ${s.kode} bulan ${b}`).toBe(s.data[b - 1]);
          diperiksa++;
        }
      }
    }
    expect(diperiksa).toBeGreaterThan(100);
  }, 600_000);

  it("kategori atau bulan tidak valid ditolak", async () => {
    await expect(detailKinerja(db, "SEMUA", 2026, { tipe: "izin", kode: "JUMLAH_MASUK_NYATA" })).rejects.toThrow();
    await expect(detailKinerja(db, "SEMUA", 2026, { tipe: "tren", kode: "TK", bulan: 13 })).rejects.toThrow();
  });
});
