/**
 * Detail di balik angka Dashboard Kinerja (panel samping): pegawai yang menyumbang satu batang/titik grafik. Himpunan pegawai, tahun, dan cara menjumlah SAMA dengan
 * dashboardKinerja (snapshot bulan terbaru tahun itu, Dosen/Tendik, nilai komponen diambil angka depannya), jadi total panel = angka di grafik (dibuktikan tests/paritas/ringkasanDetailKinerja.test.ts).
 * Tambahan Terpadu; hanya membaca.
 */
import type { PrismaClient } from "@prisma/client";

import { kueriRencanaKustom } from "./kueri";
import { NAMA_BULAN } from "./periode";
import { urutkanMenurutNama } from "./urutNama";

export type JenisKinerja = "SEMUA" | "DSN" | "TDK";
export const JENIS_KINERJA: JenisKinerja[] = ["SEMUA", "DSN", "TDK"];
const NAMA_JENIS_KINERJA: Record<JenisKinerja, string> = { SEMUA: "Dosen + Tendik", DSN: "Dosen", TDK: "Tendik" };

export type FokusKinerja = { tipe: "unit"; unitInduk: string } | { tipe: "izin"; kode: string } | { tipe: "tren"; kode: string; bulan: number };

export type DetailKinerja = {
  judul: string;
  periode: string;
  /** jumlah hari (jumlah nilai komponen) yang dihitung batang itu */
  total: number;
  pegawaiBernilai: number;
  rincian: { judul: string; baris: { label: string; jumlah: number }[] }[];
  contoh: { id: number; nip: string; nama: string; unit: string; jumlah: number }[];
  urlDaftar: string;
  labelUrl: string;
};

type Db = Pick<PrismaClient, "nominatifBulanan" | "komponenKehadiran" | "unitInduk" | "$transaction">;

const ANGKA = (alias: string) => `COALESCE(NULLIF(substring(${alias} from '^[ ]*[-+]?[0-9]+'), '')::bigint, 0)`;
const JUMLAH_CONTOH = 10;

export class FokusTidakValid extends Error {}

export async function detailKinerja(db: Db, jenis: JenisKinerja, tahun: number, fokus: FokusKinerja): Promise<DetailKinerja> {
  const kodeKomponen = fokus.tipe === "unit" ? "TK" : fokus.kode;
  const komponen = await db.komponenKehadiran.findFirst({ where: { kode: kodeKomponen, kategori: { not: "Rekap" }, tipeNilai: "integer" } });
  if (!komponen) throw new FokusTidakValid("Kategori tidak dikenal.");
  const bulanTren = fokus.tipe === "tren" ? fokus.bulan : null;
  if (bulanTren !== null && (!Number.isInteger(bulanTren) || bulanTren < 1 || bulanTren > 12)) throw new FokusTidakValid("Bulan tidak valid.");

  const bulanAcuan = (await db.nominatifBulanan.aggregate({ where: { tahun }, _max: { bulan: true } }))._max.bulan;
  const jenisDihitung = jenis === "SEMUA" ? ["DSN", "TDK"] : [jenis];
  const snapshot =
    bulanAcuan === null
      ? []
      : await db.nominatifBulanan.findMany({
          where: { tahun, bulan: bulanAcuan, jenisPegawaiKode: { in: jenisDihitung } },
          select: { id: true, pegawaiNip: true, nama: true, jenisPegawai: { select: { nama: true } }, unitAsal: { select: { nama: true, unitInduk: { select: { kode: true, nama: true } } } } },
        });
  const unitInduk = fokus.tipe === "unit" ? fokus.unitInduk.trim() : null;
  const dalamLingkup = unitInduk ? snapshot.filter((s) => s.unitAsal.unitInduk.nama === unitInduk) : snapshot;
  const nips = dalamLingkup.map((s) => s.pegawaiNip);

  const sql = `SELECT r."nip" AS nip, SUM(${ANGKA('d."nilai"')}) AS total
       FROM "rekap_kehadiran_detail" d JOIN "rekap_kehadiran_bulanan" r ON r."id" = d."rekapKehadiranBulananId"
      WHERE r."tahun" = $1 AND r."nip" = ANY($2::text[]) AND d."komponenKode" = $3${bulanTren !== null ? ` AND r."bulan" = $4` : ""}
      GROUP BY r."nip"`;
  const baris = await kueriRencanaKustom<{ nip: string; total: bigint }[]>(db, sql, tahun, nips, kodeKomponen, ...(bulanTren !== null ? [bulanTren] : []));
  const perNip = new Map(baris.map((b) => [b.nip, Number(b.total)]));

  const peg = dalamLingkup.map((s) => ({ id: s.id, nip: s.pegawaiNip, nama: s.nama, unit: s.unitAsal.nama, induk: s.unitAsal.unitInduk.nama, kodeInduk: s.unitAsal.unitInduk.kode, jenis: s.jenisPegawai.nama, jumlah: perNip.get(s.pegawaiNip) ?? 0 }));
  const bernilai = peg.filter((p) => p.jumlah > 0);
  const total = peg.reduce((n, p) => n + p.jumlah, 0);

  const kelompok = (kunci: (p: (typeof peg)[number]) => string) => {
    const m = new Map<string, number>();
    for (const p of bernilai) m.set(kunci(p), (m.get(kunci(p)) ?? 0) + p.jumlah);
    return [...m.entries()].map(([label, jumlah]) => ({ label, jumlah })).sort((a, b) => b.jumlah - a.jumlah || a.label.localeCompare(b.label, "id"));
  };
  const rincian: DetailKinerja["rincian"] = [];
  if (!unitInduk) rincian.push({ judul: "Unit induk", baris: kelompok((p) => p.induk).slice(0, 8) });
  if (jenis === "SEMUA") rincian.push({ judul: "Jenis pegawai", baris: kelompok((p) => p.jenis) });

  const contoh = urutkanMenurutNama(bernilai)
    .sort((a, b) => b.jumlah - a.jumlah)
    .slice(0, JUMLAH_CONTOH)
    .map((p) => ({ id: p.id, nip: p.nip, nama: p.nama, unit: p.unit, jumlah: p.jumlah }));

  const q = new URLSearchParams({ tahun: String(tahun), keaktifan: "aktif" });
  if (bulanTren !== null) q.set("bulan", String(bulanTren));
  for (const j of jenisDihitung) q.append("jenis", j);
  if (unitInduk && dalamLingkup[0]) q.set("unit_induk", dalamLingkup[0].unitAsal.unitInduk.kode);
  const halaman = bulanTren !== null ? "bulanan" : "tahunan";

  const jenisLabel = NAMA_JENIS_KINERJA[jenis];
  const judul = fokus.tipe === "unit" ? `${unitInduk} · TK` : fokus.tipe === "tren" ? `${komponen.nama} · ${NAMA_BULAN[bulanTren!]}` : komponen.nama;
  return {
    judul,
    periode: `${jenisLabel} · ${bulanTren !== null ? `${NAMA_BULAN[bulanTren]} ` : ""}${tahun}`,
    total,
    pegawaiBernilai: bernilai.length,
    rincian: rincian.filter((r) => r.baris.length > 0),
    contoh,
    urlDaftar: `/rekap-kehadiran/${halaman}?${q.toString()}`,
    labelUrl: bulanTren !== null ? "Buka Absensi Bulanan" : "Buka Absensi Tahunan",
  };
}
