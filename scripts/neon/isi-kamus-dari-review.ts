/**
 * Mengisi Kamus Koreksi "JabatanTambahan" dari keputusan Review yang SUDAH diselesaikan tetapi tidak sempat diingat (centang "Ingat" dulu tidak aktif bawaan, atau
 * diselesaikan lewat skrip/koreksi manual). Untuk tiap baris Review Terselesaikan beralasan JabatanTambahanTidakDikenali: slot jabatan tambahan yang kini tersimpan di
 * Nominatif pegawai itu pada bulan batch menjadi nilai Kamus untuk teks mentahnya. Kunci yang sudah ada di Kamus TIDAK ditimpa; bila teks yang sama pernah diputuskan
 * berbeda, keputusan bulan terbaru yang dipakai. Keputusan pengguna 8 Des 2026.
 *
 * Pakai: npx tsx scripts/neon/isi-kamus-dari-review.ts (DRY-RUN) | --ya (tulis, satu transaksi, lalu verifikasi). Jalankan cadangan Neon dulu. Tidak mencetak NIP/nama.
 */
import "dotenv/config";
import { PrismaClient } from "@prisma/client";

import { encodeJabatanTambahan, kunciJabatanTambahan } from "../../lib/domain/classify";
import type { RawNominatifRow } from "../../lib/excel/types";
import { bacaEnvNeon } from "./env-neon";

const eksekusi = process.argv.includes("--ya");
const env = bacaEnvNeon();
if (!/\.ap-southeast-1\.aws\.neon\.tech\//.test(env.DATABASE_URL_UNPOOLED ?? "")) throw new Error("DATABASE_URL_UNPOOLED di .env.neon bukan Neon Singapura.");
const neon = new PrismaClient({ datasourceUrl: env.DATABASE_URL_UNPOOLED });

async function main() {
  console.log(eksekusi ? "MODE: EKSEKUSI (--ya)" : "MODE: DRY-RUN (hanya membaca)");
  const baris = await neon.barisBermasalah.findMany({ where: { status: "Terselesaikan", alasanUtama: "JabatanTambahanTidakDikenali" }, include: { uploadBatch: { select: { bulan: true, tahun: true } } } });
  baris.sort((a, b) => (a.uploadBatch.tahun ?? 0) - (b.uploadBatch.tahun ?? 0) || (a.uploadBatch.bulan ?? 0) - (b.uploadBatch.bulan ?? 0));
  const kamusAda = new Set((await neon.kamusKoreksi.findMany({ where: { jenisField: "JabatanTambahan" }, select: { kunciMentah: true } })).map((k) => k.kunciMentah));

  const rencana = new Map<string, string>(); // kunci -> nilai (bulan terbaru menang)
  let tanpaNominatif = 0;
  let tanpaSlot = 0;
  for (const b of baris) {
    const raw = b.dataMentah as unknown as RawNominatifRow;
    if (!raw.jabatanTambahanRaw?.trim()) continue;
    const n = await neon.nominatifBulanan.findUnique({ where: { pegawaiNip_bulan_tahun: { pegawaiNip: b.nip, bulan: b.uploadBatch.bulan!, tahun: b.uploadBatch.tahun! } }, include: { jabatanTambahan: { orderBy: { id: "asc" } } } });
    if (!n) { tanpaNominatif++; continue; }
    if (n.jabatanTambahan.length === 0) { tanpaSlot++; continue; }
    const kunci = kunciJabatanTambahan(raw);
    if (kamusAda.has(kunci)) continue;
    rencana.set(kunci, encodeJabatanTambahan(n.jabatanTambahan.map((j) => ({ jabatanTambahanRoleKode: j.jabatanTambahanRoleKode, unitAsalKode: j.unitAsalKode, programStudiKode: j.programStudiKode, statusPengangkatan: j.statusPengangkatan }))));
  }
  console.log(`Baris Review jabatan tambahan terselesaikan: ${baris.length} | tanpa Nominatif: ${tanpaNominatif} | Nominatif tanpa slot: ${tanpaSlot}`);
  console.log(`Kamus JabatanTambahan sekarang: ${kamusAda.size} | entri baru yang akan ditambahkan: ${rencana.size}`);
  const menunggu = await neon.barisBermasalah.findMany({ where: { status: "Menunggu", alasanUtama: "JabatanTambahanTidakDikenali" }, select: { dataMentah: true } });
  const tertutup = menunggu.filter((m) => rencana.has(kunciJabatanTambahan(m.dataMentah as unknown as RawNominatifRow))).length;
  console.log(`Baris Review yang masih Menunggu (jabatan tambahan): ${menunggu.length} | akan dikenali oleh entri baru: ${tertutup}`);
  if (!eksekusi) {
    console.log("\nDRY-RUN selesai. Tidak ada yang ditulis. Tambahkan --ya setelah cadangan Neon dibuat.");
    return;
  }
  const pembuat = await neon.user.findFirstOrThrow({ orderBy: { dibuatPada: "asc" }, select: { id: true } });
  await neon.$transaction(async (tx) => {
    for (const [kunci, nilai] of rencana) await tx.kamusKoreksi.create({ data: { jenisField: "JabatanTambahan", kunciMentah: kunci, nilaiResolusi: nilai, dibuatOlehId: pembuat.id } });
    await tx.auditLog.create({
      data: { namaTabel: "kamus_koreksi", idRecord: "isi_kamus_dari_review", fieldDiubah: "JabatanTambahan", nilaiLama: `${kamusAda.size} entri`, nilaiBaru: `+${rencana.size} entri dari Review terselesaikan`, diubahOleh: "Admin SDM (via Claude)", diubahPada: new Date(), aksi: "UPDATE" },
    });
  });
  const sesudah = await neon.kamusKoreksi.count({ where: { jenisField: "JabatanTambahan" } });
  console.log(`\nVERIFIKASI: Kamus JabatanTambahan ${sesudah} (rencana ${kamusAda.size + rencana.size})`);
  if (sesudah !== kamusAda.size + rencana.size) process.exit(1);
  console.log("SELESAI DAN TERVERIFIKASI.");
}

main().catch((e) => { console.error("Gagal:", e instanceof Error ? e.message.slice(0, 400) : e); process.exit(1); }).finally(() => neon.$disconnect());
