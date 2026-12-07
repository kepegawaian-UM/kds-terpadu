/**
 * Beda sengaja dari KDS1 (ditemukan pada uji berkas SIMPEGA asli, 14 Okt 2026): teks Jabatan Tambahan yang PERSIS sama dengan satu nama role
 * di master dan kebetulan diawali nama role lain ("Sekretaris merangkap Bendahara Tim Pengelola Sertifikasi Dosen" = JBT-81) tetap SATU
 * jabatan, tidak dipecah menjadi dua. Master dari kds_test (sama dengan master KDS2).
 */
import { afterAll, describe, expect, it } from "vitest";
import { PrismaClient } from "@prisma/client";

import { resolveJabatanTambahan } from "@/lib/domain/classify";
import { loadMasterCache } from "@/lib/domain/masterCache";
import type { RawNominatifRow } from "@/lib/excel/types";

const ada = Boolean(process.env.TEST_DATABASE_URL);
const prisma = new PrismaClient();
afterAll(() => prisma.$disconnect());

const baris = (jabatanTambahan: string, unitKolom = ""): RawNominatifRow => ({ nip: "198001012005011001", jabatanTambahanRaw: jabatanTambahan, unitKerjaJabatanTambahanRaw: unitKolom, subagUnitKerjaRaw: "", unitKerjaIndukRaw: "", direktoratFakultasRaw: "" } as unknown as RawNominatifRow);

describe.skipIf(!ada)("Jabatan Tambahan: kecocokan persis menang atas pemecahan 'merangkap'", () => {
  it("nama role master yang memuat 'merangkap' dan diawali nama role lain menjadi satu slot", async () => {
    const master = await loadMasterCache(prisma);
    const gabungan = master.jabatanTambahanRole.find((r) => r.kode === "JBT-81")!;
    expect(gabungan.namaRole).toBe("Sekretaris merangkap Bendahara Tim Pengelola Sertifikasi Dosen");
    for (const teks of [gabungan.namaRole, `  ${gabungan.namaRole.toUpperCase()}  `]) {
      const h = resolveJabatanTambahan(baris(teks), master, new Map(), "Dosen");
      expect(h, teks).toEqual({ slots: [expect.objectContaining({ jabatanTambahanRoleKode: "JBT-81", unitAsalKode: null, programStudiKode: null })] });
    }
  });

  it("teks yang memuat dua jabatan sungguhan tetap dipecah (perilaku KDS1 tidak berubah)", async () => {
    const master = await loadMasterCache(prisma);
    const unitA = master.unitAsal[0];
    const unitB = master.unitAsal[1];
    const sekretaris = master.jabatanTambahanRole.find((r) => r.namaRole === "Sekretaris")!;
    const bendahara = master.jabatanTambahanRole.find((r) => r.namaRole === "Bendahara")!;
    const h = resolveJabatanTambahan(baris(`${sekretaris.namaRole} ${unitA.nama} merangkap ${bendahara.namaRole} ${unitB.nama}`), master, new Map(), "Tendik");
    expect("slots" in h && h.slots.map((s) => s.jabatanTambahanRoleKode)).toEqual([sekretaris.kode, bendahara.kode]);
  });

  it("koma di antara kata role pada teks sumber diabaikan: role panjang master menang atas role pendek (kasus Kepala Seksi Kinerja, 16 Okt 2026)", async () => {
    const master = await loadMasterCache(prisma);
    const panjang = master.jabatanTambahanRole.find((r) => r.namaRole === "Kepala Seksi Kinerja Disiplin dan Sistem Informasi Sumber Daya Manusia")!;
    const direktorat = master.unitAsal.find((u) => u.nama === "Direktorat Sumber Daya Manusia dan Keuangan")!;
    expect(panjang && direktorat).toBeTruthy();
    const dgnKoma = "Kepala Seksi Kinerja, Disiplin, dan Sistem Informasi Sumber Daya Manusia, Direktorat Sumber Daya Manusia, dan Keuangan";
    const tanpaKoma = "Kepala Seksi Kinerja Disiplin dan Sistem Informasi Sumber Daya Manusia Direktorat Sumber Daya Manusia dan Keuangan";
    for (const teks of [dgnKoma, tanpaKoma]) {
      expect(resolveJabatanTambahan(baris(teks), master, new Map(), "Tendik"), teks).toEqual({
        slots: [{ jabatanTambahanRoleKode: panjang.kode, unitAsalKode: direktorat.kode, programStudiKode: null, statusPengangkatan: "Definitif" }],
      });
    }
    // role pendek yang memang dimaksud tetap dikenali (tanpa sisa koma yang menyesatkan)
    const pendek = master.jabatanTambahanRole.find((r) => r.namaRole === "Kepala Seksi Kinerja")!;
    const h = resolveJabatanTambahan(baris("Kepala Seksi Kinerja, Direktorat Sumber Daya Manusia dan Keuangan"), master, new Map(), "Tendik");
    expect("slots" in h && h.slots[0].jabatanTambahanRoleKode).toBe(pendek.kode);
  });

  it("role bertanda ':' (Pembina Asrama ...: <asrama>) tidak ikut toleransi koma: tetap role umum + unit asrama", async () => {
    const master = await loadMasterCache(prisma);
    const umum = master.jabatanTambahanRole.find((r) => r.namaRole === "Pembina Asrama")!;
    const panjang = master.jabatanTambahanRole.find((r) => r.namaRole.startsWith("Pembina Asrama Putra: Asrama Mawar"));
    if (!panjang) return; // master tes tanpa role ini: tidak ada yang dibandingkan
    const h = resolveJabatanTambahan(baris("Pembina Asrama Putra: Asrama Mawar, Kampus III UM"), master, new Map(), "Tendik");
    if ("slots" in h) expect(h.slots[0].jabatanTambahanRoleKode).not.toBe(panjang.kode);
    else expect(h).toHaveProperty("issue"); // unit asrama hanya ada di salinan kerja lokal, bukan di master tes: tidak boleh berpindah ke role panjang
    expect(umum).toBeTruthy();
  });

  // Nov 2026: SIMPEGA mulai menulis prodi pascasarjana bergaya "S2 <Nama>"/"S3 <Nama>" (mis. "Program Studi S2 - Fisika"), sedangkan master
  // sebagian besar prodi pasca bergaya lama ("<Nama> Program Magister [dan Program Doktor]"). 19 baris Ketua Prodi gagal dicocokkan.
  describe("prodi pascasarjana gaya S2/S3 pada sumber, master gaya Program Magister/Doktor", () => {
    const FAK_MIPA = "Fakultas Matematika dan Ilmu Pengetahuan Alam";
    // masterLama: master sebelum 14 prodi gabungan dipecah (kode PRD-135 ke atas adalah pecahan S2/S3, 7 Des 2026)
    const slots = async (teks: string, unitKolom = "", masterLama = false) => {
      const penuh = await loadMasterCache(prisma);
      const master = masterLama ? { ...penuh, programStudi: penuh.programStudi.filter((p) => Number(p.kode.slice(4)) < 135) } : penuh;
      const h = resolveJabatanTambahan(baris(teks, unitKolom), master, new Map(), "Dosen");
      return "slots" in h ? h.slots.map((s) => `${s.jabatanTambahanRoleKode}/${s.programStudiKode ?? "-"}/${s.unitAsalKode ?? "-"}/${s.statusPengangkatan}`) : "ISSUE";
    };

    it("satu jabatan: S2 Fisika -> prodi 'Fisika Program Magister' (JBT-50 Ketua Program Studi)", async () => {
      expect(await slots(`Ketua Program Studi S2 Fisika ${FAK_MIPA}`, "Program Studi S2 - Fisika")).toEqual(["JBT-50/PRD-014/-/Definitif"]);
      expect(await slots(`Ketua Program Studi S2 Kimia ${FAK_MIPA}`)).toEqual(["JBT-50/PRD-016/-/Definitif"]);
      expect(await slots("Ketua Program Studi S2 Pendidikan Khusus Fakultas Ilmu Pendidikan")).toEqual(["JBT-50/PRD-028/-/Definitif"]);
    });

    it("S3 merangkap S2: tiap jenjang punya prodinya sendiri di master (pecahan 7 Des) sehingga menjadi DUA slot, urutan mengikuti teks", async () => {
      expect(await slots(`Ketua Program Studi S3 Pendidikan Biologi merangkap Ketua Program Studi S2 Pendidikan Biologi ${FAK_MIPA}`)).toEqual(["JBT-50/PRD-145/-/Definitif", "JBT-50/PRD-144/-/Definitif"]);
      expect(await slots(`Ketua Program Studi S3 Pendidikan Kimia merangkap Ketua Program Studi S2 Pendidikan Kimia ${FAK_MIPA}`)).toEqual(["JBT-50/PRD-155/-/Definitif", "JBT-50/PRD-154/-/Definitif"]);
      expect(await slots("Ketua Program Studi S3 Bimbingan dan Konseling merangkap Ketua Program Studi S2 Bimbingan dan Konseling Fakultas Ilmu Pendidikan")).toEqual(["JBT-50/PRD-136/-/Definitif", "JBT-50/PRD-135/-/Definitif"]);
      // status pengangkatan mengikuti bagian masing-masing (Plt hanya pada bagian yang bertanda Plt)
      expect(await slots("Plt. Ketua Program Studi S3 Pendidikan Nonformal merangkap Ketua Program Studi S2 Pendidikan Nonformal Fakultas Ilmu Pendidikan")).toEqual(["JBT-50/PRD-159/-/Plt", "JBT-50/PRD-158/-/Definitif"]);
    });

    it("master LAMA (prodi gabungan tanpa pecahan): S3 merangkap S2 tetap satu slot karena dua bagian jatuh ke prodi yang sama; satu jenjang saja memilih prodi tunggal bila ada", async () => {
      expect(await slots(`Ketua Program Studi S3 Pendidikan Biologi merangkap Ketua Program Studi S2 Pendidikan Biologi ${FAK_MIPA}`, "", true)).toEqual(["JBT-50/PRD-023/-/Definitif"]);
      expect(await slots("Plt. Ketua Program Studi S3 Pendidikan Nonformal merangkap Ketua Program Studi S2 Pendidikan Nonformal Fakultas Ilmu Pendidikan", "", true)).toEqual(["JBT-50/PRD-099/-/Plt"]);
      // master baru: satu jenjang saja langsung ke prodi jenjang itu, bukan ke prodi gabungan lama
      expect(await slots(`Ketua Program Studi S2 Pendidikan Biologi ${FAK_MIPA}`)).toEqual(["JBT-50/PRD-144/-/Definitif"]);
      expect(await slots(`Ketua Program Studi S3 Pendidikan Biologi ${FAK_MIPA}`)).toEqual(["JBT-50/PRD-145/-/Definitif"]);
    });

    it("S3 dan S2 beda prodi di master tetap dua slot", async () => {
      expect(await slots("Ketua Program Studi S3 Ilmu Akuntansi merangkap Ketua Program Studi S2 Akuntansi Fakultas Ekonomi dan Bisnis")).toEqual(["JBT-50/PRD-015/-/Definitif", "JBT-50/PRD-119/-/Definitif"]);
    });

    it("prodi bernama mirip tidak tertukar: 'Pendidikan Bahasa Indonesia Bagi Penutur Asing' tetap prodi sendiri", async () => {
      expect(await slots("Ketua Program Studi S2 Pendidikan Bahasa Indonesia Bagi Penutur Asing Fakultas Sastra")).toEqual(["JBT-50/PRD-094/-/Definitif"]);
      expect(await slots("Ketua Program Studi S3 Pendidikan Bahasa Indonesia merangkap Ketua Program Studi S2 Pendidikan Bahasa Indonesia Fakultas Sastra")).toEqual(["JBT-50/PRD-141/-/Definitif", "JBT-50/PRD-140/-/Definitif"]);
    });

    it("teks jabatan dan kolom Unit Kerja menyebut prodi berbeda (S2 Matematika vs S2 - Pendidikan Matematika): tidak ditebak, perlu keputusan manual", async () => {
      expect(await slots(`Ketua Program Studi S2 Matematika ${FAK_MIPA}`, "Program Studi S2 - Pendidikan Matematika")).toBe("ISSUE");
      expect(await slots(`Ketua Program Studi S2 Biologi ${FAK_MIPA}`, "Program Studi S2 - Pendidikan Biologi")).toBe("ISSUE");
      // tanpa pertentangan (kolom unit kosong atau sama) tetap otomatis
      expect(await slots(`Ketua Program Studi S2 Matematika ${FAK_MIPA}`)).toEqual(["JBT-50/PRD-019/-/Definitif"]);
      expect(await slots(`Ketua Program Studi S2 Matematika ${FAK_MIPA}`, "Program Studi S2 - Matematika")).toEqual(["JBT-50/PRD-019/-/Definitif"]);
    });

    it("kolom Unit Kerja yang hanya menyingkat nama prodi dari teks jabatan bukan pertentangan (regresi 7 Des: BIPA dan PJJ Pendidikan Dasar)", async () => {
      expect(await slots("Ketua Program Studi S2 Pendidikan Bahasa Indonesia Bagi Penutur Asing Sekolah Pascasarjana", "Program Studi S2 Bahasa Indonesia Bagi Penutur Asing")).toEqual(["JBT-50/PRD-094/-/Definitif"]);
      expect(await slots("Ketua Program Studi S2 PJJ Pendidikan Dasar Sekolah Pascasarjana", "Program Studi S2 - Pendidikan Dasar")).toEqual(["JBT-50/PRD-090/-/Definitif"]);
      // sebaliknya (teks jabatan lebih umum daripada kolom) tetap pertentangan
      expect(await slots(`Ketua Program Studi S2 Biologi ${"Fakultas Matematika dan Ilmu Pengetahuan Alam"}`, "Program Studi S2 - Pendidikan Biologi")).toBe("ISSUE");
    });

    it("teks jabatan tidak memuat prodi lengkap tetapi kolom Unit Kerja menyebutnya (Pendidikan Bisnis -> S2 Pendidikan Bisnis dan Manajemen)", async () => {
      expect(await slots("Plt. Ketua Program Studi S2 Pendidikan Bisnis Fakultas Ekonomi dan Bisnis", "Program Studi S2 - Pendidikan Bisnis dan Manajemen")).toEqual(["JBT-50/PRD-096/-/Plt"]);
      expect(await slots("Plt. Ketua Program Studi S2 Pendidikan Bisnis Fakultas Ekonomi dan Bisnis")).toBe("ISSUE"); // tanpa kolom unit tidak ditebak
    });

    it("prodi yang memang tidak ada padanannya di master tetap meminta keputusan (S2 Pendidikan Bahasa Arab: master 'Keguruan Bahasa Arab')", async () => {
      expect(await slots("Ketua Program Studi S3 Pendidikan Bahasa Arab merangkap Ketua Program Studi S2 Pendidikan Bahasa Arab Fakultas Sastra")).toBe("ISSUE");
    });
  });
});
