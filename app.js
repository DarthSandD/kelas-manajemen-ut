"use strict";

/* ============================================================
   Kelas Manajemen UT v3
   Data ringkasan dimuat dari data.js (window.KMUT_DATA).
   Data mendalam ada di deep-data.js (window.KMUT_DEEP), keyed by
   kode: bmp, references, gaps, chapters, quiz. Berkas itu 12,7 MB,
   jadi tidak dimuat di beranda: ia dimuat saat mata kuliah dibuka,
   supaya peta semester tampil cepat di ponsel. Kalau muatnya gagal,
   halaman tetap jalan dengan materi ringkasan dan kuis dasar.
   Halaman mata kuliah adalah satu halaman panjang dengan
   daftar isi menempel, mengikuti prototipe v3. Gaya belajar
   bukan gerbang yang menghalangi; ia hanya menyusun ulang
   urutan isi, tidak pernah menyembunyikannya.
   ============================================================ */

const $ = (sel, ctx) => (ctx || document).querySelector(sel);
const $$ = (sel, ctx) => Array.from((ctx || document).querySelectorAll(sel));

const SUBJECTS = ((window.KMUT_DATA && window.KMUT_DATA.subjects) || []).slice().sort((a, b) =>
  a.semester - b.semester || (a.kode < b.kode ? -1 : a.kode > b.kode ? 1 : 0));
const BY_KODE = new Map(SUBJECTS.map((s) => [s.kode, s]));
const BY_BAHAN = new Map(SUBJECTS.map((s) => [String(s.bahanAjar).toUpperCase(), s.kode]));

/* ---------- Data mendalam, dimuat malas ---------- */
let DEEP = (window.KMUT_DEEP && typeof window.KMUT_DEEP === "object") ? window.KMUT_DEEP : {};
let deepState = Object.keys(DEEP).length ? "siap" : "belum"; /* belum | memuat | siap | gagal */
let deepPromise = null;
let currentKode = null;
function deepOf(s) { return (s && DEEP[s.kode]) || null; }
function loadDeep() {
  if (deepState === "siap") return Promise.resolve(true);
  if (deepPromise) return deepPromise;
  deepState = "memuat";
  deepPromise = new Promise((resolve) => {
    const script = document.createElement("script");
    script.src = "deep-data.js?v=302";
    script.onload = () => {
      if (window.KMUT_DEEP && typeof window.KMUT_DEEP === "object") {
        DEEP = window.KMUT_DEEP;
        deepState = "siap";
        renderMap();
        const q = $("#searchInput");
        if (q && q.value.trim()) applySearch();
        resolve(true);
      } else {
        deepState = "gagal";
        deepPromise = null;
        resolve(false);
      }
    };
    script.onerror = () => {
      deepState = "gagal";
      deepPromise = null;
      resolve(false);
    };
    document.head.appendChild(script);
  });
  return deepPromise;
}

/* ---------- Escape dan util ---------- */
function esc(v) {
  const s = String(v == null ? "" : v);
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;")
    .replace(/&lt;strong&gt;/g, "<strong>").replace(/&lt;\/strong&gt;/g, "</strong>");
}
function escAttr(v) { return esc(v).replace(/`/g, "&#96;"); }
function fmt(v) { return esc(v).replace(/\n/g, "<br>"); }
function safeUrl(u) {
  const s = String(u || "");
  return /^https?:\/\/[^\s"'<>]+$/.test(s) ? s : "";
}
function orDash(v) {
  const s = String(v == null ? "" : v).trim();
  return s ? esc(s) : "Belum terverifikasi";
}
function firstSentence(text) {
  const s = String(text || "").replace(/\s+/g, " ").trim();
  const m = s.match(/^[^.!?]+[.!?]/);
  return m ? m[0] : s;
}
function words(v) { return String(v == null ? "" : v).split(/\s+/).filter(Boolean).length; }

/* Label singkat untuk status verifikasi referensi. Status asli
   di berkas mendalam panjang dan beragam, jadi diringkas di sini
   tanpa mengubah maknanya. */
function refLabel(r) {
  const raw = String((r && (r.verification_status || r.status)) || "").toLowerCase();
  if (raw.indexOf("inferred") >= 0) return "Standar bidang, bukan Daftar Pustaka BMP";
  if (raw.indexOf("predecessor") >= 0) return "Terverifikasi di BMP pendahulu, bukan edisi ini";
  if (raw.indexOf("rat") >= 0 || raw.indexOf("tutorial") >= 0 || raw.indexOf("tuton") >= 0) return "Dari RAT / Kit Tutorial, bukan Daftar Pustaka BMP";
  if (raw.indexOf("in-text") >= 0 || raw.indexOf("in text") >= 0 || raw.indexOf("verified-in-text") >= 0) return "Kutipan dalam teks BMP";
  if (raw.indexOf("verified") >= 0) return "Terverifikasi dari BMP";
  if (raw.indexOf("open_equivalent") >= 0) return "Padanan terbuka, referensi BMP belum terverifikasi";
  return "Belum terverifikasi";
}
function refNumberFor(src, refs) {
  if (!src || !refs) return 0;
  const url = safeUrl(src.url);
  const label = String(src.label || src.teks || "").toLowerCase();
  for (let i = 0; i < refs.length; i++) {
    const r = refs[i];
    if (url && safeUrl(r.open_equivalent_url) && safeUrl(r.open_equivalent_url) === url) return i + 1;
    const title = String(r.open_equivalent_title || "").toLowerCase();
    if (title && label && (label.indexOf(title) >= 0 || title.indexOf(label) >= 0)) return i + 1;
  }
  return 0;
}

/* ---------- Jenis mata kuliah, untuk pembuka yang berbeda ---------- */
const QUANT = new Set(["ESPA4122", "ESPA4123", "EKMA4315", "EKMA4570", "EKSI4203", "EMBS4208", "EMBS4210"]);
const LAW = new Set(["EKMA4316", "EKMA4367", "ADBI4211"]);
const LANG = new Set(["MKWU4108", "ADBI4201", "EKMA4560", "ISIP4216"]);
const SYSTEMS = new Set(["EKMA4434", "EMBS4211", "EKMA4371", "EKMA4265"]);
const CONCEPT = new Set(["EKMA4116", "EKMA4157", "EKMA4158", "EKMA4414", "EKMA4567"]);
function subjectType(s) {
  if (QUANT.has(s.kode)) return "quantitative";
  if (LAW.has(s.kode)) return "law";
  if (LANG.has(s.kode)) return "language";
  if (SYSTEMS.has(s.kode)) return "systems";
  if (CONCEPT.has(s.kode)) return "conceptual";
  return "conceptual";
}

/* ---------- Metadata semester (dari katalog FEB UT 2024/2025) ---------- */
const SEM_META = {
  1: { tag: "review", sub: "Fondasi: cara berpikir ekonom, berbisnis, dan berbahasa akademik." },
  2: { tag: "review", sub: "Angka mulai bicara: akuntansi, statistika, dan ekonomi mikro." },
  3: { tag: "review", sub: "Mesin organisasi: biaya, sistem informasi, dan perilaku manusia di tempat kerja." },
  4: { tag: "now", sub: "Semester kamu sekarang: enam kelas inti manajemen, semuanya dengan materi lengkap di situs ini.",
       note: "Enam kelas aktifmu di 2026.2 tercatat dengan kode EMBS dan MKDI. Di katalog, Manajemen Operasi, Manajemen Pemasaran, Riset Operasi, dan Manajemen SDM tercatat dengan kode EKMA4215, EKMA4216, EKMA4413, dan EKMA4214." },
  5: { tag: "preview", sub: "Naik kelas ke strategi: konsumen, perilaku organisasi, dan arah perusahaan.",
       note: "Satu mata kuliah paket semester ini sudah kamu selesaikan lebih awal: Manajemen Keuangan (EKMA4213 di katalog) kamu ambil di Semester 4 sebagai EMBS4210. Materi lengkapnya ada di Semester 4." },
  6: { tag: "preview", sub: "Pendalaman analitis: portofolio, rantai pasokan, dan metode penelitian." },
  7: { tag: "preview", sub: "Menjelang garis akhir: pemasaran strategik, perubahan, dan Tugas Akhir Program." },
  8: { tag: "preview", sub: "Semester penutup: penganggaran, kinerja, kualitas, dan kelayakan bisnis." }
};

function statusOf(n) {
  const tag = (SEM_META[n] || {}).tag || "preview";
  if (tag === "review") return "Ulas Ulang";
  if (tag === "now") return "Sedang Berjalan";
  return "Pratinjau";
}

function sumberLabel(s) {
  return s.sumber === "TM" ? "Tinjauan Mata Kuliah resmi UT" : "silabus standar bidang";
}

/* ---------- Gaya belajar: menyusun ulang, bukan menyembunyikan ---------- */
const STYLES = {
  visual: { name: "Visual", note: "Diagram dan tabel naik ke atas, supaya bentuknya terlihat dulu." },
  auditori: { name: "Auditori", note: "Audio naik ke atas. Dengarkan dulu, baru baca detailnya." },
  baca: { name: "Baca tulis", note: "Urutan bab mengikuti pilihanmu. Isinya tetap sama." },
  praktik: { name: "Praktik", note: "Soal kerja naik ke atas. Coba dulu, teori menyusul setelahnya." }
};
const STYLE_IDS = Object.keys(STYLES);
let currentStyle = "baca";

function savedStyle() {
  try {
    const v = localStorage.getItem("kmut_style");
    return STYLE_IDS.includes(v) ? v : null;
  } catch (e) { return null; }
}
function persistStyle(id) {
  try { localStorage.setItem("kmut_style", id); } catch (e) { /* abaikan */ }
}
function deepLinkStyle() {
  try {
    const v = new URLSearchParams(location.search).get("gaya");
    return STYLE_IDS.includes(v) ? v : null;
  } catch (e) { return null; }
}

/* Urutan blok di dalam tiap bab, per gaya. Blok yang tidak disebut
   tetap pada urutan aslinya, di belakang yang disebut. */
const BLOCK_ORDER = {
  visual: ["visual", "tabel", "penurunan", "teori", "mengapa", "istilah", "prosedur", "soal", "contoh", "jebakan", "kasus", "margin", "istilah-kunci", "sumber-bab"],
  praktik: ["soal", "prosedur", "penurunan", "visual", "tabel", "mengapa", "teori", "istilah", "contoh", "jebakan", "kasus", "margin", "istilah-kunci", "sumber-bab"],
  baca: null,
  auditori: null
};

function applyStyle(id) {
  if (!STYLE_IDS.includes(id)) return;
  currentStyle = id;
  persistStyle(id);
  document.documentElement.dataset.style = id;
  $$("#styleRow button[data-style]").forEach((b) => {
    const on = b.dataset.style === id;
    b.setAttribute("aria-pressed", on ? "true" : "false");
  });
  const note = $("#styleNote");
  if (note) note.textContent = STYLES[id].note;
  const article = $("#chapter");
  if (!article) return;
  const order = BLOCK_ORDER[id];
  $$(".chapter-sec", article).forEach((sec) => {
    if (!sec._order) sec._order = Array.prototype.slice.call(sec.querySelectorAll(":scope > .blk"));
    const blocks = sec._order.slice();
    if (order) {
      blocks.sort((a, b) => {
        const ia = order.indexOf(a.dataset.kind);
        const ib = order.indexOf(b.dataset.kind);
        return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
      });
    }
    blocks.forEach((blk) => sec.appendChild(blk));
  });
  const audioSec = $("#audioSec", article);
  if (audioSec) {
    if (audioSec._next === undefined) audioSec._next = audioSec.nextSibling;
    if (id === "auditori") {
      article.insertBefore(audioSec, article.firstChild);
    } else if (audioSec._next) {
      article.insertBefore(audioSec, audioSec._next);
    } else {
      article.appendChild(audioSec);
    }
  }
}

/* ---------- Mode gelap ---------- */
function setTheme(name) {
  document.documentElement.dataset.theme = name;
  try { localStorage.setItem("kelasut-theme", name); } catch (e) { /* abaikan */ }
  const btn = $("#themeToggle");
  if (btn) btn.textContent = name === "dark" ? "Terang" : "Gelap";
  $$('meta[name="theme-color"]').forEach((mt) => {
    mt.setAttribute("content", name === "dark" ? "#16120d" : "#faf5ec");
  });
}

/* ---------- Tabel dari data terstruktur ---------- */
function wrapTable(html, caption) {
  return `<div class="table-scroll" tabindex="0" role="region" aria-label="${escAttr(caption || "Tabel, geser menyamping bila perlu")}">${html}</div>`;
}
function tableFromData(data, caption) {
  if (!data) return "";
  if (Array.isArray(data)) {
    if (!data.length) return "";
    if (Array.isArray(data[0])) {
      const head = data[0];
      const rows = data.slice(1);
      return wrapTable(`<table class="data">${caption ? `<caption>${esc(caption)}</caption>` : ""}
        <thead><tr>${head.map((c) => `<th>${esc(c)}</th>`).join("")}</tr></thead>
        <tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${esc(c)}</td>`).join("")}</tr>`).join("")}</tbody></table>`, caption);
    }
    return `<ul>${data.map((x) => `<li>${esc(typeof x === "string" ? x : JSON.stringify(x))}</li>`).join("")}</ul>`;
  }
  if (typeof data === "object") {
    if (Array.isArray(data.kolom) && Array.isArray(data.baris)) {
      return wrapTable(`<table class="data">${caption ? `<caption>${esc(caption)}</caption>` : ""}
        <thead><tr>${data.kolom.map((c) => `<th>${esc(c)}</th>`).join("")}</tr></thead>
        <tbody>${data.baris.map((r) => `<tr>${(Array.isArray(r) ? r : [r]).map((c) => `<td>${esc(c)}</td>`).join("")}</tr>`).join("")}</tbody></table>`, caption);
    }
    if (Array.isArray(data.baris) && data.baris.length && typeof data.baris[0] === "object") {
      const keys = Object.keys(data.baris[0]);
      return wrapTable(`<table class="data">${caption ? `<caption>${esc(caption)}</caption>` : ""}
        <thead><tr>${keys.map((k) => `<th>${esc(k)}</th>`).join("")}</tr></thead>
        <tbody>${data.baris.map((r) => `<tr>${keys.map((k) => `<td>${esc(r[k])}</td>`).join("")}</tr>`).join("")}</tbody></table>`, caption);
    }
    const entries = Object.entries(data).filter((e) => e[1] != null);
    if (!entries.length) return "";
    return `<dl class="def-list">${entries.map((e) => {
      const v = Array.isArray(e[1]) ? e[1].join(", ") : String(e[1]);
      return `<div><dt>${esc(e[0])}</dt><dd>${esc(v)}</dd></div>`;
    }).join("")}</dl>`;
  }
  return `<p>${esc(data)}</p>`;
}

function tableHTML(tbl) {
  if (!tbl) return "";
  if (Array.isArray(tbl)) return tbl.map((t) => tableHTML(t)).join("");
  const caption = tbl.judul || null;
  return tableFromData(tbl, caption);
}

/* ---------- Angka dari teks, untuk diagram ---------- */
function parseNum(s) {
  if (typeof s === "number") return s;
  const t = String(s || "").toLowerCase().trim();
  if (!t) return null;
  if (t.indexOf("nol") >= 0) return 0;
  const m = t.match(/-?\d+([.,]\d+)?/);
  if (!m) return null;
  let v = parseFloat(m[0].replace(",", "."));
  if (t.indexOf("negatif") >= 0 || t.indexOf("minus") >= 0) v = -Math.abs(v);
  if (t.indexOf("juta") >= 0) v = v; /* satuan sudah disebut di sumbu */
  return v;
}

function svgEl(tag, attrs, inner) {
  const a = Object.entries(attrs || {}).map((e) => e[0] + '="' + escAttr(e[1]) + '"').join(" ");
  return "<" + tag + (a ? " " + a : "") + ">" + (inner || "") + "</" + tag + ">";
}

function barChartSVG(labels, values, xLabel, yLabel) {
  const W = 640, H = 300, padL = 64, padB = 48, padT = 16;
  const max = Math.max.apply(null, values.concat([0]));
  const min = Math.min.apply(null, values.concat([0]));
  const span = (max - min) || 1;
  const bw = (W - padL - 24) / values.length;
  const y = (v) => padT + (max - v) / span * (H - padT - padB);
  const zeroY = y(0);
  let parts = "";
  parts += svgEl("line", { x1: padL, y1: padT, x2: padL, y2: H - padB, style: "stroke:var(--line-strong);stroke-width:1" });
  parts += svgEl("line", { x1: padL, y1: zeroY, x2: W - 12, y2: zeroY, style: "stroke:var(--line-strong);stroke-width:1" });
  values.forEach((v, i) => {
    const x = padL + i * bw + 6;
    const top = Math.min(y(v), zeroY);
    const h = Math.abs(zeroY - y(v)) || 1;
    parts += svgEl("rect", { x: x, y: top, width: Math.max(4, bw - 12), height: h, style: "fill:var(--accent)" });
    parts += svgEl("text", { x: x + (bw - 12) / 2, y: top - 6, "text-anchor": "middle", "font-size": 12, style: "fill:var(--ink-soft)" }, esc(String(values[i])));
    const lab = String(labels[i] || "").slice(0, 18);
    parts += svgEl("text", { x: x + (bw - 12) / 2, y: H - padB + 18, "text-anchor": "middle", "font-size": 11, style: "fill:var(--ink-soft)" }, esc(lab));
  });
  if (yLabel) parts += svgEl("text", { x: 16, y: 20, "font-size": 12, style: "fill:var(--ink-soft)" }, esc(yLabel));
  if (xLabel) parts += svgEl("text", { x: W / 2, y: H - 6, "text-anchor": "middle", "font-size": 12, style: "fill:var(--ink-soft)" }, esc(xLabel));
  return svgEl("svg", { viewBox: "0 0 " + W + " " + H, role: "img", "aria-label": esc((yLabel || "Nilai") + " per " + (xLabel || "kategori")) }, parts);
}

function lineChartSVG(points, xLabel, yLabel) {
  const W = 640, H = 320, padL = 64, padB = 48, padT = 16;
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  const xMin = Math.min.apply(null, xs), xMax = Math.max.apply(null, xs);
  const yMin = Math.min.apply(null, ys.concat([0])), yMax = Math.max.apply(null, ys.concat([0]));
  const xSpan = (xMax - xMin) || 1, ySpan = (yMax - yMin) || 1;
  const px = (v) => padL + (v - xMin) / xSpan * (W - padL - 24);
  const py = (v) => padT + (yMax - v) / ySpan * (H - padT - padB);
  const zeroY = py(0);
  let parts = "";
  parts += svgEl("line", { x1: padL, y1: padT, x2: padL, y2: H - padB, style: "stroke:var(--line-strong);stroke-width:1" });
  parts += svgEl("line", { x1: padL, y1: zeroY, x2: W - 12, y2: zeroY, style: "stroke:var(--line-strong);stroke-width:1" });
  parts += svgEl("polyline", { points: points.map((p) => px(p.x) + "," + py(p.y)).join(" "), fill: "none", style: "stroke:var(--accent);stroke-width:2.5" });
  points.forEach((p) => {
    parts += svgEl("circle", { cx: px(p.x), cy: py(p.y), r: 4, style: "fill:var(--accent)" });
    if (p.label) parts += svgEl("text", { x: px(p.x), y: py(p.y) - 8, "text-anchor": "middle", "font-size": 12, style: "fill:var(--ink-soft)" }, esc(p.label));
  });
  if (yLabel) parts += svgEl("text", { x: 16, y: 20, "font-size": 12, style: "fill:var(--ink-soft)" }, esc(yLabel));
  if (xLabel) parts += svgEl("text", { x: W / 2, y: H - 6, "text-anchor": "middle", "font-size": 12, style: "fill:var(--ink-soft)" }, esc(xLabel));
  return svgEl("svg", { viewBox: "0 0 " + W + " " + H, role: "img", "aria-label": esc((yLabel || "Nilai") + " terhadap " + (xLabel || "nilai")) }, parts);
}

/* ---------- Visual: dibangun dari data bab, bukan gambar stok ---------- */
function renderVisualItem(v) {
  if (!v || typeof v !== "object") return "";
  const title = v.judul || "Visual";
  const desc = v.deskripsi || "";
  const jenis = String(v.jenis || "").toLowerCase();
  const data = v.data;
  let body = "";
  if (data && typeof data === "object" && (Array.isArray(data.kolom) || Array.isArray(data))) {
    body = tableFromData(data, null);
  } else if (data && typeof data === "object" && Array.isArray(data.label) && Array.isArray(data.nilai)) {
    const vals = data.nilai.map(parseNum);
    if (vals.every((n) => n != null)) {
      body = barChartSVG(data.label, vals, data.sumbu_x || "", data.sumbu_y || "");
    } else {
      body = "<ul>" + data.label.map((l, i) => "<li>" + esc(l) + ": " + esc(data.nilai[i]) + "</li>").join("") + "</ul>";
    }
  } else if (data && typeof data === "object" && Array.isArray(data.batang)) {
    const bars = data.batang;
    const labels = bars.map((b) => (typeof b === "object" ? (b.label || b.nama || b.kategori || "") : String(b)));
    const vals = bars.map((b) => parseNum(typeof b === "object" ? (b.nilai || b.value || b.pangsa || "") : b));
    if (vals.every((n) => n != null)) {
      body = barChartSVG(labels, vals, data.sumbu_x || "", data.sumbu_y || "");
    } else {
      body = "<ul>" + bars.map((b) => "<li>" + esc(typeof b === "object" ? JSON.stringify(b) : b) + "</li>").join("") + "</ul>";
    }
  } else if (data && typeof data === "object" && Array.isArray(data.titik)) {
    const pts = [];
    data.titik.forEach((t, i) => {
      if (typeof t === "object" && t !== null) {
        const y = parseNum(t.harga != null ? t.harga : (t.nilai != null ? t.nilai : t.y));
        const x = parseNum(t.jumlah != null ? t.jumlah : (t.x != null ? t.x : i));
        if (y != null && x != null) pts.push({ x, y, label: t.label || "" });
      } else {
        const parts = String(t).split(":");
        const val = parseNum(parts[1] != null ? parts[1] : t);
        if (val != null) pts.push({ x: i, y: val, label: (parts[0] || "").trim() });
      }
    });
    if (pts.length >= 2) {
      body = lineChartSVG(pts, data.sumbu_x || "", data.sumbu_y || "");
    } else {
      body = "<ol>" + data.titik.map((t) => "<li>" + esc(typeof t === "object" ? JSON.stringify(t) : t) + "</li>").join("") + "</ol>";
    }
  } else if (data && typeof data === "object" && (Array.isArray(data.tahap) || Array.isArray(data.simpul) || Array.isArray(data.langkah))) {
    const steps = data.tahap || data.simpul || data.langkah;
    const extra = [];
    if (data.titik_kendali) extra.push("Titik kendali: " + data.titik_kendali);
    if (data.titik_kontrol) extra.push("Titik kontrol: " + data.titik_kontrol);
    if (data.titik_gagal) extra.push("Titik gagal: " + data.titik_gagal);
    if (data.panah) extra.push(data.panah);
    if (data.panah_kembali) extra.push(data.panah_kembali);
    body = '<ol class="flow-list">' + steps.map((s) => '<li><span class="flow-dot" aria-hidden="true"></span>' + esc(s) + "</li>").join("") + "</ol>"
      + (extra.length ? "<p>" + esc(extra.join(" ")) + "</p>" : "");
  } else if (data && typeof data === "object" && (data.tingkat_atas || data.lapisan_atas || data.tingkat_tengah)) {
    const layers = [];
    ["tingkat_atas", "lapisan_atas"].forEach((k) => { if (data[k]) layers.push({ h: "Lapisan atas", v: data[k] }); });
    ["tingkat_tengah", "lapisan_tengah", "lapisan_bawah"].forEach((k) => { if (data[k]) layers.push({ h: k.indexOf("tengah") >= 0 ? "Lapisan tengah" : "Lapisan bawah", v: data[k] }); });
    ["tingkat_bawah"].forEach((k) => { if (data[k]) layers.push({ h: "Lapisan bawah", v: data[k] }); });
    body = layers.map((l) => "<h4>" + esc(l.h) + "</h4><ul>" + (Array.isArray(l.v) ? l.v : [l.v]).map((x) => "<li>" + esc(x) + "</li>").join("") + "</ul>").join("")
      + (data.pesan ? "<p>" + esc(data.pesan) + "</p>" : "");
  } else if (data && typeof data === "object") {
    body = tableFromData(data, null);
  } else if (data != null) {
    body = "<p>" + esc(data) + "</p>";
  }
  return `<figure><h3>${esc(title)}</h3>${desc ? `<p>${fmt(desc)}</p>` : ""}${body}<figcaption>${esc(title)}: dibangun dari data bab ini.</figcaption></figure>`;
}

function renderVisual(v) {
  if (!v) return "";
  const items = Array.isArray(v) ? v : [v];
  return items.map(renderVisualItem).filter(Boolean).join("");
}

/* ---------- Blok-blok bab ---------- */
function teoriHTML(t) {
  const tokoh = t.tokoh ? `<p class="teori-tokoh">${esc(t.tokoh)}${t.tahun ? ", " + esc(t.tahun) : ""}</p>` : "";
  let out = `<div class="teori"><p class="teori-nama">${esc(t.nama || "")}</p>${tokoh}<p>${fmt(t.penjelasan)}</p>`;
  if (t.asumsi) out += `<p><strong>Asumsi:</strong> ${fmt(t.asumsi)}</p>`;
  if (t.batasan) out += `<p><strong>Batasan:</strong> ${fmt(t.batasan)}</p>`;
  if (t.kenapa_penting) out += `<p class="teori-penting"><strong>Kenapa penting:</strong> ${fmt(t.kenapa_penting)}</p>`;
  return out + "</div>";
}

function definisiHTML(list) {
  if (!list || !list.length) return "";
  return `<h3>Istilah yang harus dibedakan</h3><dl class="def-list">${list.map((d) => {
    let dd = esc(d.arti || "");
    if (d.kondisi) dd += `<br><span class="not">Syarat: ${esc(d.kondisi)}</span>`;
    if (d.syarat) dd += `<br><span class="not">Syarat: ${esc(d.syarat)}</span>`;
    if (d.bukan) dd += `<br><span class="not">Bukan: ${esc(d.bukan)}</span>`;
    return `<div><dt>${esc(d.istilah)}</dt><dd>${dd}</dd></div>`;
  }).join("")}</dl>`;
}

function rumusHTML(r) {
  let out = `<div class="rumus-box"><p class="rumus-nama">${esc(r.nama)}</p>`;
  out += `<div class="formula">${esc(r.rumus)}</div>`;
  if (r.derivasi) {
    out += `<p><strong>Penurunan:</strong> ${fmt(r.derivasi)}</p>`;
  } else {
    const why = r.alasan_derivasi_null || r.derivasi_alasan || r.catatan_derivasi || "";
    out += `<p class="rumus-arti">Penurunan rumus ini tidak ditulis di bab ini.${why ? " " + esc(why) : ""}</p>`;
  }
  if (r.arti_simbol) out += `<p class="rumus-arti">${fmt(r.arti_simbol)}</p>`;
  if (r.contoh_hitung) {
    if (Array.isArray(r.contoh_hitung)) {
      out += `<ol class="steps">${r.contoh_hitung.map((s) => `<li>${fmt(s)}</li>`).join("")}</ol>`;
    } else {
      out += `<p class="rumus-hitung">${fmt(r.contoh_hitung)}</p>`;
    }
  }
  return out + "</div>";
}

function prosedurHTML(list) {
  if (!list || !list.length) return "";
  return `<h3>Prosedur, langkah demi langkah</h3><ol class="steps">${list.map((p) => {
    if (typeof p === "string") return `<li>${fmt(p)}</li>`;
    const check = p.cek || p.pemeriksaan || "";
    const detail = p.detail || p.uraian || p.tindakan || "";
    return `<li>${p.judul ? `<strong>${esc(p.judul)}</strong> ` : ""}${fmt(p.langkah || "")}${detail ? `<br>${fmt(detail)}` : ""}${check ? `<p class="check">Cek: ${fmt(check)}</p>` : ""}</li>`;
  }).join("")}</ol>`;
}

function soalHTML(item, idx) {
  const steps = String(item.penyelesaian || "");
  let body = "";
  const parts = steps.split(/(?=Langkah \d+)/g).filter((x) => x.trim());
  if (parts.length > 1) {
    body = `<ol class="steps">${parts.map((s) => `<li>${fmt(s.trim())}</li>`).join("")}</ol>`;
  } else {
    body = `<p>${fmt(steps)}</p>`;
  }
  return `<div class="quiz-item"><p class="quiz-q">Soal kerja ${idx + 1}: ${fmt(item.soal)}</p>${body}
    <p><strong>Jawaban:</strong> ${fmt(item.jawaban)}</p>
    <p><strong>Alasan:</strong> ${fmt(item.alasan)}</p></div>`;
}

function jebakanHTML(list) {
  if (!list || !list.length) return "";
  return `<h3>Jebakan yang sering keluar</h3><ol class="jebakan-list">${list.map((j) => {
    if (typeof j === "string") return `<li>${fmt(j)}</li>`;
    const head = j.kesalahan || j.jebakan || "";
    return `<li>${head ? `<strong class="jebakan-head">${fmt(head)}</strong>` : ""}${j.yang_benar ? `<span class="jebakan-benar"><span>Yang benar</span>${fmt(j.yang_benar)}</span>` : ""}${j.alasan ? `<span class="jebakan-alasan"><span>Alasan</span>${fmt(j.alasan)}</span>` : ""}</li>`;
  }).join("")}</ol>`;
}

function kasusHTML(k) {
  if (!k || typeof k !== "object") return "";
  let out = `<h3>Studi kasus: ${esc(k.judul || "")}</h3>`;
  if (k.situasi) out += `<p>${fmt(k.situasi)}</p>`;
  if (k.data) out += `<p><strong>Data:</strong> ${fmt(k.data)}</p>`;
  if (k.ilustratif) out += `<p class="quiz-short">Angka dalam kasus ini ilustratif, bukan angka laporan perusahaan.</p>`;
  if (k.penyelesaian) out += `<p>${fmt(k.penyelesaian)}</p>`;
  if (k.kesimpulan) out += `<p><strong>Kesimpulan:</strong> ${fmt(k.kesimpulan)}</p>`;
  return out;
}

/* ---------- Satu bab ---------- */
function chapterHTML(ch, refs) {
  const blocks = [];
  blocks.push({ kind: "mengapa", html: `<h3>Mengapa modul ini penting</h3><p>${fmt(ch.ringkasan)}</p>` });
  if ((ch.definisi || []).length) blocks.push({ kind: "istilah", html: definisiHTML(ch.definisi) });
  if ((ch.teori || []).length) {
    blocks.push({ kind: "teori", html: `<h3>Teori, satu per satu</h3>${(ch.teori || []).map(teoriHTML).join("")}` });
  }
  if ((ch.rumus || []).length) {
    blocks.push({ kind: "penurunan", html: `<h3>Menurunkan rumusnya</h3>${(ch.rumus || []).map(rumusHTML).join("")}` });
  }
  if ((ch.prosedur || []).length) blocks.push({ kind: "prosedur", html: prosedurHTML(ch.prosedur) });
  const tabs = ch.tabel_perbandingan;
  if (tabs) blocks.push({ kind: "tabel", html: `<h3>Perbandingan</h3>${tableHTML(tabs)}` });
  if ((ch.contoh_soal || []).length) {
    blocks.push({ kind: "soal", html: `<h3>Soal kerja</h3>${(ch.contoh_soal || []).map(soalHTML).join("")}` });
  }
  if (ch.visual) {
    const v = renderVisual(ch.visual);
    if (v) blocks.push({ kind: "visual", html: `<h3>Visual dari data bab ini</h3>${v}` });
  }
  if (ch.contoh_indonesia) {
    blocks.push({ kind: "contoh", html: `<h3>Contoh Indonesia</h3><p><strong>${esc(ch.contoh_indonesia.judul || "")}</strong></p><p>${fmt(ch.contoh_indonesia.cerita || "")}</p>` });
  }
  if ((ch.jebakan_ujian || []).length) blocks.push({ kind: "jebakan", html: jebakanHTML(ch.jebakan_ujian) });
  if (ch.studi_kasus) blocks.push({ kind: "kasus", html: kasusHTML(ch.studi_kasus) });
  if (ch.catatan_margin) {
    blocks.push({ kind: "margin", html: `<aside class="margin-note"><p><span class="note-label">Catatan margin.</span> ${fmt(ch.catatan_margin)}</p></aside>` });
  }
  if ((ch.istilah_kunci || []).length) {
    blocks.push({ kind: "istilah-kunci", html: `<h3>Istilah kunci</h3><ul class="term-list">${(ch.istilah_kunci || []).map((k) => `<li>${esc(k)}</li>`).join("")}</ul>` });
  }
  if ((ch.sumber || []).length) {
    blocks.push({ kind: "sumber-bab", html: `<h3>Sumber bab ini</h3><ul>${(ch.sumber || []).map((src) => {
      const n = refNumberFor(src, refs);
      const url = safeUrl(src.url);
      const label = src.label || src.teks || "";
      const shown = url ? `<a href="${escAttr(url)}" target="_blank" rel="noopener">${esc(label)}</a>` : esc(label);
      return `<li>${shown}${n ? ` <button type="button" class="cite-num" data-ref="${n}">[${n}]</button>` : ""}</li>`;
    }).join("")}</ul>` });
  }
  return `<section class="chapter-sec" id="modul-${ch.modul_no}">
    <p class="chapter-kicker">Modul ${ch.modul_no}</p>
    <h2>${esc(ch.modul_title)}</h2>
    ${blocks.map((b) => `<div class="blk" data-kind="${b.kind}">${b.html}</div>`).join("")}
  </section>`;
}

/* ---------- Pembuka, berbeda menurut jenis mata kuliah ---------- */
function openingHTML(s, deep) {
  const type = subjectType(s);
  const ch1 = deep && deep.chapters && deep.chapters[0];
  if (!ch1) return "";
  if (type === "quantitative") {
    const r = (ch1.rumus || [])[0];
    if (r) {
      return `<section id="pembuka"><h2>Pembuka: satu hitungan dulu</h2>
        <p>Sebelum teori apa pun, satu hitungan dari Modul 1. Kalau hitungan ini lancar, seluruh mata kuliah ini adalah pengulangan pola yang sama dengan angka yang berbeda.</p>
        ${rumusHTML(r)}</section>`;
    }
  }
  if (type === "conceptual") {
    if (ch1.tabel_perbandingan) {
      return `<section id="pembuka"><h2>Pembuka: perbandingan yang menentukan</h2>
        <p>Satu tabel dari Modul 1 yang membedakan hal-hal yang paling sering tertukar di mata kuliah ini.</p>
        ${tableHTML(ch1.tabel_perbandingan)}</section>`;
    }
  }
  if (type === "law") {
    const tbl = ch1.tabel_perbandingan || (ch1.visual && renderVisual(ch1.visual));
    return `<section id="pembuka"><h2>Pembuka: aturan yang berlaku</h2>
      <p>Modul 1 dibuka dengan aturan mainnya: apa yang diatur, siapa yang mengatur, dan apa akibatnya bila dilanggar.</p>
      ${tbl ? (typeof tbl === "string" && tbl.indexOf("<") === 0 ? tbl : tableHTML(tbl)) : definisiHTML(ch1.definisi)}</section>`;
  }
  if (type === "language") {
    const beforeAfter = ch1.visual && String((ch1.visual.jenis || "")).indexOf("before-after") >= 0;
    if (beforeAfter) {
      return `<section id="pembuka"><h2>Pembuka: sebelum dan sesudah</h2>
        <p>Satu pasangan kalimat dari Modul 1: yang salah dan yang benar, berdampingan, dengan aturan yang membedakannya.</p>
        ${renderVisual(ch1.visual)}</section>`;
    }
    if (ch1.tabel_perbandingan) {
      return `<section id="pembuka"><h2>Pembuka: dua hal yang sering tertukar</h2>
        <p>Satu tabel dari Modul 1 yang membedakan dua hal yang paling sering tertukar di mata kuliah ini.</p>
        ${tableHTML(ch1.tabel_perbandingan)}</section>`;
    }
  }
  if (type === "systems") {
    if (ch1.visual) {
      return `<section id="pembuka"><h2>Pembuka: alur proses</h2>
        <p>Modul 1 dibuka dengan alurnya: masukan, proses, keluaran, dan titik kendali, dengan mode kegagalan pada langkah tempat ia terjadi.</p>
        ${renderVisual(ch1.visual)}</section>`;
    }
  }
  if (ch1.tabel_perbandingan) {
    return `<section id="pembuka"><h2>Pembuka</h2><p>Satu tabel dari Modul 1 yang merangkum inti mata kuliah ini.</p>${tableHTML(ch1.tabel_perbandingan)}</section>`;
  }
  if (ch1.visual) {
    return `<section id="pembuka"><h2>Pembuka</h2>${renderVisual(ch1.visual)}</section>`;
  }
  return "";
}

/* ---------- Sumber ---------- */
function bmpCardHTML(s, deep) {
  if (!deep) return `<p class="deep-missing">Sumber mendalam belum termuat.</p>`;
  const b = deep.bmp;
  if (!b) {
    return `<h3>Tugas Akhir Program: tidak ada BMP</h3>
    <p>Mata kuliah ini tidak punya Buku Materi Pokok dan tidak punya Tinjauan Mata Kuliah. Bab mendalam mengikuti tahapan TAP dan Panduan TAPS MKKI4450 (2025). Selisih SKS tercatat di catatan kejujuran: katalog menyebut 4 SKS, sampul tutorial 2024.1 menulis 3 SKS.</p>`;
  }
  const rows = [
    ["Judul", b.title], ["Penulis", b.author], ["Edisi", b.edition],
    ["Tahun", b.year == null ? "" : String(b.year)], ["Penerbit", b.publisher],
    ["Halaman", b.pages == null ? "" : String(b.pages)], ["ISBN", b.isbn],
    ["Kode bahan ajar", b.kode_bahan_ajar], ["Jumlah modul", b.modul_count == null ? "" : String(b.modul_count)]
  ];
  return `<h3>Buku Materi Pokok</h3>
    <dl class="def-list">${rows.map((row) => `<div><dt>${row[0]}</dt><dd>${orDash(row[1])}</dd></div>`).join("")}</dl>`;
}

function sourcesHTML(s, deep) {
  if (!deep) return `<section id="sumber"><h2>Sumber</h2><p class="deep-missing">Daftar sumber belum termuat.</p></section>`;
  const refs = deep.references || [];
  let list;
  if (!refs.length) {
    list = `<p class="deep-missing"><strong>Daftar Pustaka BMP belum terverifikasi.</strong> Tidak ada entri yang dimasukkan di sini, karena daftarnya belum berhasil dibaca dari BMP. Isi bab mendalam ditulis dari padanan terbuka yang tercantum pada tiap bab.</p>`;
  } else {
    list = `<ol>${refs.map((r, i) => {
      const open = safeUrl(r.open_equivalent_url);
      const mods = (r.modul_numbers || []).length ? "Modul " + r.modul_numbers.join(", ") : "";
      return `<li id="ref-${i + 1}">
        <p>${esc(r.citation || "")}</p>
        ${r.what_theory_it_supplies ? `<p>${esc(r.what_theory_it_supplies)}</p>` : ""}
        <p><span class="verify">${mods ? esc(mods) + ", " : ""}${esc(refLabel(r))}${r.license ? ", " + esc(r.license) : ""}</span></p>
        ${open ? `<p>Padanan terbuka: <a href="${escAttr(open)}" target="_blank" rel="noopener">${esc(r.open_equivalent_title || open)}</a></p>` : ""}
      </li>`;
    }).join("")}</ol>`;
  }
  const gaps = (deep.gaps || []).filter(Boolean);
  const gapsHTML = gaps.length ? `<details class="gaps"><summary>Catatan kejujuran: apa yang belum terverifikasi (${gaps.length})</summary><ul>${gaps.map((g) => `<li>${esc(g)}</li>`).join("")}</ul></details>` : "";
  return `<section id="sumber" class="sources"><h2>Sumber</h2>
    <p>Semua referensi di bawah berasal dari Daftar Pustaka BMP atau dari sitasi yang terverifikasi di dalam BMP. Yang belum terverifikasi diberi label jelas, tidak disamarkan.</p>
    ${bmpCardHTML(s, deep)}${list}${gapsHTML}</section>`;
}

/* ---------- Kuis, tanya, audio, catatan ---------- */
function quizHTML(s, list) {
  const items = (list || s.quiz || []).map((q, qi) => `
    <div class="quiz-item">
      <p class="quiz-q"><span class="quiz-num">${qi + 1}</span><span>${esc(q.q)}</span></p>
      <button type="button" class="quiz-btn" aria-expanded="false">Lihat jawaban dan alasan</button>
      <div class="quiz-answer" hidden><p>${fmt(q.a)}</p>${qi < 3 ? `<p class="quiz-short">Jawaban singkat, dipertahankan persis dari edisi ringkasan.</p>` : ""}</div>
    </div>`).join("");
  return `<section id="uji-diri"><h2>Uji diri</h2>
    <p>${(list || s.quiz || []).length} soal. Jawab dulu di kepala atau dengan suara keras, baru buka jawabannya. Jawaban yang benar tanpa alasan adalah setengah jawaban di ujian.</p>
    ${items}</section>`;
}

function askPassages(deep) {
  const out = [];
  deep.chapters.forEach((ch) => {
    const src = (ch.sumber || []).map((x) => x.label || x.teks || "").filter(Boolean).join("; ");
    out.push({ modul: ch.modul_no, title: ch.modul_title, kind: "Ringkasan modul", text: ch.ringkasan || "", src });
    (ch.teori || []).forEach((t) => out.push({ modul: ch.modul_no, title: ch.modul_title, kind: "Teori: " + t.nama, text: [t.penjelasan, t.asumsi, t.batasan, t.kenapa_penting].filter(Boolean).join(" "), src }));
    (ch.definisi || []).forEach((d) => out.push({ modul: ch.modul_no, title: ch.modul_title, kind: "Definisi: " + d.istilah, text: [d.arti, d.kondisi, d.syarat, d.bukan].filter(Boolean).join(" "), src }));
    (ch.rumus || []).forEach((r) => out.push({ modul: ch.modul_no, title: ch.modul_title, kind: "Rumus: " + r.nama, text: [r.rumus, r.derivasi, r.arti_simbol, Array.isArray(r.contoh_hitung) ? r.contoh_hitung.join(" ") : r.contoh_hitung].filter(Boolean).join(" "), src }));
    (ch.prosedur || []).forEach((p) => out.push({ modul: ch.modul_no, title: ch.modul_title, kind: "Prosedur", text: typeof p === "string" ? p : [p.langkah, p.detail, p.uraian, p.tindakan, p.cek, p.pemeriksaan].filter(Boolean).join(" "), src }));
    (ch.contoh_soal || []).forEach((cs) => out.push({ modul: ch.modul_no, title: ch.modul_title, kind: "Soal kerja", text: [cs.soal, cs.penyelesaian, cs.jawaban, cs.alasan].filter(Boolean).join(" "), src }));
    if (ch.studi_kasus) out.push({ modul: ch.modul_no, title: ch.modul_title, kind: "Studi kasus: " + (ch.studi_kasus.judul || ""), text: [ch.studi_kasus.situasi, ch.studi_kasus.data, ch.studi_kasus.penyelesaian, ch.studi_kasus.kesimpulan].filter(Boolean).join(" "), src });
    (ch.jebakan_ujian || []).forEach((j) => out.push({ modul: ch.modul_no, title: ch.modul_title, kind: "Jebakan ujian", text: typeof j === "string" ? j : [j.kesalahan, j.jebakan, j.yang_benar, j.alasan].filter(Boolean).join(" "), src }));
    (ch.istilah_kunci || []).forEach((k) => out.push({ modul: ch.modul_no, title: ch.modul_title, kind: "Istilah kunci", text: k, src }));
  });
  return out;
}

function askSearch(deep, q) {
  const stop = new Set(["apa", "yang", "adalah", "bagaimana", "mengapa", "dengan", "untuk", "dalam", "dari", "atau", "dan", "ini", "itu", "tentang", "seperti", "yaitu"]);
  const keys = q.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length >= 3 && !stop.has(w));
  if (!keys.length) return { empty: true, results: [], keys };
  const scored = askPassages(deep).map((p) => {
    const hay = (p.kind + " " + p.text).toLowerCase();
    let score = 0;
    keys.forEach((k) => { if (hay.indexOf(k) >= 0) score += (p.kind.toLowerCase().indexOf(k) >= 0 ? 3 : 1); });
    return { p, score };
  }).filter((x) => x.score > 0).sort((a, b) => b.score - a.score).slice(0, 5);
  return { empty: false, results: scored.map((x) => x.p), keys };
}

function askSnippet(text, keys) {
  const clean = String(text || "").replace(/\s+/g, " ").trim();
  if (!clean) return "";
  const low = clean.toLowerCase();
  let pos = -1;
  keys.forEach((k) => { const i = low.indexOf(k); if (i >= 0 && (pos < 0 || i < pos)) pos = i; });
  const start = pos > 80 ? pos - 80 : 0;
  let snip = clean.slice(start, start + 320);
  if (start > 0) snip = "..." + snip;
  if (start + 320 < clean.length) snip += "...";
  let out = esc(snip);
  keys.forEach((k) => {
    const re = new RegExp("(" + k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + ")", "gi");
    out = out.replace(re, "<mark>$1</mark>");
  });
  return out;
}

function audioHTML(s) {
  if (!s.audioFile) {
    return `<section id="audioSec"><h2>Audio</h2><p><strong>Briefing audio belum tersedia untuk mata kuliah ini.</strong> Naskahnya tetap bisa dibaca sebagai transkrip di halaman ringkasan.</p></section>`;
  }
  const paras = s.audio ? s.audio.split(/\n\s*\n/).map((p) => `<p>${esc(p)}</p>`).join("") : "";
  return `<section id="audioSec"><h2>Audio</h2>
    <p>Briefing audio di bawah ini adalah briefing mata kuliah ${esc(s.nama)} secara keseluruhan, bukan briefing per modul. Dengarkan untuk gambaran besarnya, lalu baca bab di atas untuk detailnya.</p>
    <audio controls preload="metadata" src="audio/${s.audioFile}">Browser kamu tidak mendukung pemutar audio. Baca transkripnya di bawah.</audio>
    ${paras ? `<details class="transcript"><summary>Baca transkrip briefing</summary><div class="transcript-body">${paras}</div></details>` : ""}
  </section>`;
}

function notesHTML(s) {
  const keys = (s.keys || []).map((k) => {
    const i = k.indexOf(": ");
    const term = i > 0 ? k.slice(0, i) : k;
    const gloss = i > 0 ? k.slice(i + 2) : "";
    return `<li><strong>${esc(term)}</strong>${gloss ? ": " + esc(gloss) : ""}</li>`;
  }).join("");
  return `<section id="catatan"><h2>Catatan saya</h2>
    <p>Tulis ulang inti mata kuliah ini dengan katamu sendiri di sini. Menulis ulang dari ingatan mengunci pemahaman jauh lebih kuat daripada membaca ulang, dan catatan ini tersimpan otomatis di perangkatmu.</p>
    <textarea class="notes-area" id="notesArea" data-kode="${s.kode}" placeholder="Misalnya: inti mata kuliah ini adalah ..."></textarea>
    <h3>Lima kunci</h3>
    <ul class="term-list">${keys}</ul>
    <p>Contoh dari edisi ringkasan: <strong>${esc(s.example ? s.example.title : "")}</strong></p>
    ${s.example ? `<p>${esc(s.example.body || "")}</p>` : ""}
    <p class="notes-status" id="notesStatus">Catatan tersimpan otomatis di perangkat ini.</p>
  </section>`;
}

/* ---------- Halaman mata kuliah ---------- */
function subjectNav(s) {
  const i = SUBJECTS.indexOf(s);
  const prev = i > 0 ? SUBJECTS[i - 1] : null;
  const next = i < SUBJECTS.length - 1 ? SUBJECTS[i + 1] : null;
  return `<nav class="subject-nav">
    ${prev ? `<a href="#/mapel/${prev.kode}">Sebelumnya: ${esc(prev.nama)}</a>` : "<span></span>"}
    ${next ? `<a class="next" href="#/mapel/${next.kode}">Berikutnya: ${esc(next.nama)}</a>` : ""}
  </nav>`;
}

function renderSubject(kode) {
  const s = BY_KODE.get(kode);
  if (!s) { location.hash = "#/"; return; }
  const deep = deepOf(s);
  const quizList = deep && deep.quiz && deep.quiz.length ? deep.quiz : s.quiz;
  const teori = deep ? deep.chapters.reduce((n, c) => n + (c.teori || []).length, 0) : 0;
  const rumus = deep ? deep.chapters.reduce((n, c) => n + (c.rumus || []).length, 0) : 0;
  const bmpLine = !deep ? (deepState === "gagal" ? "Bab mendalam gagal dimuat" : "Bab mendalam sedang dimuat")
    : !deep.bmp ? "Tugas Akhir Program, tanpa BMP"
    : `${deep.bmp.title || ""}, ${deep.bmp.edition || ""}${deep.bmp.year ? ", " + deep.bmp.year : ""}${deep.bmp.author ? ", " + deep.bmp.author : ""}`;
  const editionNote = s.kode === "EKMA4265"
    ? `<aside class="edition-note"><p><strong>Catatan edisi:</strong> daftar topik di atas mengikuti BMP Edisi 1, sedangkan Bab Mendalam di bawah mengikuti BMP Edisi 3 (2022). Audit Kualitas tidak lagi menjadi modul di Edisi 3, digantikan Pengendalian Kualitas Statistik, Six Sigma, dan Lean.</p></aside>` : "";
  const chapters = deep ? deep.chapters : [];
  const indexItems = [`<li><a href="#pembuka">Pembuka</a></li>`]
    .concat(chapters.map((ch) => `<li><a href="#modul-${ch.modul_no}" aria-label="Modul ${ch.modul_no}: ${escAttr(ch.modul_title)}"><span class="index-short">Modul ${ch.modul_no}</span><span class="index-full">Modul ${ch.modul_no}: ${esc(ch.modul_title)}</span></a></li>`))
    .concat([
      `<li class="index-group">Latihan dan sumber</li>`,
      `<li><a href="#uji-diri">Uji diri</a></li>`,
      `<li><a href="#sumber">Sumber</a></li>`,
      `<li><a href="#tanya">Tanya</a></li>`,
      `<li><a href="#audioSec">Audio</a></li>`,
      `<li><a href="#catatan">Catatan</a></li>`
    ]).join("");
  const root = $("#subjectContent");
  root.innerHTML = `<article class="subject">
    <a class="back-link" href="#/">Kembali ke peta semester</a>
    <div class="hero subject-hero">
      <p class="hero-kicker">${esc(s.kode)} <span>Semester ${s.semester}</span></p>
      <h1>${esc(s.nama)}</h1>
      <p>${esc(firstSentence(s.bigIdea))}</p>
      <dl class="facts">
        <div><dt>Mata kuliah</dt><dd>${esc(s.nama)}</dd></div>
        <div><dt>Kode</dt><dd>${esc(s.kode)}</dd></div>
        <div><dt>Semester</dt><dd>${s.semester} dari 8, ${esc(statusOf(s.semester))}</dd></div>
        <div><dt>Beban</dt><dd>${s.sks === 0 ? "tanpa beban sks" : s.sks + " sks"}</dd></div>
        <div><dt>Bahan ajar</dt><dd>${esc(s.bahanAjar)}, sumber: ${esc(sumberLabel(s))}</dd></div>
        <div><dt>Buku Materi Pokok</dt><dd>${esc(bmpLine)}</dd></div>
        ${deep ? `<div><dt>Bab mendalam</dt><dd>${chapters.length} bab, ${teori} teori, ${rumus} rumus, ${deep.references.length} referensi, ${quizList.length} soal</dd></div>` : ""}
      </dl>
    </div>
    ${editionNote}
    ${deep ? "" : deepState === "gagal"
      ? `<div class="deep-loading" role="status"><p><strong>Bab mendalam gagal dimuat.</strong> Periksa koneksimu, lalu coba lagi. Ringkasan, kuis dasar, audio, dan catatan di halaman ini tetap bisa dipakai.</p><button type="button" id="deepRetry">Muat bab mendalam lagi</button></div>`
      : `<div class="deep-loading" role="status"><p><strong>Memuat bab mendalam...</strong> Ringkasan di bawah sudah bisa dibaca sambil menunggu.</p></div>`}
    <div class="style-row" id="styleRow">
      <p>Cara belajar</p>
      ${STYLE_IDS.map((id) => `<button type="button" data-style="${id}" aria-pressed="${id === currentStyle ? "true" : "false"}">${STYLES[id].name}</button>`).join("")}
      <p id="styleNote">${STYLES[currentStyle].note}</p>
    </div>
    <div class="layout">
      <nav class="index" aria-label="Daftar isi mata kuliah">
        <p>Daftar isi</p>
        <ol id="indexList">${indexItems}</ol>
      </nav>
      <div class="chapter" id="chapter">
        ${deep ? openingHTML(s, deep) : `<section id="pembuka"><h2>Ide besarnya</h2><p>${esc(s.bigIdea)}</p><p><strong>Analogi:</strong> ${esc(s.analogi)}</p></section>`}
        ${deep ? chapters.map((ch) => chapterHTML(ch, deep.references)).join("") : `<section><h2>Topik</h2><ol>${(s.topics || []).map((tp) => `<li><strong>${esc(tp.t)}</strong> ${esc(tp.d || "")}</li>`).join("")}</ol></section>`}
        ${quizHTML(s, quizList)}
        ${sourcesHTML(s, deep)}
        <section id="tanya"><h2>Tanya materi ini</h2>
          <p>Tanya apa pun tentang mata kuliah ini. Jawaban hanya diambil dari bab mendalam di halaman ini, dengan nomor modul dan sumbernya. Kalau tidak ada di bab, situs akan bilang tidak ada, bukan mengarang.</p>
          <div class="ask-box">
            <input type="search" id="askInput" placeholder="Misalnya: apa itu elastisitas harga?" aria-label="Cari di dalam mata kuliah ini">
            <button type="button" id="askBtn">Cari di bab</button>
          </div>
          <div id="askResults" aria-live="polite"></div>
        </section>
        ${audioHTML(s)}
        ${notesHTML(s)}
      </div>
    </div>
    ${subjectNav(s)}
  </article>`;
  bindSubject(root, s, deep);
  applyStyle(currentStyle);
}

function bindSubject(root, s, deep) {
  const retry = $("#deepRetry", root);
  if (retry) retry.addEventListener("click", () => {
    deepState = "belum";
    renderSubject(s.kode);
    ensureDeepFor(s.kode);
  });
  $$("#styleRow button[data-style]", root).forEach((btn) => {
    btn.addEventListener("click", () => applyStyle(btn.dataset.style));
  });
  $$(".quiz-btn", root).forEach((btn) => {
    btn.addEventListener("click", () => {
      const answer = btn.parentElement.querySelector(".quiz-answer");
      const open = answer.hidden;
      answer.hidden = !open;
      btn.setAttribute("aria-expanded", open ? "true" : "false");
      btn.textContent = open ? "Sembunyikan jawaban dan alasan" : "Lihat jawaban dan alasan";
    });
  });
  $$(".cite-num", root).forEach((btn) => {
    btn.addEventListener("click", () => {
      const target = document.getElementById("ref-" + btn.dataset.ref);
      if (target) target.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  });
  const input = $("#askInput", root);
  const askBtn = $("#askBtn", root);
  const out = $("#askResults", root);
  function runAsk() {
    const q = input.value.trim();
    if (!q) { out.innerHTML = "<p>Ketik satu kata atau lebih dulu, misalnya NPV, anuitas, atau IRR.</p>"; return; }
    if (!deep) { out.innerHTML = "<p>Materi mendalam belum termuat, jadi pertanyaan belum bisa dijawab dari bab.</p>"; return; }
    const res = askSearch(deep, q);
    if (res.empty) { out.innerHTML = "<p>Pertanyaanmu terlalu umum untuk dicari. Coba pakai kata kunci, misalnya nama teori, rumus, atau istilah.</p>"; return; }
    if (!res.results.length) {
      out.innerHTML = `<p>Tidak ditemukan di bab mata kuliah ini. Jawaban di halaman ini hanya diambil dari ${deep.chapters.length} bab mata kuliah ini, jadi kalau tidak ada di bab, situs tidak mengarang. Coba kata kunci lain dari daftar bab.</p>`;
      return;
    }
    out.innerHTML = `<p>${res.results.length} bagian yang paling cocok, semua dari bab mata kuliah ini:</p>` + res.results.map((p) => `
      <div class="ask-hit">
        <p><a href="#modul-${p.modul}">Modul ${p.modul}: ${esc(p.title)}</a>, ${esc(p.kind)}</p>
        <p>${askSnippet(p.text, res.keys)}</p>
        ${p.src ? `<p class="hit-source">Sumber: ${esc(p.src)}</p>` : ""}
      </div>`).join("");
  }
  if (askBtn) askBtn.addEventListener("click", runAsk);
  if (input) input.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); runAsk(); } });
  const notes = $("#notesArea", root);
  if (notes) {
    const key = "kmut_notes_" + s.kode;
    try { notes.value = localStorage.getItem(key) || ""; } catch (e) { notes.value = ""; }
    notes.addEventListener("input", () => {
      try {
        localStorage.setItem(key, notes.value);
        $("#notesStatus").textContent = "Tersimpan otomatis barusan di perangkat ini.";
      } catch (e) {
        $("#notesStatus").textContent = "Perangkat ini tidak mengizinkan penyimpanan lokal, catatan tidak tersimpan.";
      }
    });
  }
  const indexLinks = Array.prototype.slice.call(document.querySelectorAll("#indexList a"));
  const sectionByHash = {};
  indexLinks.forEach((a) => { sectionByHash[a.getAttribute("href").slice(1)] = a; });
  if ("IntersectionObserver" in window) {
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        const link = sectionByHash[entry.target.id];
        if (!link) return;
        indexLinks.forEach((a) => a.classList.remove("is-active"));
        link.classList.add("is-active");
        if (window.innerWidth <= 900) {
          /* Geser bilahnya saja. scrollIntoView ikut menggeser halaman
             dan membatalkan lompatan ke bab yang dituju. */
          const bar = link.closest("ol");
          if (bar) bar.scrollTo({ left: link.offsetLeft - (bar.clientWidth - link.clientWidth) / 2, behavior: "smooth" });
        }
      });
    }, { rootMargin: "-20% 0px -70% 0px" });
    Object.keys(sectionByHash).forEach((id) => {
      const el = document.getElementById(id);
      if (el) observer.observe(el);
    });
  }
}

/* ---------- Beranda: peta semester ---------- */
function renderMap() {
  const wrap = $("#semesterList");
  const bySem = new Map();
  SUBJECTS.forEach((s) => {
    if (!bySem.has(s.semester)) bySem.set(s.semester, []);
    bySem.get(s.semester).push(s);
  });
  if (deepState === "siap") {
    const totalCh = SUBJECTS.reduce((n, s) => n + ((DEEP[s.kode] && DEEP[s.kode].chapters.length) || 0), 0);
    const totalQ = SUBJECTS.reduce((n, s) => n + ((DEEP[s.kode] && DEEP[s.kode].quiz.length) || 0), 0);
    const sc = $("#statChapters"); if (sc) sc.textContent = totalCh;
    const sq = $("#statQuiz"); if (sq) sq.textContent = totalQ;
  }
  const ss = $("#statSubjects"); if (ss) ss.textContent = SUBJECTS.length;
  wrap.innerHTML = Array.from(bySem.keys()).sort((a, b) => a - b).map((n) => {
    const meta = SEM_META[n] || {};
    const list = bySem.get(n);
    const rows = list.map((s) => {
      const d = DEEP[s.kode];
      const bab = d ? d.chapters.length : 0;
      return `<li class="course-row" data-search="${(s.kode + " " + s.nama + " " + s.bahanAjar).toLowerCase()}">
        <a href="#/mapel/${s.kode}">
          <span class="course-code">${esc(s.kode)}</span>
          <span class="course-name">${esc(s.nama)}</span>
          <span class="course-foot">${s.sks === 0 ? "tanpa beban sks" : s.sks + " sks"}${bab ? ", " + bab + " bab" : ""}<span class="course-go" aria-hidden="true">Buka</span></span>
        </a></li>`;
    }).join("");
    return `<article class="semester${n === 4 ? " is-current" : ""}" id="semester-${n}" data-semester="${n}">
      <div class="semester-head">
        <div class="semester-num" aria-hidden="true">${n}</div>
        <div>
          <p class="semester-status">${esc(statusOf(n))}</p>
          <h2 class="semester-title">Semester ${n}</h2>
          <p class="semester-sub">${esc(meta.sub || "")} ${list.length} mata kuliah dengan materi lengkap</p>
        </div>
      </div>
      ${meta.note ? `<p class="semester-note">${esc(meta.note)}</p>` : ""}
      <ul class="course-list">${rows}</ul>
    </article>`;
  }).join("");
  const hint = $("#searchHint");
  if (hint) hint.textContent = SUBJECTS.length + " mata kuliah dari Semester 1 sampai 8 sudah punya halaman belajar lengkap. Klik untuk membuka.";
}

/* ---------- Router ---------- */
let mapNoticePending = false;
function ensureDeepFor(kode) {
  if (deepState === "siap" || deepState === "gagal") return;
  loadDeep().then((ok) => {
    if (currentKode !== kode || $("#viewSubject").hidden) return;
    const y = window.scrollY;
    renderSubject(kode);
    window.scrollTo({ top: ok ? y : 0, behavior: "auto" });
  });
}
function route() {
  const hash = location.hash || "#/";
  /* Jangkar di dalam halaman, misalnya #modul-4 dari daftar isi:
     tetap di halaman yang sama, cukup gulir ke tujuannya. */
  if (hash.indexOf("#/") !== 0 && hash.length > 1) {
    const target = document.getElementById(hash.slice(1));
    if (target) target.scrollIntoView({ behavior: "smooth", block: "start" });
    return;
  }
  const m = hash.match(/^#\/mapel\/([A-Za-z0-9]+)$/);
  const rawKode = m ? m[1].toUpperCase() : null;
  const kode = rawKode && !BY_KODE.has(rawKode) && BY_BAHAN.has(rawKode) ? BY_BAHAN.get(rawKode) : rawKode;
  if (m && !BY_KODE.has(kode)) mapNoticePending = true;
  if (m && BY_KODE.has(kode)) {
    const sameSubject = currentKode === kode && !$("#viewSubject").hidden;
    currentKode = kode;
    $("#viewMap").hidden = true;
    $("#viewSubject").hidden = false;
    renderSubject(kode);
    if (!sameSubject) window.scrollTo({ top: 0, behavior: "auto" });
    ensureDeepFor(kode);
  } else {
    currentKode = null;
    $("#viewSubject").hidden = true;
    $("#viewMap").hidden = false;
    const notice = $("#mapNotice");
    if (notice) notice.hidden = !mapNoticePending;
    mapNoticePending = false;
  }
}
window.addEventListener("hashchange", route);

/* ---------- Pencarian ---------- */
const searchInput = $("#searchInput");
function applySearch() {
  const q = searchInput.value.trim().toLowerCase();
  const tokens = q.split(/\s+/).filter(Boolean);
  const notice = $("#mapNotice");
  if (notice) notice.hidden = true;
  let visibleCards = 0;
  $$(".semester").forEach((sec) => {
    let any = false;
    $$(".course-row", sec).forEach((card) => {
      const hit = !tokens.length || tokens.every((t) => (card.dataset.search || "").indexOf(t) >= 0);
      card.style.display = hit ? "" : "none";
      if (hit) { any = true; visibleCards++; }
    });
    sec.style.display = any ? "" : "none";
  });
  $("#noResult").hidden = visibleCards > 0;
  $("#searchHint").textContent = q
    ? visibleCards + " mata kuliah cocok dengan pencarianmu."
    : SUBJECTS.length + " mata kuliah dari Semester 1 sampai 8 sudah punya halaman belajar lengkap. Klik untuk membuka.";
}
if (searchInput) searchInput.addEventListener("input", applySearch);
const resetSearch = $("#resetSearch");
if (resetSearch) resetSearch.addEventListener("click", () => {
  searchInput.value = "";
  applySearch();
  searchInput.focus();
});

/* ---------- Ukuran teks bacaan ---------- */
const TEXT_SIZES = ["kecil", "standar", "besar"];
function setTextSize(id) {
  if (!TEXT_SIZES.includes(id)) id = "standar";
  document.documentElement.dataset.textsize = id;
  try { localStorage.setItem("kmut_textsize", id); } catch (e) { /* abaikan */ }
  $$(".text-size button[data-textsize]").forEach((b) => {
    b.setAttribute("aria-pressed", b.dataset.textsize === id ? "true" : "false");
  });
}
$$(".text-size button[data-textsize]").forEach((btn) => {
  btn.addEventListener("click", () => setTextSize(btn.dataset.textsize));
});
setTextSize(document.documentElement.dataset.textsize || "standar");

/* Sentuhan pertama pada baris mata kuliah memulai muatan bab mendalam,
   jadi halamannya terasa siap saat dibuka. Beranda sendiri tetap ringan. */
document.addEventListener("pointerdown", (e) => {
  const a = e.target.closest ? e.target.closest(".course-row a") : null;
  if (a) loadDeep();
}, { passive: true });

/* ---------- Mulai ---------- */
const themeToggle = $("#themeToggle");
if (themeToggle) themeToggle.addEventListener("click", () => {
  setTheme(document.documentElement.dataset.theme === "dark" ? "light" : "dark");
});
(function initTheme() {
  let saved = null;
  try { saved = localStorage.getItem("kelasut-theme"); } catch (e) { saved = null; }
  if (saved) setTheme(saved);
  else if (window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches) setTheme("dark");
  else setTheme("light");
})();

currentStyle = deepLinkStyle() || savedStyle() || "baca";
document.documentElement.dataset.style = currentStyle;
renderMap();
route();
