import "server-only";

import { bacaJson, ubahJson } from "./gudang";

/**
 * Tanda kedatangan per booking: sudah check-in, sudah check-out, dan extend.
 * Terpisah dari booking-nya, seperti catatan jemputan, supaya bisa dipakai
 * untuk booking Booking.com, iCal, dan sistem lama yang tidak bisa diubah di
 * dashboard. Berkas `tanda-tamu.json`, kuncinya id booking.
 */
import type { TandaTamu } from "@/lib/tanda";

export type { TandaTamu };

const BERKAS = "tanda-tamu.json";

export async function semuaTandaTamu(): Promise<Record<string, TandaTamu>> {
  const o = await bacaJson<Record<string, TandaTamu>>(BERKAS, {});
  return o && typeof o === "object" ? o : {};
}

export async function ubahTandaTamu(bookingId: string, f: (t: TandaTamu | undefined) => TandaTamu | null): Promise<TandaTamu | null> {
  let hasil: TandaTamu | null = null;
  await ubahJson<Record<string, TandaTamu>>(BERKAS, {}, (l) => {
    const baru = { ...(l ?? {}) };
    hasil = f(baru[bookingId]);
    if (hasil && (hasil.masuk || hasil.keluar || hasil.extend)) baru[bookingId] = hasil;
    else delete baru[bookingId];
    return baru;
  });
  return hasil;
}
