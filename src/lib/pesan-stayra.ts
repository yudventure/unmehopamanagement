/**
 * Pesan WhatsApp Stay Raja Ampat jadi pesanan di kalender, seperti kalender
 * listing mitra DAMPIER (permintaan pemilik, Desember 2026). Bentuk pesannya:
 *
 *   Mau booking SRA-83786?
 *   Maaike de Jong | 22-12-2026 - 26-12-2026 | 1x laut sendiri (2 dewasa) | Waisai
 *   Untuk menerima booking pilih 1 dan untuk menolak pilih 2
 *
 * Dibaca longgar: baris boleh tergabung jadi satu (salin dari WhatsApp Web),
 * beberapa tipe kamar dipisah koma, tanggal boleh memakai titik atau garis
 * miring, tamu boleh berbahasa Inggris. Kode SRA jadi `code` pesanan, jadi
 * menempel pesan yang sama lagi memperbarui pesanannya, bukan membuat kembar.
 *
 * Pembacanya disalin dari DAMPIER (`lib/pesan-stayra.ts` di dampier_system)
 * supaya kedua sistem membaca pesan yang sama dengan cara yang sama.
 *
 * Murni: tanpa server, tanpa React.
 */
import type { Booking, Room } from "@/lib/types";

export interface UnitStayRA { jumlah: number; nama: string; dewasa: number; anak: number; bayi: number }
export interface PesanStayRA {
  /** SRA-78073 */
  kode: string;
  nama?: string;
  mulai: string;
  selesai: string;
  /** Jumlah kamar yang diminta. */
  kamar: number;
  /** Semua orang, dewasa, anak, dan bayi. Kosong kalau pesannya tidak menyebut. */
  tamu?: number;
  unit: UnitStayRA[];
  /** Penjemputan atau baris keterangan sesudah tipe kamar, seperti tertulis. */
  jemput?: string;
  /** Pendapatan yang tertulis ("Pendapatan Rp 2.600.000"). */
  nilai?: number;
}

const MAKS_NAMA = 80;
const RE_KODE = /\bSRA[\s-]?(\d{3,12})\b/i;
const TGL = String.raw`(\d{1,2})[-./](\d{1,2})[-./](\d{4})`;
const RE_RENTANG = new RegExp(`${TGL}\\s*(?:-|\\u2013|\\u2014|s\\.?\\s?d\\.?|sampai|hingga|to)\\s*${TGL}`, "i");
const RE_UNIT = /(\d{1,3})\s*[x×]\s*([^()|,;+]+?)\s*\(([^)]*)\)/gi;
const RE_PENDAPATAN = /(?:pendapatan(?:\s+anda)?|your\s+earnings|earnings)\D{0,12}?(\d(?:[\d.,]| (?=\d{3}\b)){2,16})/i;

const iso = (d: string, m: string, y: string) => {
  const t = new Date(Date.UTC(Number(y), Number(m) - 1, Number(d)));
  return t.getUTCFullYear() === Number(y) && t.getUTCMonth() === Number(m) - 1 && t.getUTCDate() === Number(d)
    ? t.toISOString().slice(0, 10)
    : null;
};
const angkaDi = (s: string, re: RegExp) => [...s.matchAll(re)].reduce((n, x) => n + Number(x[1]), 0);
/** Nama yang ditulis huruf kecil semua dirapikan jadi huruf besar di awal kata. */
const rapikanNama = (s: string) => {
  const t = s.replace(/\s+/g, " ").trim().slice(0, MAKS_NAMA);
  return t && t === t.toLowerCase() ? t.replace(/(^|[\s'-])(\p{L})/gu, (_, a: string, b: string) => a + b.toUpperCase()) : t;
};

/** Ada kode SRA di teks: pesan ini dibaca sebagai pesan Stay Raja Ampat. */
export const adaKodeStayRA = (teks: string) => RE_KODE.test(teks);

export function bacaPesanStayRA(teks: string): PesanStayRA | { galat: string } {
  const bersih = teks.replace(/\u00a0/g, " ").replace(/\r/g, "").trim();
  const kode = RE_KODE.exec(bersih);
  if (!kode) return { galat: "Kode pesanan Stay Raja Ampat (SRA dan angkanya) tidak ditemukan. Salin seluruh pesannya dari WhatsApp, lalu tempel di sini." };
  const baris = bersih.split("\n").find((b) => RE_RENTANG.test(b)) ?? bersih;
  const r = RE_RENTANG.exec(baris);
  if (!r) return { galat: "Tanggal menginap tidak terbaca. Di pesan Stay Raja Ampat tertulis seperti 24-10-2026 - 28-10-2026." };
  const mulai = iso(r[1], r[2], r[3]), selesai = iso(r[4], r[5], r[6]);
  if (!mulai || !selesai) return { galat: "Tanggal menginap tidak terbaca. Periksa lagi pesannya." };
  if (selesai <= mulai) return { galat: "Tanggal pulang di pesan ini tidak sesudah tanggal datang. Periksa lagi pesannya." };

  const bagian = baris.split("|").map((s) => s.trim());
  const iTanggal = bagian.findIndex((s) => RE_RENTANG.test(s));
  const nama = rapikanNama(bagian.slice(0, Math.max(0, iTanggal)).join(" ").replace(/^.*?SRA[\s-]?\d+\s*\??\s*/i, ""));
  const unit: UnitStayRA[] = [];
  let jemput: string | undefined;
  for (const s0 of bagian.slice(iTanggal + 1)) {
    const s = s0.replace(/\s*Untuk menerima booking.*$/i, "").replace(/\s*Pendapatan.*$/i, "").trim();
    if (!s) continue;
    const temu = [...s.matchAll(RE_UNIT)];
    if (temu.length) {
      for (const t of temu) {
        const isi = t[3];
        unit.push({
          jumlah: Math.max(1, Number(t[1])), nama: t[2].replace(/\s+/g, " ").trim().slice(0, 60),
          dewasa: angkaDi(isi, /(\d{1,2})\s*(?:dewasa|adults?|orang|org|pax|persons?)/gi),
          anak: angkaDi(isi, /(\d{1,2})\s*(?:anak|child(?:ren)?|kids?)/gi),
          bayi: angkaDi(isi, /(\d{1,2})\s*(?:bayi|infants?|baby|babies)/gi),
        });
      }
    } else if (!/^(tidak ada|tanpa|no|none)\b/i.test(s)) {
      /* Keterangan sesudah tipe kamar: permintaan jemput, atau tempat jemput
         seperti "Waisai". Disimpan apa adanya di catatan. */
      jemput = s.slice(0, 120);
    }
  }
  const kamar = Math.max(1, unit.reduce((n, u) => n + u.jumlah, 0));
  const tamu = unit.reduce((n, u) => n + u.dewasa + u.anak + u.bayi, 0);
  const rp = RE_PENDAPATAN.exec(bersih);
  const nilai = rp ? Number(rp[1].replace(/[.,]\d{2}\s*$/, "").replace(/\D/g, "")) : 0;
  return {
    kode: `SRA-${kode[1]}`, ...(nama ? { nama } : {}), mulai, selesai, kamar, ...(tamu ? { tamu } : {}), unit,
    ...(jemput ? { jemput } : {}), ...(nilai >= 1000 && nilai <= 10_000_000_000 ? { nilai } : {}),
  };
}

/** Catatan yang ikut tersimpan: kode, tipe kamar, dan keterangan. */
export function catatanStayRA(p: PesanStayRA): string {
  const unit = p.unit.map((u) => `${u.jumlah}x ${u.nama}`).join(", ");
  return [p.kode, unit, p.jemput ? `Jemput/keterangan: ${p.jemput}` : ""].filter(Boolean).join(". ").slice(0, 400);
}

/** Teks baku dari bacaan screenshot, bentuknya sama dengan pesan WhatsApp-nya, untuk diperiksa sebelum dicatat. */
export function teksStayRA(o: { kode: string; nama: string; mulai: string; selesai: string; unit: string; jumlahKamar: number; tamu: number | null; keterangan: string; nilai: number | null }): string {
  const tgl = (x: string) => `${x.slice(8, 10)}-${x.slice(5, 7)}-${x.slice(0, 4)}`;
  const bersih = (s: string) => s.replace(/[|()]/g, " ").replace(/\s+/g, " ").trim();
  return [
    `Mau booking ${o.kode}?`,
    [
      bersih(o.nama),
      `${tgl(o.mulai)} - ${tgl(o.selesai)}`,
      `${Math.max(1, o.jumlahKamar)}x ${bersih(o.unit) || "kamar"} (${o.tamu ? `${o.tamu} dewasa` : ""})`,
      bersih(o.keterangan) || "Tidak ada permintaan penjemputan",
      ...(o.nilai ? [`Pendapatan Rp ${o.nilai.toLocaleString("id-ID")}`] : []),
    ].join(" | "),
  ].join("\n");
}

// ------------------------------------------------------------ kamar

const aktif = (b: Booking) => b.status !== "Cancelled" && b.status !== "Tidak datang";
const tambahHari = (s: string, n: number) => new Date(Date.parse(`${s}T00:00:00Z`) + n * 864e5).toISOString().slice(0, 10);

/** Malam-malam sebuah inap: tanggal datang sampai sehari sebelum pulang. */
export function malamInap(mulai: string, selesai: string): string[] {
  const hasil: string[] = [];
  for (let d = mulai; d < selesai && hasil.length < 400; d = tambahHari(d, 1)) hasil.push(d);
  return hasil;
}

/** Malam yang sudah terisi di kamar itu, tanpa pesanan yang dikecualikan. */
function terisi(roomId: string, mulai: string, selesai: string, pesanan: Booking[], kecuali: Set<string>): string[] {
  const malam = malamInap(mulai, selesai);
  return malam.filter((m) =>
    pesanan.some((b) => b.roomId === roomId && !kecuali.has(b.id) && aktif(b) && b.checkIn <= m && b.checkOut > m),
  );
}

export interface BentrokStayRA {
  /** Malam yang kamarnya kurang. */
  malam: string;
  butuh: number;
  kosong: number;
  /** Tamu yang menempati kamar-kamar itu malam itu. */
  tamu: string[];
}

export interface AturanKamar {
  /** Kamar yang kosong sepanjang inap, urut nama, sebanyak yang dibutuhkan (bisa kurang). */
  kosong: Room[];
  /** Malam yang kamarnya tidak cukup. Kosong berarti semuanya muat. */
  bentrok: BentrokStayRA[];
  /** Kamar untuk sisa yang tidak kebagian bila tetap dicatat: yang paling sedikit malam beririsannya. */
  cadangan: Room[];
}

/**
 * Kamar untuk sebuah pesanan Stay Raja Ampat: yang kosong sepanjang
 * inapnya, urut nama. `kecuali` adalah pesanan lama dengan kode yang sama,
 * yang kamarnya boleh dipakai lagi saat pesanannya diperbarui.
 */
export function aturKamar(
  butuh: number, mulai: string, selesai: string, kamar: Room[], pesanan: Booking[], kecuali: Set<string> = new Set(), utamakan: string[] = [],
): AturanKamar {
  const urut = [...kamar].sort((a, b) => {
    const pa = utamakan.indexOf(a.id), pb = utamakan.indexOf(b.id);
    if (pa !== pb) return (pa < 0 ? 1e9 : pa) - (pb < 0 ? 1e9 : pb);
    return a.name.localeCompare(b.name, "id", { numeric: true });
  });
  const kosong = urut.filter((r) => terisi(r.id, mulai, selesai, pesanan, kecuali).length === 0).slice(0, butuh);
  const bentrok: BentrokStayRA[] = [];
  if (kosong.length < butuh) {
    for (const m of malamInap(mulai, selesai)) {
      const dipakai = pesanan.filter((b) => !kecuali.has(b.id) && aktif(b) && b.checkIn <= m && b.checkOut > m && kamar.some((r) => r.id === b.roomId));
      const sisa = kamar.length - new Set(dipakai.map((b) => b.roomId)).size;
      if (sisa < butuh) bentrok.push({ malam: m, butuh, kosong: Math.max(0, sisa), tamu: dipakai.map((b) => b.guest) });
    }
  }
  const dipilih = new Set(kosong.map((r) => r.id));
  const cadangan = urut
    .filter((r) => !dipilih.has(r.id))
    .map((r) => ({ r, n: terisi(r.id, mulai, selesai, pesanan, kecuali).length }))
    .sort((a, b) => a.n - b.n)
    .slice(0, Math.max(0, butuh - kosong.length))
    .map((x) => x.r);
  return { kosong, bentrok, cadangan };
}
