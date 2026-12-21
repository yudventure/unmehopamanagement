import { NextResponse } from "next/server";

import { akunMasuk, bolehCatat, bolehLayar, galat, propertiBoleh, propertiKamar, tidakAda } from "@/lib/server/akses";
import { semuaTandaTamu, ubahTandaTamu } from "@/lib/server/tanda-tamu";

/**
 * Tanda tamu per booking: sudah check-in, sudah check-out, extend.
 *
 *   GET  { tanda: { [bookingId]: TandaTamu } }, hanya unit yang boleh dilihat
 *   PUT  { bookingId, roomId, jenis: "masuk" | "keluar", nilai: boolean }
 *        { bookingId, roomId, jenis: "extend", sampai: "YYYY-MM-DD" | null, dari, extendId? }
 *
 * Kamar dari sistem lama (`lama-…`) milik Turtle.
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const TGL = /^\d{4}-\d{2}-\d{2}$/;
const propDari = async (roomId: string) => (await propertiKamar(roomId)) ?? (roomId.startsWith("lama-") ? "turtle" : null);

export async function GET() {
  const akun = await akunMasuk();
  if (!akun || !bolehLayar(akun, "kalender")) return tidakAda();
  const boleh = new Set<string>(propertiBoleh(akun));
  const semua = await semuaTandaTamu();
  const hasil: typeof semua = {};
  const cache = new Map<string, string | null>();
  for (const [id, t] of Object.entries(semua)) {
    if (!cache.has(t.roomId)) cache.set(t.roomId, await propDari(t.roomId));
    const p = cache.get(t.roomId);
    if (p && boleh.has(p)) hasil[id] = t;
  }
  return NextResponse.json({ tanda: hasil });
}

export async function PUT(req: Request) {
  const akun = await akunMasuk();
  if (!akun || !bolehCatat(akun)) return tidakAda();
  const o = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const bookingId = typeof o.bookingId === "string" ? o.bookingId.slice(0, 120) : "";
  const roomId = typeof o.roomId === "string" ? o.roomId.slice(0, 60) : "";
  if (!bookingId || !roomId) return galat("Booking tidak sah.");
  const p = await propDari(roomId);
  if (!p || !(propertiBoleh(akun) as string[]).includes(p)) return tidakAda();
  const cap = { oleh: akun.nama.slice(0, 80), pada: new Date().toISOString() };

  if (o.jenis === "masuk" || o.jenis === "keluar") {
    const jenis = o.jenis;
    const nilai = o.nilai === true;
    const t = await ubahTandaTamu(bookingId, (l) => {
      const baru = { ...(l ?? { roomId }), roomId };
      if (nilai) baru[jenis] = cap;
      else delete baru[jenis];
      /* Sudah pulang berarti sudah datang. */
      if (jenis === "keluar" && nilai && !baru.masuk) baru.masuk = cap;
      return baru;
    });
    return NextResponse.json({ tanda: t });
  }
  if (o.jenis === "extend") {
    if (o.sampai === null) {
      const t = await ubahTandaTamu(bookingId, (l) => (l ? { ...l, extend: undefined } : null));
      return NextResponse.json({ tanda: t });
    }
    const sampai = typeof o.sampai === "string" ? o.sampai : "";
    const dari = typeof o.dari === "string" ? o.dari : "";
    if (!TGL.test(sampai) || !TGL.test(dari) || sampai <= dari) return galat("Tanggal extend harus sesudah tanggal pulang.");
    const extendId = typeof o.extendId === "string" ? o.extendId.slice(0, 40) : undefined;
    const t = await ubahTandaTamu(bookingId, (l) => ({ ...(l ?? { roomId }), roomId, extend: { ...cap, sampai, dari, ...(extendId ? { bookingId: extendId } : {}) } }));
    return NextResponse.json({ tanda: t });
  }
  return galat("Jenis tanda tidak dikenal.");
}
