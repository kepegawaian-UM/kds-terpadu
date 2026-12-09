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

export type SaringanRingkasan = { jenis: string; unitInduk?: string | null };

/** Dosen/Tendik per unit induk mengecualikan unit placeholder UA-179 (seperti grafik dashboard); kartu jenis tanpa unit menghitung semua baris. */
export function whereRingkasan(s: SaringanRingkasan, bulan: number, tahun: number): Prisma.NominatifBulananWhereInput {
  const unit = s.unitInduk?.trim();
  return {
    jenisPegawaiKode: s.jenis,
    bulan,
    tahun,
    ...(unit ? { unitAsal: { unitInduk: { nama: unit } } } : {}),
    ...(unit && s.jenis !== "AKL" ? { unitAsalKode: { not: UNIT_PLACEHOLDER } } : {}),
  };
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

export async function detailRingkasan(db: Db, s: SaringanRingkasan, bulan: number, tahun: number): Promise<DetailRingkasan> {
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
  const sebelumnya = adaSebelumnya ? await db.nominatifBulanan.count({ where: whereRingkasan(s, bs, ts) }) : null;

  const hitung = (kunci: (r: (typeof rows)[number]) => string | null) => {
    const m = new Map<string, number>();
    for (const r of rows) {
      const k = kunci(r);
      if (k) m.set(k, (m.get(k) ?? 0) + 1);
    }
    return urutJumlah(m);
  };
  const rincian: DetailRingkasan["rincian"] = [{ judul: "Status kepegawaian", baris: hitung((r) => r.statusKepegawaian.nama) }];
  if (!s.unitInduk?.trim()) rincian.push({ judul: "Unit induk", baris: hitung((r) => r.unitAsal.unitInduk.nama).slice(0, 8) });
  rincian.push({ judul: "Golongan", baris: hitung((r) => r.golonganKode) });

  const contoh = urutkanMenurutNama(rows.map((r) => ({ id: r.id, nip: r.pegawaiNip, nama: r.nama, unit: r.unitAsal.nama })))
    .slice(0, JUMLAH_CONTOH);

  const q = new URLSearchParams({ bulan: String(bulan), tahun: String(tahun), jenis: s.jenis });
  if (s.unitInduk?.trim()) q.set("unit_induk", s.unitInduk.trim());
  return {
    judul: `${NAMA_JENIS[s.jenis] ?? s.jenis}${s.unitInduk?.trim() ? ` · ${s.unitInduk.trim()}` : ""}`,
    periode: `${namaBulan(bulan)} ${tahun}`,
    total: rows.length,
    sebelumnya,
    rincian: rincian.filter((x) => x.baris.length > 0),
    contoh,
    urlDaftar: `/nominatif?${q.toString()}`,
  };
}
