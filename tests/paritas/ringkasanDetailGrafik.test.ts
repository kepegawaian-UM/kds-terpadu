/**
 * Panel detail Ringkasan terhadap angka dashboard pada data asli (salinan lokal PARITAS_DATABASE_URL, hanya membaca): untuk bulan terbaru, TIAP batang grafik pegawai
 * dan TIAP KPI yang bisa diklik harus menghasilkan total panel = angka yang tampil, dan daftar Nominatif tersaring berisi jumlah baris yang sama. Tidak mencetak isi data.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PrismaClient } from "@prisma/client";

import { dataDashboard } from "@/lib/laporan/dashboard";
import { daftarNominatif } from "@/lib/laporan/nominatif";
import { type DimensiGrafik, saringanBatang } from "@/components/dashboard/GrafikBatang";
import { detailRingkasan } from "@/lib/laporan/ringkasanDetail";
import { saringanKpi } from "@/lib/laporan/ringkasanKpi";

const url = process.env.PARITAS_DATABASE_URL;

describe.skipIf(!url)("panel detail Ringkasan = angka dashboard (data asli lokal)", () => {
  let db: PrismaClient;
  beforeAll(() => {
    db = new PrismaClient({ datasourceUrl: url });
  });
  afterAll(async () => {
    await db?.$disconnect();
  });

  it("setiap batang dan KPI yang bisa diklik cocok dengan totalnya", async () => {
    const d = await dataDashboard(db, {});
    const bulan = d.bulanPegawai!;
    const tahun = d.tahunPegawai!;
    const dim: Record<string, DimensiGrafik> = { DSN: "jabatanDosen", TDK: "status", AKL: "kategori" };
    let diperiksa = 0;
    for (const j of ["DSN", "TDK", "AKL"] as const) {
      const x = d.dashboardPegawai![j];
      const batang: [string, DimensiGrafik, string[], number[]][] = [
        ["utama", dim[j], x.chartDistribusiUtama.labels, x.chartDistribusiUtama.data],
        ["unit", "unitInduk", x.chartSebaranUnit.labels, x.chartSebaranUnit.data],
        ["golongan", "golongan", x.chartGolongan.labels, x.chartGolongan.data],
        ["pendidikan", "pendidikan", x.chartPendidikan.labels, x.chartPendidikan.data],
      ];
      for (const [nama, dimensi, labels, data] of batang) {
        for (let i = 0; i < labels.length; i++) {
          const sar = saringanBatang(j, dimensi, labels[i]);
          const det = await detailRingkasan(db, sar, bulan, tahun);
          expect(det.total, `${j} ${nama} "${labels[i]}"`).toBe(data[i]);
          expect((await daftarNominatif(db, bulan, tahun, sar)).length, `daftar ${j} ${nama} "${labels[i]}"`).toBe(data[i]);
          diperiksa++;
        }
      }
      for (const k of x.kpi) {
        const sar = saringanKpi(j, k, x.chartDistribusiUtama.labels);
        if (!sar) continue;
        const det = await detailRingkasan(db, sar, bulan, tahun);
        const nilai = typeof k.value === "number" ? k.value : null;
        if (nilai !== null && !k.suffix) expect(det.total, `${j} KPI ${k.label}`).toBe(nilai);
        if (k.suffix === "%") expect(Math.round((det.total / x.total) * 1000) / 10, `${j} KPI % ${k.label}`).toBeCloseTo(Number(k.value), 1);
        expect((await daftarNominatif(db, bulan, tahun, sar)).length).toBe(det.total);
        diperiksa++;
      }
    }
    expect(diperiksa).toBeGreaterThan(30);
  });
});
