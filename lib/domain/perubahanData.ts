/**
 * Perubahan data pegawai antar dua snapshot Nominatif (tambahan Terpadu, tidak ada di KDS1/KDS2): untuk NIP yang ada di KEDUA bulan, bidang mana yang berubah
 * (golongan/pangkat, pendidikan, jabatan fungsional, status, jenis pegawai, unit kerja, jabatan tambahan, nama, TMT). Logika murni, tanpa database,
 * supaya bisa dipakai tampilan (klien) dan ekspor Excel. Perubahan bertanda "mundur" (golongan/pendidikan/jabatan fungsional dosen turun) kemungkinan
 * salah data sumber dan layak dicek.
 */

export const BIDANG_PERUBAHAN = [
  "Golongan/pangkat",
  "Pendidikan terakhir",
  "Jabatan fungsional dosen",
  "Jabatan fungsional tendik",
  "Fungsi umum/pelaksana",
  "Status kepegawaian",
  "Jenis pegawai",
  "Unit kerja",
  "Jabatan tambahan",
  "Nama",
  "TMT",
] as const;
export type BidangPerubahan = (typeof BIDANG_PERUBAHAN)[number];

export type JenisPerubahan = "Naik" | "Turun" | "Berubah" | "Diisi" | "Dikosongkan" | "Baru" | "Berakhir" | "Berganti";

export type SlotJabatanTambahan = { roleKode: string; role: string; target: string; status: string };

/** Satu pegawai pada satu snapshot, dengan nama (bukan kode) untuk ditampilkan. */
export type SnapshotLengkap = {
  nip: string;
  nama: string;
  jenisPegawai: string;
  status: string;
  golongan: string | null;
  pendidikan: string | null;
  jfDosen: string | null;
  jfDosenUrutan: number | null;
  jfTendik: string | null;
  fungsiUmum: string | null;
  unit: string;
  unitInduk: string;
  unitIndukKode: string;
  /** YYYY-MM-DD */
  tmt: string;
  jabatanTambahan: SlotJabatanTambahan[];
};

/** `pengganti`: pemegang baru jabatan tambahan yang dilepas pegawai ini (peran dan prodi/unit sama di bulan tujuan); hanya terisi bila sudah ada. */
export type Perubahan = { bidang: BidangPerubahan; jenis: JenisPerubahan; dari: string; ke: string; mundur: boolean; pengganti?: string };

export type PerubahanPegawai = {
  nip: string;
  nama: string;
  jenisPegawai: string;
  unit: string;
  unitInduk: string;
  unitIndukKode: string;
  perubahan: Perubahan[];
};

const norm = (s: string | null | undefined) => (s ?? "").trim().replace(/\s+/g, " ").toLowerCase();

// ---------- peringkat ----------
const ROMAWI: Record<string, number> = { I: 1, II: 2, III: 3, IV: 4, V: 5, VI: 6, VII: 7, VIII: 8, IX: 9, X: 10, XI: 11, XII: 12, XIII: 13, XIV: 14, XV: 15, XVI: 16, XVII: 17 };

/** ASN "III/b" (skema ASN, nilai romawi*10 + huruf) atau PPPK romawi polos "IX" (skema PPPK); selain itu null. Skema berbeda tidak dibandingkan. */
export function peringkatGolongan(kode: string | null): { skema: "ASN" | "PPPK"; nilai: number } | null {
  const k = (kode ?? "").trim();
  const asn = /^(I|II|III|IV)\/([a-e])$/.exec(k);
  if (asn) return { skema: "ASN", nilai: ROMAWI[asn[1]] * 10 + (asn[2].charCodeAt(0) - 96) };
  if (k in ROMAWI) return { skema: "PPPK", nilai: ROMAWI[k] };
  return null;
}

const URUTAN_PENDIDIKAN: Record<string, number> = {
  sd: 1, sltp: 2, slta: 3, d1: 4, d2: 5, d3: 6, d4: 8, s1: 8, profesi: 9, s2: 10, "spesialis i": 10, "spesialis ii": 11, s3: 11,
}; // D4 (sarjana terapan) setara S1, S2 setara Spesialis I, S3 setara Spesialis II: perpindahan antar jenjang setara bukan "naik"/"turun"
export const peringkatPendidikan = (p: string | null): number | null => URUTAN_PENDIDIKAN[norm(p)] ?? null;

// ---------- perbandingan ----------
type Arah = "naik" | "turun" | "setara" | null;

function bandingkanTeks(a: string | null, b: string | null, arah: () => Arah): Pick<Perubahan, "jenis" | "mundur"> | null {
  if (norm(a) === norm(b)) return null;
  if (!norm(a)) return { jenis: "Diisi", mundur: false };
  if (!norm(b)) return { jenis: "Dikosongkan", mundur: false };
  const r = arah();
  if (r === "naik") return { jenis: "Naik", mundur: false };
  if (r === "turun") return { jenis: "Turun", mundur: true };
  return { jenis: "Berubah", mundur: false };
}

const labelSlot = (s: SlotJabatanTambahan) => `${s.role} - ${s.target}${s.status && s.status !== "Definitif" ? ` [${s.status}]` : ""}`;
const kunciIsiSlot = (s: SlotJabatanTambahan) => `${norm(s.target)}|${norm(s.status)}`;

function perubahanJabatanTambahan(a: SlotJabatanTambahan[], b: SlotJabatanTambahan[]): Perubahan[] {
  const kelompok = (slots: SlotJabatanTambahan[]) => {
    const m = new Map<string, SlotJabatanTambahan[]>();
    for (const s of slots) m.set(s.roleKode, [...(m.get(s.roleKode) ?? []), s]);
    return m;
  };
  const ma = kelompok(a);
  const mb = kelompok(b);
  const hasil: Perubahan[] = [];
  for (const [kode, slotB] of mb) {
    const slotA = ma.get(kode);
    if (!slotA) hasil.push({ bidang: "Jabatan tambahan", jenis: "Baru", dari: "-", ke: slotB.map(labelSlot).join("; "), mundur: false });
    else if (slotA.map(kunciIsiSlot).sort().join("#") !== slotB.map(kunciIsiSlot).sort().join("#")) {
      hasil.push({ bidang: "Jabatan tambahan", jenis: "Berganti", dari: slotA.map(labelSlot).join("; "), ke: slotB.map(labelSlot).join("; "), mundur: false });
    }
  }
  for (const [kode, slotA] of ma) {
    if (!mb.has(kode)) hasil.push({ bidang: "Jabatan tambahan", jenis: "Berakhir", dari: slotA.map(labelSlot).join("; "), ke: "-", mundur: false });
  }
  return hasil;
}

/** Perubahan satu pegawai dari snapshot a ke b (urutan mengikuti BIDANG_PERUBAHAN). Kosong bila tidak ada yang berubah. */
export function perubahanSatuPegawai(a: SnapshotLengkap, b: SnapshotLengkap): Perubahan[] {
  const hasil: Perubahan[] = [];
  const tambah = (bidang: BidangPerubahan, dari: string | null, ke: string | null, arah: () => Arah = () => null) => {
    const r = bandingkanTeks(dari, ke, arah);
    if (r) hasil.push({ bidang, jenis: r.jenis, dari: dari?.trim() || "-", ke: ke?.trim() || "-", mundur: r.mundur });
  };

  tambah("Golongan/pangkat", a.golongan, b.golongan, () => {
    const pa = peringkatGolongan(a.golongan);
    const pb = peringkatGolongan(b.golongan);
    if (!pa || !pb || pa.skema !== pb.skema) return null;
    return pb.nilai > pa.nilai ? "naik" : pb.nilai < pa.nilai ? "turun" : "setara";
  });
  tambah("Pendidikan terakhir", a.pendidikan, b.pendidikan, () => {
    const pa = peringkatPendidikan(a.pendidikan);
    const pb = peringkatPendidikan(b.pendidikan);
    if (pa === null || pb === null) return null;
    return pb > pa ? "naik" : pb < pa ? "turun" : "setara";
  });
  tambah("Jabatan fungsional dosen", a.jfDosen, b.jfDosen, () => {
    // "Belum Diketahui" (urutan di luar jenjang nyata) tidak dibandingkan
    if (a.jfDosenUrutan === null || b.jfDosenUrutan === null || a.jfDosenUrutan > 4 || b.jfDosenUrutan > 4) return null;
    return b.jfDosenUrutan > a.jfDosenUrutan ? "naik" : b.jfDosenUrutan < a.jfDosenUrutan ? "turun" : "setara";
  });
  tambah("Jabatan fungsional tendik", a.jfTendik, b.jfTendik);
  tambah("Fungsi umum/pelaksana", a.fungsiUmum, b.fungsiUmum);
  tambah("Status kepegawaian", a.status, b.status);
  tambah("Jenis pegawai", a.jenisPegawai, b.jenisPegawai);
  tambah("Unit kerja", a.unit, b.unit);
  hasil.push(...perubahanJabatanTambahan(a.jabatanTambahan, b.jabatanTambahan));
  tambah("Nama", a.nama, b.nama);
  tambah("TMT", a.tmt, b.tmt);
  return hasil;
}

/** Hanya NIP yang ada di KEDUA snapshot dan berubah di minimal satu bidang; unit/nama menurut snapshot b (bulan tujuan). Urut menurut nama. */
export function bandingkanPerubahanData(a: SnapshotLengkap[], b: SnapshotLengkap[]): PerubahanPegawai[] {
  const peta = new Map(a.map((x) => [x.nip, x]));
  // pemegang jabatan tambahan bulan tujuan, per peran + prodi/unit (termasuk pegawai yang baru muncul di bulan B)
  const pemegang = new Map<string, { nip: string; nama: string }[]>();
  for (const x of b) for (const j of x.jabatanTambahan) pemegang.set(`${j.roleKode}|${norm(j.target)}`, [...(pemegang.get(`${j.roleKode}|${norm(j.target)}`) ?? []), { nip: x.nip, nama: x.nama }]);
  const hasil: PerubahanPegawai[] = [];
  for (const sb of b) {
    const sa = peta.get(sb.nip);
    if (!sa) continue;
    const perubahan = perubahanSatuPegawai(sa, sb);
    if (perubahan.length === 0) continue;
    for (const x of perubahan) {
      if (x.bidang !== "Jabatan tambahan" || (x.jenis !== "Berakhir" && x.jenis !== "Berganti")) continue;
      // slot yang dilepas = ada di A, tidak lagi dipegang orang ini di B (peran + target sama)
      const masihPegang = new Set(sb.jabatanTambahan.map((j) => `${j.roleKode}|${norm(j.target)}`));
      const dilepas = sa.jabatanTambahan.filter((j) => !masihPegang.has(`${j.roleKode}|${norm(j.target)}`));
      const teks = dilepas.flatMap((j) => {
        const ganti = (pemegang.get(`${j.roleKode}|${norm(j.target)}`) ?? []).filter((o) => o.nip !== sb.nip);
        if (ganti.length === 0) return [];
        const daftar = ganti.map((o) => `${o.nama} (${o.nip})`).join(", ");
        return [dilepas.length > 1 ? `${labelSlot(j)}: ${daftar}` : daftar];
      });
      if (teks.length > 0) x.pengganti = teks.join("; ");
    }
    hasil.push({ nip: sb.nip, nama: sb.nama, jenisPegawai: sb.jenisPegawai, unit: sb.unit, unitInduk: sb.unitInduk, unitIndukKode: sb.unitIndukKode, perubahan });
  }
  return hasil.sort((x, y) => x.nama.localeCompare(y.nama, "id") || x.nip.localeCompare(y.nip));
}

/** Jumlah ORANG yang berubah per bidang (satu orang dihitung sekali per bidang). */
export function ringkasPerBidang(daftar: readonly PerubahanPegawai[]): Record<BidangPerubahan, number> {
  const r = Object.fromEntries(BIDANG_PERUBAHAN.map((b) => [b, 0])) as Record<BidangPerubahan, number>;
  for (const p of daftar) for (const b of new Set(p.perubahan.map((x) => x.bidang))) r[b]++;
  return r;
}
