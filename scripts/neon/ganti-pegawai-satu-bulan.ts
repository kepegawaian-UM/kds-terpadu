/**
 * Mengganti SATU baris Nominatif satu bulan (mis. pegawai yang berpindah dari Akademisi Luar ber-NIP placeholder menjadi Dosen PNS ber-NIP asli) dengan hasil
 * klasifikasi berkas SIMPEGA terbaru milik pegawai itu. Baris lama dihapus, baris baru memakai batch yang sama (snapshot bulan itu tetap utuh). Keputusan pengguna 7 Des 2026.
 *
 * Pakai: npx tsx scripts/neon/ganti-pegawai-satu-bulan.ts --berkas <xlsx 1 pegawai> --nip-baru <NIP asli> --nip-lama <NIP lama> --bulan 11 --tahun 2026
 * DRY-RUN secara bawaan (hanya membaca); tambah --ya untuk menulis (satu transaksi, lalu verifikasi). Jalankan cadangan Neon dulu. Tidak mencetak data pribadi.
 */
import "dotenv/config";
import { readFileSync } from "node:fs";
import { PrismaClient } from "@prisma/client";

import { klasifikasiBerkas } from "../../lib/standarisasi/proses";
import { bacaEnvNeon } from "./env-neon";

const arg = (k: string) => {
  const i = process.argv.indexOf(`--${k}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
};
const eksekusi = process.argv.includes("--ya");
const berkas = arg("berkas");
const nipBaru = arg("nip-baru");
const nipLama = arg("nip-lama");
const bulan = Number(arg("bulan"));
const tahun = Number(arg("tahun"));
if (!berkas || !nipBaru || !nipLama || !bulan || !tahun) throw new Error("Argumen kurang: --berkas --nip-baru --nip-lama --bulan --tahun");

const env = bacaEnvNeon();
if (!/\.ap-southeast-1\.aws\.neon\.tech\//.test(env.DATABASE_URL_UNPOOLED ?? "")) throw new Error("DATABASE_URL_UNPOOLED di .env.neon bukan Neon Singapura.");
const neon = new PrismaClient({ datasourceUrl: env.DATABASE_URL_UNPOOLED });

async function main() {
  console.log(eksekusi ? "MODE: EKSEKUSI (--ya)" : "MODE: DRY-RUN (hanya membaca)");
  const lama = await neon.nominatifBulanan.findUnique({ where: { pegawaiNip_bulan_tahun: { pegawaiNip: nipLama!, bulan, tahun } }, include: { jabatanTambahan: true } });
  if (!lama) throw new Error("Baris lama tidak ditemukan di bulan itu.");
  const sudahAda = await neon.nominatifBulanan.findUnique({ where: { pegawaiNip_bulan_tahun: { pegawaiNip: nipBaru!, bulan, tahun } } });
  if (sudahAda) throw new Error("NIP baru sudah punya baris di bulan itu; hentikan.");
  console.log(`Lama: jenis ${lama.jenisPegawaiKode}, status ${lama.statusKepegawaianKode}, golongan ${lama.golonganKode}, unit ${lama.unitAsalKode}, batch #${lama.uploadBatchId}, slot jabatan ${lama.jabatanTambahan.length}`);

  const h = await klasifikasiBerkas(neon, new Uint8Array(readFileSync(berkas!)), bulan, tahun);
  console.log(`Klasifikasi berkas: ${h.nominatif.length} lolos, ${h.bermasalah.length} bermasalah`);
  if (h.nominatif.length !== 1 || h.bermasalah.length !== 0) {
    for (const b of h.bermasalah) console.log("  bermasalah:", b.alasanUtama, "-", b.detailAlasan.slice(0, 300));
    throw new Error("Berkas harus berisi tepat satu pegawai yang lolos klasifikasi.");
  }
  const baru = h.nominatif[0];
  if (baru.pegawaiNip !== nipBaru) throw new Error("NIP di berkas tidak sama dengan --nip-baru.");
  console.log(`Baru: jenis ${baru.jenisPegawaiKode}, status ${baru.statusKepegawaianKode}, golongan ${baru.golonganKode}, unit ${baru.unitAsalKode}, dosen ${baru.jabatanFungsionalDosenKode ?? "-"}, slot jabatan ${h.jabatan.length}`);

  const totalSebelum = await neon.nominatifBulanan.count({ where: { bulan, tahun } });
  console.log(`Nominatif ${bulan}/${tahun} sekarang: ${totalSebelum} baris`);
  if (!eksekusi) {
    console.log("\nDRY-RUN selesai. Tidak ada yang ditulis. Tambahkan --ya setelah cadangan Neon dibuat.");
    return;
  }

  await neon.$transaction(
    async (tx) => {
      await tx.nominatifBulanan.delete({ where: { id: lama.id } });
      await tx.pegawai.upsert({ where: { nip: nipBaru! }, create: { nip: nipBaru! }, update: {} });
      const dibuat = await tx.nominatifBulanan.create({ data: { ...baru, bulan, tahun, uploadBatchId: lama.uploadBatchId } });
      if (h.jabatan.length > 0) await tx.nominatifBulananJabatanTambahan.createMany({ data: h.jabatan.map(({ indeksNominatif: _i, ...slot }) => ({ nominatifBulananId: dibuat.id, ...slot })) });
      await tx.auditLog.create({
        data: {
          namaTabel: "nominatif_bulanan", idRecord: String(dibuat.id), fieldDiubah: "ganti_pegawai_satu_bulan",
          nilaiLama: `${lama.jenisPegawaiKode}/${lama.statusKepegawaianKode} NIP ${nipLama} (${bulan}/${tahun})`, nilaiBaru: `${baru.jenisPegawaiKode}/${baru.statusKepegawaianKode} NIP ${nipBaru} (${bulan}/${tahun})`,
          diubahOleh: "Admin SDM (via Claude)", diubahPada: new Date(), aksi: "UPDATE",
        },
      });
    },
    { timeout: 120_000, maxWait: 20_000 },
  );

  const cek = await neon.nominatifBulanan.findUnique({ where: { pegawaiNip_bulan_tahun: { pegawaiNip: nipBaru!, bulan, tahun } }, include: { jabatanTambahan: true } });
  const lamaMasih = await neon.nominatifBulanan.count({ where: { pegawaiNip: nipLama!, bulan, tahun } });
  const totalSesudah = await neon.nominatifBulanan.count({ where: { bulan, tahun } });
  console.log("\nVERIFIKASI");
  console.log(`  baris baru ada: ${Boolean(cek)} | jenis ${cek?.jenisPegawaiKode} | slot jabatan ${cek?.jabatanTambahan.length}`);
  console.log(`  baris lama tersisa: ${lamaMasih} (harus 0) | total ${totalSesudah} (sebelum ${totalSebelum}, harus sama)`);
  const ok = Boolean(cek) && lamaMasih === 0 && totalSesudah === totalSebelum;
  console.log(ok ? "\nSELESAI DAN TERVERIFIKASI." : "\nVERIFIKASI GAGAL: periksa hasilnya.");
  if (!ok) process.exit(1);
}

main()
  .catch((e) => {
    console.error("Gagal:", e instanceof Error ? e.message.slice(0, 400) : e);
    process.exit(1);
  })
  .finally(() => neon.$disconnect());
