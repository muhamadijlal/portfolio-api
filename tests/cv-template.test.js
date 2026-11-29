import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { renderCvHtml, FONT_FILES } from "../templates/cv/render.js";
import { sampleCvPublic, sampleCvFull, FAKE_PHONE } from "../templates/cv/fixtures/sample-cv-data.js";

const clone = (o) => structuredClone(o);
const idx = (html, s) => {
  const i = html.indexOf(s);
  assert.notEqual(i, -1, `tidak ditemukan: ${s}`);
  return i;
};

test("semua section muncul sesuai urutan UX-4", () => {
  const html = renderCvHtml(sampleCvPublic);
  const order = [
    "<h1",
    ">About Me<",
    ">Education<",
    ">Experience<",
    ">Project Experience (PT Jasamarga Tollroad Operator)<",
    ">Personal Project<",
    "Earlier projects (Laravel, MySQL, Bootstrap):",
    ">Training &amp; Certification<",
    ">Skill<",
    ">Languages<",
  ];
  const positions = order.map((s) => idx(html, s));
  assert.deepEqual([...positions].sort((a, b) => a - b), positions);
  assert.match(html, /<html lang="en">/);
  assert.match(html, /<title>Jane Sample Doe – CV<\/title>/);
  assert.match(html, /JANE SAMPLE DOE/);
});

test("komponen: periode NBSP, GPA, thesis, lead-in, skill, languages", () => {
  const html = renderCvHtml(sampleCvPublic);
  assert.ok(html.includes("04/2023 – Present"));
  assert.ok(html.includes("Computer Science – Example State University"));
  assert.ok(html.includes("GPA 3.50"));
  assert.ok(html.includes("Thesis &amp; Journal: Sample Classification"));
  assert.ok(html.includes('<span class="lead">Alpha Monitoring System.</span>'));
  assert.ok(html.includes('<span class="lead">Todo Sample –</span>'));
  assert.ok(html.includes('<span class="row-label">RDBMS:</span> PostgreSQL, MySQL'));
  assert.ok(html.includes('<div class="skill-label">Backend:</div>'));
  assert.ok(html.includes("<p>Indonesian, English</p>"));
  assert.ok(html.includes("Example Corp | Exampleland"));
  assert.ok(html.includes("•"), "marker bullet adalah teks");
});

test("lead-in tidak menambah pemisah ganda bila judul sudah berakhir tanda baca", () => {
  const cv = clone(sampleCvPublic);
  cv.projectExperience[0].title = "Alpha.";
  cv.personalProjects[0].title = "Todo –";
  const html = renderCvHtml(cv);
  assert.ok(html.includes('<span class="lead">Alpha.</span>'));
  assert.ok(html.includes('<span class="lead">Todo –</span>'));
});

test("escaping: data berisi HTML/script tidak pernah menjadi markup", () => {
  const cv = clone(sampleCvPublic);
  const evil = '<script>alert(1)</script><img src=x onerror="y">';
  cv.header.fullName = `Eve ${evil}`;
  cv.summary = evil;
  cv.education[0].thesis = evil;
  cv.experience[0].title = evil;
  cv.experience[0].bullets = [evil];
  cv.projectExperience[0].description = evil;
  cv.skills[0].rows[0].text = evil;
  cv.languages = [evil];
  cv.header.github.url = 'javascript:alert("x")';
  const html = renderCvHtml(cv);
  assert.ok(!html.includes("<script"), "tidak ada tag script");
  assert.ok(!html.includes("<img"));
  assert.ok(!/onerror="/.test(html));
  assert.ok(!html.includes("javascript:"), "URL non-https dibuang dari href");
  assert.ok(html.includes("&lt;script&gt;alert(1)&lt;/script&gt;"));
  assert.ok(html.includes("&lt;SCRIPT&gt;") || html.includes("&lt;SCRIPT&gt;ALERT(1)"), "nama kapital tetap di-escape");
});

test("varian public tidak memuat telepon, meski kunci phone terselip", () => {
  const cv = clone(sampleCvPublic);
  cv.header.phone = FAKE_PHONE;
  const html = renderCvHtml(cv);
  assert.ok(!html.includes(FAKE_PHONE));
  assert.ok(!html.includes("0000"));
  assert.match(html, /Sampletown, Exampleland<\/span><span class="sep"> \| <\/span><span class="ci"><a href="mailto:/);
});

test("varian full memuat telepon di antara lokasi dan email", () => {
  const html = renderCvHtml(sampleCvFull);
  const p = idx(html, FAKE_PHONE);
  assert.ok(idx(html, "Sampletown, Exampleland") < p && p < idx(html, "mailto:"));
  assert.ok(!html.includes("tel:"), "telepon teks biasa, bukan tautan");
  assert.ok(!html.includes(`${FAKE_PHONE} – CV`), "tidak di judul dokumen");
});

test("section opsional kosong dihilangkan beserta judulnya", () => {
  const cv = clone(sampleCvPublic);
  cv.education = [];
  cv.projectExperience = [];
  cv.personalProjects = [];
  cv.earlierProjects = { items: [] };
  cv.certifications = [];
  cv.skills = [{ label: "Backend", rows: [] }];
  cv.languages = [];
  const html = renderCvHtml(cv);
  for (const t of ["Education", "Project Experience", "Personal Project", "Training", "Skill", "Languages", "Earlier"]) {
    assert.ok(!html.includes(t), `${t} seharusnya hilang`);
  }
  assert.ok(html.includes(">About Me<") && html.includes(">Experience<"));
});

test("sub-judul Earlier projects: default bila subtitle kosong, hilang bila items kosong; personal kosong tetap render earlier", () => {
  const cv = clone(sampleCvPublic);
  cv.personalProjects = [];
  cv.earlierProjects = { items: ["Old app."] };
  const html = renderCvHtml(cv);
  assert.ok(html.includes(">Personal Project<"));
  assert.ok(html.includes("Earlier projects (Laravel, MySQL, Bootstrap):"));
  const cv2 = clone(sampleCvPublic);
  cv2.earlierProjects = { subtitle: "X", items: [] };
  assert.ok(!renderCvHtml(cv2).includes('class="sub"'));
});

test("variasi data: tanpa GitHub, tanpa lokasi entri, tanpa GPA/thesis, tanpa bullet", () => {
  const cv = clone(sampleCvPublic);
  delete cv.header.github;
  cv.experience[0].location = "";
  cv.experience[0].bullets = [];
  delete cv.education[0].gpa;
  delete cv.education[0].thesis;
  const html = renderCvHtml(cv);
  assert.ok(!html.includes("github.com"));
  assert.match(html, /<p class="entry-org">Example Corp<\/p>/);
  assert.ok(html.includes("Senior Sample Engineer"), "entri tanpa bullet tetap tampil");
  assert.ok(!html.includes("GPA") && !html.includes("Thesis"));
  assert.ok(!/ \| <\/span><\/p>/.test(html), "tidak ada separator menggantung");
});

test("field wajib kosong -> error yang menyebut field", () => {
  const bad = clone(sampleCvPublic);
  bad.summary = "  ";
  assert.throws(() => renderCvHtml(bad), /summary/);
  const bad2 = clone(sampleCvPublic);
  bad2.experience = [];
  assert.throws(() => renderCvHtml(bad2), /experience/);
  const bad3 = clone(sampleCvPublic);
  bad3.variant = "other";
  assert.throws(() => renderCvHtml(bad3), /variant/);
});

test("tidak ada skrip atau referensi http(s) eksternal; font lokal", () => {
  for (const cv of [sampleCvPublic, sampleCvFull]) {
    const html = renderCvHtml(cv);
    assert.ok(!/<script/i.test(html));
    assert.ok(!/<link/i.test(html));
    assert.ok(!/url\(\s*["']?https?:/i.test(html));
    assert.ok(!/@import/i.test(html));
    // satu-satunya https yang boleh muncul adalah href tautan GitHub milik data
    const refs = html.match(/https?:\/\/[^\s"')<]+/g) ?? [];
    assert.deepEqual(refs, ["https://github.com/example-user"]);
  }
  const html = renderCvHtml(sampleCvPublic);
  assert.ok(html.includes('url("fonts/Carlito-Regular.ttf")'));
});

test("fontBaseUrl dipakai untuk font dan divalidasi; berkas font tersedia", () => {
  const html = renderCvHtml(sampleCvPublic, { fontBaseUrl: "file:///srv/app/templates/cv/fonts/" });
  assert.ok(html.includes('url("file:///srv/app/templates/cv/fonts/Carlito-Bold.ttf")'));
  assert.throws(() => renderCvHtml(sampleCvPublic, { fontBaseUrl: 'x"); body{display:none} /*' }), /fontBaseUrl/);
  assert.throws(() => renderCvHtml(sampleCvPublic, { fontBaseUrl: "no-trailing-slash" }), /fontBaseUrl/);
  for (const f of FONT_FILES) {
    assert.ok(existsSync(new URL(`../templates/cv/fonts/${f}`, import.meta.url)), `${f} ada`);
  }
});

test("CSS memuat aturan UX-4 utama", () => {
  const html = renderCvHtml(sampleCvPublic);
  assert.ok(/size:\s*A4/.test(html));
  assert.ok(/margin:\s*48pt 47pt 28pt 51pt/.test(html));
  assert.ok(/break-after:\s*avoid/.test(html));
  assert.ok(/orphans:\s*2/.test(html) && /widows:\s*2/.test(html));
  assert.ok(/padding-left:\s*24pt/.test(html));
  assert.ok(/white-space:\s*nowrap/.test(html));
});
