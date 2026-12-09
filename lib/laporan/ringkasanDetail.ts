/**
 * Detail di balik angka Ringkasan (panel samping): satu jenis pegawai, opsional satu unit induk, pada satu snapshot Nominatif.
 * Tambahan Terpadu (tidak ada di KDS2). Saringan yang sama dipakai halaman Nominatif (`?jenis=&unit_induk=`) supaya angka panel
 * dan daftar lengkapnya tidak pernah berbeda. Hanya membaca.
 */
import type { Prisma, PrismaClient } from "@prisma/client";

import { urutkanMenurutNama } from "./urutNama";
import { namaBulan } from "./periode";

const UNIT_PLACEHOLDER = "UA-179";
const NAMA_JENIS: Record<string, string> = { DSN: "Dosen", TDK: "Tendik", AKL: "Akademisi Luar UM" };
export const JENIS_RINGKASAN = Object.keys(NAMA_JENIS);
const JUMLAH_CONTOH = 10;

export const KATEGORI_LAINNYA = "__lainnya__";

/** Satu saringan = satu jenis pegawai ditambah paling banyak satu pembatas dari grafik/kartu Ringkasan. */
export type SaringanRingkasan = {
  jenis: string;
  unitInduk?: string | null;
  golongan?: string | null;
  pendidikan?: string | null;
  /** nama atau kode status kepegawaian; beberapa dipisah "|" */
  status?: string | null;
  /** nama-nama jabatan fungsional dosen */
  jabatanDosen?: string[] | null;
  /** nama kategori Akademisi Luar, atau KATEGORI_LAINNYA (di luar 6 terbanyak, seperti batang "Lainnya") */
  kategori?: string | null;
  punyaJabatanTambahan?: boolean;
  /** hitung seperti grafik/KPI dashboard pegawai: Dosen dan Tendik tanpa unit placeholder UA-179 */
  dasarGrafik?: boolean;
  /** hanya untuk judul panel */
  keterangan?: string | null;
  /** terisi oleh lengkapiSaringan untuk KATEGORI_LAINNYA */
  kategoriKecuali?: string[];
};

/** Dosen/Tendik pada grafik dan KPI dashboard mengecualikan unit placeholder UA-179; kartu jenis polos (strip) menghitung semua baris. */
export function whereRingkasan(s: SaringanRingkasan, bulan: number, tahun: number): Prisma.NominatifBulananWhereInput {
  const unit = s.unitInduk?.trim();
  const kecualiPlaceholder = s.jenis !== "AKL" && (s.dasarGrafik || Boolean(unit));
  const w: Prisma.NominatifBulananWhereInput = { jenisPegawaiKode: s.jenis, bulan, tahun };
  if (unit) w.unitAsal = { unitInduk: { nama: unit } };
  if (kecualiPlaceholder) w.unitAsalKode = { not: UNIT_PLACEHOLDER };
  if (s.golongan) w.golonganKode = s.golongan;
  if (s.pendidikan) w.pendidikanTerakhir = s.pendidikan;
  if (s.status) {
    const daftar = s.status.split("|").filter(Boolean); // satu atau beberapa nama/kode dipisah "|"
    w.statusKepegawaian = { OR: [{ nama: { in: daftar } }, { kode: { in: daftar } }] };
  }
  if (s.jabatanDosen?.length) w.jabatanFungsionalDosen = { nama: { in: s.jabatanDosen } };
  if (s.kategoriKecuali) w.OR = [{ kategoriAkademisiLuarKode: null }, { kategoriAkademisiLuarKode: { notIn: s.kategoriKecuali } }];
  else if (s.kategori && s.kategori !== KATEGORI_LAINNYA) w.kategoriAkademisiLuar = { nama: s.kategori };
  if (s.punyaJabatanTambahan) w.jabatanTambahan = { some: {} };
  return w;
}

type DbKategori = Pick<PrismaClient, "nominatifBulanan">;

/** Menjadikan KATEGORI_LAINNYA daftar kode yang dikecualikan: 6 kategori terbanyak (seri mengikuti urutan kemunculan, seperti grafik). */
export async function lengkapiSaringan(db: DbKategori, s: SaringanRingkasan, bulan: number, tahun: number): Promise<SaringanRingkasan> {
  if (s.kategori !== KATEGORI_LAINNYA) return s;
  const rows = await db.nominatifBulanan.findMany({ where: { jenisPegawaiKode: "AKL", bulan, tahun }, orderBy: { id: "asc" }, select: { kategoriAkademisiLuarKode: true } });
  const m = new Map<string, number>();
  for (const r of rows) {
    const k = r.kategoriAkademisiLuarKode ?? "";
    m.set(k, (m.get(k) ?? 0) + 1);
  }
  const top = [...m.entries()].map(([k, v], i) => ({ k, v, i })).sort((a, b) => b.v - a.v || a.i - b.i).slice(0, 6).map((x) => x.k).filter(Boolean);
  return { ...s, kategoriKecuali: top };
}

/** Saringan <-> parameter alamat halaman Nominatif (nilai tak dikenal diabaikan; jenis wajib valid). */
export function saringanDariParam(sp: Record<string, string | string[] | undefined>): SaringanRingkasan | null {
  const t = (k: string) => (typeof sp[k] === "string" && (sp[k] as string).trim() ? (sp[k] as string).trim() : null);
  const jenis = t("jenis");
  if (!jenis || !JENIS_RINGKASAN.includes(jenis)) return null;
  return {
    jenis,
    unitInduk: t("unit_induk"),
    golongan: t("golongan"),
    pendidikan: t("pendidikan"),
    status: t("status"),
    jabatanDosen: t("jabatan_dosen")?.split("|").filter(Boolean) ?? null,
    kategori: t("kategori"),
    punyaJabatanTambahan: t("jabatan_tambahan") === "1",
    dasarGrafik: t("dasar") === "1",
    keterangan: t("ket"),
  };
}

export function paramDariSaringan(s: SaringanRingkasan, bulan: number, tahun: number): string {
  const q = new URLSearchParams({ bulan: String(bulan), tahun: String(tahun), jenis: s.jenis });
  const isi = (k: string, v: string | null | undefined) => {
    if (v) q.set(k, v);
  };
  isi("unit_induk", s.unitInduk?.trim());
  isi("golongan", s.golongan);
  isi("pendidikan", s.pendidikan);
  isi("status", s.status);
  isi("jabatan_dosen", s.jabatanDosen?.join("|"));
  isi("kategori", s.kategori);
  if (s.punyaJabatanTambahan) q.set("jabatan_tambahan", "1");
  if (s.dasarGrafik) q.set("dasar", "1");
  isi("ket", s.keterangan);
  return q.toString();
}

/** Teks pembatas untuk judul panel dan label saringan: keterangan eksplisit, kalau tidak nilai pembatasnya. */
export function labelSaringan(s: SaringanRingkasan): string {
  const nilai = s.keterangan || s.unitInduk?.trim() || s.golongan || s.pendidikan || s.status || s.jabatanDosen?.join(", ") || (s.kategori === KATEGORI_LAINNYA ? "Lainnya" : s.kategori) || (s.punyaJabatanTambahan ? "Punya jabatan tambahan" : "");
  return `${NAMA_JENIS[s.jenis] ?? s.jenis}${nilai ? ` · ${nilai}` : ""}`;
}

export type DetailRingkasan = {
  judul: string;
  periode: string;
  total: number;
  /** jumlah pada bulan sebelumnya (null bila bulan itu tidak punya snapshot) */
  sebelumnya: number | null;
  rincian: { judul: string; baris: { label: string; jumlah: number }[] }[];
  contoh: { id: number; nip: string; nama: string; unit: string }[];
  urlDaftar: string;
};

type Db = Pick<PrismaClient, "nominatifBulanan">;

export function bulanSebelum(bulan: number, tahun: number): [number, number] {
  return bulan === 1 ? [12, tahun - 1] : [bulan - 1, tahun];
}

const urutJumlah = (m: Map<string, number>) => [...m.entries()].map(([label, jumlah]) => ({ label, jumlah })).sort((a, b) => b.jumlah - a.jumlah || a.label.localeCompare(b.label, "id"));

export async function detailRingkasan(db: Db, saringanAwal: SaringanRingkasan, bulan: number, tahun: number): Promise<DetailRingkasan> {
  const s = await lengkapiSaringan(db, saringanAwal, bulan, tahun);
  const rows = await db.nominatifBulanan.findMany({
    where: whereRingkasan(s, bulan, tahun),
    select: {
      id: true,
      pegawaiNip: true,
      nama: true,
      golonganKode: true,
      statusKepegawaian: { select: { nama: true } },
      unitAsal: { select: { nama: true, unitInduk: { select: { nama: true } } } },
    },
  });
  const [bs, ts] = bulanSebelum(bulan, tahun);
  const adaSebelumnya = (await db.nominatifBulanan.count({ where: { bulan: bs, tahun: ts }, take: 1 })) > 0;
  const sebelumnya = adaSebelumnya ? await db.nominatifBulanan.count({ where: whereRingkasan(await lengkapiSaringan(db, saringanAwal, bs, ts), bs, ts) }) : null;

  const hitung = (kunci: (r: (typeof rows)[number]) => string | null) => {
    const m = new Map<string, number>();
    for (const r of rows) {
      const k = kunci(r);
      if (k) m.set(k, (m.get(k) ?? 0) + 1);
    }
    return urutJumlah(m);
  };
  // rincian yang sama dengan pembatas yang sedang dipakai dilewati (selalu satu batang)
  const rincian: DetailRingkasan["rincian"] = [];
  if (!s.status) rincian.push({ judul: "Status kepegawaian", baris: hitung((r) => r.statusKepegawaian.nama) });
  if (!s.unitInduk?.trim()) rincian.push({ judul: "Unit induk", baris: hitung((r) => r.unitAsal.unitInduk.nama).slice(0, 8) });
  if (!s.golongan) rincian.push({ judul: "Golongan", baris: hitung((r) => r.golonganKode) });

  const contoh = urutkanMenurutNama(rows.map((r) => ({ id: r.id, nip: r.pegawaiNip, nama: r.nama, unit: r.unitAsal.nama })))
    .slice(0, JUMLAH_CONTOH);

  return {
    judul: labelSaringan(s),
    periode: `${namaBulan(bulan)} ${tahun}`,
    total: rows.length,
    sebelumnya,
    rincian: rincian.filter((x) => x.baris.length > 0),
    contoh,
    urlDaftar: `/nominatif?${paramDariSaringan(s, bulan, tahun)}`,
  };
}
