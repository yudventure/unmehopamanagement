import { NextResponse } from "next/server";

import { esc, mailConfigured, send } from "@/lib/notify";
import { SANDI_MIN, emailSah, hashSandi, rapikanEmail, semuaAkun, ubahAkun } from "@/lib/server/akun";
import { alamatPeminta, catat } from "@/lib/server/batas";
import { BERLAKU_MENIT, buatKode, cocokKode } from "@/lib/server/lupa-sandi";

/**
 * Lupa kata sandi, tanpa perlu menghubungi developer.
 *
 *   POST { email }                 kirim kode enam angka ke email itu
 *   POST { email, kode, sandi }    ganti kata sandi bila kodenya benar
 *
 * Jawaban permintaan kode sama untuk email yang terdaftar, tidak terdaftar,
 * atau nonaktif, supaya halaman ini tidak bisa dipakai menebak siapa yang
 * punya akun. Sandi baru menaikkan `versi`, jadi semua sesi lama akun itu
 * berhenti berlaku.
 *
 * Butuh pengirim email: SMTP_USER dan SMTP_PASS (kotak surat email Hostinger,
 * lihat `notify.ts`), atau RESEND_API_KEY dan ENQUIRY_FROM. Tanpa itu,
 * jawabannya terus terang: belum bisa mengirim email.
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const galat = (g: string, status = 400) => NextResponse.json({ galat: g }, { status });
const LIMA_BELAS = 15 * 60 * 1000;

export async function POST(req: Request) {
  const o = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const email = rapikanEmail(o.email);
  if (!emailSah(email)) return galat("Periksa alamat email.");
  const ip = alamatPeminta(req);

  /* Langkah 2: kode dan sandi baru. */
  if (o.kode !== undefined) {
    if (catat(`lupa-cek:${ip}`, LIMA_BELAS) > 20) return galat("Terlalu banyak percobaan. Tunggu 15 menit.", 429);
    const kode = typeof o.kode === "string" ? o.kode.replace(/\s/g, "") : "";
    const sandi = typeof o.sandi === "string" ? o.sandi : "";
    if (!/^\d{6}$/.test(kode)) return galat("Kodenya enam angka.");
    if (sandi.length < SANDI_MIN) return galat(`Kata sandi baru paling sedikit ${SANDI_MIN} huruf.`);
    const hasil = await cocokKode(email, kode);
    if (hasil === "hangus") return galat("Kodenya sudah tidak berlaku. Minta kode baru.", 410);
    if (hasil === "salah") return galat("Kodenya salah. Periksa lagi email Anda.", 401);
    const hash = await hashSandi(sandi);
    let ada = false;
    await ubahAkun((daftar) =>
      daftar.map((a) => {
        if (a.email !== email || !a.aktif) return a;
        ada = true;
        return { ...a, sandi: hash, versi: a.versi + 1 };
      }),
    );
    if (!ada) return galat("Kodenya sudah tidak berlaku. Minta kode baru.", 410);
    return NextResponse.json({ ok: true });
  }

  /* Langkah 1: minta kode. */
  if (!mailConfigured()) {
    return galat("Pengiriman email belum dipasang di server. Hubungi developer atau pemilik untuk mengatur ulang kata sandi.", 503);
  }
  if (catat(`lupa-minta:${ip}`, LIMA_BELAS) > 5 || catat(`lupa-minta:${email}`, LIMA_BELAS) > 3) {
    return galat("Terlalu sering meminta kode. Tunggu 15 menit, lalu coba lagi.", 429);
  }
  const akun = (await semuaAkun()).find((a) => a.email === email && a.aktif);
  if (akun) {
    const kode = await buatKode(email);
    const g = await send({
      to: email,
      subject: `Kode ganti kata sandi Unmehopa Management: ${kode}`,
      text: `Halo ${akun.nama},\n\nKode untuk mengganti kata sandi Unmehopa Management: ${kode}\n\nBerlaku ${BERLAKU_MENIT} menit. Kalau Anda tidak memintanya, abaikan email ini; kata sandi Anda tidak berubah.`,
      html: `<div style="font-family:system-ui,sans-serif;font-size:15px;line-height:1.6;color:#241f18">
  <p>Halo ${esc(akun.nama)},</p>
  <p>Kode untuk mengganti kata sandi Unmehopa Management:</p>
  <p style="font-size:30px;font-weight:700;letter-spacing:6px;margin:8px 0 16px">${kode}</p>
  <p style="color:#8b8274">Berlaku ${BERLAKU_MENIT} menit. Kalau Anda tidak memintanya, abaikan email ini; kata sandi Anda tidak berubah.</p>
</div>`,
    });
    if (g) {
      console.error("[lupa-sandi] gagal kirim", g);
      return galat("Email belum bisa dikirim. Coba lagi sebentar lagi, atau hubungi developer.", 502);
    }
  }
  return NextResponse.json({ ok: true, menit: BERLAKU_MENIT });
}
