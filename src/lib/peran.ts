import type { Screen } from "@/lib/types";
import type { Modul } from "@/lib/modul";

/**
 * Peran akun dashboard Unmehopa.
 *
 * Susunan perusahaannya: satu pemilik, satu general manager, manajer untuk
 * tiap unit (Turtle Dive Homestay, Eddo Homestay, Dive Center), HRD, keuangan,
 * dan public relation untuk media sosial. Developer memegang sistemnya.
 *
 * Manajer unit memakai peran yang sama, `manajer`, dan unitnya ditentukan oleh
 * `scope` akun (nama properti), yang sudah membatasi properti mana yang boleh
 * dilihat dan diubah.
 *
 * Peran yang tidak dikenal dianggap staf: gagal ke arah yang paling sempit.
 */
export type Peran =
  | "developer"
  | "pemilik"
  | "gm"
  | "manajer"
  | "hrd"
  | "keuangan"
  | "pr"
  | "staf";

export const PERAN: Peran[] = [
  "developer",
  "pemilik",
  "gm",
  "manajer",
  "hrd",
  "keuangan",
  "pr",
  "staf",
];

export const LABEL_PERAN: Record<Peran, string> = {
  developer: "Developer",
  pemilik: "Pemilik",
  gm: "General Manager",
  manajer: "Manajer unit",
  hrd: "HRD",
  keuangan: "Keuangan",
  pr: "Public Relation",
  staf: "Staf",
};

export const KET_PERAN: Record<Peran, string> = {
  developer: "Memegang sistem. Akses penuh, termasuk akun dan pendapatan.",
  pemilik: "Akses penuh seperti developer: semua pengaturan, kunci, akun, dan pendapatan.",
  gm: "Melihat semua unit dan melihat Pengaturan. Tanpa pendapatan. Tidak mengubah pengaturan, kunci, atau akun.",
  manajer: "Mengelola unitnya sendiri: kalender, laporan okupansi, kamar dan harganya, sinkronisasi, dan website unitnya. Tanpa pendapatan. Tidak melihat unit lain dan tidak mengatur akun.",
  hrd: "Melihat daftar pengguna dan perannya.",
  keuangan: "Laporan okupansi, kalender, dan harga kamar semua unit; melihat SDM dan gudang. Pendapatan hanya untuk pemilik dan developer.",
  pr: "Mengelola isi website dan media sosial, dan melihat statistik pengunjung kedua situs.",
  staf: "Kalender dan kamar di properti yang diizinkan. Tanpa angka rupiah.",
};

/* Akun yang dibuat sebelum peran ini dirinci memakai nama lama. */
const LAMA: Record<string, Peran> = { admin: "gm" };

export const rapikanPeran = (v: unknown): Peran => {
  if (typeof v === "string" && v in LAMA) return LAMA[v];
  return PERAN.includes(v as Peran) ? (v as Peran) : "staf";
};

/** Boleh menambah akun, mengubah peran, dan menonaktifkan orang lain. */
export const aksesPenuh = (p: Peran) => p === "developer" || p === "pemilik";

/** Mengubah Pengaturan: sakelar, kunci API, dan tes koneksi. General manager hanya melihat. */
export const ubahPengaturan = (p: Peran) => aksesPenuh(p);

/** Melihat semua properti dan mengubah kamar. Manajer dibatasi ke unitnya. */
export const lihatSemua = (p: Peran) =>
  p === "developer" || p === "pemilik" || p === "gm";

/**
 * Melihat pendapatan: nilai pesanan, pembayaran, piutang, laporan rupiah, dan
 * Keuangan & Aset. Hanya pemilik dan developer, keputusan pemilik 19 Des 2026.
 * Server juga membuang angkanya untuk peran lain (`tanpaUang`), bukan hanya
 * layarnya yang menyembunyikan.
 */
export const lihatUang = (p: Peran) => p === "developer" || p === "pemilik";

/**
 * Melihat harga kamar per malam (tarif yang tertulis di website), bukan
 * pendapatan. Yang mengatur kamar dan menjawab tamu perlu tahu harganya.
 */
export const lihatTarif = (p: Peran) =>
  p === "developer" || p === "pemilik" || p === "gm" || p === "keuangan" || p === "manajer";

/**
 * Mengubah kamar (tambah, ubah, hapus). Di server hanya yang berada di unit yang
 * boleh disentuh akun itu: manajer unit mengatur kamar unitnya.
 */
export const ubahKamar = (p: Peran) => lihatSemua(p) || p === "manajer";

/**
 * Akses ke modul keuangan, SDM, dan gudang. "tulis" mengubah catatan di unit
 * yang boleh disentuh akun itu; "baca" hanya melihat. Staf hanya mencatat
 * keluar masuk barang (dibatasi lagi di server per koleksi).
 *
 *   keuangan  developer, pemilik: tulis (pendapatan)
 *   sdm       developer, pemilik, GM, HRD, manajer unit: tulis; keuangan: baca
 *   gudang    developer, pemilik, GM, manajer unit, staf: tulis; keuangan: baca
 */
export function aksesModul(p: Peran, m: Modul): "tulis" | "baca" | null {
  const penuh = p === "developer" || p === "pemilik" || p === "gm" || p === "manajer";
  /* Keuangan & Aset berisi pemasukan dan laba: pendapatan, jadi hanya pemilik dan developer. */
  if (m === "keuangan") return lihatUang(p) ? "tulis" : null;
  if (m === "sdm") return penuh || p === "hrd" ? "tulis" : p === "keuangan" ? "baca" : null;
  return penuh || p === "staf" ? "tulis" : p === "keuangan" ? "baca" : null;
}

/** Mengubah angka acuan gaji (iuran, UMP) yang berlaku untuk semua unit. */
export const ubahParameterSdm = (p: Peran) => lihatSemua(p) || p === "hrd";

/**
 * Layar yang boleh dibuka, dalam urutan menu. Disembunyikan di menu dan juga
 * tidak dirender, tetapi yang menjaga data tetap server: setiap rute API
 * memeriksa akunnya sendiri.
 */
export function layarUntuk(p: Peran): Screen[] {
  switch (p) {
    case "developer":
    case "pemilik":
      return ["ringkasan", "kalender", "laporan", "properti", "sinkron", "lama", "website", "statistik", "keuangan", "sdm", "gudang", "pengaturan", "pengguna"];
    case "gm":
      return ["ringkasan", "kalender", "laporan", "properti", "sinkron", "lama", "website", "statistik", "sdm", "gudang", "pengaturan", "pengguna"];
    case "manajer":
      /* Semua yang berkaitan dengan unitnya. Datanya dibatasi ke unit itu di
         tiap rute server; menu hanya menampilkannya. */
      return ["ringkasan", "kalender", "laporan", "properti", "sinkron", "website", "statistik", "sdm", "gudang", "lama"];
    case "staf":
      return ["ringkasan", "kalender", "properti", "gudang"];
    case "keuangan":
      return ["ringkasan", "laporan", "kalender", "sdm", "gudang"];
    case "hrd":
      return ["ringkasan", "sdm", "pengguna"];
    case "pr":
      return ["ringkasan", "website", "statistik"];
  }
}
