import assert from "node:assert/strict";
import { test } from "node:test";

import { aturKamar, bacaPesanStayRA, teksStayRA } from "./pesan-stayra";
import type { Booking, Room } from "./types";

const PESAN = `Mau booking SRA-83786?
Maaike de Jong | 22-12-2026 - 26-12-2026 | 1x laut sendiri (2 dewasa) | Waisai
Untuk menerima booking pilih 1 dan untuk menolak pilih 2`;

test("pesan Stay Raja Ampat dari WhatsApp terbaca utuh", () => {
  const p = bacaPesanStayRA(PESAN);
  assert.ok(!("galat" in p));
  assert.equal(p.kode, "SRA-83786");
  assert.equal(p.nama, "Maaike de Jong");
  assert.equal(p.mulai, "2026-12-22");
  assert.equal(p.selesai, "2026-12-26");
  assert.equal(p.kamar, 1);
  assert.equal(p.tamu, 2);
  assert.equal(p.jemput, "Waisai");
});

test("baris tergabung, dua tipe kamar, nama huruf kecil", () => {
  const p = bacaPesanStayRA("Mau booking SRA-78073? vanessa | 24-10-2026 - 28-10-2026 | 2x pantai vip (4 dewasa), 1x laut (1 dewasa, 1 anak) | Tidak ada permintaan penjemputan Untuk menerima booking pilih 1");
  assert.ok(!("galat" in p));
  assert.equal(p.nama, "Vanessa");
  assert.equal(p.kamar, 3);
  assert.equal(p.tamu, 6);
  assert.equal(p.jemput, undefined);
});

test("tanpa kode atau tanggal pulang sebelum datang ditolak", () => {
  assert.ok("galat" in bacaPesanStayRA("Maaike | 22-12-2026 - 26-12-2026"));
  assert.ok("galat" in bacaPesanStayRA("SRA-1234 | 26-12-2026 - 22-12-2026"));
});

test("teks dari screenshot terbaca lagi sama", () => {
  const t = teksStayRA({ kode: "SRA-555", nama: "Ana", mulai: "2026-12-24", selesai: "2026-12-30", unit: "laut sendiri", jumlahKamar: 2, tamu: 4, keterangan: "", nilai: 2600000 });
  const p = bacaPesanStayRA(t);
  assert.ok(!("galat" in p));
  assert.equal(p.kamar, 2);
  assert.equal(p.tamu, 4);
  assert.equal(p.nilai, 2600000);
  assert.equal(p.mulai, "2026-12-24");
});

const kamar: Room[] = [1, 2, 3].map((n) => ({ id: `t${n}`, prop: "turtle", name: `Turtle 0${n}`, cap: "2", rate: 0, active: true }));
const bk = (id: string, roomId: string, checkIn: string, checkOut: string): Booking => ({
  id, code: id, roomId, guest: id, phone: "-", pax: 2, channel: "WhatsApp", checkIn, checkOut, total: 0, status: "Confirmed", notes: "", src: "manual",
});

test("kamar kosong dipilih urut nama; pulang dan datang di hari yang sama bukan bentrok", () => {
  const a = aturKamar(2, "2026-12-22", "2026-12-26", kamar, [bk("A", "t1", "2026-12-20", "2026-12-23"), bk("B", "t2", "2026-12-18", "2026-12-22")]);
  assert.deepEqual(a.kosong.map((r) => r.id), ["t2", "t3"]);
  assert.equal(a.bentrok.length, 0);
});

test("kamar kurang: malam bentroknya disebut, cadangan yang paling sedikit irisannya", () => {
  const isi = [bk("A", "t1", "2026-12-20", "2026-12-27"), bk("B", "t2", "2026-12-25", "2026-12-28")];
  const a = aturKamar(2, "2026-12-22", "2026-12-26", kamar, isi);
  assert.deepEqual(a.kosong.map((r) => r.id), ["t3"]);
  assert.deepEqual(a.bentrok.map((x) => x.malam), ["2026-12-25"]);
  assert.deepEqual(a.cadangan.map((r) => r.id), ["t2"]);
});

test("ditempel lagi: kamarnya sendiri tetap dipakai", () => {
  const lama = bk("L", "t3", "2026-12-22", "2026-12-26");
  const a = aturKamar(1, "2026-12-22", "2026-12-27", kamar, [lama], new Set(["L"]), ["t3"]);
  assert.deepEqual(a.kosong.map((r) => r.id), ["t3"]);
});
