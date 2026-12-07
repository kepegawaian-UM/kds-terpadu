/**
 * Memecah prodi pascasarjana gabungan ("<Nama> Program Magister dan Program Doktor", PRD-099) di Neon menjadi prodi S2 dan S3, lalu memigrasikan riwayat:
 * slot Jabatan Tambahan yang menunjuk prodi gabungan diganti dua slot (S2 lalu S3, urutan slot terjaga) di semua bulan, dan nilai Kamus Koreksi yang menunjuk
 * prodi gabungan ditulis ulang. Prodi gabungan lama TIDAK dihapus (riwayat/paritas master). Keputusan pengguna 7 Des 2026.
 *
 * Pakai: `npx tsx scripts/neon/pecah-prodi-gabungan.ts` = DRY-RUN (hanya membaca, mencetak rencana); tambah `--ya` untuk menulis (satu transaksi, lalu verifikasi).
 * Jalankan cadangan Neon dulu (`scripts/cadangan/cadangkan-database.ps1`). Tidak mencetak nama atau NIP pegawai.
 */
import "dotenv/config";
import { PrismaClient } from "@prisma/client";

import tambahan from "../../prisma/seed-data/tambahanTerpadu.json";
import { type PetaPecahan, pecahSlotBaris, tulisUlangNilaiKamus } from "../../lib/standarisasi/pecahProdi";
import { bacaEnvNeon } from "./env-neon";

const eksekusi = process.argv.includes("--ya");
const env = bacaEnvNeon();
if (!/\.ap-southeast-1\.aws\.neon\.tech\//.test(env.DATABASE_URL_UNPOOLED ?? "")) throw new Error("DATABASE_URL_UNPOOLED di .env.neon bukan Neon Singapura.");
const neon = new PrismaClient({ datasourceUrl: env.DATABASE_URL_UNPOOLED });

const S3_KHUSUS: Record<string, string> = { "PRD-018": "S3 Ilmu Manajemen" }; // S3 Manajemen = prodi yang sudah ada (PRD-133)
const dasar = (nama: string, kode: string) => (kode === "PRD-099" ? "Pendidikan Non Formal" : nama.replace(/ Program Magister dan Program Doktor$/, ""));

async function main() {
  console.log(eksekusi ? "MODE: EKSEKUSI (--ya)" : "MODE: DRY-RUN (hanya membaca)");
  const semua = await neon.programStudi.findMany({ orderBy: { kode: "asc" } });
  const gabungan = semua.filter((p) => / Program Magister dan Program Doktor$/.test(p.nama) || p.kode === "PRD-099");
  const ekstra = tambahan.programStudi;
  const kodeNeon = new Set(semua.map((p) => p.kode));
  for (const e of ekstra) {
    const ada = semua.find((p) => p.kode === e.kode);
    if (ada && ada.nama !== e.nama) throw new Error(`Kode ${e.kode} sudah dipakai prodi lain di Neon (${ada.nama}).`);
  }
  const perluDibuat = ekstra.filter((e) => !kodeNeon.has(e.kode));
  const kodeDariNama = new Map([...semua.map((p) => [p.nama.toLowerCase(), p.kode] as const), ...ekstra.map((e) => [e.nama.toLowerCase(), e.kode] as const)]);

  const peta: PetaPecahan = {};
  for (const g of gabungan) {
    const d = dasar(g.nama, g.kode);
    const s2 = kodeDariNama.get(`S2 ${d}`.toLowerCase());
    const s3 = kodeDariNama.get((S3_KHUSUS[g.kode] ?? `S3 ${d}`).toLowerCase());
    if (!s2 || !s3) throw new Error(`Prodi pecahan untuk ${g.kode} (${d}) tidak ditemukan.`);
    peta[g.kode] = { s2, s3 };
  }
  console.log(`Prodi gabungan: ${gabungan.length} | prodi baru yang perlu dibuat di Neon: ${perluDibuat.length} dari ${ekstra.length}`);

  // ---- rencana slot riwayat ----
  const slotGab = await neon.nominatifBulananJabatanTambahan.findMany({ where: { programStudiKode: { in: Object.keys(peta) } }, select: { nominatifBulananId: true } });
  const idNominatif = [...new Set(slotGab.map((s) => s.nominatifBulananId))].sort((a, b) => a - b);
  const semuaSlot = await neon.nominatifBulananJabatanTambahan.findMany({ where: { nominatifBulananId: { in: idNominatif } }, orderBy: { id: "asc" } });
  const perBaris = new Map<number, typeof semuaSlot>();
  for (const s of semuaSlot) perBaris.set(s.nominatifBulananId, [...(perBaris.get(s.nominatifBulananId) ?? []), s]);
  const barisBaru: { nominatifBulananId: number; jabatanTambahanRoleKode: string; unitAsalKode: string | null; programStudiKode: string | null; statusPengangkatan: string }[] = [];
  let dipecah = 0;
  let maksSlot = 0;
  for (const id of idNominatif) {
    const awal = perBaris.get(id)!.map((s) => ({ roleKode: s.jabatanTambahanRoleKode, unitAsalKode: s.unitAsalKode, programStudiKode: s.programStudiKode, statusPengangkatan: s.statusPengangkatan }));
    const { baru, dipecah: n } = pecahSlotBaris(awal, peta);
    dipecah += n;
    maksSlot = Math.max(maksSlot, baru.length);
    for (const s of baru) barisBaru.push({ nominatifBulananId: id, jabatanTambahanRoleKode: s.roleKode, unitAsalKode: s.unitAsalKode, programStudiKode: s.programStudiKode, statusPengangkatan: s.statusPengangkatan });
  }
  console.log(`Baris Nominatif terdampak: ${idNominatif.length} | slot sebelum: ${semuaSlot.length} | slot sesudah: ${barisBaru.length} | slot gabungan dipecah: ${dipecah} | slot terbanyak per baris sesudahnya: ${maksSlot}`);
  if (maksSlot > 3) throw new Error("Ada baris dengan lebih dari 3 slot setelah dipecah; hentikan dan putuskan manual.");

  // ---- rencana Kamus ----
  const kamus = await neon.kamusKoreksi.findMany({ where: { jenisField: "JabatanTambahan" }, select: { id: true, nilaiResolusi: true } });
  const kamusBaru: { id: string; nilai: string }[] = [];
  let kamusGagal = 0;
  for (const k of kamus) {
    if (!Object.keys(peta).some((c) => k.nilaiResolusi.includes(`PRODI:${c}`))) continue;
    const baru = tulisUlangNilaiKamus(k.nilaiResolusi, peta);
    if (baru) kamusBaru.push({ id: k.id, nilai: baru });
    else kamusGagal++;
  }
  console.log(`Entri Kamus JabatanTambahan yang ditulis ulang: ${kamusBaru.length} | tidak bisa ditulis ulang otomatis (melebihi 3 slot): ${kamusGagal}`);

  const nominatifSebelum = await neon.nominatifBulanan.count();
  const slotTotalSebelum = await neon.nominatifBulananJabatanTambahan.count();
  console.log(`Nominatif total: ${nominatifSebelum} | slot Jabatan Tambahan total: ${slotTotalSebelum}`);
  if (!eksekusi) {
    console.log("\nDRY-RUN selesai. Tidak ada yang ditulis. Tambahkan --ya setelah cadangan Neon dibuat.");
    return;
  }

  await neon.$transaction(
    async (tx) => {
      if (perluDibuat.length > 0) await tx.programStudi.createMany({ data: perluDibuat.map((e) => ({ kode: e.kode, nama: e.nama, jenjang: e.jenjang, unitAsalKode: e.unitAsalKode, statusValidasi: e.statusValidasi })) });
      await tx.nominatifBulananJabatanTambahan.deleteMany({ where: { nominatifBulananId: { in: idNominatif } } });
      await tx.nominatifBulananJabatanTambahan.createMany({ data: barisBaru });
      for (const k of kamusBaru) await tx.kamusKoreksi.update({ where: { id: k.id }, data: { nilaiResolusi: k.nilai } });
      await tx.auditLog.create({
        data: {
          namaTabel: "mst_program_studi", idRecord: "pecah_prodi_gabungan", fieldDiubah: "pecah_prodi_gabungan", nilaiLama: `${gabungan.length} prodi gabungan, ${semuaSlot.length} slot riwayat`,
          nilaiBaru: `${perluDibuat.length} prodi S2/S3 dibuat, ${barisBaru.length} slot riwayat, ${kamusBaru.length} entri Kamus ditulis ulang`, diubahOleh: "Admin SDM (migrasi via Claude)", diubahPada: new Date(), aksi: "UPDATE",
        },
      });
    },
    { timeout: 300_000, maxWait: 30_000 },
  );

  // ---- verifikasi ----
  const kodeGab = Object.keys(peta);
  const masihGabungan = await neon.nominatifBulananJabatanTambahan.count({ where: { programStudiKode: { in: kodeGab } } });
  const slotSesudah = await neon.nominatifBulananJabatanTambahan.groupBy({ by: ["nominatifBulananId"], _count: { _all: true }, where: { nominatifBulananId: { in: idNominatif } } });
  const terbanyak = Math.max(...slotSesudah.map((s) => s._count._all));
  const nominatifSesudah = await neon.nominatifBulanan.count();
  const kamusSisa = (await neon.kamusKoreksi.findMany({ where: { jenisField: "JabatanTambahan" }, select: { nilaiResolusi: true } })).filter((k) => kodeGab.some((c) => k.nilaiResolusi.includes(`PRODI:${c}`))).length;
  console.log("\nVERIFIKASI");
  console.log(`  slot yang masih menunjuk prodi gabungan: ${masihGabungan} (harus 0)`);
  console.log(`  slot terbanyak per baris: ${terbanyak} (maks 3) | slot di baris terdampak: ${slotSesudah.reduce((a, s) => a + s._count._all, 0)} (rencana ${barisBaru.length})`);
  console.log(`  baris Nominatif total: ${nominatifSesudah} (sebelum ${nominatifSebelum}, harus sama)`);
  console.log(`  Kamus yang masih menunjuk prodi gabungan: ${kamusSisa}`);
  const ok = masihGabungan === 0 && terbanyak <= 3 && nominatifSesudah === nominatifSebelum && slotSesudah.reduce((a, s) => a + s._count._all, 0) === barisBaru.length;
  console.log(ok ? "\nSELESAI DAN TERVERIFIKASI." : "\nVERIFIKASI GAGAL: periksa hasilnya sebelum melanjutkan.");
  if (!ok) process.exit(1);
}

main()
  .catch((e) => {
    console.error("Gagal:", e instanceof Error ? e.message.slice(0, 300) : e);
    process.exit(1);
  })
  .finally(() => neon.$disconnect());
