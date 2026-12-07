/**
 * Mengganti SATU baris Nominatif satu bulan (mis. pegawai yang berpindah dari Akademisi Luar ber-NIP placeholder menjadi Dosen PNS ber-NIP asli) dengan hasil
 * klasifikasi berkas SIMPEGA terbaru milik pegawai itu. Baris lama dihapus, baris baru memakai batch yang sama (snapshot bulan itu tetap utuh). Keputusan pengguna 7 Des 2026.
 *
 * Pakai: npx tsx scripts/neon/ganti-pegawai-satu-bulan.ts --berkas <xlsx> --bulan 11 --tahun 2026 (--nip-baru <NIP asli> --nip-lama <NIP lama> | --nip a,b : NIP sama, berkas boleh memuat beberapa pegawai)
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
const bulan = Number(arg("bulan"));
const tahun = Number(arg("tahun"));
// Dua mode: --nip-baru + --nip-lama (NIP berpindah) atau --nip a,b,c (NIP sama, berkas boleh memuat beberapa pegawai: baris diganti dengan hasil klasifikasi berkas).
const daftarNip = arg("nip")?.split(",").map((x) => x.trim()).filter(Boolean);
const pasangan: { lama: string; baru: string }[] = daftarNip ? daftarNip.map((n) => ({ lama: n, baru: n })) : arg("nip-baru") && arg("nip-lama") ? [{ lama: arg("nip-lama")!, baru: arg("nip-baru")! }] : [];
if (!berkas || pasangan.length === 0 || !bulan || !tahun) throw new Error("Argumen kurang: --berkas --bulan --tahun dan (--nip a,b ATAU --nip-baru + --nip-lama)");

const env = bacaEnvNeon();
if (!/\.ap-southeast-1\.aws\.neon\.tech\//.test(env.DATABASE_URL_UNPOOLED ?? "")) throw new Error("DATABASE_URL_UNPOOLED di .env.neon bukan Neon Singapura.");
const neon = new PrismaClient({ datasourceUrl: env.DATABASE_URL_UNPOOLED });

async function main() {
  console.log(eksekusi ? "MODE: EKSEKUSI (--ya)" : "MODE: DRY-RUN (hanya membaca)");
  const h = await klasifikasiBerkas(neon, new Uint8Array(readFileSync(berkas!)), bulan, tahun);
  console.log(`Klasifikasi berkas: ${h.nominatif.length} lolos, ${h.bermasalah.length} bermasalah`);
  if (h.bermasalah.length !== 0) {
    for (const b of h.bermasalah) console.log("  bermasalah:", b.alasanUtama, "-", b.detailAlasan.slice(0, 300));
    throw new Error("Semua baris berkas harus lolos klasifikasi.");
  }
  if (h.nominatif.length !== pasangan.length) throw new Error(`Berkas memuat ${h.nominatif.length} pegawai, argumen ${pasangan.length}.`);

  const rencana: { lama: NonNullable<Awaited<ReturnType<typeof ambilLama>>>; baru: (typeof h.nominatif)[number]; slot: typeof h.jabatan }[] = [];
  for (const { lama: nipLama, baru: nipBaru } of pasangan) {
    const lama = await ambilLama(nipLama);
    if (!lama) throw new Error("Baris lama tidak ditemukan di bulan itu.");
    if (nipLama !== nipBaru && (await neon.nominatifBulanan.findUnique({ where: { pegawaiNip_bulan_tahun: { pegawaiNip: nipBaru, bulan, tahun } } }))) throw new Error("NIP baru sudah punya baris di bulan itu; hentikan.");
    const baru = h.nominatif.find((n) => n.pegawaiNip === nipBaru);
    if (!baru) throw new Error("NIP di berkas tidak sama dengan --nip-baru/--nip.");
    const slot = h.jabatan.filter((j) => h.nominatif[j.indeksNominatif] === baru);
    console.log(`Lama: jenis ${lama.jenisPegawaiKode}, status ${lama.statusKepegawaianKode}, golongan ${lama.golonganKode}, unit ${lama.unitAsalKode}, batch #${lama.uploadBatchId}, slot jabatan ${lama.jabatanTambahan.length}`);
    console.log(`Baru: jenis ${baru.jenisPegawaiKode}, status ${baru.statusKepegawaianKode}, golongan ${baru.golonganKode}, unit ${baru.unitAsalKode}, dosen ${baru.jabatanFungsionalDosenKode ?? "-"}, slot jabatan ${slot.length}`);
    rencana.push({ lama, baru, slot });
  }

  const totalSebelum = await neon.nominatifBulanan.count({ where: { bulan, tahun } });
  console.log(`Nominatif ${bulan}/${tahun} sekarang: ${totalSebelum} baris`);
  if (!eksekusi) {
    console.log("\nDRY-RUN selesai. Tidak ada yang ditulis. Tambahkan --ya setelah cadangan Neon dibuat.");
    return;
  }

  await neon.$transaction(
    async (tx) => {
      for (const { lama, baru, slot } of rencana) {
        await tx.nominatifBulanan.delete({ where: { id: lama.id } });
        await tx.pegawai.upsert({ where: { nip: baru.pegawaiNip }, create: { nip: baru.pegawaiNip }, update: {} });
        const dibuat = await tx.nominatifBulanan.create({ data: { ...baru, bulan, tahun, uploadBatchId: lama.uploadBatchId } });
        if (slot.length > 0) await tx.nominatifBulananJabatanTambahan.createMany({ data: slot.map(({ indeksNominatif: _i, ...s }) => ({ nominatifBulananId: dibuat.id, ...s })) });
        await tx.auditLog.create({
          data: {
            namaTabel: "nominatif_bulanan", idRecord: String(dibuat.id), fieldDiubah: "ganti_pegawai_satu_bulan",
            nilaiLama: `${lama.jenisPegawaiKode}/${lama.statusKepegawaianKode} NIP ${lama.pegawaiNip} (${bulan}/${tahun}), slot jabatan ${lama.jabatanTambahan.length}`,
            nilaiBaru: `${baru.jenisPegawaiKode}/${baru.statusKepegawaianKode} NIP ${baru.pegawaiNip} (${bulan}/${tahun}), slot jabatan ${slot.length}`,
            diubahOleh: "Admin SDM (via Claude)", diubahPada: new Date(), aksi: "UPDATE",
          },
        });
      }
    },
    { timeout: 120_000, maxWait: 20_000 },
  );

  console.log("\nVERIFIKASI");
  let ok = true;
  for (const { lama, baru, slot } of rencana) {
    const cek = await neon.nominatifBulanan.findUnique({ where: { pegawaiNip_bulan_tahun: { pegawaiNip: baru.pegawaiNip, bulan, tahun } }, include: { jabatanTambahan: true } });
    const lamaMasih = lama.pegawaiNip === baru.pegawaiNip ? 0 : await neon.nominatifBulanan.count({ where: { pegawaiNip: lama.pegawaiNip, bulan, tahun } });
    const baik = Boolean(cek) && lamaMasih === 0 && cek!.jabatanTambahan.length === slot.length;
    console.log(`  ${baru.pegawaiNip}: baris ada ${Boolean(cek)} | slot jabatan ${cek?.jabatanTambahan.length} (rencana ${slot.length}) | lama tersisa ${lamaMasih}`);
    ok = ok && baik;
  }
  const totalSesudah = await neon.nominatifBulanan.count({ where: { bulan, tahun } });
  console.log(`  total ${totalSesudah} (sebelum ${totalSebelum}, harus sama)`);
  ok = ok && totalSesudah === totalSebelum;
  console.log(ok ? "\nSELESAI DAN TERVERIFIKASI." : "\nVERIFIKASI GAGAL: periksa hasilnya.");
  if (!ok) process.exit(1);
}

function ambilLama(nip: string) {
  return neon.nominatifBulanan.findUnique({ where: { pegawaiNip_bulan_tahun: { pegawaiNip: nip, bulan, tahun } }, include: { jabatanTambahan: true } });
}

main()
  .catch((e) => {
    console.error("Gagal:", e instanceof Error ? e.message.slice(0, 400) : e);
    process.exit(1);
  })
  .finally(() => neon.$disconnect());
