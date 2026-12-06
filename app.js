"use strict";

/* ============================================================
   Kelas Manajemen UT v3: NotebookLM mendalam
   Data ringkasan dimuat dari data.js (window.KMUT_DATA).
   Data mendalam dimuat dari deep-data.js (window.KMUT_DEEP),
   keyed by kode: bmp, references, gaps, chapters, quiz.
   deep-data.js boleh tidak ada: halaman tetap jalan dengan
   materi ringkasan dan kuis dasar, dan panel mendalam
   menampilkan pesan bahwa data mendalam belum termuat.
   Halaman mata kuliah disusun ulang mengikuti gaya belajar
   aktif yang tersimpan di localStorage "kmut_style".
   ============================================================ */

const $ = (sel, ctx) => (ctx || document).querySelector(sel);
const $$ = (sel, ctx) => Array.from((ctx || document).querySelectorAll(sel));

const SUBJECTS = ((window.KMUT_DATA && window.KMUT_DATA.subjects) || []).slice().sort((a, b) =>
  a.semester - b.semester || (a.kode < b.kode ? -1 : a.kode > b.kode ? 1 : 0));
const BY_KODE = new Map(SUBJECTS.map((s) => [s.kode, s]));
const BY_BAHAN = new Map(SUBJECTS.map((s) => [String(s.bahanAjar).toUpperCase(), s.kode]));

/* ---------- Data mendalam (NotebookLM) ---------- */
const DEEP = (window.KMUT_DEEP && typeof window.KMUT_DEEP === "object") ? window.KMUT_DEEP : {};
function deepOf(s) { return (s && DEEP[s.kode]) || null; }

/* Escape untuk konten mendalam. Teks sumber boleh memakai
   <strong> saja (dipakai di berkas pilot); tag lain dinetralkan,
   dan tanda < pada rumus seperti <= tetap tampil sebagai teks. */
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
/* Cari nomor referensi yang cocok dengan satu sumber bab, lewat
   URL padanan terbuka yang sama atau judul yang sama. */
function refNumberFor(src, refs) {
  if (!src || !refs) return 0;
  const url = safeUrl(src.url);
  const label = String(src.label || "").toLowerCase();
  for (let i = 0; i < refs.length; i++) {
    const r = refs[i];
    if (url && safeUrl(r.open_equivalent_url) && safeUrl(r.open_equivalent_url) === url) return i + 1;
    const title = String(r.open_equivalent_title || "").toLowerCase();
    if (title && label && (label.indexOf(title) >= 0 || title.indexOf(label) >= 0)) return i + 1;
  }
  return 0;
}

/* ---------- Empat gaya belajar ---------- */
const STYLES = {
  visual: {
    name: "Visual",
    glyph: "▦",
    tag: "Belajar lewat gambar dan peta",
    desc: "Setiap mata kuliah dibuka sebagai peta: kotak topik mengalir dari awal sampai akhir, lima kunci tampil sebagai kartu, dan semuanya terlihat dalam sekali pandang.",
    line: "Situs ini sedang tersusun untuk mata kamu: setiap mata kuliah tampil sebagai peta dan kartu, jadi bentuk besarnya terlihat dulu sebelum kamu masuk ke detailnya."
  },
  auditori: {
    name: "Auditori",
    glyph: "♫",
    tag: "Belajar lewat mendengar",
    desc: "Setiap mata kuliah dibuka dengan briefing audio yang bisa kamu putar. Dengarkan dulu sampai gambar besarnya jelas, transkrip dan poin kuncinya menyusul di bawahnya.",
    line: "Situs ini sedang tersusun untuk telinga kamu: setiap mata kuliah dibuka dengan briefing audio. Putar dulu sampai utuh, baru baca transkrip dan poin kuncinya."
  },
  baca: {
    name: "Baca-Tulis",
    glyph: "✎",
    tag: "Belajar lewat membaca dan menulis",
    desc: "Materi mengalir seperti artikel: ide besar di awal, lalu topik demi topik dengan penjelasan penuh, ditutup ruang catatan untuk kamu tulis ulang dengan katamu sendiri.",
    line: "Situs ini sedang tersusun untuk pembaca dan penulis: materi mengalir runtut seperti artikel, dan di tiap mata kuliah ada ruang catatan agar kamu bisa menulis ulang dengan katamu sendiri."
  },
  praktik: {
    name: "Praktik",
    glyph: "⚙",
    tag: "Belajar lewat mencoba dan latihan",
    desc: "Kamu langsung mencoba. Contoh dan kuis tampil paling depan, lima kunci menjadi kartu hafalan yang bisa dibalik, dan konsep menyusul setelah tanganmu kotor.",
    line: "Situs ini sedang tersusun untuk tangan kamu: contoh dan kuis tampil duluan di setiap mata kuliah. Coba dulu, salah tidak apa-apa, konsepnya menyusul setelah kamu mencoba."
  }
};
const STYLE_IDS = Object.keys(STYLES);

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
  if (tag === "review") return { label: "Ulas Ulang", badge: "badge-review" };
  if (tag === "now") return { label: "Sedang Berjalan", badge: "badge-now" };
  return { label: "Pratinjau", badge: "badge-preview" };
}

function sumberLabel(s) {
  return s.sumber === "TM" ? "Tinjauan Mata Kuliah resmi UT" : "silabus standar bidang";
}

/* ---------- Gaya belajar: simpan, terapkan, gerbang ---------- */
const gate = $("#styleGate");
const gateGrid = $("#gateGrid");
const gateClose = $("#gateClose");
let currentStyle = null;

function savedStyle() {
  try {
    const v = localStorage.getItem("kmut_style");
    return STYLE_IDS.includes(v) ? v : null;
  } catch (e) { return null; }
}

function persistStyle(id) {
  try { localStorage.setItem("kmut_style", id); } catch (e) { /* abaikan */ }
}

function buildGate() {
  gateGrid.innerHTML = STYLE_IDS.map((id) => {
    const st = STYLES[id];
    return `
    <button type="button" class="gate-card" data-style="${id}" aria-pressed="false">
      <span class="gate-card-glyph" aria-hidden="true">${st.glyph}</span>
      <span class="gate-card-name">${st.name}</span>
      <span class="gate-card-tag">${st.tag}</span>
      <span class="gate-card-desc">${st.desc}</span>
    </button>`;
  }).join("");
  $$(".gate-card", gateGrid).forEach((card) => {
    card.addEventListener("click", () => setStyle(card.dataset.style, true, true));
  });
}

function openGate(closable) {
  gate.hidden = false;
  gateClose.hidden = !closable;
  document.body.classList.add("gate-open");
  let firstCard = null;
  let activeCard = null;
  $$(".gate-card", gateGrid).forEach((card) => {
    const active = card.dataset.style === currentStyle;
    card.classList.toggle("is-active", active);
    card.setAttribute("aria-pressed", active ? "true" : "false");
    if (!firstCard) firstCard = card;
    if (active) activeCard = card;
  });
  const focusTarget = activeCard || firstCard;
  if (focusTarget) focusTarget.focus();
}

function closeGate() {
  gate.hidden = true;
  document.body.classList.remove("gate-open");
  const chip = $("#styleChip");
  if (chip) chip.focus();
}

gateClose.addEventListener("click", closeGate);
document.addEventListener("keydown", (e) => {
  if (gate.hidden) return;
  if (e.key === "Escape" && currentStyle) { closeGate(); return; }
  if (e.key === "Tab") {
    const items = $$(".gate-card", gateGrid);
    if (!gateClose.hidden) items.push(gateClose);
    if (!items.length) return;
    const first = items[0];
    const last = items[items.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }
});

function setStyle(id, closeAfter, persist) {
  if (!STYLE_IDS.includes(id)) return;
  currentStyle = id;
  if (persist) persistStyle(id);
  document.documentElement.dataset.style = id;
  const st = STYLES[id];
  $(".style-chip-label").textContent = "Gaya: " + st.name;
  $("#modeEyebrow").textContent = "Mode " + st.name + " aktif · Universitas Terbuka · Program Studi Manajemen (S1)";
  $("#modeLine").textContent = st.line;
  if (closeAfter) closeGate();
  route();
}

$("#styleChip").addEventListener("click", () => openGate(true));

/* Tautan dalam: ?gaya=visual dan seterusnya. Bila ada, gaya dari
   tautan didahulukan daripada pilihan tersimpan, tetapi tidak ikut
   disimpan: localStorage hanya berubah lewat pilihan eksplisit
   pengguna di gerbang gaya. */
function deepLinkStyle() {
  try {
    const v = new URLSearchParams(location.search).get("gaya");
    return STYLE_IDS.includes(v) ? v : null;
  } catch (e) { return null; }
}

/* ---------- Beranda: peta semester dari data ---------- */
function renderMap() {
  const wrap = $("#semesterList");
  const bySem = new Map();
  SUBJECTS.forEach((s) => {
    if (!bySem.has(s.semester)) bySem.set(s.semester, []);
    bySem.get(s.semester).push(s);
  });

  wrap.innerHTML = Array.from(bySem.keys()).sort((a, b) => a - b).map((n) => {
    const meta = SEM_META[n] || {};
    const st = statusOf(n);
    const list = bySem.get(n);
    const cards = list.map((s) => {
      const d = DEEP[s.kode];
      const bab = d ? d.chapters.length : 0;
      return `
      <button type="button" class="course-card" data-code="${s.kode}" data-search="${(s.kode + " " + s.nama + " " + s.bahanAjar).toLowerCase()}">
        <span class="course-code">${s.kode}${s.bahanAjar && s.bahanAjar !== s.kode ? " · BA " + s.bahanAjar : ""}</span>
        <span class="course-name">${s.nama}</span>
        <span class="course-foot">
          <span>${s.sks === 0 ? "tanpa beban sks" : s.sks + " sks"}${bab ? " · " + bab + " bab" : ""}</span>
          <span class="course-cta">Buka pelajaran &rarr;</span>
        </span>
      </button>`;
    }).join("");
    return `
    <article class="semester reveal" data-semester="${n}">
      <div class="semester-head">
        <div class="semester-num" aria-hidden="true">${n}</div>
        <div class="semester-head-text">
          <span class="badge ${st.badge}">${st.label}</span>
          <h2 class="semester-title">Semester ${n}</h2>
          <p class="semester-sub">${meta.sub || ""} · ${list.length} mata kuliah dengan materi lengkap</p>
        </div>
      </div>
      ${meta.note ? `<p class="semester-note">${meta.note}</p>` : ""}
      <div class="course-grid">${cards}</div>
    </article>`;
  }).join("");

  $$(".course-card", wrap).forEach((card) => {
    card.addEventListener("click", () => { location.hash = "#/mapel/" + card.dataset.code; });
  });
  $("#statSubjects").textContent = SUBJECTS.length;
  $("#searchHint").textContent = SUBJECTS.length + " mata kuliah dari Semester 1 sampai 8 sudah punya halaman belajar lengkap. Klik kartunya untuk membuka.";
  observeReveals(wrap);
}

/* ---------- Blok bangunan halaman mata kuliah ---------- */
function splitKey(str) {
  const i = str.indexOf(": ");
  if (i > 0) return { term: str.slice(0, i), gloss: str.slice(i + 2) };
  return { term: str, gloss: "" };
}

function subjectHeader(s) {
  const st = statusOf(s.semester);
  return `
    <a class="back-link" href="#/">&larr; Kembali ke peta semester</a>
    <p class="subject-eyebrow">Semester ${s.semester} · ${st.label} · Mode ${STYLES[currentStyle].name}</p>
    <h1 class="subject-title">${s.nama}</h1>
    <p class="subject-meta">${s.kode} · ${s.sks === 0 ? "tanpa beban sks" : s.sks + " sks"} · Bahan ajar ${s.bahanAjar} · Sumber: ${sumberLabel(s)}</p>`;
}

function quizHTML(s, list) {
  const items = (list || s.quiz || []).map((q, qi) => `
    <div class="quiz-item">
      <p class="quiz-q">${esc(q.q)}</p>
      <button type="button" class="quiz-btn" aria-expanded="false" aria-controls="quiz-a-${qi}">Lihat jawaban</button>
      <p class="quiz-a" id="quiz-a-${qi}">${esc(q.a)}</p>
    </div>`).join("");
  return `<section class="subject-section">
    <h2>Uji Dirimu</h2>
    <p>${(list || s.quiz || []).length} soal. Jawab dulu di kepala atau dengan suara keras, baru buka jawabannya. Jujur pada prosesnya membuat materi menempel lebih lama.</p>
    ${items}
  </section>`;
}

function flashcardsHTML(s) {
  const cards = s.keys.map((k) => {
    const p = splitKey(k);
    return `
    <button type="button" class="flashcard" aria-pressed="false" aria-label="Kartu hafalan: ${esc(p.term)}${p.gloss ? ". Penjelasan: " + esc(p.gloss) : ""}. Ketuk untuk membalik.">
      <span class="flash-inner">
        <span class="flash-face flash-front">
          <span class="flash-term">${esc(p.term)}</span>
          <span class="flash-hint">ketuk untuk membalik</span>
        </span>
        <span class="flash-face flash-back">
          ${p.gloss ? `<span class="flash-term">${esc(p.term)}</span>
          <span>${esc(p.gloss)}</span>` : `<span>${esc(p.term)}</span>`}
        </span>
      </span>
    </button>`;
  }).join("");
  return `<section class="subject-section">
    <h2>Kartu Hafalan: Lima Kunci</h2>
    <p>Geser dan ketuk tiap kartu untuk membaliknya. Ucapkan dulu isinya dengan suara keras sebelum membalik, itu yang membuat kartu ini bekerja.</p>
    <div class="flash-strip">${cards}</div>
    <p class="flash-note">${s.keys.length} kartu, geser untuk melihat semuanya</p>
  </section>`;
}

function exampleHTML(s, heading) {
  if (!s.example) return "";
  return `<section class="subject-section">
    <h2>${heading || "Contoh Nyata"}</h2>
    <div class="example-box">
      <h3>${s.example.title}</h3>
      <p>${s.example.body}</p>
      ${s.example.calc ? `<div class="calc">${s.example.calc}</div>` : ""}
    </div>
  </section>`;
}

function topicsFlowHTML(s) {
  const boxes = s.topics.map((tp, i) => `
    <div class="topic-box">
      <span class="topic-box-num">${i + 1}</span>
      <p class="topic-box-title">${tp.t}</p>
      <p class="topic-box-desc">${tp.d}</p>
    </div>${i < s.topics.length - 1 ? `<span class="map-arrow" aria-hidden="true">&rarr;</span>` : ""}`).join("");
  return `<section class="subject-section">
    <h2>Peta Topik</h2>
    <p>${s.topics.length} modul, satu alur cerita. Ikuti nomornya dari kotak pertama sampai terakhir, dan kamu memegang seluruh mata kuliah dalam satu gambar.</p>
    <div class="topic-flow">${boxes}</div>
  </section>`;
}

function topicsListHTML(s) {
  const items = s.topics.map((tp, i) => `
    <li class="topic-item">
      <span class="topic-num">${String(i + 1).padStart(2, "0")}</span>
      <p class="topic-title">${tp.t}</p>
      <p class="topic-desc">${tp.d}</p>
    </li>`).join("");
  return `<section class="subject-section">
    <h2>Urutan Topik</h2>
    <p>${s.topics.length} modul dalam urutan belajarnya. Setelah mendengar briefing, daftar ini menunjukkan di mana kamu berada dalam cerita besarnya.</p>
    <ol class="topic-list">${items}</ol>
  </section>`;
}

function keysCardsHTML(s) {
  const cards = s.keys.map((k) => {
    const p = splitKey(k);
    return `<div class="key-card"><p class="key-term">${p.term}</p>${p.gloss ? `<p class="key-gloss">${p.gloss}</p>` : ""}</div>`;
  }).join("");
  return `<section class="subject-section">
    <h2>Lima Kunci</h2>
    <p>Kalau waktu tinggal lima menit, baca lima kartu ini. Selebihnya adalah pengembangan dari kelimanya.</p>
    <div class="key-grid">${cards}</div>
  </section>`;
}

function keysListHTML(s) {
  const items = s.keys.map((k) => {
    const p = splitKey(k);
    if (!p.gloss) return `<li><span class="key-term">${p.term}</span></li>`;
    return `<li><span class="key-term">${p.term}:</span> ${p.gloss}</li>`;
  }).join("");
  return `<section class="subject-section">
    <h2>Lima Kunci</h2>
    <p>Lima istilah dan gagasan yang paling menentukan di mata kuliah ini.</p>
    <ol class="key-list">${items}</ol>
  </section>`;
}

function audioPlayerHTML(s, cls) {
  return `<audio class="${cls || ""}" controls preload="metadata" src="audio/${s.audioFile}">
    Browser kamu tidak mendukung pemutar audio. Baca transkripnya di bawah.
  </audio>`;
}

function audioHeroHTML(s) {
  if (s.audioFile) {
    return `<section class="audio-hero">
      <h2>Dengarkan briefing ini</h2>
      <p>Briefing audio ${s.nama}: ide besar, lima kunci, satu contoh, dan tiga pertanyaan uji diri, dibacakan runtut. Tekan putar dan dengarkan sampai selesai sebelum membaca apa pun.</p>
      ${audioPlayerHTML(s)}
    </section>`;
  }
  return `<div class="audio-missing">
    <p><strong>Briefing audio belum tersedia untuk mata kuliah ini.</strong> Naskahnya tetap bisa kamu baca sebagai transkrip di bawah, dan halaman ini tetap lengkap dengan ide besar, topik, kunci, contoh, dan kuis.</p>
  </div>`;
}

function transcriptHTML(s) {
  if (!s.audio) return "";
  const paras = s.audio.split(/\n\s*\n/).map((p) => `<p>${p}</p>`).join("");
  return `<details class="transcript">
    <summary>Baca transkrip briefing</summary>
    <div class="transcript-body">${paras}</div>
  </details>`;
}

function audioMiniHTML(s) {
  if (!s.audioFile) return "";
  return `<section class="subject-section">
    <h2>Dengarkan Juga</h2>
    <div class="audio-mini">
      <p>Briefing audio ${s.nama}</p>
      ${audioPlayerHTML(s)}
    </div>
  </section>`;
}

function subjectNav(s) {
  const i = SUBJECTS.indexOf(s);
  const prev = i > 0 ? SUBJECTS[i - 1] : null;
  const next = i < SUBJECTS.length - 1 ? SUBJECTS[i + 1] : null;
  return `<nav class="subject-nav">
    ${prev ? `<a href="#/mapel/${prev.kode}">&larr; ${prev.nama}</a>` : "<span></span>"}
    ${next ? `<a class="next" href="#/mapel/${next.kode}">${next.nama} &rarr;</a>` : ""}
  </nav>`;
}

function bindQuiz(root) {
  $$(".quiz-btn", root).forEach((btn) => {
    btn.addEventListener("click", () => {
      const item = btn.closest(".quiz-item");
      const open = item.classList.toggle("open");
      btn.setAttribute("aria-expanded", open ? "true" : "false");
      btn.textContent = open ? "Sembunyikan jawaban" : "Lihat jawaban";
    });
  });
}

/* ---------- Empat susunan halaman ---------- */
function renderVisual(s) {
  return `
  <div class="big-idea">
    <h2>Ide Besarnya</h2>
    <p>${s.bigIdea}</p>
    <p class="analogi-line"><strong>Analogi:</strong> ${s.analogi}</p>
  </div>
  ${topicsFlowHTML(s)}
  ${keysCardsHTML(s)}
  ${exampleHTML(s)}
  ${audioMiniHTML(s)}`;
}

function renderAuditori(s) {
  return `
  ${audioHeroHTML(s)}
  ${transcriptHTML(s)}
  <section class="subject-section">
    <h2>Ide Besarnya</h2>
    <blockquote class="pull-quote">
      <p>${s.bigIdea}</p>
      <p class="analogi-line"><strong>Analogi:</strong> ${s.analogi}</p>
    </blockquote>
  </section>
  ${topicsListHTML(s)}
  ${keysListHTML(s)}`;
}

function renderBaca(s) {
  const topics = s.topics.map((tp) => `
    <div class="reading-topic">
      <h3>${tp.t}</h3>
      <p>${tp.d}</p>
    </div>`).join("");
  return `
  <section class="subject-section" style="margin-top:10px">
    <p class="reading-lead">${s.bigIdea}</p>
    <p class="reading-analogi">${s.analogi}</p>
  </section>
  <section class="subject-section">
    <h2>Topik demi Topik</h2>
    <p>${s.topics.length} modul dibaca berurutan, masing-masing dengan penjelasan intinya. Baca pelan-pelan, satu topik sekali duduk.</p>
    ${topics}
  </section>
  ${keysListHTML(s)}
  ${exampleHTML(s)}
  <section class="subject-section">
    <h2>Catatan Saya</h2>
    <div class="notes-box">
      <p class="notes-help">Tulis ulang inti mata kuliah ini dengan katamu sendiri di sini. Menulis ulang dari ingatan mengunci pemahaman jauh lebih kuat daripada membaca ulang, dan catatan ini tersimpan otomatis di perangkatmu.</p>
      <textarea class="notes-area" id="notesArea" data-kode="${s.kode}" placeholder="Misalnya: inti mata kuliah ini adalah ..."></textarea>
      <p class="notes-status" id="notesStatus">Catatan tersimpan otomatis di perangkat ini.</p>
    </div>
  </section>
  ${audioMiniHTML(s)}`;
}

function renderPraktik(s) {
  return `
  <section class="subject-section" style="margin-top:10px">
    <h2>Coba Dulu</h2>
    <p>Tidak ada teori di bagian ini. Kerjakan contohnya, jawab kuisnya, dan biarkan kesalahan pertamamu menunjukkan bagian mana yang perlu kamu baca setelah ini.</p>
  </section>
  ${exampleHTML(s, "Contoh untuk Dikerjakan")}
  <div class="big-idea">
    <h2>Ide Besarnya</h2>
    <p>${s.bigIdea}</p>
    <p class="analogi-line"><strong>Analogi:</strong> ${s.analogi}</p>
  </div>
  ${topicsFlowHTML(s)}
  ${audioMiniHTML(s)}`;
}

/* ---------- Bagian mendalam: Sumber, Bab, Tanya ---------- */
function editionNoteHTML(s) {
  if (s.kode === "EKMA4265") {
    return `<p class="edition-note"><strong>Catatan edisi:</strong> daftar topik di atas mengikuti BMP Edisi 1, sedangkan Bab Mendalam di bawah mengikuti BMP Edisi 3 (2022). Audit Kualitas tidak lagi menjadi modul di Edisi 3; digantikan Pengendalian Kualitas Statistik, Six Sigma, dan Lean.</p>`;
  }
  return "";
}

function deepStatsHTML(s, deep) {
  if (!deep) return `<p class="deep-missing">Materi mendalam belum termuat di perangkat ini. Ringkasan dan kuis dasar di atas tetap bisa dipakai.</p>`;
  const teori = deep.chapters.reduce((n, c) => n + (c.teori || []).length, 0);
  const rumus = deep.chapters.reduce((n, c) => n + (c.rumus || []).length, 0);
  return `<div class="deep-stats" role="list" aria-label="Isi materi mendalam">
    <div class="deep-stat" role="listitem"><span class="deep-stat-value">${deep.chapters.length}</span><span class="deep-stat-label">bab mendalam</span></div>
    <div class="deep-stat" role="listitem"><span class="deep-stat-value">${teori}</span><span class="deep-stat-label">teori</span></div>
    <div class="deep-stat" role="listitem"><span class="deep-stat-value">${rumus}</span><span class="deep-stat-label">rumus</span></div>
    <div class="deep-stat" role="listitem"><span class="deep-stat-value">${deep.references.length}</span><span class="deep-stat-label">referensi</span></div>
    <div class="deep-stat" role="listitem"><span class="deep-stat-value">${deep.quiz.length}</span><span class="deep-stat-label">soal kuis</span></div>
  </div>`;
}

function bmpCardHTML(s, deep) {
  if (!deep) return `<p class="deep-missing">Sumber mendalam belum termuat.</p>`;
  const b = deep.bmp;
  if (!b) {
    return `<div class="bmp-card"><h3>Tugas Akhir Program: tidak ada BMP</h3>
    <p>Mata kuliah ini tidak punya Buku Materi Pokok dan tidak punya Tinjauan Mata Kuliah. Bab mendalam di bawah mengikuti tahapan TAP dan Panduan TAPS MKKI4450 (2025). Selisih SKS tercatat di catatan kejujuran: katalog menyebut 4 SKS, sampul tutorial 2024.1 menulis 3 SKS.</p></div>`;
  }
  const rows = [
    ["Judul", b.title], ["Penulis", b.author], ["Edisi", b.edition],
    ["Tahun", b.year == null ? "" : String(b.year)], ["Penerbit", b.publisher],
    ["Halaman", b.pages == null ? "" : String(b.pages)], ["ISBN", b.isbn],
    ["Kode bahan ajar", b.kode_bahan_ajar], ["Jumlah modul", b.modul_count == null ? "" : String(b.modul_count)]
  ];
  return `<div class="bmp-card"><h3>Buku Materi Pokok</h3>
    <dl class="bmp-rows">${rows.map((row) => `<div class="bmp-row"><dt>${row[0]}</dt><dd>${orDash(row[1])}</dd></div>`).join("")}</dl></div>`;
}

function sourcesHTML(s, deep) {
  if (!deep) return `<section class="subject-section"><h2>Sumber</h2><p class="deep-missing">Daftar sumber belum termuat.</p></section>`;
  const refs = deep.references || [];
  let list;
  if (!refs.length) {
    list = `<p class="deep-missing"><strong>Daftar Pustaka BMP belum terverifikasi.</strong> Tidak ada entri yang dimasukkan di sini, karena daftarnya belum berhasil dibaca dari BMP. Isi bab mendalam ditulis dari padanan terbuka yang tercantum pada tiap bab.</p>`;
  } else {
    list = `<ol class="ref-list">${refs.map((r) => {
      const open = safeUrl(r.open_equivalent_url);
      const mods = (r.modul_numbers || []).length ? "Modul " + r.modul_numbers.join(", ") : "";
      return `<li class="ref-item">
        <p class="ref-cite">${esc(r.citation || "")}</p>
        ${r.what_theory_it_supplies ? `<p class="ref-theory">${esc(r.what_theory_it_supplies)}</p>` : ""}
        <p class="ref-meta">${mods ? esc(mods) + " · " : ""}${esc(refLabel(r))}${r.license ? " · " + esc(r.license) : ""}</p>
        ${open ? `<p class="ref-open">Padanan terbuka: <a href="${escAttr(open)}" target="_blank" rel="noopener">${esc(r.open_equivalent_title || open)}</a></p>` : ""}
      </li>`;
    }).join("")}</ol>`;
  }
  const gaps = (deep.gaps || []).filter(Boolean);
  const gapsHTML = gaps.length ? `<details class="gaps"><summary>Catatan kejujuran: apa yang belum terverifikasi (${gaps.length})</summary><ul class="gaps-list">${gaps.map((g) => `<li>${esc(g)}</li>`).join("")}</ul></details>` : "";
  return `<section class="subject-section"><h2>Sumber</h2>
    <p>Semua referensi di bawah berasal dari Daftar Pustaka BMP atau dari sitasi yang terverifikasi di dalam BMP. Yang belum terverifikasi diberi label jelas, tidak disamarkan.</p>
    ${bmpCardHTML(s, deep)}${list}${gapsHTML}</section>`;
}

function chapterHTML(ch, refs, openFirst) {
  const teori = (ch.teori || []).map((t) => `
    <div class="teori">
      <p class="teori-nama">${esc(t.nama)}${t.tokoh ? ` <span class="teori-tokoh">${esc(t.tokoh)}${t.tahun ? ", " + esc(t.tahun) : ""}</span>` : ""}</p>
      <p>${fmt(t.penjelasan)}</p>
      ${t.kenapa_penting ? `<p class="teori-penting"><strong>Kenapa penting:</strong> ${fmt(t.kenapa_penting)}</p>` : ""}
    </div>`).join("");
  const definisi = (ch.definisi || []).length ? `<h4>Definisi kunci</h4><dl class="def-list">${(ch.definisi || []).map((d) => `<div class="def-row"><dt>${esc(d.istilah)}</dt><dd>${esc(d.arti)}</dd></div>`).join("")}</dl>` : "";
  const rumus = (ch.rumus || []).map((r) => `
    <div class="rumus-box">
      <p class="rumus-nama">${esc(r.nama)}</p>
      <p class="rumus-formula">${esc(r.rumus)}</p>
      ${r.arti_simbol ? `<p class="rumus-arti">${fmt(r.arti_simbol)}</p>` : ""}
      ${r.contoh_hitung ? `<p class="rumus-hitung">${fmt(r.contoh_hitung)}</p>` : ""}
    </div>`).join("");
  const contoh = ch.contoh_indonesia ? `<h4>Contoh Indonesia</h4><div class="example-box"><h3>${esc(ch.contoh_indonesia.judul || "")}</h3><p>${fmt(ch.contoh_indonesia.cerita || "")}</p></div>` : "";
  const jebakan = (ch.jebakan_ujian || []).length ? `<h4>Jebakan ujian</h4><ul class="trap-list">${(ch.jebakan_ujian || []).map((j) => `<li>${esc(j)}</li>`).join("")}</ul>` : "";
  const istilah = (ch.istilah_kunci || []).length ? `<h4>Istilah kunci</h4><p class="term-chips">${(ch.istilah_kunci || []).map((k) => `<span class="term-chip">${esc(k)}</span>`).join("")}</p>` : "";
  const sumber = (ch.sumber || []).length ? `<h4>Sumber bab ini</h4><ul class="chapter-sources">${(ch.sumber || []).map((src) => {
    const n = refNumberFor(src, refs);
    const url = safeUrl(src.url);
    const label = url ? `<a href="${escAttr(url)}" target="_blank" rel="noopener">${esc(src.label)}</a>` : esc(src.label);
    return `<li>${label}${n ? ` <button type="button" class="cite-num" data-goto-tab="sumber" data-ref="${n}">[${n}]</button>` : ""}</li>`;
  }).join("")}</ul>` : "";
  return `<details class="chapter"${openFirst ? " open" : ""}>
    <summary><span class="chapter-num">Modul ${ch.modul_no}</span><span class="chapter-title">${esc(ch.modul_title)}</span><span class="chapter-count">${(ch.teori || []).length} teori · ${(ch.rumus || []).length} rumus</span></summary>
    <div class="chapter-body">
      <p class="chapter-ringkas">${fmt(ch.ringkasan)}</p>
      ${teori ? `<h4>Teori</h4>${teori}` : ""}
      ${definisi}
      ${rumus ? `<h4>Rumus dan hitungan</h4>${rumus}` : ""}
      ${contoh}
      ${jebakan}
      ${istilah}
      ${sumber}
    </div>
  </details>`;
}

function chaptersHTML(deep) {
  if (!deep) return `<section class="subject-section"><h2>Bab Mendalam</h2><p class="deep-missing">Bab mendalam belum termuat.</p></section>`;
  const items = deep.chapters.map((ch, i) => chapterHTML(ch, deep.references, i === 0)).join("");
  return `<section class="subject-section"><h2>Bab Mendalam</h2><p>${deep.chapters.length} bab mengikuti urutan modul BMP. Buka satu bab, baca ringkasannya, lalu turun ke teori, rumus, dan contohnya.</p>${items}</section>`;
}

function askHTML() {
  return `<section class="subject-section"><h2>Tanya Materi Ini</h2>
  <p>Tanya apa pun tentang mata kuliah ini. Jawaban hanya diambil dari bab mendalam di halaman ini, dengan nomor modul dan sumbernya. Kalau tidak ada di bab, situs akan bilang tidak ada, bukan mengarang.</p>
  <div class="ask-box">
    <label class="ask-label" for="askInput">Pertanyaanmu</label>
    <div class="ask-row">
      <input id="askInput" type="search" autocomplete="off" placeholder="Misalnya: apa itu elastisitas harga?">
      <button type="button" class="ask-btn" id="askBtn">Cari di bab</button>
    </div>
    <p class="ask-hint">Coba nama teori, rumus, atau istilah, misalnya NPV, segmentasi, atau Six Sigma.</p>
  </div>
  <div class="ask-results" id="askResults" aria-live="polite"></div></section>`;
}

function askPassages(deep) {
  const out = [];
  deep.chapters.forEach((ch) => {
    const src = (ch.sumber || []).map((x) => x.label).filter(Boolean).join("; ");
    out.push({ modul: ch.modul_no, title: ch.modul_title, kind: "Ringkasan modul", text: ch.ringkasan || "", src });
    (ch.teori || []).forEach((t) => out.push({ modul: ch.modul_no, title: ch.modul_title, kind: "Teori: " + t.nama, text: (t.penjelasan || "") + " " + (t.kenapa_penting || ""), src }));
    (ch.definisi || []).forEach((d) => out.push({ modul: ch.modul_no, title: ch.modul_title, kind: "Definisi: " + d.istilah, text: d.arti || "", src }));
    if (ch.contoh_indonesia) out.push({ modul: ch.modul_no, title: ch.modul_title, kind: "Contoh: " + ch.contoh_indonesia.judul, text: ch.contoh_indonesia.cerita || "", src });
    (ch.rumus || []).forEach((r) => out.push({ modul: ch.modul_no, title: ch.modul_title, kind: "Rumus: " + r.nama, text: (r.rumus || "") + " " + (r.arti_simbol || "") + " " + (r.contoh_hitung || ""), src }));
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

function bindTabs(root) {
  const tabs = $$(".deep-tab", root);
  function showTab(id) {
    tabs.forEach((t) => {
      const on = t.dataset.tab === id;
      t.classList.toggle("is-active", on);
      t.setAttribute("aria-selected", on ? "true" : "false");
    });
    $$(".tab-panel", root).forEach((p) => { p.hidden = p.id !== "panel-" + id; });
  }
  tabs.forEach((t) => t.addEventListener("click", () => showTab(t.dataset.tab)));
  $$("[data-goto-tab]", root).forEach((el) => el.addEventListener("click", () => {
    const id = el.dataset.gotoTab;
    showTab(id);
    const n = parseInt(el.dataset.ref || "0", 10);
    if (n) {
      const item = $$(".ref-item", root)[n - 1];
      if (item) item.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }));
}

function bindAsk(root, deep) {
  const input = $("#askInput", root);
  const btn = $("#askBtn", root);
  const out = $("#askResults", root);
  if (!input || !btn || !out) return;
  function run() {
    const q = input.value.trim();
    if (!q) { out.innerHTML = `<p class="ask-empty">Tulis pertanyaanmu dulu, lalu tekan Cari di bab.</p>`; return; }
    if (!deep) { out.innerHTML = `<p class="ask-empty">Materi mendalam belum termuat, jadi pertanyaan belum bisa dijawab dari bab.</p>`; return; }
    const res = askSearch(deep, q);
    if (res.empty) { out.innerHTML = `<p class="ask-empty">Pertanyaanmu terlalu umum untuk dicari. Coba pakai kata kunci, misalnya nama teori, rumus, atau istilah.</p>`; return; }
    if (!res.results.length) {
      out.innerHTML = `<p class="ask-empty">Tidak ditemukan di bab mata kuliah ini. Jawaban di halaman ini hanya diambil dari ${deep.chapters.length} bab mata kuliah ini, jadi kalau tidak ada di bab, situs tidak mengarang. Coba kata kunci lain dari daftar bab.</p>`;
      return;
    }
    out.innerHTML = `<p class="ask-count">${res.results.length} bagian yang paling cocok, semua dari bab mata kuliah ini:</p>` + res.results.map((p) => `
      <article class="ask-hit">
        <p class="ask-hit-meta">Modul ${p.modul}: ${esc(p.title)} · ${esc(p.kind)}</p>
        <p class="ask-hit-text">${askSnippet(p.text, res.keys)}</p>
        ${p.src ? `<p class="ask-hit-src">Sumber: ${esc(p.src)}</p>` : ""}
      </article>`).join("");
  }
  btn.addEventListener("click", run);
  input.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); run(); } });
}

const RENDERERS = { visual: renderVisual, auditori: renderAuditori, baca: renderBaca, praktik: renderPraktik };

function renderSubject(kode) {
  const s = BY_KODE.get(kode);
  if (!s || !currentStyle) { location.hash = "#/"; return; }
  const deep = deepOf(s);
  const quizList = deep && deep.quiz && deep.quiz.length ? deep.quiz : s.quiz;
  const root = $("#subjectContent");
  root.innerHTML = `<article class="subject">
    ${subjectHeader(s)}
    ${editionNoteHTML(s)}
    ${deepStatsHTML(s, deep)}
    <div class="deep-tabs" role="tablist" aria-label="Bagian belajar">
      <button type="button" class="deep-tab is-active" role="tab" aria-selected="true" aria-controls="panel-ringkasan" id="tab-ringkasan" data-tab="ringkasan">Ringkasan</button>
      <button type="button" class="deep-tab" role="tab" aria-selected="false" aria-controls="panel-sumber" id="tab-sumber" data-tab="sumber">Sumber</button>
      <button type="button" class="deep-tab" role="tab" aria-selected="false" aria-controls="panel-bab" id="tab-bab" data-tab="bab">Bab Mendalam</button>
      <button type="button" class="deep-tab" role="tab" aria-selected="false" aria-controls="panel-tanya" id="tab-tanya" data-tab="tanya">Tanya</button>
      <button type="button" class="deep-tab" role="tab" aria-selected="false" aria-controls="panel-kuis" id="tab-kuis" data-tab="kuis">Kuis dan Kartu</button>
    </div>
    <div class="tab-panel" id="panel-ringkasan" role="tabpanel" aria-labelledby="tab-ringkasan">${RENDERERS[currentStyle](s)}</div>
    <div class="tab-panel" id="panel-sumber" role="tabpanel" aria-labelledby="tab-sumber" hidden>${sourcesHTML(s, deep)}</div>
    <div class="tab-panel" id="panel-bab" role="tabpanel" aria-labelledby="tab-bab" hidden>${chaptersHTML(deep)}</div>
    <div class="tab-panel" id="panel-tanya" role="tabpanel" aria-labelledby="tab-tanya" hidden>${askHTML()}</div>
    <div class="tab-panel" id="panel-kuis" role="tabpanel" aria-labelledby="tab-kuis" hidden>${quizHTML(s, quizList)}${flashcardsHTML(s)}</div>
    ${subjectNav(s)}
  </article>`;
  bindQuiz(root);
  bindTabs(root);
  bindAsk(root, deep);
  $$(".flashcard", root).forEach((card) => {
    card.addEventListener("click", () => {
      const flipped = card.classList.toggle("flipped");
      card.setAttribute("aria-pressed", flipped ? "true" : "false");
    });
  });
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
  window.scrollTo({ top: 0, behavior: "auto" });
}

/* ---------- Router ---------- */
let mapNoticePending = false;
function route() {
  const m = (location.hash || "#/").match(/^#\/mapel\/([A-Za-z0-9]+)$/);
  const rawKode = m ? m[1].toUpperCase() : null;
  const kode = rawKode && !BY_KODE.has(rawKode) && BY_BAHAN.has(rawKode) ? BY_BAHAN.get(rawKode) : rawKode;
  if (m && !BY_KODE.has(kode)) mapNoticePending = true;
  if (m && BY_KODE.has(kode) && currentStyle) {
    $("#viewMap").hidden = true;
    $("#viewSubject").hidden = false;
    renderSubject(kode);
  } else {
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
    $$(".course-card", sec).forEach((card) => {
      const hit = !tokens.length || tokens.every((t) => card.dataset.search.includes(t));
      card.style.display = hit ? "" : "none";
      if (hit) { any = true; visibleCards++; }
    });
    sec.style.display = any ? "" : "none";
  });
  $("#noResult").hidden = visibleCards > 0;
  $("#searchHint").textContent = q
    ? visibleCards + " mata kuliah cocok dengan pencarianmu."
    : SUBJECTS.length + " mata kuliah dari Semester 1 sampai 8 sudah punya halaman belajar lengkap. Klik kartunya untuk membuka.";
}
searchInput.addEventListener("input", applySearch);
$("#resetSearch").addEventListener("click", () => {
  searchInput.value = "";
  applySearch();
  searchInput.focus();
});

/* ---------- Mode gelap ---------- */
const themeToggle = $("#themeToggle");
function setTheme(name) {
  document.documentElement.dataset.theme = name;
  try { localStorage.setItem("kelasut-theme", name); } catch (e) { /* abaikan */ }
  $$('meta[name="theme-color"]').forEach((mt) => {
    mt.removeAttribute("media");
    mt.setAttribute("content", name === "dark" ? "#16120d" : "#faf5ec");
  });
  $(".theme-toggle-label", themeToggle).textContent = name === "dark" ? "Terang" : "Gelap";
}
themeToggle.addEventListener("click", () => {
  setTheme(document.documentElement.dataset.theme === "dark" ? "light" : "dark");
});
(function initTheme() {
  let saved = null;
  try { saved = localStorage.getItem("kelasut-theme"); } catch (e) { saved = null; }
  if (saved) setTheme(saved);
  else if (window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches) setTheme("dark");
})();

/* ---------- Animasi muncul ---------- */
let revealObserver = null;
function observeReveals(root) {
  const els = $$(".reveal", root);
  if (!("IntersectionObserver" in window)) { els.forEach((el) => el.classList.add("shown")); return; }
  if (!revealObserver) {
    revealObserver = new IntersectionObserver((entries) => {
      entries.forEach((en) => {
        if (en.isIntersecting) { en.target.classList.add("shown"); revealObserver.unobserve(en.target); }
      });
    }, { threshold: 0.08 });
  }
  els.forEach((el) => {
    const r = el.getBoundingClientRect();
    if (r.top < window.innerHeight && r.bottom > 0) {
      requestAnimationFrame(() => el.classList.add("shown"));
    } else {
      revealObserver.observe(el);
    }
  });
  setTimeout(() => {
    els.forEach((el) => {
      if (el.classList.contains("shown")) return;
      const r = el.getBoundingClientRect();
      if (r.top < window.innerHeight && r.bottom > 0) el.classList.add("shown");
    });
  }, 1500);
}

/* ---------- Mulai ---------- */
buildGate();
renderMap();
observeReveals(document);
requestAnimationFrame(() => {
  const pct = 43.75;
  $("#progressFill").style.width = pct + "%";
  const track = $("#progressTrack");
  if (track) track.setAttribute("aria-valuenow", String(Math.round(pct)));
});

const deepLinked = deepLinkStyle();
const initialStyle = deepLinked || savedStyle();
if (initialStyle) {
  setStyle(initialStyle, false, !deepLinked);
} else {
  route();
  openGate(false);
}
