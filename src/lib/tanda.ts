/** Tanda kedatangan per booking. Disimpan di server (`/api/tanda-tamu`). */
export interface Cap {
  oleh: string;
  pada: string;
}
export interface TandaTamu {
  roomId: string;
  masuk?: Cap;
  keluar?: Cap;
  /**
   * Tamu memperpanjang inap: pulang `sampai`, bukan `dari`. Untuk booking dari
   * situs luar, malam tambahannya dicatat sebagai pesanan sendiri
   * (`bookingId`), karena booking aslinya tidak bisa diubah di sini.
   */
  extend?: Cap & { sampai: string; dari: string; bookingId?: string };
}
