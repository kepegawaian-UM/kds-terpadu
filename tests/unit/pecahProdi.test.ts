/** Migrasi prodi pascasarjana gabungan -> S2 + S3 (logika murni): urutan slot terjaga, target yang sudah ada tidak digandakan, Kamus ditulis ulang. */
import { describe, expect, it } from "vitest";

import { pecahSlotBaris, type PetaPecahan, tulisUlangNilaiKamus } from "@/lib/standarisasi/pecahProdi";

const peta: PetaPecahan = {
  "PRD-023": { s2: "PRD-144", s3: "PRD-145" },
  "PRD-018": { s2: "PRD-139", s3: "PRD-133" }, // S3 Manajemen = S3 Ilmu Manajemen (sudah ada)
};
const slot = (roleKode: string, programStudiKode: string | null, status = "Definitif", unitAsalKode: string | null = null) => ({ roleKode, unitAsalKode, programStudiKode, statusPengangkatan: status });

describe("pecahSlotBaris", () => {
  it("satu slot gabungan menjadi S2 lalu S3 dengan peran dan status yang sama", () => {
    expect(pecahSlotBaris([slot("JBT-50", "PRD-023", "Plt")], peta)).toEqual({ dipecah: 1, baru: [slot("JBT-50", "PRD-144", "Plt"), slot("JBT-50", "PRD-145", "Plt")] });
  });

  it("urutan slot dipertahankan: jabatan lain yang lebih dulu tetap pertama (Dasar Remunerasi memakai slot pertama), dan yang sesudahnya tetap sesudah", () => {
    const awal = [slot("JBT-49", null, "Definitif", "UA-132"), slot("JBT-50", "PRD-023"), slot("JBT-60", null, "Definitif", "UA-001")];
    const { baru } = pecahSlotBaris(awal, peta);
    expect(baru.map((s) => s.programStudiKode ?? s.unitAsalKode)).toEqual(["UA-132", "PRD-144", "PRD-145", "UA-001"]);
    const pertama = pecahSlotBaris([slot("JBT-50", "PRD-023"), slot("JBT-49", null, "Definitif", "UA-132")], peta).baru;
    expect(pertama.map((s) => s.programStudiKode ?? s.unitAsalKode)).toEqual(["PRD-144", "PRD-145", "UA-132"]);
  });

  it("target yang sudah dipegang slot lain pada baris yang sama tidak digandakan (S3 Ilmu Manajemen), tetap pada posisinya sendiri", () => {
    const { baru } = pecahSlotBaris([slot("JBT-50", "PRD-018"), slot("JBT-50", "PRD-133")], peta);
    expect(baru.map((s) => s.programStudiKode)).toEqual(["PRD-139", "PRD-133"]);
    // tanpa slot S3 yang sudah ada: ikut dibuat
    expect(pecahSlotBaris([slot("JBT-50", "PRD-018")], peta).baru.map((s) => s.programStudiKode)).toEqual(["PRD-139", "PRD-133"]);
  });

  it("slot tanpa prodi gabungan tidak berubah; idempoten bila dijalankan dua kali", () => {
    const awal = [slot("JBT-50", "PRD-014"), slot("JBT-49", null, "Definitif", "UA-132")];
    expect(pecahSlotBaris(awal, peta)).toEqual({ dipecah: 0, baru: awal });
    const sekali = pecahSlotBaris([slot("JBT-50", "PRD-023")], peta).baru;
    expect(pecahSlotBaris(sekali, peta)).toEqual({ dipecah: 0, baru: sekali });
  });
});

describe("tulisUlangNilaiKamus", () => {
  it("menulis ulang token prodi gabungan menjadi dua token (S2 lalu S3), status dipertahankan", () => {
    expect(tulisUlangNilaiKamus("JBT-50|PRODI:PRD-023|Plt", peta)).toBe("JBT-50|PRODI:PRD-144|Plt;JBT-50|PRODI:PRD-145|Plt");
    expect(tulisUlangNilaiKamus("JBT-49|UNIT:UA-132|Definitif;JBT-50|PRODI:PRD-023|Definitif", peta)).toBe("JBT-49|UNIT:UA-132|Definitif;JBT-50|PRODI:PRD-144|Definitif;JBT-50|PRODI:PRD-145|Definitif");
  });
  it("tidak ada yang berubah = null; hasil melebihi 3 slot = null (tidak ditulis ulang, dilaporkan)", () => {
    expect(tulisUlangNilaiKamus("JBT-50|PRODI:PRD-014|Definitif", peta)).toBeNull();
    expect(tulisUlangNilaiKamus("JBT-49|UNIT:UA-1|Definitif;JBT-48|UNIT:UA-2|Definitif;JBT-50|PRODI:PRD-023|Definitif", peta)).toBeNull();
  });
  it("duplikat token dibuang (S3 yang sudah ada tidak digandakan)", () => {
    expect(tulisUlangNilaiKamus("JBT-50|PRODI:PRD-018|Definitif;JBT-50|PRODI:PRD-133|Definitif", peta)).toBe("JBT-50|PRODI:PRD-139|Definitif;JBT-50|PRODI:PRD-133|Definitif");
  });
});
