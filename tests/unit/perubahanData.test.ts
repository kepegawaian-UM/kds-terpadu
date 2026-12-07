/** Perubahan data pegawai antar dua bulan (logika murni): arah golongan/pendidikan/jabatan, jabatan tambahan baru/berakhir/berganti, dan yang tidak boleh dianggap berubah. */
import ExcelJS from "exceljs";
import { describe, expect, it } from "vitest";

import { generateBandingkanExport } from "@/lib/excel/exportBandingkan";
import {
  bandingkanPerubahanData,
  peringkatGolongan,
  peringkatPendidikan,
  perubahanSatuPegawai,
  ringkasPerBidang,
  type SlotJabatanTambahan,
  type SnapshotLengkap,
} from "@/lib/domain/perubahanData";

const dasar = (o: Partial<SnapshotLengkap> = {}): SnapshotLengkap => ({
  nip: "198001012005011001", nama: "Budi Santoso, M.Pd.", jenisPegawai: "Dosen", status: "Pegawai Negeri Sipil", golongan: "III/b", pendidikan: "S2",
  jfDosen: "Lektor", jfDosenUrutan: 2, jfTendik: null, fungsiUmum: null, unit: "Departemen Fisika", unitInduk: "Fakultas MIPA", unitIndukKode: "UI-1",
  tmt: "2005-01-01", jabatanTambahan: [], ...o,
});
const slot = (roleKode: string, target: string, status = "Definitif"): SlotJabatanTambahan => ({ roleKode, role: `Role ${roleKode}`, target, status });
const ubah = (b: Partial<SnapshotLengkap>, a: Partial<SnapshotLengkap> = {}) => perubahanSatuPegawai(dasar(a), dasar(b));

describe("peringkat", () => {
  it("golongan: ASN menurut romawi lalu huruf; PPPK romawi polos; skema lain null", () => {
    expect(peringkatGolongan("III/b")).toEqual({ skema: "ASN", nilai: 32 });
    expect(peringkatGolongan("IV/e")).toEqual({ skema: "ASN", nilai: 45 });
    expect(peringkatGolongan("IX")).toEqual({ skema: "PPPK", nilai: 9 });
    expect(peringkatGolongan("XVII")).toEqual({ skema: "PPPK", nilai: 17 });
    expect([null, "", "PTNA", "V/a"].map(peringkatGolongan)).toEqual([null, null, null, null]);
  });
  it("pendidikan: urut jenjang; S2 setara Spesialis I; tak dikenal null", () => {
    expect(["SD", "SLTA", "D3", "S1", "S2", "S3"].map(peringkatPendidikan)).toEqual([1, 3, 6, 8, 10, 11]);
    expect(peringkatPendidikan("Spesialis I")).toBe(peringkatPendidikan("S2"));
    expect(peringkatPendidikan("D4")).toBe(peringkatPendidikan("S1")); // sarjana terapan setara S1: S1 -> D4 bukan "turun"
    expect(peringkatPendidikan(" s3 ")).toBe(11);
    expect(peringkatPendidikan("Lainnya")).toBeNull();
  });
});

describe("perubahanSatuPegawai: bidang sederhana", () => {
  it("tidak ada yang berubah = kosong (huruf besar/kecil dan spasi ganda tidak dihitung)", () => {
    expect(ubah({})).toEqual([]);
    expect(ubah({ nama: "  budi   santoso, m.pd. ", unit: "departemen fisika" })).toEqual([]);
  });

  it("golongan: naik, turun (ditandai mundur), dan skema berbeda tidak dinilai arahnya", () => {
    expect(ubah({ golongan: "III/c" })).toEqual([{ bidang: "Golongan/pangkat", jenis: "Naik", dari: "III/b", ke: "III/c", mundur: false }]);
    expect(ubah({ golongan: "IV/a" })).toMatchObject([{ jenis: "Naik" }]); // lintas golongan romawi
    expect(ubah({ golongan: "III/a" })).toEqual([{ bidang: "Golongan/pangkat", jenis: "Turun", dari: "III/b", ke: "III/a", mundur: true }]);
    expect(ubah({ golongan: "IX" })).toMatchObject([{ jenis: "Berubah", mundur: false }]); // ASN -> PPPK
    expect(ubah({ golongan: "X" }, { golongan: "IX" })).toMatchObject([{ jenis: "Naik" }]);
  });

  it("golongan/pendidikan kosong menjadi terisi atau sebaliknya: Diisi/Dikosongkan, tidak pernah mundur", () => {
    expect(ubah({ pendidikan: "S3" }, { pendidikan: null })).toEqual([{ bidang: "Pendidikan terakhir", jenis: "Diisi", dari: "-", ke: "S3", mundur: false }]);
    expect(ubah({ pendidikan: null })).toEqual([{ bidang: "Pendidikan terakhir", jenis: "Dikosongkan", dari: "S2", ke: "-", mundur: false }]);
  });

  it("pendidikan: S2 -> S3 naik; S3 -> S2 turun (cek); nilai tak dikenal hanya Berubah", () => {
    expect(ubah({ pendidikan: "S3" })).toMatchObject([{ jenis: "Naik", mundur: false }]);
    expect(ubah({ pendidikan: "S2" }, { pendidikan: "S3" })).toMatchObject([{ jenis: "Turun", mundur: true }]);
    expect(ubah({ pendidikan: "Lainnya" })).toMatchObject([{ jenis: "Berubah", mundur: false }]);
    expect(ubah({ pendidikan: "D4" }, { pendidikan: "S1" })).toMatchObject([{ jenis: "Berubah", mundur: false }]); // setara, bukan turun
  });

  it("jabatan fungsional dosen: Lektor -> Lektor Kepala naik; turun ditandai; 'Belum Diketahui' tidak dinilai", () => {
    expect(ubah({ jfDosen: "Lektor Kepala", jfDosenUrutan: 3 })).toMatchObject([{ bidang: "Jabatan fungsional dosen", jenis: "Naik", mundur: false }]);
    expect(ubah({ jfDosen: "Asisten Ahli", jfDosenUrutan: 1 })).toMatchObject([{ jenis: "Turun", mundur: true }]);
    expect(ubah({ jfDosen: "Belum Diketahui (Perlu Verifikasi Manual)", jfDosenUrutan: 5 })).toMatchObject([{ jenis: "Berubah", mundur: false }]);
  });

  it("unit, status, jenis pegawai, tendik, fungsi umum, nama, TMT: Berubah, urutan bidang tetap", () => {
    const hasil = ubah({ unit: "Departemen Kimia", status: "Calon Pegawai Negeri Sipil", nama: "Budi S., M.Pd.", tmt: "2005-02-01", jfTendik: "Arsiparis Ahli Pertama", fungsiUmum: "Pelaksana" });
    expect(hasil.map((x) => x.bidang)).toEqual(["Jabatan fungsional tendik", "Fungsi umum/pelaksana", "Status kepegawaian", "Unit kerja", "Nama", "TMT"]);
    expect(hasil.find((x) => x.bidang === "Unit kerja")).toMatchObject({ dari: "Departemen Fisika", ke: "Departemen Kimia", jenis: "Berubah", mundur: false });
  });
});

describe("perubahanSatuPegawai: jabatan tambahan", () => {
  it("Baru: role yang tidak ada di bulan lalu", () => {
    expect(ubah({ jabatanTambahan: [slot("JBT-50", "Fisika Program Magister")] })).toEqual([
      { bidang: "Jabatan tambahan", jenis: "Baru", dari: "-", ke: "Role JBT-50 - Fisika Program Magister", mundur: false },
    ]);
  });
  it("Berakhir: role yang hilang di bulan ini", () => {
    expect(ubah({}, { jabatanTambahan: [slot("JBT-50", "Fisika Program Magister")] })).toEqual([
      { bidang: "Jabatan tambahan", jenis: "Berakhir", dari: "Role JBT-50 - Fisika Program Magister", ke: "-", mundur: false },
    ]);
  });
  it("Berganti: role sama tetapi target atau status berbeda (Plt <-> Definitif)", () => {
    expect(ubah({ jabatanTambahan: [slot("JBT-50", "Kimia Program Magister")] }, { jabatanTambahan: [slot("JBT-50", "Fisika Program Magister")] })).toMatchObject([
      { jenis: "Berganti", dari: "Role JBT-50 - Fisika Program Magister", ke: "Role JBT-50 - Kimia Program Magister" },
    ]);
    expect(ubah({ jabatanTambahan: [slot("JBT-50", "Fisika Program Magister", "Plt")] }, { jabatanTambahan: [slot("JBT-50", "Fisika Program Magister")] })).toMatchObject([
      { jenis: "Berganti", ke: "Role JBT-50 - Fisika Program Magister [Plt]" },
    ]);
  });
  it("sama persis (urutan slot berbeda) tidak dianggap berubah; campuran baru + berakhir + berganti sekaligus", () => {
    const a = [slot("JBT-49", "Departemen X"), slot("JBT-50", "Prodi A")];
    expect(ubah({ jabatanTambahan: [a[1], a[0]] }, { jabatanTambahan: a })).toEqual([]);
    const hasil = ubah({ jabatanTambahan: [slot("JBT-50", "Prodi B"), slot("JBT-60", "Unit Z")] }, { jabatanTambahan: a });
    expect(hasil.map((x) => x.jenis).sort()).toEqual(["Baru", "Berakhir", "Berganti"]);
  });
});

describe("bandingkanPerubahanData", () => {
  it("hanya NIP yang ada di kedua bulan dan berubah; unit menurut bulan tujuan; urut nama; ringkasan per orang", () => {
    const a = [dasar({ nip: "1", nama: "Zaki" }), dasar({ nip: "2", nama: "Ani" }), dasar({ nip: "3", nama: "Hilang" }), dasar({ nip: "4", nama: "Tetap" })];
    const b = [
      dasar({ nip: "1", nama: "Zaki", golongan: "III/c", pendidikan: "S3" }),
      dasar({ nip: "2", nama: "Ani", unit: "Departemen Baru", unitInduk: "Fakultas Baru", unitIndukKode: "UI-9" }),
      dasar({ nip: "5", nama: "Baru", golongan: "IV/a" }), // tidak ada di bulan A: bukan perubahan data
      dasar({ nip: "4", nama: "Tetap" }),
    ];
    const hasil = bandingkanPerubahanData(a, b);
    expect(hasil.map((p) => p.nip)).toEqual(["2", "1"]); // Ani, Zaki
    expect(hasil[0]).toMatchObject({ unit: "Departemen Baru", unitIndukKode: "UI-9" });
    expect(ringkasPerBidang(hasil)).toMatchObject({ "Golongan/pangkat": 1, "Pendidikan terakhir": 1, "Unit kerja": 1, "Jabatan tambahan": 0 });
  });
});

describe("pengganti jabatan tambahan", () => {
  it("jabatan yang dilepas menampilkan nama dan NIP pemegang baru (peran + prodi sama, termasuk pegawai baru); tanpa pengganti tidak ada keterangan", () => {
    const a = [dasar({ nip: "1", nama: "Lama", jabatanTambahan: [slot("JBT-50", "Prodi X"), slot("JBT-60", "Unit Z")] })];
    const b = [dasar({ nip: "1", nama: "Lama" }), dasar({ nip: "9", nama: "Baru Masuk", jabatanTambahan: [slot("JBT-50", "Prodi X")] })];
    const [p] = bandingkanPerubahanData(a, b);
    // dua slot dilepas: hanya JBT-50 punya pengganti, diberi label slot
    expect(p.perubahan[0]).toMatchObject({ jenis: "Berakhir", pengganti: "Role JBT-50 - Prodi X: Baru Masuk (9)" });
    const a2 = [dasar({ nip: "1", nama: "Lama", jabatanTambahan: [slot("JBT-60", "Unit Z")] })];
    expect(bandingkanPerubahanData(a2, [dasar({ nip: "1", nama: "Lama" })])[0].perubahan[0].pengganti).toBeUndefined();
    // satu slot dilepas: hanya nama dan NIP
    const a3 = [dasar({ nip: "1", nama: "Lama", jabatanTambahan: [slot("JBT-50", "Prodi X")] })];
    expect(bandingkanPerubahanData(a3, b)[0].perubahan[0].pengganti).toBe("Baru Masuk (9)");
  });
  it("pergantian status (Plt -> Definitif) pada prodi yang sama bukan pelepasan jabatan", () => {
    const a = [dasar({ nip: "1", jabatanTambahan: [slot("JBT-50", "Prodi X", "Plt")] })];
    const b = [dasar({ nip: "1", jabatanTambahan: [slot("JBT-50", "Prodi X")] }), dasar({ nip: "2", nama: "Lain", jabatanTambahan: [slot("JBT-50", "Prodi X")] })];
    expect(bandingkanPerubahanData(a, b)[0].perubahan[0].pengganti).toBeUndefined();
  });
});

describe("ekspor Excel perubahan data", () => {
  it("menambah Ringkasan Perubahan dan satu sheet per bidang yang berubah; tanpa perubahan sheet tidak ditambah", async () => {
    const hasil = { labelA: "Oktober 2026", labelB: "November 2026", orangBaru: [], orangHilang: [], nipAnomali: [], catatanTersimpan: [] };
    const perubahan = bandingkanPerubahanData(
      [dasar({ nip: "1", jabatanTambahan: [] }), dasar({ nip: "2", golongan: "III/c" })],
      [dasar({ nip: "1", golongan: "III/c", pendidikan: "S1" }), dasar({ nip: "2", golongan: "III/a" })],
    );
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load((await generateBandingkanExport(hasil, perubahan)) as unknown as ArrayBuffer);
    expect(wb.worksheets.map((w) => w.name)).toEqual(["Orang Baru", "Orang Hilang", "NIP Anomali", "Ringkasan Perubahan", "Perubahan Golongan", "Perubahan Pendidikan"]);
    const gol = wb.getWorksheet("Perubahan Golongan")!;
    expect(gol.rowCount).toBe(3); // judul + 2 orang
    const baris = gol.getSheetValues().slice(2) as unknown as (string | undefined)[][];
    expect(baris.map((r) => [r[1], r[6], r[7], r[8], r[9]])).toEqual([["1", "Naik", "III/b", "III/c", ""], ["2", "Turun", "III/c", "III/a", "Ya (turun)"]]);
    const ring = wb.getWorksheet("Ringkasan Perubahan")!;
    expect((ring.getSheetValues().slice(2) as unknown as (string | number | undefined)[][]).map((r) => [r[1], r[2], r[3]])).toEqual([
      ["Golongan/pangkat", 2, 1], ["Pendidikan terakhir", 1, 1], ["Total orang berubah (Oktober 2026 ke November 2026)", 2, 2], // pendidikan S2 -> S1 turun (cek)
    ]);

    const tanpa = new ExcelJS.Workbook();
    await tanpa.xlsx.load((await generateBandingkanExport(hasil)) as unknown as ArrayBuffer);
    expect(tanpa.worksheets.map((w) => w.name)).toEqual(["Orang Baru", "Orang Hilang", "NIP Anomali"]);
  });
});
