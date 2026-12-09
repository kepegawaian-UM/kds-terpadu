/** Panel detail Ringkasan (data SINTETIS di kds_test): total sama dengan kartu, saringan unit induk memakai aturan yang sama dengan grafik, selisih bulan lalu, dan daftar Nominatif tersaring. */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PrismaClient } from "@prisma/client";

import { dataDashboard } from "@/lib/laporan/dashboard";
import { daftarNominatif } from "@/lib/laporan/nominatif";
import { bulanSebelum, detailRingkasan } from "@/lib/laporan/ringkasanDetail";

import { kosongkanDomain } from "../../scripts/migrasi/migrasi";
import { muatKeadaan } from "../support/keadaan";

const ada = Boolean(process.env.TEST_DATABASE_URL);
const prisma = new PrismaClient();

describe("bulanSebelum", () => {
  it("Januari mundur ke Desember tahun sebelumnya", () => {
    expect(bulanSebelum(1, 2027)).toEqual([12, 2026]);
    expect(bulanSebelum(5, 2026)).toEqual([4, 2026]);
  });
});

describe.skipIf(!ada)("detailRingkasan", () => {
  beforeAll(async () => {
    await kosongkanDomain(prisma);
    const nom = (nip: string, jenis: string, bulan: number) => ({ nip, bulan, tahun: 2026, jenis, tmt: "2015-01-01" });
    await muatKeadaan(prisma, {
      nominatif: [
        nom("900000000000000001", "DSN", 11), nom("900000000000000001", "DSN", 12),
        nom("900000000000000002", "DSN", 12), nom("900000000000000003", "TDK", 12), nom("900000000000000004", "TDK", 11),
        nom("900000000000000005", "AKL", 12),
      ],
      rekap: [],
    });
    await prisma.nominatifBulanan.updateMany({ where: { pegawaiNip: "900000000000000002" }, data: { unitAsalKode: "UA-179" } }); // Dosen berunit placeholder
  });
  afterAll(async () => {
    await kosongkanDomain(prisma);
    await prisma.$disconnect();
  });

  it("total kartu jenis = jumlah di dashboard dan selisih dibanding bulan lalu", async () => {
    const d = await dataDashboard(prisma, {});
    const dsn = await detailRingkasan(prisma, { jenis: "DSN" }, 12, 2026);
    expect(dsn.total).toBe(d.jumlahPerJenis.DSN);
    expect(dsn.total).toBe(2);
    expect(dsn.sebelumnya).toBe(1);
    expect(d.jumlahPerJenisSebelumnya).toMatchObject({ DSN: 1, TDK: 1, AKL: 0 });
    const tdk = await detailRingkasan(prisma, { jenis: "TDK" }, 12, 2026);
    expect([tdk.total, tdk.sebelumnya]).toEqual([1, 1]);
  });

  it("tanpa snapshot bulan lalu, selisih null", async () => {
    expect((await detailRingkasan(prisma, { jenis: "DSN" }, 11, 2026)).sebelumnya).toBeNull();
  });

  it("unit induk: mengecualikan UA-179 untuk Dosen/Tendik, sama dengan grafik dan daftar Nominatif tersaring", async () => {
    const d = await dataDashboard(prisma, { bulan_pegawai: "12", tahun_pegawai: "2026" });
    const grafik = d.dashboardPegawai!.DSN.chartSebaranUnit;
    expect(grafik.labels.length).toBeGreaterThan(0);
    for (let i = 0; i < grafik.labels.length; i++) {
      const det = await detailRingkasan(prisma, { jenis: "DSN", unitInduk: grafik.labels[i] }, 12, 2026);
      expect(det.total).toBe(grafik.data[i]);
      const daftar = await daftarNominatif(prisma, 12, 2026, { jenis: "DSN", unitInduk: grafik.labels[i] });
      expect(daftar.length).toBe(det.total);
      expect(det.urlDaftar).toContain("jenis=DSN");
    }
  });

  it("rincian dan contoh pegawai terisi; daftar tersaring jenis memuat jenis itu saja", async () => {
    const det = await detailRingkasan(prisma, { jenis: "DSN" }, 12, 2026);
    expect(det.rincian.find((r) => r.judul === "Status kepegawaian")!.baris.reduce((n, b) => n + b.jumlah, 0)).toBe(2);
    expect(det.contoh).toHaveLength(2);
    expect((await daftarNominatif(prisma, 12, 2026, { jenis: "TDK" })).every((b) => b.jenis === "Tendik")).toBe(true);
  });
});
