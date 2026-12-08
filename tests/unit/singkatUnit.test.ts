import { describe, expect, it } from "vitest";

import unitInduk from "../../prisma/seed-data/unitInduk.json";
import { singkatSemua, singkatUnit } from "@/lib/laporan/singkatUnit";

describe("singkatUnit", () => {
  it("semua fakultas di master disingkat (tidak ada yang tertinggal dengan awalan 'Fakultas')", () => {
    const fakultas = unitInduk.filter((u) => u.nama.startsWith("Fakultas")).map((u) => u.nama);
    expect(fakultas).toHaveLength(10);
    for (const f of fakultas) expect(singkatUnit(f)).not.toMatch(/^Fakultas/);
  });
  it("contoh singkatan, nama lain dan nama tak dikenal tidak berubah", () => {
    expect(singkatSemua(["Fakultas Ilmu Pendidikan", "Fakultas Matematika dan Ilmu Pengetahuan Alam", "Sekolah Pascasarjana", "Unit Tak Dikenal"])).toEqual(["FIP", "FMIPA", "Sekolah Pascasarjana", "Unit Tak Dikenal"]);
  });
});

import { akademisiLuarTerakhir } from "@/lib/laporan/nominatif";

describe("akademisiLuarTerakhir", () => {
  it("Akademisi Luar UM ke paling bawah, urutan relatif tiap kelompok tetap", () => {
    const b = (nama: string, jenis: string) => ({ nama, jenis });
    const hasil = akademisiLuarTerakhir([b("A", "Akademisi Luar UM"), b("B", "Dosen"), b("C", "Akademisi Luar UM"), b("D", "Tendik"), b("E", "Dosen")]);
    expect(hasil.map((x) => x.nama)).toEqual(["B", "D", "E", "A", "C"]);
  });
});
