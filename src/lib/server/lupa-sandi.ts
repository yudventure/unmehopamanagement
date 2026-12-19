import "server-only";

import { createHash, randomBytes, randomInt, timingSafeEqual } from "node:crypto";

import { bacaJson, ubahJson } from "./gudang";

/**
 * Kode sekali pakai untuk mengganti kata sandi lewat email.
 *
 * Kodenya enam angka, berlaku 10 menit, paling banyak 5 kali dicoba, lalu
 * hangus. Yang disimpan hanya hash-nya (dengan garam), di `lupa-sandi.json`
 * dengan izin 0600; kodenya sendiri hanya ada di email.
 */
const BERKAS = "lupa-sandi.json";
export const BERLAKU_MENIT = 10;
const COBA_MAKS = 5;

type Catatan = { garam: string; hash: string; sampai: number; coba: number };

const hashKode = (garam: string, kode: string) => createHash("sha256").update(`${garam}|${kode}`).digest("hex");

/** Membuat kode baru untuk email itu (menggantikan kode lama) dan mengembalikannya. */
export async function buatKode(email: string): Promise<string> {
  const kode = String(randomInt(0, 1_000_000)).padStart(6, "0");
  const garam = randomBytes(16).toString("hex");
  const sekarang = Date.now();
  await ubahJson<Record<string, Catatan>>(BERKAS, {}, (l) => {
    const bersih = Object.fromEntries(Object.entries(l).filter(([, c]) => c.sampai > sekarang));
    return { ...bersih, [email]: { garam, hash: hashKode(garam, kode), sampai: sekarang + BERLAKU_MENIT * 60_000, coba: 0 } };
  });
  return kode;
}

/**
 * Memeriksa kode. Benar: kodenya dihapus (sekali pakai). Salah: jumlah coba
 * bertambah, dan sesudah lima kali kodenya hangus.
 */
export async function cocokKode(email: string, kode: string): Promise<"cocok" | "salah" | "hangus"> {
  let hasil: "cocok" | "salah" | "hangus" = "hangus";
  await ubahJson<Record<string, Catatan>>(BERKAS, {}, (l) => {
    const c = l[email];
    const baru = { ...l };
    if (!c || c.sampai <= Date.now() || c.coba >= COBA_MAKS) {
      delete baru[email];
      hasil = "hangus";
      return baru;
    }
    const a = Buffer.from(hashKode(c.garam, kode.trim()), "hex");
    const b = Buffer.from(c.hash, "hex");
    if (a.length === b.length && timingSafeEqual(a, b)) {
      delete baru[email];
      hasil = "cocok";
      return baru;
    }
    const coba = c.coba + 1;
    if (coba >= COBA_MAKS) {
      delete baru[email];
      hasil = "hangus";
    } else {
      baru[email] = { ...c, coba };
      hasil = "salah";
    }
    return baru;
  });
  return hasil;
}

export async function adaKode(email: string): Promise<boolean> {
  const c = (await bacaJson<Record<string, Catatan>>(BERKAS, {}))[email];
  return !!c && c.sampai > Date.now();
}
