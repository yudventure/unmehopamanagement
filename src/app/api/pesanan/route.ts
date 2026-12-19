import { NextResponse } from "next/server";

import { lihatUang } from "@/lib/peran";
import { akunMasuk, bolehCatat, galat, propertiBoleh, tanpaUang, tidakAda } from "@/lib/server/akses";
import { ambilKamar, ambilPesanan, tambahPesanan, ubahPesanan } from "@/lib/server/buku";
import type { Booking, BookingStatus } from "@/lib/types";

/**
 * Pesanan yang dicatat di dashboard, disimpan di server supaya tidak hilang
 * saat halaman ditutup dan supaya ikut ke tautan ekspor kalender.
 *
 * Kamarnya harus ada dan berada di unit yang boleh disentuh akun itu.
 */
export const runtime = "nodejs";

const STATUS: BookingStatus[] = ["Tentative", "Confirmed", "Checked-in", "Checked-out", "Cancelled", "Tidak datang"];
const TGL = /^\d{4}-\d{2}-\d{2}$/;
const teks = (v: unknown, n: number) => (typeof v === "string" ? v.trim().slice(0, n) : "");

async function kamarBoleh(akunProps: string[], roomId: string) {
  const r = (await ambilKamar()).find((x) => x.id === roomId);
  return r && akunProps.includes(r.prop) ? r : null;
}

export async function POST(req: Request) {
  const akun = await akunMasuk();
  if (!akun || !bolehCatat(akun)) return tidakAda();
  const o = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const roomId = teks(o.roomId, 20);
  if (!(await kamarBoleh(propertiBoleh(akun), roomId))) return galat("Kamar itu tidak ada atau bukan unit Anda.", 403);
  const checkIn = teks(o.checkIn, 10), checkOut = teks(o.checkOut, 10);
  if (!TGL.test(checkIn) || !TGL.test(checkOut) || checkOut <= checkIn) return galat("Tanggalnya tidak sah.");
  const status = STATUS.includes(o.status as BookingStatus) ? (o.status as BookingStatus) : "Tentative";
  const id = teks(o.id, 40) || `BK${Date.now().toString(36)}`;
  const b: Booking = {
    id, code: teks(o.code, 20) || id.slice(-6).toUpperCase(), roomId,
    guest: teks(o.guest, 80) || "Tamu", phone: teks(o.phone, 30),
    pax: Number.isFinite(Number(o.pax)) && Number(o.pax) > 0 ? Math.round(Number(o.pax)) : null,
    channel: ["Booking.com", "Traveloka", "Agoda", "WhatsApp", "OTA lain"].includes(o.channel as string)
      ? (o.channel as Booking["channel"]) : "WhatsApp",
    checkIn, checkOut,
    total: Number.isFinite(Number(o.total)) && Number(o.total) >= 0 ? Math.round(Number(o.total)) : 0,
    status, notes: teks(o.notes, 400), src: "manual",
    ...(teks(o.sumberNama, 60) ? { sumberNama: teks(o.sumberNama, 60) } : {}),
    ...(o.tanpaHarga === true ? { tanpaHarga: true } : {}),
    createdAt: teks(o.createdAt, 10) || undefined,
    updatedAt: new Date().toISOString(), updatedBy: akun.nama,
  };
  if (!(await tambahPesanan(b))) return galat("Pesanan itu sudah ada.", 409);
  return NextResponse.json({ pesanan: lihatUang(akun.peran) ? b : tanpaUang(b) });
}

export async function PATCH(req: Request) {
  const akun = await akunMasuk();
  if (!akun || !bolehCatat(akun)) return tidakAda();
  const o = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const id = teks(o.id, 40);
  const ada = (await ambilPesanan()).find((b) => b.id === id);
  if (!ada) return galat("Pesanan tidak ditemukan.", 404);
  const props = propertiBoleh(akun);
  if (!(await kamarBoleh(props, ada.roomId))) return galat("Pesanan itu bukan di unit Anda.", 403);
  const patch: Partial<Booking> = { updatedAt: new Date().toISOString(), updatedBy: akun.nama };
  if (o.status !== undefined) {
    if (!STATUS.includes(o.status as BookingStatus)) return galat("Status tidak sah.");
    patch.status = o.status as BookingStatus;
  }
  if (o.notes !== undefined) patch.notes = teks(o.notes, 400);
  /* Memperbarui pesanan Stay Raja Ampat yang ditempel lagi: nama, jumlah
     tamu, tanggal, dan kamar. Hanya untuk pesanan yang dicatat di sini. */
  if (o.guest !== undefined || o.pax !== undefined || o.checkIn !== undefined || o.checkOut !== undefined || o.roomId !== undefined) {
    if (ada.src !== "manual") return galat("Pesanan dari situs luar diubah di situs itu.", 409);
    if (o.guest !== undefined) patch.guest = teks(o.guest, 80) || ada.guest;
    if (o.pax !== undefined) patch.pax = Number.isFinite(Number(o.pax)) && Number(o.pax) > 0 ? Math.round(Number(o.pax)) : null;
    const checkIn = o.checkIn !== undefined ? teks(o.checkIn, 10) : ada.checkIn;
    const checkOut = o.checkOut !== undefined ? teks(o.checkOut, 10) : ada.checkOut;
    if (!TGL.test(checkIn) || !TGL.test(checkOut) || checkOut <= checkIn) return galat("Tanggalnya tidak sah.");
    patch.checkIn = checkIn;
    patch.checkOut = checkOut;
    if (o.roomId !== undefined) {
      const roomId = teks(o.roomId, 20);
      if (!(await kamarBoleh(props, roomId))) return galat("Kamar itu tidak ada atau bukan unit Anda.", 403);
      patch.roomId = roomId;
    }
  }
  if (lihatUang(akun.peran) && o.total !== undefined && Number.isFinite(Number(o.total)) && Number(o.total) >= 0) {
    patch.total = Math.round(Number(o.total));
    patch.tanpaHarga = o.tanpaHarga === true ? true : undefined;
  }
  /* Pembayaran adalah pendapatan: hanya yang boleh melihatnya yang boleh mencatatnya. */
  if (lihatUang(akun.peran) && o.paid !== undefined && Number.isFinite(Number(o.paid)) && Number(o.paid) >= 0) patch.paid = Math.round(Number(o.paid));
  const baru = await ubahPesanan(id, patch);
  return NextResponse.json({ pesanan: baru && !lihatUang(akun.peran) ? tanpaUang(baru) : baru });
}
