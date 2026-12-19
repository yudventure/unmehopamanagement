"use client";

import { useState } from "react";

const INPUT =
  "w-full rounded-[10px] border-[1.5px] border-line-input bg-surface px-[14px] py-[12px] text-[14.5px] font-medium text-ink outline-none placeholder:font-normal placeholder:text-slate-mute focus:border-teal";
const TOMBOL =
  "mt-[6px] w-full cursor-pointer rounded-[9px] border-[1.5px] border-teal bg-teal py-[12px] text-[14px] font-bold text-white hover:border-teal-deep hover:bg-teal-deep disabled:cursor-wait disabled:opacity-70";

/** Enter di kotak ini tidak boleh mengirim formulir masuk di sekelilingnya. */
const tahanEnter = (jalankan: () => void) => (e: React.KeyboardEvent) => {
  if (e.key !== "Enter") return;
  e.preventDefault();
  jalankan();
};

/**
 * Lupa kata sandi: kode enam angka dikirim ke email akun, lalu pemilik akun
 * membuat kata sandi baru sendiri. Tampil sebagai layar sendiri menggantikan
 * kolom masuk, tetapi tetap di dalam elemen `<form>` layar masuk, jadi semua
 * tombolnya `type="button"` dan Enter ditangani di sini.
 */
export function LupaSandi({ emailAwal, onSelesai }: { emailAwal: string; onSelesai: (email: string) => void }) {
  const [langkah, setLangkah] = useState<"minta" | "kode">("minta");
  const [email, setEmail] = useState(emailAwal);
  const [kode, setKode] = useState("");
  const [sandi, setSandi] = useState("");
  const [ulang, setUlang] = useState("");
  const [pesan, setPesan] = useState<{ jenis: "info" | "galat"; teks: string } | null>(null);
  const [sibuk, setSibuk] = useState(false);

  const kirim = async (isi: Record<string, string>) => {
    setSibuk(true);
    setPesan(null);
    const res = await fetch("/api/lupa-sandi", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(isi),
    }).catch(() => null);
    const o = (await res?.json().catch(() => ({}))) as { galat?: string; menit?: number } | undefined;
    setSibuk(false);
    if (!res) return { galat: "Tidak bisa menghubungi server. Periksa koneksi." };
    return res.ok ? { menit: o?.menit ?? 10 } : { galat: o?.galat ?? `Server menjawab ${res.status}.` };
  };

  const mintaKode = async () => {
    if (sibuk) return;
    if (!email.trim()) return setPesan({ jenis: "galat", teks: "Isi alamat email akun Anda." });
    const h = await kirim({ email: email.trim() });
    if ("galat" in h) return setPesan({ jenis: "galat", teks: h.galat! });
    setLangkah("kode");
    setPesan({ jenis: "info", teks: `Kalau ${email.trim()} terdaftar, kode enam angka sudah dikirim ke sana. Berlaku ${h.menit} menit. Periksa juga folder spam.` });
  };

  const gantiSandi = async () => {
    if (sibuk) return;
    if (!/^\d{6}$/.test(kode.replace(/\s/g, ""))) return setPesan({ jenis: "galat", teks: "Masukkan kode enam angka dari email." });
    if (sandi.length < 10) return setPesan({ jenis: "galat", teks: "Kata sandi baru paling sedikit 10 huruf." });
    if (sandi !== ulang) return setPesan({ jenis: "galat", teks: "Kedua kata sandi baru belum sama." });
    const h = await kirim({ email: email.trim(), kode: kode.replace(/\s/g, ""), sandi });
    if ("galat" in h) return setPesan({ jenis: "galat", teks: h.galat! });
    onSelesai(email.trim());
  };

  return (
    <div className="mt-[26px] flex flex-col gap-[10px] text-[12.5px] leading-[1.5] text-slate">
      {langkah === "minta" ? (
        <>
          <label className="text-[12px] font-semibold text-slate-soft">Alamat email akun</label>
          <input aria-label="Email untuk kode" type="email" autoComplete="username" value={email} placeholder="nama@perusahaan.com"
            onChange={(e) => setEmail(e.target.value)} onKeyDown={tahanEnter(() => void mintaKode())} className={INPUT} />
          <button type="button" disabled={sibuk} onClick={() => void mintaKode()} className={TOMBOL}>
            {sibuk ? "Mengirim…" : "Kirim kode ke email"}
          </button>
        </>
      ) : (
        <>
          <div className="text-[12px] text-slate-soft">Email: <b className="text-ink">{email.trim()}</b></div>
          <input aria-label="Kode dari email" inputMode="numeric" autoComplete="one-time-code" maxLength={7} value={kode} placeholder="Kode 6 angka"
            onChange={(e) => setKode(e.target.value.replace(/[^\d ]/g, ""))} onKeyDown={tahanEnter(() => void gantiSandi())}
            className={`${INPUT} font-mono tracking-[.3em] placeholder:font-sans placeholder:tracking-normal`} />
          <input aria-label="Kata sandi baru" type="password" autoComplete="new-password" value={sandi} placeholder="Kata sandi baru (min. 10 huruf)"
            onChange={(e) => setSandi(e.target.value)} onKeyDown={tahanEnter(() => void gantiSandi())} className={INPUT} />
          <input aria-label="Ulangi kata sandi baru" type="password" autoComplete="new-password" value={ulang} placeholder="Ulangi kata sandi baru"
            onChange={(e) => setUlang(e.target.value)} onKeyDown={tahanEnter(() => void gantiSandi())} className={INPUT} />
          <button type="button" disabled={sibuk} onClick={() => void gantiSandi()} className={TOMBOL}>
            {sibuk ? "Menyimpan…" : "Simpan kata sandi baru"}
          </button>
          <button type="button" onClick={() => { setLangkah("minta"); setKode(""); setPesan(null); }}
            className="cursor-pointer self-start border-none bg-transparent p-0 text-[12px] text-slate-soft underline hover:text-teal">
            Kirim ulang kode / ganti email
          </button>
        </>
      )}
      {pesan && (
        <div role={pesan.jenis === "galat" ? "alert" : "status"}
          className={`rounded-[10px] px-[13px] py-[9px] ${pesan.jenis === "galat" ? "border border-danger-line bg-danger-tint font-medium text-danger-ink" : "bg-teal-tint text-teal-deep"}`}>
          {pesan.teks}
        </div>
      )}
    </div>
  );
}
