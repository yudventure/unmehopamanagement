"use client";

import { useState } from "react";

import { Modal, ModalHeader } from "@/components/ui/modal";
import { Pill } from "@/components/ui/pill";
import { activeColors, roleColors } from "@/lib/pills";
import { LABEL_PERAN } from "@/lib/peran";
import type { User } from "@/lib/types";

export interface UsersScreenProps {
  users: User[];
  /** Phone widths, where the five-column table becomes one card per person. */
  compact: boolean;
  onOpenInvite: () => void;
  onToggleUser: (user: User) => void;
  /** Menghapus akun selamanya. Kembali berisi pesan galat, atau null bila berhasil. */
  onDeleteUser: (user: User) => Promise<string | null>;
  /** Hanya developer dan pemilik yang boleh menambah dan menonaktifkan akun. */
  bolehAtur: boolean;
  /** Email akun yang sedang masuk; dirinya sendiri tidak bisa dinonaktifkan. */
  emailSaya: string;
}

const TABLE_GRID = {
  gridTemplateColumns: "1.5fr .8fr 1fr .6fr 1.3fr",
  minWidth: 720,
};

const TOGGLE_BUTTON =
  "cursor-pointer rounded-[10px] border border-line-strong bg-surface px-3 py-[7px] text-[12.5px]";

export function UsersScreen({
  users,
  compact,
  onOpenInvite,
  onToggleUser,
  onDeleteUser,
  bolehAtur,
  emailSaya,
}: UsersScreenProps) {
  const [hapus, setHapus] = useState<User | null>(null);
  const tombolHapus = (u: User, lebar = false) => (
    <button type="button" onClick={() => setHapus(u)}
      className={`${TOGGLE_BUTTON} border-danger-line text-danger-ink hover:bg-danger-tint ${lebar ? "mt-2 w-full" : ""}`}>
      Hapus
    </button>
  );
  return (
    <div>
      <div className="mb-5 flex flex-wrap items-end gap-4">
        <div>
          <div className="mb-1 text-[22px] font-bold">Pengguna &amp; Peran</div>
          <div className="text-[13.5px] text-slate-soft">
            Pemilik dan developer mengatur akun. General Manager dan HRD
            melihat daftar ini. Manajer unit mengelola semua yang berkaitan
            dengan unitnya, termasuk laporan dan website unitnya. Staf hanya
            kalender dan kamar di unit yang diizinkan, tanpa angka rupiah.
          </div>
        </div>
        {bolehAtur && (
        <button
          type="button"
          onClick={onOpenInvite}
          className={`cursor-pointer rounded-xl border-none bg-teal px-[18px] py-[11px] text-[13.5px] font-medium text-white hover:bg-teal-deep ${
            compact ? "w-full" : "ml-auto"
          }`}
        >
          + Tambah pengguna
        </button>
        )}
      </div>

      {/*
       * A 640px table on a 360px screen puts Status and Aksi past the right
       * edge, where a sideways scroll nobody is told about is the only way to
       * reach them — so on a phone the one button that deactivates an account
       * was invisible. One card per person instead, with every field on it.
       */}
      {compact ? (
        <div className="flex flex-col gap-[10px]">
          {users.map((u) => (
            <div
              key={u.id}
              className="rounded-[16px] border border-line-soft bg-surface px-4 py-[13px]"
            >
              <div className="flex items-start gap-2">
                <div className="min-w-0 flex-1">
                  <div className="text-[14px] font-medium">{u.name}</div>
                  <div className="text-[12px] break-all text-slate-soft">
                    {u.email}
                  </div>
                </div>
                <Pill colors={activeColors(u.active)}>
                  {u.active ? "Aktif" : "Nonaktif"}
                </Pill>
              </div>

              <div className="mt-[10px] flex flex-wrap items-center gap-2">
                <Pill colors={roleColors(u.role)}>{LABEL_PERAN[u.peran]}</Pill>
                <span className="text-[12.5px] text-slate">{u.scope}</span>
              </div>

              {bolehAtur && u.email !== emailSaya && (
                <button
                  type="button"
                  onClick={() => onToggleUser(u)}
                  className={`${TOGGLE_BUTTON} mt-3 w-full`}
                  style={{
                    color: u.active
                      ? "var(--color-danger-ink)"
                      : "var(--color-teal-deep)",
                  }}
                >
                  {u.active ? "Nonaktifkan" : "Aktifkan kembali"}
                </button>
              )}
              {bolehAtur && u.email !== emailSaya && tombolHapus(u, true)}
            </div>
          ))}
        </div>
      ) : (
      <div className="overflow-hidden rounded-[20px] border border-line-soft bg-surface">
        <div className="overflow-x-auto">
          <div
            className="grid bg-surface-mute px-5 py-[10px] font-mono text-[10.5px] tracking-[.07em] text-slate-mute uppercase"
            style={TABLE_GRID}
          >
            <div>Nama</div>
            <div>Peran</div>
            <div>Akses properti</div>
            <div>Status</div>
            <div>Aksi</div>
          </div>
          {users.map((u) => (
            <div
              key={u.id}
              className="grid items-center border-t border-line-row px-5 py-[13px]"
              style={TABLE_GRID}
            >
              <div>
                <div className="text-[13.5px] font-medium">{u.name}</div>
                <div className="text-[12px] text-slate-soft">{u.email}</div>
              </div>
              <div>
                <Pill colors={roleColors(u.role)}>{LABEL_PERAN[u.peran]}</Pill>
              </div>
              <div className="text-[13px] text-slate">{u.scope}</div>
              <div>
                <Pill colors={activeColors(u.active)}>
                  {u.active ? "Aktif" : "Nonaktif"}
                </Pill>
              </div>
              <div className="flex flex-wrap gap-2">
                {!bolehAtur || u.email === emailSaya ? (
                  <span className="text-[12.5px] text-slate-mute">—</span>
                ) : (
                  <>
                  <button
                    type="button"
                    onClick={() => onToggleUser(u)}
                    className={TOGGLE_BUTTON}
                    style={{
                    color: u.active
                      ? "var(--color-danger-ink)"
                      : "var(--color-teal-deep)",
                  }}
                  >
                    {u.active ? "Nonaktifkan" : "Aktifkan kembali"}
                  </button>
                  {tombolHapus(u)}
                  </>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
      )}

      <div className="mt-[14px] text-[12.5px] leading-[1.6] text-slate-mute">
        Undangan dikirim lewat email berisi tautan pembuatan kata sandi. Akun
        yang dinonaktifkan kehilangan akses langsung tanpa menghapus jejak audit
        booking yang pernah diinput. Akun yang dihapus hilang dari daftar ini
        untuk selamanya; nama di riwayat booking tetap ada.
      </div>

      {hapus && <KonfirmasiHapus user={hapus} onHapus={onDeleteUser} onClose={() => setHapus(null)} />}
    </div>
  );
}

function KonfirmasiHapus({ user, onHapus, onClose }: { user: User; onHapus: UsersScreenProps["onDeleteUser"]; onClose: () => void }) {
  const [galat, setGalat] = useState("");
  const [sibuk, setSibuk] = useState(false);
  const jalankan = async () => {
    setSibuk(true);
    const g = await onHapus(user);
    setSibuk(false);
    if (g) setGalat(g);
    else onClose();
  };
  return (
    <Modal onClose={onClose} z={70} maxWidth={440} labelledBy="hapus-akun-title">
      <ModalHeader id="hapus-akun-title" title="Hapus akun?" onClose={onClose} />
      <p className="mt-1 text-[13.5px] leading-[1.55] text-slate">
        <b className="text-ink">{user.name}</b> ({user.email}) tidak bisa masuk lagi, dan akunnya hilang dari daftar
        untuk selamanya. Nama di riwayat booking tetap ada. Kalau hanya untuk sementara, pakai <b>Nonaktifkan</b>.
      </p>
      {galat && <div className="mt-3 text-[12.5px] text-danger-ink">{galat}</div>}
      <div className="mt-5 flex gap-[10px]">
        <button type="button" onClick={onClose} className="flex-1 cursor-pointer rounded-xl border border-line-strong bg-surface px-4 py-3 text-[13.5px]">Batal</button>
        <button type="button" disabled={sibuk} onClick={() => void jalankan()}
          className="flex-1 cursor-pointer rounded-xl border-none bg-danger px-4 py-3 text-[13.5px] font-medium text-white disabled:cursor-wait disabled:opacity-60">
          {sibuk ? "Menghapus…" : "Hapus akun"}
        </button>
      </div>
    </Modal>
  );
}
