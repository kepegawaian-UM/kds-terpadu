/**
 * Migrasi prodi pascasarjana gabungan ("<Nama> Program Magister dan Program Doktor", PRD-099) menjadi dua prodi (S2 dan S3), 7 Des 2026. Logika murni (tanpa database)
 * agar bisa diuji: rencana penggantian slot Jabatan Tambahan pada tiap baris Nominatif (urutan slot dipertahankan: Dasar Remunerasi memakai slot pertama) dan
 * penulisan ulang nilai Kamus Koreksi yang menunjuk prodi gabungan.
 */

export type PetaPecahan = Record<string, { s2: string; s3: string }>;

export type SlotRiwayat = { roleKode: string; unitAsalKode: string | null; programStudiKode: string | null; statusPengangkatan: string };

/**
 * Pecah slot yang menunjuk prodi gabungan menjadi slot S2 lalu S3 di tempat yang sama dalam urutan. Target yang sudah ada sebagai slot lain pada baris yang sama
 * (peran dan prodi sama) tidak digandakan. Mengembalikan daftar slot baru lengkap untuk baris itu dan jumlah slot gabungan yang dipecah.
 */
export function pecahSlotBaris(slots: SlotRiwayat[], peta: PetaPecahan): { baru: SlotRiwayat[]; dipecah: number } {
  const sudahAda = (peran: string, prodi: string) => slots.some((s) => s.roleKode === peran && s.programStudiKode === prodi);
  const hasil: SlotRiwayat[] = [];
  let dipecah = 0;
  const tambah = (s: SlotRiwayat) => {
    if (!hasil.some((x) => x.roleKode === s.roleKode && x.unitAsalKode === s.unitAsalKode && x.programStudiKode === s.programStudiKode)) hasil.push(s);
  };
  for (const s of slots) {
    const p = s.programStudiKode ? peta[s.programStudiKode] : undefined;
    if (!p) {
      tambah(s);
      continue;
    }
    dipecah++;
    for (const target of [p.s2, p.s3]) {
      // target yang sudah dipegang slot lain pada baris yang sama (mis. S3 Ilmu Manajemen) tidak digandakan
      if (target !== s.programStudiKode && sudahAda(s.roleKode, target)) continue;
      tambah({ ...s, programStudiKode: target });
    }
  }
  return { baru: hasil, dipecah };
}

/** Tulis ulang nilai Kamus ("ROLE|PRODI:PRD-xxx|Status;..." per slot) yang menunjuk prodi gabungan. Null bila tidak ada yang berubah atau hasilnya melebihi 3 slot. */
export function tulisUlangNilaiKamus(nilai: string, peta: PetaPecahan, maksSlot = 3): string | null {
  const token = nilai.split(";");
  const keluar: string[] = [];
  let berubah = false;
  const tambah = (t: string) => {
    if (!keluar.includes(t)) keluar.push(t);
  };
  for (const t of token) {
    const bagian = t.split("|");
    const target = bagian[1]?.startsWith("PRODI:") ? bagian[1].slice(6) : null;
    const p = target ? peta[target] : undefined;
    if (!p) {
      tambah(t);
      continue;
    }
    berubah = true;
    for (const kode of [p.s2, p.s3]) tambah([bagian[0], `PRODI:${kode}`, bagian[2]].join("|"));
  }
  if (!berubah || keluar.length > maksSlot) return null;
  return keluar.join(";");
}
