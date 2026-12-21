"use client";

import { useRef, useState } from "react";

import { LencanaJemput } from "@/components/jemput";
import { Pill } from "@/components/ui/pill";
import { CH, CHANNEL_LABELS } from "@/lib/data";
import { fmtShort } from "@/lib/format";
import type { BentrokStayRA } from "@/lib/pesan-stayra";
import type { TandaTamu } from "@/lib/tanda";
import type { Booking } from "@/lib/types";

/** Hasil mencatat pesan Stay Raja Ampat, seperti kalender listing DAMPIER. */
export type HasilStayRA =
  | { jenis: "galat"; teks: string }
  | {
      jenis: "tertahan"; kode: string; nama: string; mulai: string; selesai: string; butuh: number;
      kosong: string[]; bentrok: BentrokStayRA[]; teks: string;
    }
  | { jenis: "tercatat"; baru: boolean; berubah: boolean; kode: string; ids: string[]; dipaksa?: boolean };

export interface PanelPesananProps {
  /** Boleh mencatat pesanan dan menandai tamu. Peran tanpa itu hanya melihat. */
  bolehCatat: boolean;
  onTambah: () => void;
  onTambahBanyak: () => void;
  /** Teks pesan yang ditempel. Kembali berisi pesan bila tidak ada yang terbaca. */
  onBacaTeks: (teks: string) => string | null;
  /**
   * Screenshot. Kembali berisi pesan galat, teks pesan baku Stay Raja Ampat
   * untuk diperiksa di kotak, atau null bila dibuka di layar pemeriksaan.
   */
  onBacaGambar: (berkas: File) => Promise<string | { teks: string } | null>;
  /** Teks memuat kode SRA: dicatat langsung, bukan lewat layar pemeriksaan. */
  adaKodeStayRA: (teks: string) => boolean;
  onCatatStayRA: (teks: string, paksa: boolean) => Promise<HasilStayRA>;
  /** Membatalkan pesanan yang baru dicatat. Kembali berisi galat atau null. */
  onBatalkanStayRA: (ids: string[]) => Promise<string | null>;
  sumberPesan: string;
  today: string;
  /** Booking yang boleh dilihat, beserta nama kamarnya. */
  daftar: { booking: Booking; kamar: string }[];
  /** Tanda check-in, check-out, dan extend per booking. */
  tanda: Record<string, TandaTamu>;
  /** Menandai atau membatalkan tanda. Kembali berisi galat atau null. */
  onTandai: (b: Booking, jenis: "masuk" | "keluar", nilai: boolean) => Promise<string | null>;
  /** Extend sampai tanggal itu. `bentrok` berisi tamu lain di kamar itu bila belum dipaksa. */
  onExtend: (b: Booking, sampai: string, paksa: boolean) => Promise<{ galat?: string; bentrok?: string[] } | null>;
  onBuka: (id: string) => void;
}

const HARI = ["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"];
const tambahHari = (s: string, n: number) =>
  new Date(Date.parse(`${s}T00:00:00Z`) + n * 864e5).toISOString().slice(0, 10);

type Rentang = "hari" | "besok" | "depan" | "lalu";
const TAB: { k: Rentang; label: string }[] = [
  { k: "hari", label: "Hari ini" },
  { k: "besok", label: "Besok" },
  { k: "depan", label: "7 hari ke depan" },
  { k: "lalu", label: "7 hari lalu" },
];

function rentang(k: Rentang, today: string): [string, string] {
  switch (k) {
    case "hari": return [today, today];
    case "besok": return [tambahHari(today, 1), tambahHari(today, 1)];
    case "depan": return [today, tambahHari(today, 7)];
    case "lalu": return [tambahHari(today, -7), tambahHari(today, -1)];
  }
}

const aktif = (b: Booking) => b.status !== "Cancelled" && b.status !== "Tidak datang";
const jam = (iso: string) => new Date(iso).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" });

/** Keadaan tamu dari tanda di server dan, untuk pesanan yang dicatat di sini, dari statusnya. */
export function keadaanTamu(b: Booking, t: TandaTamu | undefined) {
  return {
    masuk: !!t?.masuk || b.status === "Checked-in" || b.status === "Checked-out",
    keluar: !!t?.keluar || b.status === "Checked-out",
    extend: t?.extend,
    /* Malam tambahan untuk booking dari situs luar, dicatat sebagai pesanan sendiri. */
    lanjutan: b.src === "manual" && b.code.startsWith("EXT-"),
  };
}

const TOMBOL = "cursor-pointer rounded-full border-none px-3 py-[6px] text-[12.5px] font-bold disabled:cursor-wait disabled:opacity-60";

function Baris({
  b, kamar, tipe, bolehCatat, tanda, onTandai, onExtend, onBuka,
}: {
  b: Booking;
  kamar: string;
  tipe: "masuk" | "keluar" | "inap";
  bolehCatat: boolean;
  tanda: TandaTamu | undefined;
  onTandai: PanelPesananProps["onTandai"];
  onExtend: PanelPesananProps["onExtend"];
  onBuka: (id: string) => void;
}) {
  const c = CH[b.channel];
  const k = keadaanTamu(b, tanda);
  const [sibuk, setSibuk] = useState(false);
  const [galat, setGalat] = useState("");
  const [formExtend, setFormExtend] = useState(false);
  const pulangAwal = k.extend?.dari ?? b.checkOut;
  const [sampai, setSampai] = useState(k.extend?.sampai ?? tambahHari(b.checkOut, 1));
  const [bentrok, setBentrok] = useState<string[] | null>(null);

  const tandai = async (jenis: "masuk" | "keluar", nilai: boolean) => {
    setSibuk(true); setGalat("");
    setGalat((await onTandai(b, jenis, nilai)) ?? "");
    setSibuk(false);
  };
  const simpanExtend = async (paksa: boolean) => {
    setSibuk(true); setGalat("");
    const h = await onExtend(b, sampai, paksa);
    setSibuk(false);
    if (!h) { setFormExtend(false); setBentrok(null); return; }
    if (h.bentrok) setBentrok(h.bentrok);
    if (h.galat) setGalat(h.galat);
  };

  const cap = (teks: string, oleh?: string, pada?: string, onBatal?: () => void) => (
    <span className="inline-flex flex-wrap items-center gap-x-2 text-[12px] font-semibold text-panel-aksen">
      <span>✓ {teks}{pada ? ` ${jam(pada)}` : ""}{oleh ? ` · ${oleh}` : ""}</span>
      {bolehCatat && onBatal && (
        <button type="button" disabled={sibuk} onClick={onBatal} className="cursor-pointer border-none bg-transparent p-0 text-[11.5px] font-normal text-panel-utama/60 underline">
          batal
        </button>
      )}
    </span>
  );

  const bolehKeluar = tipe !== "masuk";
  return (
    <div className="rounded-2xl bg-panel-latar px-3 py-[10px]" data-tamu={b.id}>
      <button type="button" onClick={() => onBuka(b.id)} className="flex w-full cursor-pointer flex-col gap-[2px] border-none bg-transparent p-0 text-left">
        <span className="flex items-center gap-2">
          <span className="h-2 w-2 shrink-0 rounded-[3px]" style={{ background: c.dot }} />
          <span className="min-w-0 flex-1 truncate text-[13.5px] font-semibold text-panel-utama">{b.guest}</span>
          <Pill colors={{ bg: c.bg, fg: c.fg }}>{k.lanjutan ? "Extend" : (b.sumberNama ?? CHANNEL_LABELS[b.channel])}</Pill>
        </span>
        <span className="pl-4 text-[12px] text-panel-utama/70">
          {kamar} · {fmtShort(b.checkIn)} – {fmtShort(pulangAwal)}
          {k.extend && <b className="text-panel-utama"> → {fmtShort(k.extend.sampai)}</b>}
          {b.pax ? ` · ${b.pax} tamu` : ""}
        </span>
        <span className="pl-4">
          <LencanaJemput id={b.id} lengkap />
        </span>
      </button>

      <div className="mt-2 flex flex-col gap-[6px] pl-4">
        {/* Check-in */}
        {tipe === "keluar" ? null : k.masuk
          ? cap(k.lanjutan ? "Lanjutan extend, sudah di kamar" : "Sudah check-in", tanda?.masuk?.oleh, tanda?.masuk?.pada,
              k.lanjutan || k.keluar ? undefined : () => void tandai("masuk", false))
          : bolehCatat && (
              <div className="flex flex-wrap gap-2">
                <button type="button" disabled={sibuk} onClick={() => void tandai("masuk", true)} className={`${TOMBOL} bg-panel-utama text-white hover:bg-panel-utama-2`}>
                  Sudah check-in
                </button>
              </div>
            )}

        {/* Extend dan check-out */}
        {bolehKeluar && (k.masuk || tipe === "keluar") && (
          k.keluar ? (
            cap("Sudah check-out", tanda?.keluar?.oleh, tanda?.keluar?.pada, () => void tandai("keluar", false))
          ) : (
            <>
              {k.extend && !formExtend && (
                <span className="inline-flex flex-wrap items-center gap-x-2 text-[12px] font-semibold text-[#8A5A00]">
                  <span>↻ Extend sampai {fmtShort(k.extend.sampai)}{k.extend.oleh ? ` · ${k.extend.oleh}` : ""}</span>
                  {bolehCatat && (
                    <button type="button" onClick={() => setFormExtend(true)} className="cursor-pointer border-none bg-transparent p-0 text-[11.5px] font-normal text-panel-utama/60 underline">ubah</button>
                  )}
                </span>
              )}
              {bolehCatat && !formExtend && (
                <div className="flex flex-wrap gap-2">
                  <button type="button" disabled={sibuk} onClick={() => void tandai("keluar", true)} className={`${TOMBOL} bg-panel-utama text-white hover:bg-panel-utama-2`}>
                    Sudah check-out
                  </button>
                  {!k.extend && (
                    <button type="button" disabled={sibuk} onClick={() => setFormExtend(true)} className={`${TOMBOL} border border-[#C98A1B] bg-white text-[#8A5A00] hover:bg-[#FFF4E0]`}
                      style={{ border: "1px solid #C98A1B" }}>
                      Extend
                    </button>
                  )}
                </div>
              )}
              {formExtend && (
                <div className="flex flex-col gap-2 rounded-xl bg-[#FFF4E0] p-2 text-[12.5px] text-[#4A2E00]">
                  <label className="flex flex-wrap items-center gap-2">
                    Pulang baru
                    <input type="date" value={sampai} min={tambahHari(pulangAwal, 1)} onChange={(e) => { setSampai(e.target.value); setBentrok(null); }}
                      className="rounded-lg border border-panel-garis bg-white px-2 py-1 text-[12.5px] text-panel-utama" />
                  </label>
                  {bentrok && (
                    <p role="alert" className="m-0 font-semibold text-[#A63A22]">
                      Kamar ini sudah dipesan di malam itu: {bentrok.join(", ")}. Pindahkan salah satunya, atau tekan Tetap extend.
                    </p>
                  )}
                  <div className="flex flex-wrap gap-2">
                    <button type="button" disabled={sibuk || !sampai} onClick={() => void simpanExtend(!!bentrok)} className={`${TOMBOL} bg-[#8A5A00] text-white`}>
                      {bentrok ? "Tetap extend" : "Simpan extend"}
                    </button>
                    <button type="button" onClick={() => { setFormExtend(false); setBentrok(null); }} className={`${TOMBOL} bg-white text-panel-utama`}>
                      Batal
                    </button>
                  </div>
                </div>
              )}
            </>
          )
        )}
        {galat && <p role="alert" className="m-0 text-[12px] font-semibold text-panel-merah">{galat}</p>}
      </div>
    </div>
  );
}

/**
 * Panel di samping kalender: tambah pesanan, baca pesan dan screenshot dari
 * Stay Raja Ampat, dan daftar check-in dan check-out. Dibuat seperti kalender
 * mitra DAMPIER supaya pengelola unit sampai staf admin bekerja dari satu
 * tempat di samping kalender.
 */
export function PanelPesanan(p: PanelPesananProps) {
  const [tab, setTab] = useState<Rentang>("depan");
  const [teks, setTeks] = useState("");
  const [pesan, setPesan] = useState("");
  const [sibuk, setSibuk] = useState(false);
  const [mencatat, setMencatat] = useState(false);
  const [hasil, setHasil] = useState<Extract<HasilStayRA, { jenis: "tercatat" }> | null>(null);
  const [tahan, setTahan] = useState<Extract<HasilStayRA, { jenis: "tertahan" }> | null>(null);
  /** Isi kotak berasal dari screenshot: diperiksa dulu, tidak langsung dicatat. */
  const [dariGambar, setDariGambar] = useState(false);
  const berkas = useRef<HTMLInputElement>(null);
  const kotak = useRef<HTMLTextAreaElement>(null);

  const [dari, sampai] = rentang(tab, p.today);
  const masuk = p.daftar
    .filter(({ booking: b }) => aktif(b) && b.checkIn >= dari && b.checkIn <= sampai)
    .sort((a, b) => a.booking.checkIn.localeCompare(b.booking.checkIn));
  const keluar = p.daftar
    .filter(({ booking: b }) => aktif(b) && b.checkOut >= dari && b.checkOut <= sampai)
    .sort((a, b) => a.booking.checkOut.localeCompare(b.booking.checkOut));

  const inap = p.daftar
    .filter(({ booking: b }) => aktif(b) && b.checkIn < p.today && b.checkOut > p.today)
    .sort((a, b) => a.kamar.localeCompare(b.kamar, "id", { numeric: true }));
  const hitung = (d: typeof masuk, f: (k: ReturnType<typeof keadaanTamu>) => unknown) =>
    d.filter(({ booking: b }) => f(keadaanTamu(b, p.tanda[b.id]))).length;

  const sra = p.adaKodeStayRA(teks);

  const catat = async (isi: string, paksa = false) => {
    if (!isi.trim() || mencatat) return;
    setPesan(""); setHasil(null); setTahan(null);
    setMencatat(true);
    const h = await p.onCatatStayRA(isi, paksa);
    setMencatat(false);
    if (h.jenis === "galat") return setPesan(h.teks);
    setTeks(""); setDariGambar(false);
    if (h.jenis === "tertahan") return setTahan(h);
    setHasil(h);
  };

  const baca = () => {
    if (sra) return void catat(teks);
    setHasil(null); setTahan(null);
    const g = p.onBacaTeks(teks);
    setPesan(g ?? "");
    if (!g) setTeks("");
  };

  const gambar = async (f: File | undefined) => {
    if (!f) return;
    setSibuk(true);
    setPesan(""); setHasil(null); setTahan(null); setDariGambar(false);
    const g = await p.onBacaGambar(f);
    setSibuk(false);
    if (g && typeof g === "object") {
      setTeks(g.teks);
      setDariGambar(true);
      setTimeout(() => kotak.current?.focus(), 30);
    } else setPesan(g ?? "");
    if (berkas.current) berkas.current.value = "";
  };

  const dicatat = hasil ? p.daftar.filter((d) => hasil.ids.includes(d.booking.id)) : [];
  const b0 = dicatat[0]?.booking;
  const kamarDicatat = dicatat.map((d) => d.kamar).filter(Boolean).join(" dan ");
  const malam = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
  const hariTgl = (d: string) => `${HARI[new Date(`${d}T00:00:00Z`).getUTCDay()]}, ${fmtShort(d)}`;

  const kartu = "rounded-3xl bg-white p-4 ring-1 ring-panel-garis";
  const judul = "text-[11px] font-bold tracking-[0.16em] text-panel-aksen uppercase";

  return (
    <div className="flex flex-col gap-4">
      {p.bolehCatat && (
        <div className="flex flex-col gap-2">
          <button type="button" onClick={p.onTambah}
            className="w-full cursor-pointer rounded-full border-none bg-panel-utama py-3 text-[0.9375rem] font-bold text-white hover:bg-panel-utama-2">
            Tambah pesanan
          </button>
          <button type="button" onClick={p.onTambahBanyak}
            className="w-full cursor-pointer rounded-full border-[1.5px] border-panel-utama bg-white py-3 text-[0.9375rem] font-bold text-panel-utama hover:bg-panel-latar">
            Tambah banyak
          </button>
        </div>
      )}

      {p.bolehCatat && (
        <section className={kartu} data-tempel-stayra>
          <p className={judul}>Pesan {p.sumberPesan}</p>
          <p className="mt-2 text-[0.8125rem] leading-[1.5] text-panel-utama/75">
            Salin pesan booking dari WhatsApp {p.sumberPesan}, lalu tempel di sini sebelum membalas. Kalau kamarnya kosong, tamunya langsung tercatat di kamar yang kosong dan Anda bisa membalas 1. Kalau bentrok dengan pesanan lain, Anda diberi tahu dulu.
          </p>
          <p className="mt-1 text-[0.8125rem] leading-[1.5] text-panel-utama/75">
            Punya screenshot pesanannya? Unggah gambarnya, isinya dibaca lalu ditaruh di kotak untuk diperiksa.
          </p>
          <textarea
            ref={kotak}
            value={teks}
            disabled={mencatat || sibuk}
            onChange={(e) => { setTeks(e.target.value); setPesan(""); }}
            onPaste={(e) => {
              /* Pesan Stay Raja Ampat yang ditempel langsung dicatat, seperti di DAMPIER. */
              const t = e.clipboardData.getData("text");
              if (t && p.adaKodeStayRA(t)) {
                e.preventDefault();
                setTeks(t);
                setDariGambar(false);
                void catat(t);
              }
            }}
            rows={dariGambar ? 5 : 3}
            placeholder="Mau booking SRA-…"
            aria-label={`Pesan ${p.sumberPesan}`}
            className="mt-3 w-full resize-y rounded-2xl border border-panel-garis bg-panel-latar p-3 text-[0.875rem] text-panel-utama outline-none focus:border-panel-aksen disabled:opacity-60"
          />
          {dariGambar && teks.trim() && (
            <p className="mt-2 rounded-2xl bg-[#FFF4E0] px-3 py-2 text-[0.8125rem] leading-[1.5] text-[#4A2E00]">
              Dibaca dari screenshot. Periksa nama, tanggal, dan jumlah kamarnya, betulkan kalau keliru, lalu tekan Catat pesanan ini.
            </p>
          )}
          <div className="mt-2 flex flex-wrap gap-2">
            <button type="button" onClick={baca} disabled={!teks.trim() || mencatat}
              className="cursor-pointer rounded-full border-none bg-panel-utama px-4 py-2 text-[0.8125rem] font-bold text-white hover:bg-panel-utama-2 disabled:cursor-not-allowed disabled:opacity-50">
              {mencatat ? "Mencatat…" : sra || !teks.trim() ? "Catat pesanan ini" : "Baca pesan"}
            </button>
            <button type="button" onClick={() => berkas.current?.click()} disabled={sibuk || mencatat}
              className="cursor-pointer rounded-full border border-panel-utama bg-white px-4 py-2 text-[0.8125rem] font-bold text-panel-utama hover:bg-panel-latar disabled:cursor-wait disabled:opacity-60">
              {sibuk ? "Membaca…" : "Baca screenshot"}
            </button>
            <input ref={berkas} type="file" accept="image/png,image/jpeg,image/webp,image/gif" className="hidden"
              aria-label="Unggah screenshot" onChange={(e) => void gambar(e.target.files?.[0])} />
          </div>
          <p className="mt-2 text-[0.75rem] leading-[1.45] text-panel-utama/60">
            Screenshot dikirim ke layanan AI untuk dibaca, dan tiap pembacaan berbiaya. Teks dibaca di sini tanpa dikirim ke mana pun. Pesan tanpa kode SRA dibuka di layar pemeriksaan dulu.
          </p>
          {pesan && <p role="alert" className="mt-2 rounded-2xl bg-[#FDF1ED] px-3 py-2 text-[0.8125rem] font-semibold leading-[1.5] text-[#A63A22]">{pesan}</p>}

          {tahan && (
            <div role="alert" data-tertahan-stayra={tahan.kode}
              className="mt-3 flex flex-col gap-[6px] rounded-2xl bg-[#FDF1ED] px-3 py-3 text-[0.8125rem] leading-[1.5] text-[#7A2614]">
              <p className="font-bold">Potensi double booking. {tahan.kode} belum dicatat.</p>
              <p>
                {tahan.nama} · {fmtShort(tahan.mulai)} – {fmtShort(tahan.selesai)} · {malam(tahan.mulai, tahan.selesai)} malam ·{" "}
                {tahan.butuh} kamar
              </p>
              <p>
                {tahan.kosong.length
                  ? `Yang kosong sepanjang inap hanya ${tahan.kosong.length}: ${tahan.kosong.join(", ")}.`
                  : "Tidak ada kamar yang kosong sepanjang inap ini."}
              </p>
              {tahan.bentrok.length > 0 ? (
                <ul className="m-0 flex list-none flex-col gap-[2px] p-0">
                  {tahan.bentrok.slice(0, 8).map((x) => (
                    <li key={x.malam}>
                      <b>Malam {hariTgl(x.malam)}</b>: butuh {x.butuh}, kosong {x.kosong}
                    </li>
                  ))}
                  {tahan.bentrok.length > 8 && <li>dan {tahan.bentrok.length - 8} malam lagi.</li>}
                </ul>
              ) : (
                <p>Tiap malam masih ada kamar kosong, tapi tidak ada satu kamar yang kosong dari datang sampai pulang. Tamunya perlu pindah kamar di tengah inap.</p>
              )}
              <p>
                Kalau kamarnya memang tidak cukup, balas 2 di WhatsApp untuk menolak. Kalau Anda sudah mengatur kamarnya, tekan Tetap catat: sisanya ditaruh di kamar yang paling sedikit bentroknya, lalu pindahkan lewat tombol Tinjau di pita bentrok kalender.
              </p>
              <div className="mt-1 flex flex-wrap gap-2">
                <button type="button" disabled={mencatat} onClick={() => void catat(tahan.teks, true)}
                  className="cursor-pointer rounded-full border border-[#A63A22] bg-white px-3 py-[6px] text-[0.8125rem] font-bold text-[#A63A22] disabled:opacity-60">
                  Tetap catat
                </button>
                <button type="button" onClick={() => setTahan(null)}
                  className="cursor-pointer rounded-full border border-panel-garis bg-white px-3 py-[6px] text-[0.8125rem] font-bold text-panel-utama">
                  Jangan dicatat
                </button>
              </div>
            </div>
          )}

          {hasil && (
            <div role="status" data-hasil-stayra={hasil.kode}
              className="mt-3 flex flex-col gap-[4px] rounded-2xl bg-[#FFF4E0] px-3 py-3 text-[0.8125rem] leading-[1.5] text-[#4A2E00]">
              <p className="font-bold">
                {!hasil.berubah
                  ? `${hasil.kode} sudah ada di kalender${kamarDicatat ? ` (${kamarDicatat})` : ""}, tidak ada yang berubah.`
                  : hasil.baru
                    ? `${hasil.kode} tercatat di ${kamarDicatat || "kalender"}.`
                    : `${hasil.kode} sudah ada di kalender, pesanannya diperbarui${kamarDicatat ? ` (${kamarDicatat})` : ""}.`}
              </p>
              {b0 && (
                <p>
                  {[b0.guest, `${fmtShort(b0.checkIn)} – ${fmtShort(b0.checkOut)}`, `${malam(b0.checkIn, b0.checkOut)} malam`,
                    `${dicatat.length} kamar`, (() => { const n = dicatat.reduce((s, d) => s + (d.booking.pax ?? 0), 0); return n ? `${n} tamu` : ""; })()]
                    .filter(Boolean).join(" · ")}
                </p>
              )}
              {hasil.dipaksa && <p>Kamarnya tidak cukup, jadi ada yang ditaruh di kamar yang bentrok. Atur lewat tombol Tinjau di pita bentrok kalender.</p>}
              {b0?.tanpaHarga && <p>Pendapatannya tidak tertulis di pesan, jadi pesanan ini ditandai belum berharga.</p>}
              {dicatat.length > 0 && (
                <div className="mt-1 flex flex-wrap gap-2">
                  <button type="button" onClick={() => p.onBuka(dicatat[0].booking.id)}
                    className="cursor-pointer rounded-full border border-panel-garis bg-white px-3 py-[6px] text-[0.8125rem] font-bold text-panel-utama">
                    Lihat
                  </button>
                  <button type="button"
                    onClick={() => {
                      if (!window.confirm(`Batalkan ${hasil.kode} dari kalender?`)) return;
                      void p.onBatalkanStayRA(hasil.ids).then((g) => (g ? setPesan(g) : setHasil(null)));
                    }}
                    className="cursor-pointer rounded-full border border-[#A63A22] bg-white px-3 py-[6px] text-[0.8125rem] font-bold text-[#A63A22]">
                    Batalkan
                  </button>
                </div>
              )}
            </div>
          )}
        </section>
      )}

      <section className={kartu}>
        <p className={judul}>Check-in dan check-out</p>
        <div role="tablist" aria-label="Rentang" className="mt-3 flex flex-wrap gap-[6px]">
          {TAB.map((t) => (
            <button key={t.k} type="button" role="tab" aria-selected={tab === t.k} onClick={() => setTab(t.k)}
              className={`cursor-pointer rounded-full border-none px-3 py-[6px] text-[0.8125rem] ${tab === t.k ? "bg-panel-utama font-bold text-white" : "bg-panel-latar text-panel-utama hover:bg-panel-lembut"}`}>
              {t.label}
            </button>
          ))}
        </div>

        <div className="mt-3 flex flex-wrap gap-[6px] text-[12px]" data-ringkas-tanda>
          <span className="rounded-full bg-panel-lembut px-[10px] py-[3px] font-semibold text-panel-utama">
            Sudah check-in {hitung(masuk, (k) => k.masuk)}/{masuk.length}
          </span>
          <span className="rounded-full bg-[#FFF4E0] px-[10px] py-[3px] font-semibold text-[#8A5A00]">
            Extend {hitung([...keluar, ...inap.filter((x) => !keluar.includes(x))], (k) => k.extend)}
          </span>
          <span className="rounded-full bg-panel-lembut px-[10px] py-[3px] font-semibold text-panel-utama">
            Sudah check-out {hitung(keluar, (k) => k.keluar)}/{keluar.length}
          </span>
        </div>

        {tab === "hari" && inap.length > 0 && (
          <div className="mt-4">
            <p className="mb-2 flex items-center gap-2 text-[0.9375rem] font-bold text-panel-utama">
              Sedang menginap
              <span className="rounded-full bg-panel-lembut px-2 py-[1px] text-[0.75rem]">{inap.length}</span>
            </p>
            <p className="mb-2 text-[0.75rem] leading-[1.45] text-panel-utama/65">Tamu yang mau tinggal lebih lama: tekan Extend dan pilih tanggal pulang barunya.</p>
            <div className="flex flex-col gap-2">
              {inap.map(({ booking, kamar }) => (
                <Baris key={booking.id} b={booking} kamar={kamar} tipe="inap" bolehCatat={p.bolehCatat} tanda={p.tanda[booking.id]} onTandai={p.onTandai} onExtend={p.onExtend} onBuka={p.onBuka} />
              ))}
            </div>
          </div>
        )}

        <div className="mt-4">
          <p className="mb-2 flex items-center gap-2 text-[0.9375rem] font-bold text-panel-utama">
            Check-in, tamu datang
            <span className="rounded-full bg-panel-lembut px-2 py-[1px] text-[0.75rem]">{masuk.length}</span>
          </p>
          <div className="flex flex-col gap-2">
            {masuk.length === 0 ? (
              <p className="text-[0.8125rem] text-panel-utama/70">Tidak ada tamu datang di rentang ini.</p>
            ) : (
              masuk.map(({ booking, kamar }) => (
                <Baris key={booking.id} b={booking} kamar={kamar} tipe="masuk" bolehCatat={p.bolehCatat} tanda={p.tanda[booking.id]} onTandai={p.onTandai} onExtend={p.onExtend} onBuka={p.onBuka} />
              ))
            )}
          </div>
        </div>

        <div className="mt-5">
          <p className="mb-2 flex items-center gap-2 text-[0.9375rem] font-bold text-panel-utama">
            Check-out, tamu pulang
            <span className="rounded-full bg-panel-lembut px-2 py-[1px] text-[0.75rem]">{keluar.length}</span>
          </p>
          <div className="flex flex-col gap-2">
            {keluar.length === 0 ? (
              <p className="text-[0.8125rem] text-panel-utama/70">Tidak ada tamu pulang di rentang ini.</p>
            ) : (
              keluar.map(({ booking, kamar }) => (
                <Baris key={booking.id} b={booking} kamar={kamar} tipe="keluar" bolehCatat={p.bolehCatat} tanda={p.tanda[booking.id]} onTandai={p.onTandai} onExtend={p.onExtend} onBuka={p.onBuka} />
              ))
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
