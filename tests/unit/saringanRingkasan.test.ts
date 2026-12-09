import { describe, expect, it } from "vitest";

import { KATEGORI_LAINNYA, labelSaringan, paramDariSaringan, saringanDariParam, whereRingkasan } from "@/lib/laporan/ringkasanDetail";

describe("saringan Ringkasan", () => {
  it("parameter alamat bolak-balik dan jenis tak valid ditolak", () => {
    const s = { jenis: "DSN", jabatanDosen: ["Guru Besar", "Lektor Kepala"], pendidikan: "S3", dasarGrafik: true, punyaJabatanTambahan: false };
    const q = Object.fromEntries(new URLSearchParams(paramDariSaringan(s, 12, 2026)));
    expect(q).toMatchObject({ jenis: "DSN", bulan: "12", tahun: "2026", pendidikan: "S3", dasar: "1" });
    expect(saringanDariParam(q)).toMatchObject({ jenis: "DSN", jabatanDosen: ["Guru Besar", "Lektor Kepala"], pendidikan: "S3", dasarGrafik: true });
    expect(saringanDariParam({ jenis: "XXX" })).toBeNull();
    expect(saringanDariParam({})).toBeNull();
  });

  it("judul: keterangan menang, lalu nilai pembatas; Lainnya dikenali", () => {
    expect(labelSaringan({ jenis: "TDK", status: "PTT", keterangan: "PTT" })).toBe("Tendik · PTT");
    expect(labelSaringan({ jenis: "AKL", kategori: KATEGORI_LAINNYA })).toBe("Akademisi Luar UM · Lainnya");
    expect(labelSaringan({ jenis: "DSN" })).toBe("Dosen");
  });

  it("UA-179 dikecualikan hanya untuk dasar grafik/unit induk pada Dosen/Tendik, tidak untuk strip polos maupun Akademisi Luar", () => {
    expect(whereRingkasan({ jenis: "DSN" }, 12, 2026).unitAsalKode).toBeUndefined();
    expect(whereRingkasan({ jenis: "DSN", dasarGrafik: true }, 12, 2026).unitAsalKode).toEqual({ not: "UA-179" });
    expect(whereRingkasan({ jenis: "TDK", unitInduk: "Fakultas Teknik" }, 12, 2026).unitAsalKode).toEqual({ not: "UA-179" });
    expect(whereRingkasan({ jenis: "AKL", dasarGrafik: true }, 12, 2026).unitAsalKode).toBeUndefined();
  });
});
