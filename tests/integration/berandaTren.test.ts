/** Data tren mini-grafik beranda (SINTETIS di kds_test): titik terakhir = jumlah terbaru, bulan tanpa snapshot dilewati, TK hanya untuk bulan yang punya Absensi. */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PrismaClient } from "@prisma/client";

import { dataBeranda } from "@/lib/laporan/dashboard";

import { kosongkanDomain } from "../../scripts/migrasi/migrasi";
import { muatKeadaan } from "../support/keadaan";

const ada = Boolean(process.env.TEST_DATABASE_URL);
const prisma = new PrismaClient();

describe.skipIf(!ada)("dataBeranda: tren", () => {
  beforeAll(async () => {
    await kosongkanDomain(prisma);
    const nom = (nip: string, jenis: string, bulan: number) => ({ nip, bulan, tahun: 2026, jenis, tmt: "2015-01-01" });
    const rek = (nip: string, bulan: number, TK: string) => ({ nip, bulan, tahun: 2026, komponen: { TK, SIGMA_HARI: "20", JUMLAH_MASUK_NYATA: "18" } });
    await muatKeadaan(prisma, {
      // Januari: 1 dosen; Februari tidak ada snapshot; Maret: 2 dosen + 1 tendik
      nominatif: [nom("900000000000000001", "DSN", 1), nom("900000000000000001", "DSN", 3), nom("900000000000000002", "DSN", 3), nom("900000000000000003", "TDK", 3)],
      rekap: [rek("900000000000000001", 1, "2"), rek("900000000000000001", 3, "5")],
    });
  });
  afterAll(async () => {
    await kosongkanDomain(prisma);
    await prisma.$disconnect();
  });

  it("jumlah per jenis: bulan tanpa snapshot dilewati, nilai terakhir = jumlah terbaru, jenis tanpa pegawai bernilai 0", async () => {
    const d = await dataBeranda(prisma);
    expect(d.trenJumlah.DSN.map((t) => t.nilai)).toEqual([1, 2]);
    expect(d.trenJumlah.TDK.map((t) => t.nilai)).toEqual([0, 1]);
    expect(d.trenJumlah.AKL.map((t) => t.nilai)).toEqual([0, 0]);
    expect(d.trenJumlah.DSN.at(-1)!.nilai).toBe(d.jumlahPerJenis.DSN);
    expect(d.trenJumlah.DSN.map((t) => t.label)).toEqual(["Jan 2026", "Mar 2026"]);
  });

  it("TK per bulan hanya untuk bulan yang sudah ada Absensinya", async () => {
    const d = await dataBeranda(prisma);
    expect(d.trenTk).toEqual([{ label: "Jan 2026", nilai: 2 }, { label: "Mar 2026", nilai: 5 }]);
  });
});
