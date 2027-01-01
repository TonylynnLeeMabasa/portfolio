import { firebaseConfig, isConfigured, ownerEmail } from "./firebase-config.js";

const $ = (id) => document.getElementById(id);
const expEl = $("experience-list");
const docEl = $("documents-list");

const esc = (s = "") =>
  String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

const fmtSize = (b = 0) => (b >= 1048576 ? (b / 1048576).toFixed(1) + " MB" : Math.max(1, Math.round(b / 1024)) + " KB");
const fmtDate = (ts) =>
  ts && ts.toDate ? ts.toDate().toLocaleDateString("en-ZA", { year: "numeric", month: "short", day: "numeric" }) : "";
const kind = (name = "") => {
  const ext = name.split(".").pop().toLowerCase();
  if (ext === "pdf") return { label: "PDF", cls: "pdf" };
  if (["doc", "docx"].includes(ext)) return { label: "DOC", cls: "doc" };
  if (["jpg", "jpeg", "png"].includes(ext)) return { label: "IMG", cls: "img" };
  return { label: "FILE", cls: "file" };
};
const MIME = {
  pdf: "application/pdf",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
};

if (!isConfigured) {
  expEl.innerHTML = `<p class="muted">Nothing added yet.</p>`;
  docEl.innerHTML = `<p class="muted">Nothing added yet.</p>`;
  $("owner-open").addEventListener("click", () => alert("Add your Firebase config to firebase-config.js first."));
} else {
  const base = "https://www.gstatic.com/firebasejs/10.12.2";
  const { initializeApp } = await import(`${base}/firebase-app.js`);
  const { getAuth, onAuthStateChanged, signInWithEmailAndPassword, signOut } = await import(`${base}/firebase-auth.js`);
  const { getFirestore, collection, getDocs, getDoc, setDoc, deleteDoc, doc, query, orderBy, where, serverTimestamp, writeBatch } =
    await import(`${base}/firebase-firestore.js`);

  const app = initializeApp(firebaseConfig);
  const auth = getAuth(app);
  const db = getFirestore(app);

  /* ---------- File <-> Firestore chunks ---------- */
  const CHUNK = 700000; // base64 characters per chunk (stays under Firestore's 1 MiB document limit)
  const MAX = 5 * 1024 * 1024;
  const ALLOWED = Object.keys(MIME);

  const toBase64 = (file) =>
    new Promise((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(String(r.result).split(",")[1]);
      r.onerror = () => reject(r.error);
      r.readAsDataURL(file);
    });

  async function fetchBlob(id, mime) {
    const snap = await getDocs(query(collection(db, "documents", id, "chunks"), orderBy("i")));
    if (snap.empty) throw new Error("No data");
    const bin = atob(snap.docs.map((d) => d.data().data).join(""));
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new Blob([bytes], { type: mime || "application/octet-stream" });
  }

  async function openDoc(btn, download) {
    const { id, mime, file } = btn.dataset;
    const w = download ? null : window.open("", "_blank");
    const label = btn.textContent;
    btn.textContent = "Loading…";
    btn.disabled = true;
    try {
      const url = URL.createObjectURL(await fetchBlob(id, mime));
      if (w) {
        w.location.href = url;
      } else {
        const a = document.createElement("a");
        a.href = url;
        a.download = file;
        document.body.appendChild(a);
        a.click();
        a.remove();
      }
      setTimeout(() => URL.revokeObjectURL(url), 120000);
    } catch (err) {
      console.error(err);
      if (w) w.close();
      alert("Could not load the document.");
    } finally {
      btn.textContent = label;
      btn.disabled = false;
    }
  }

  async function deleteChunks(id) {
    const snap = await getDocs(collection(db, "documents", id, "chunks"));
    await Promise.all(snap.docs.map((d) => deleteDoc(d.ref)));
  }

  /* ---------- Public: experience ---------- */
  const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const fmtMonth = (ym) => {
    if (/^\d{4}$/.test(ym || "")) return ym; // year only (seeded default)
    if (!ym || !/^\d{4}-\d{2}$/.test(ym)) return "";
    const [y, m] = ym.split("-");
    return `${MONTHS[+m - 1]} ${y}`;
  };
  const duration = (start, end) => {
    if (!start) return "";
    const [sy, sm] = start.split("-").map(Number);
    let ey, em;
    if (end) [ey, em] = end.split("-").map(Number);
    else {
      const n = new Date();
      ey = n.getFullYear();
      em = n.getMonth() + 1;
    }
    const total = (ey - sy) * 12 + (em - sm) + 1; // LinkedIn counts both months
    if (total < 1) return "";
    const y = Math.floor(total / 12);
    const m = total % 12;
    return [y ? `${y} yr${y > 1 ? "s" : ""}` : "", m ? `${m} mo${m > 1 ? "s" : ""}` : ""].filter(Boolean).join(" ");
  };

  let expCache = [];

  async function fetchExperience() {
    const snap = await getDocs(collection(db, "experiences"));
    expCache = snap.docs
      .map((d) => ({ id: d.id, ...d.data() }))
      .sort((a, b) => (b.current ? 1 : 0) - (a.current ? 1 : 0) || String(b.start || "").localeCompare(String(a.start || "")));
  }

  function renderExperience() {
    expEl.innerHTML = expCache.length
      ? expCache
          .map((e) => {
            const range = e.start
              ? `${fmtMonth(e.start)} – ${e.current ? "Present" : fmtMonth(e.end) || "Present"}`
              : esc(e.period || "");
            const dur = e.start ? duration(e.start, e.current ? "" : e.end) : "";
            const where = [e.location, e.locationType].filter(Boolean).map(esc).join(" · ");
            const skills = Array.isArray(e.skills) && e.skills.length
              ? `<div class="chips mini">${e.skills.map((s) => `<span>${esc(s)}</span>`).join("")}</div>`
              : "";
            return `<article class="entry">
              <h3>${esc(e.title)}</h3>
              <p class="company">${esc(e.company)}${e.employmentType ? " · " + esc(e.employmentType) : ""}</p>
              <p class="tags">${range}${dur ? " · " + dur : ""}</p>
              ${where ? `<p class="tags">${where}</p>` : ""}
              ${e.description ? `<p class="desc">${esc(e.description)}</p>` : ""}
              ${skills}
            </article>`;
          })
          .join("")
      : `<p class="muted">Nothing added yet.</p>`;
  }

  async function loadExperience() {
    try {
      await fetchExperience();
      renderExperience();
      renderOwnerExperience();
    } catch (err) {
      console.error(err);
      expEl.innerHTML = `<p class="muted">Could not load experience.</p>`;
    }
  }

  /* ---------- Public: documents ---------- */
  async function loadDocuments() {
    try {
      const snap = await getDocs(query(collection(db, "documents"), where("visibility", "==", "public")));
      const items = snap.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0));
      docEl.innerHTML = items.length
        ? items
            .map((x) => {
              const k = kind(x.fileName || x.name);
              const attrs = `data-id="${esc(x.id)}" data-mime="${esc(x.mime)}" data-file="${esc(x.fileName || x.name)}"`;
              return `<article class="doc-card">
                <div class="doc-badge ${k.cls}">${k.label}</div>
                <div class="doc-info">
                  <h3>${esc(x.name)}</h3>
                  <p class="muted">${fmtSize(x.size)}${x.createdAt ? " · " + fmtDate(x.createdAt) : ""}</p>
                </div>
                <div class="doc-actions">
                  <button class="btn small" type="button" data-act="view" ${attrs}>View</button>
                  <button class="btn small ghost" type="button" data-act="download" ${attrs}>Download</button>
                </div>
              </article>`;
            })
            .join("")
        : `<p class="muted">Nothing added yet.</p>`;
    } catch (err) {
      console.error(err);
      docEl.innerHTML = `<p class="muted">Could not load documents.</p>`;
    }
  }

  docEl.addEventListener("click", (e) => {
    const b = e.target.closest("button[data-act]");
    if (b) openDoc(b, b.dataset.act === "download");
  });

  loadExperience();
  loadDocuments();

  /* ---------- Owner dialog (PIN) ---------- */
  const dlg = $("owner-dialog");
  const msg = $("owner-msg");
  const say = (t) => (msg.textContent = t);

  $("owner-open").addEventListener("click", () => {
    say("");
    dlg.showModal();
    if (!auth.currentUser) $("pin").focus();
  });
  $("owner-close").addEventListener("click", () => dlg.close());
  dlg.addEventListener("close", () => ($("pin").value = ""));

  onAuthStateChanged(auth, (user) => {
    const owner = !!user && user.email === ownerEmail;
    $("pin-form").hidden = owner;
    $("owner-panel").hidden = !owner;
    if (owner) {
      loadOwnerDocs();
      seedDefaults();
    }
  });

  $("pin-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    say("Checking…");
    try {
      await signInWithEmailAndPassword(auth, ownerEmail, $("pin").value);
      $("pin").value = "";
      say("");
    } catch (err) {
      $("pin").value = "";
      say(
        err.code === "auth/too-many-requests"
          ? "Too many attempts. Try again later."
          : err.code === "auth/network-request-failed"
          ? "Network error. Check your connection."
          : "Incorrect PIN."
      );
    }
  });

  $("owner-signout").addEventListener("click", async () => {
    await signOut(auth);
    $("owner-docs").innerHTML = "";
    say("Signed out.");
  });

  /* ---------- Owner: upload, list, open, delete ---------- */
  $("upload-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const form = e.target;
    const f = new FormData(form);
    const file = f.get("file");
    const visibility = f.get("visibility") === "private" ? "private" : "public";
    const ext = file.name.split(".").pop().toLowerCase();

    if (!ALLOWED.includes(ext)) return say("Unsupported file type.");
    if (file.size > MAX) return say("File is larger than 5 MB.");

    say("Uploading…");
    try {
      const b64 = await toBase64(file);
      const ref = doc(collection(db, "documents"));
      const count = Math.ceil(b64.length / CHUNK);
      for (let i = 0; i < count; i++) {
        await setDoc(doc(db, "documents", ref.id, "chunks", String(i).padStart(3, "0")), {
          i,
          data: b64.slice(i * CHUNK, (i + 1) * CHUNK),
        });
      }
      await setDoc(ref, {
        name: String(f.get("name")).trim(),
        fileName: file.name,
        mime: MIME[ext],
        size: file.size,
        chunks: count,
        visibility,
        createdAt: serverTimestamp(),
      });
      form.reset();
      say("Uploaded.");
      loadOwnerDocs();
      loadDocuments();
    } catch (err) {
      console.error(err);
      say("Upload failed: " + (err.code || err.message));
    }
  });

  /* ---------- Owner: tabs and experience ---------- */
  const PANES = ["docs", "exp", "edu", "proj", "skills", "summary"];
  document.querySelectorAll(".tab").forEach((t) =>
    t.addEventListener("click", () => {
      document.querySelectorAll(".tab").forEach((x) => x.classList.toggle("active", x === t));
      PANES.forEach((p) => ($("tab-" + p).hidden = t.dataset.tab !== p));
      if (t.dataset.tab === "summary") $("summary-form").elements.text.value = summaryText || summaryFallback;
      say("");
    })
  );

  const expForm = $("exp-form");
  const syncEnd = () => {
    expForm.elements.end.disabled = expForm.elements.current.checked;
    if (expForm.elements.current.checked) expForm.elements.end.value = "";
  };
  expForm.elements.current.addEventListener("change", syncEnd);

  function resetExpForm() {
    expForm.reset();
    expForm.elements.id.value = "";
    $("exp-cancel").hidden = true;
    syncEnd();
  }
  $("exp-cancel").addEventListener("click", resetExpForm);

  function renderOwnerExperience() {
    const list = $("owner-exp");
    if (!list) return;
    list.innerHTML = expCache.length
      ? expCache
          .map(
            (e) => `<li>
              <span>${esc(e.title)} · ${esc(e.company)}</span>
              <span>
                <button class="link" type="button" data-act="edit" data-id="${e.id}">Edit</button>
                <button class="link" type="button" data-act="delete" data-id="${e.id}">Delete</button>
              </span>
            </li>`
          )
          .join("")
      : `<li class="muted">No experience yet.</li>`;
  }

  expForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const f = expForm.elements;
    const current = f.current.checked;
    if (!current && f.end.value && f.end.value < f.start.value) return say("End date can't be before the start date.");
    if (!current && !f.end.value) return say("Add an end date, or tick that you currently work in this role.");

    const data = {
      title: f.title.value.trim(),
      employmentType: f.employmentType.value,
      company: f.company.value.trim(),
      current,
      start: f.start.value,
      end: current ? "" : f.end.value,
      location: f.location.value.trim(),
      locationType: f.locationType.value,
      description: f.description.value.trim(),
      skills: f.skills.value.split(",").map((s) => s.trim()).filter(Boolean).slice(0, 30),
    };
    say("Saving…");
    try {
      const id = f.id.value;
      if (id) {
        await setDoc(doc(db, "experiences", id), data, { merge: true });
      } else {
        await setDoc(doc(collection(db, "experiences")), { ...data, createdAt: serverTimestamp() });
      }
      resetExpForm();
      say("Saved.");
      loadExperience();
    } catch (err) {
      console.error(err);
      say("Save failed: " + (err.code || err.message));
    }
  });

  $("owner-exp").addEventListener("click", async (e) => {
    const b = e.target.closest("button[data-act]");
    if (!b) return;
    const item = expCache.find((x) => x.id === b.dataset.id);
    if (!item) return;
    if (b.dataset.act === "edit") {
      const f = expForm.elements;
      f.id.value = item.id;
      f.title.value = item.title || "";
      f.employmentType.value = item.employmentType || "";
      f.company.value = item.company || "";
      f.current.checked = !!item.current;
      f.start.value = item.start || "";
      f.end.value = item.end || "";
      f.location.value = item.location || "";
      f.locationType.value = item.locationType || "";
      f.description.value = item.description || "";
      f.skills.value = Array.isArray(item.skills) ? item.skills.join(", ") : "";
      syncEnd();
      $("exp-cancel").hidden = false;
      say("Editing. Save when done.");
      expForm.scrollIntoView({ block: "start" });
    } else if (b.dataset.act === "delete") {
      if (!confirm("Delete this experience?")) return;
      try {
        await deleteDoc(doc(db, "experiences", item.id));
        if (expForm.elements.id.value === item.id) resetExpForm();
        loadExperience();
      } catch (err) {
        console.error(err);
        say("Delete failed: " + (err.code || err.message));
      }
    }
  });

  /* ---------- Shared helpers for the new sections ---------- */
  const byRecent = (a, b) =>
    (b.current ? 1 : 0) - (a.current ? 1 : 0) || String(b.start || "").localeCompare(String(a.start || ""));
  const safeUrl = (u = "") => (/^https?:\/\//i.test(u) ? u : "");
  const splitList = (s = "") => s.split(",").map((x) => x.trim()).filter(Boolean);
  const syncEndFor = (form) => {
    form.elements.end.disabled = form.elements.current.checked;
    if (form.elements.current.checked) form.elements.end.value = "";
  };

  /* ---------- Summary ---------- */
  const summaryEl = $("summary-text");
  const summaryFallback = Array.from(summaryEl.querySelectorAll("p"))
    .map((p) => p.textContent.replace(/\s+/g, " ").trim())
    .join("\n\n");
  let summaryText = "";

  async function loadSummary() {
    try {
      const s = await getDoc(doc(db, "profile", "summary"));
      summaryText = s.exists() ? String(s.data().text || "") : "";
      if (summaryText.trim()) {
        summaryEl.innerHTML = summaryText
          .split(/\n\s*\n/)
          .filter((p) => p.trim())
          .map((p) => `<p>${esc(p.trim()).replace(/\n/g, "<br>")}</p>`)
          .join("");
      }
    } catch (err) {
      console.error(err);
    }
  }

  $("summary-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const text = e.target.elements.text.value.trim();
    say("Saving…");
    try {
      await setDoc(doc(db, "profile", "summary"), { text, updatedAt: serverTimestamp() });
      say(text ? "Summary saved." : "Summary cleared. The default text will show.");
      if (!text) summaryEl.innerHTML = summaryFallback.split("\n\n").map((p) => `<p>${esc(p)}</p>`).join("");
      loadSummary();
    } catch (err) {
      console.error(err);
      say("Save failed: " + (err.code || err.message));
    }
  });

  /* ---------- One-time move of the built-in content into the database ---------- */
  let seedFlags = {};
  async function loadFlags() {
    try {
      const s = await getDoc(doc(db, "profile", "seed"));
      seedFlags = s.exists() ? s.data() : {};
    } catch (err) {
      console.error(err);
    }
  }
  const flagsReady = loadFlags();
  let seeding = false;

  async function seedDefaults() {
    if (seeding) return;
    seeding = true;
    try {
      await flagsReady;
      if (seedFlags.skills && seedFlags.education) return;
      const batch = writeBatch(db);
      const flags = { ...seedFlags };
      if (!seedFlags.skills) {
        const groups = window.defaultSkillGroups || [];
        groups.forEach((g, ci) =>
          g[1].forEach((s, si) =>
            batch.set(doc(collection(db, "skills")), {
              name: s[0],
              category: g[0],
              icon: s[1],
              order: ci * 100 + si,
              createdAt: serverTimestamp(),
            })
          )
        );
        flags.skills = true;
      }
      if (!seedFlags.education) {
        const existing = await getDocs(collection(db, "education"));
        if (existing.empty) {
          batch.set(doc(collection(db, "education")), {
            school: "Richfield Graduate Institute of Technology (Pty) Ltd",
            degree: "BSc",
            field: "Information Technology",
            current: false,
            start: "2024",
            end: "2026",
            grade: "",
            activities: "",
            description: "",
            createdAt: serverTimestamp(),
          });
        }
        flags.education = true;
      }
      batch.set(doc(db, "profile", "seed"), flags);
      await batch.commit();
      seedFlags = flags;
      loadSkills();
      loadEducation();
    } catch (err) {
      console.error(err);
    } finally {
      seeding = false;
    }
  }

  /* ---------- Education ---------- */
  const eduEl = $("education-list");
  const eduFallback = eduEl.innerHTML;
  const eduForm = $("edu-form");
  let eduCache = [];

  async function loadEducation() {
    try {
      await flagsReady;
      const snap = await getDocs(collection(db, "education"));
      eduCache = snap.docs.map((d) => ({ id: d.id, ...d.data() })).sort(byRecent);
      const emptyHtml = seedFlags.education ? `<p class="muted">No education added yet.</p>` : eduFallback;
      eduEl.innerHTML = eduCache.length
        ? eduCache
            .map((x) => {
              const field = [x.degree, x.field].filter(Boolean).map(esc).join(", ");
              const range = `${fmtMonth(x.start)}${x.current ? " – Present" : x.end ? " – " + fmtMonth(x.end) : ""}`;
              return `<article class="entry">
                <h3>${esc(x.school)}</h3>
                ${field ? `<p class="company">${field}</p>` : ""}
                <p class="tags">${range}</p>
                ${x.grade ? `<p class="tags">Grade: ${esc(x.grade)}</p>` : ""}
                ${x.activities ? `<p class="tags">Activities and societies: ${esc(x.activities)}</p>` : ""}
                ${x.description ? `<p class="desc">${esc(x.description)}</p>` : ""}
              </article>`;
            })
            .join("")
        : emptyHtml;
      $("owner-edu").innerHTML = eduCache.length
        ? eduCache
            .map(
              (x) => `<li><span>${esc(x.school)}${x.degree ? " · " + esc(x.degree) : ""}</span><span>
                <button class="link" type="button" data-act="edit" data-id="${x.id}">Edit</button>
                <button class="link" type="button" data-act="delete" data-id="${x.id}">Delete</button></span></li>`
            )
            .join("")
        : `<li class="muted">No education saved yet. The default entry shows on the site.</li>`;
    } catch (err) {
      console.error(err);
    }
  }

  const resetEduForm = () => {
    eduForm.reset();
    eduForm.elements.id.value = "";
    $("edu-cancel").hidden = true;
    syncEndFor(eduForm);
  };
  eduForm.elements.current.addEventListener("change", () => syncEndFor(eduForm));
  $("edu-cancel").addEventListener("click", resetEduForm);

  eduForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const f = eduForm.elements;
    if (!f.current.checked && f.end.value && f.end.value < f.start.value) return say("End date can't be before the start date.");
    const data = {
      school: f.school.value.trim(),
      degree: f.degree.value.trim(),
      field: f.field.value.trim(),
      current: f.current.checked,
      start: f.start.value,
      end: f.current.checked ? "" : f.end.value,
      grade: f.grade.value.trim(),
      activities: f.activities.value.trim(),
      description: f.description.value.trim(),
    };
    say("Saving…");
    try {
      const id = f.id.value;
      if (id) await setDoc(doc(db, "education", id), data, { merge: true });
      else await setDoc(doc(collection(db, "education")), { ...data, createdAt: serverTimestamp() });
      resetEduForm();
      say("Saved.");
      loadEducation();
    } catch (err) {
      console.error(err);
      say("Save failed: " + (err.code || err.message));
    }
  });

  $("owner-edu").addEventListener("click", async (e) => {
    const b = e.target.closest("button[data-act]");
    const item = b && eduCache.find((x) => x.id === b.dataset.id);
    if (!item) return;
    if (b.dataset.act === "edit") {
      const f = eduForm.elements;
      f.id.value = item.id;
      f.school.value = item.school || "";
      f.degree.value = item.degree || "";
      f.field.value = item.field || "";
      f.current.checked = !!item.current;
      f.start.value = item.start || "";
      f.end.value = item.end || "";
      f.grade.value = item.grade || "";
      f.activities.value = item.activities || "";
      f.description.value = item.description || "";
      syncEndFor(eduForm);
      $("edu-cancel").hidden = false;
      say(/^\d{4}$/.test(item.start || "") ? "Pick the exact start and end months, then save." : "Editing. Save when done.");
      eduForm.scrollIntoView({ block: "start" });
    } else if (confirm("Delete this education entry?")) {
      try {
        await deleteDoc(doc(db, "education", item.id));
        if (eduForm.elements.id.value === item.id) resetEduForm();
        loadEducation();
      } catch (err) {
        console.error(err);
        say("Delete failed: " + (err.code || err.message));
      }
    }
  });

  /* ---------- Projects (no limit) ---------- */
  const projEl = $("projects-list");
  const projForm = $("proj-form");
  let projCache = [];

  async function loadProjects() {
    try {
      const snap = await getDocs(collection(db, "projects"));
      const secs = (p) => (p.createdAt && p.createdAt.seconds) || Number.MAX_SAFE_INTEGER;
      projCache = snap.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => secs(b) - secs(a));
      projEl.innerHTML = projCache.length
        ? projCache
            .map((p) => {
              const links = [
                safeUrl(p.liveUrl) ? `<a href="${esc(p.liveUrl)}" target="_blank" rel="noopener">Live</a>` : "",
                safeUrl(p.sourceUrl) ? `<a href="${esc(p.sourceUrl)}" target="_blank" rel="noopener">Source</a>` : "",
              ].filter(Boolean);
              return `<article class="card">
                <h3>${esc(p.name)}</h3>
                ${p.description ? `<p>${esc(p.description)}</p>` : ""}
                ${Array.isArray(p.tech) && p.tech.length ? `<p class="tags">${p.tech.map(esc).join(" · ")}</p>` : ""}
                ${links.length ? `<p class="links">${links.join(" · ")}</p>` : ""}
              </article>`;
            })
            .join("")
        : `<p class="muted">Projects coming soon.</p>`;
      $("owner-proj").innerHTML = projCache.length
        ? projCache
            .map(
              (p) => `<li><span>${esc(p.name)}</span><span>
                <button class="link" type="button" data-act="edit" data-id="${p.id}">Edit</button>
                <button class="link" type="button" data-act="delete" data-id="${p.id}">Delete</button></span></li>`
            )
            .join("")
        : `<li class="muted">No projects yet.</li>`;
    } catch (err) {
      console.error(err);
    }
  }

  const resetProjForm = () => {
    projForm.reset();
    projForm.elements.id.value = "";
    $("proj-cancel").hidden = true;
  };
  $("proj-cancel").addEventListener("click", resetProjForm);

  projForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const f = projForm.elements;
    const live = f.liveUrl.value.trim();
    const source = f.sourceUrl.value.trim();
    if ((live && !safeUrl(live)) || (source && !safeUrl(source))) return say("Links must start with http:// or https://");
    const data = {
      name: f.name.value.trim(),
      description: f.description.value.trim(),
      tech: splitList(f.tech.value).slice(0, 30),
      liveUrl: live,
      sourceUrl: source,
    };
    say("Saving…");
    try {
      const id = f.id.value;
      if (id) await setDoc(doc(db, "projects", id), data, { merge: true });
      else await setDoc(doc(collection(db, "projects")), { ...data, createdAt: serverTimestamp() });
      resetProjForm();
      say("Saved.");
      loadProjects();
    } catch (err) {
      console.error(err);
      say("Save failed: " + (err.code || err.message));
    }
  });

  $("owner-proj").addEventListener("click", async (e) => {
    const b = e.target.closest("button[data-act]");
    const item = b && projCache.find((x) => x.id === b.dataset.id);
    if (!item) return;
    if (b.dataset.act === "edit") {
      const f = projForm.elements;
      f.id.value = item.id;
      f.name.value = item.name || "";
      f.description.value = item.description || "";
      f.tech.value = Array.isArray(item.tech) ? item.tech.join(", ") : "";
      f.liveUrl.value = item.liveUrl || "";
      f.sourceUrl.value = item.sourceUrl || "";
      $("proj-cancel").hidden = false;
      say("Editing. Save when done.");
      projForm.scrollIntoView({ block: "start" });
    } else if (confirm("Delete this project?")) {
      try {
        await deleteDoc(doc(db, "projects", item.id));
        if (projForm.elements.id.value === item.id) resetProjForm();
        loadProjects();
      } catch (err) {
        console.error(err);
        say("Delete failed: " + (err.code || err.message));
      }
    }
  });

  /* ---------- Skills (all editable once saved to the database) ---------- */
  let skillCache = [];
  const skillForm = $("skill-form");
  const skillOrder = (s) => (typeof s.order === "number" ? s.order : (s.createdAt?.seconds || Number.MAX_SAFE_INTEGER / 1000) * 1000);

  async function loadSkills() {
    try {
      await flagsReady;
      const snap = await getDocs(collection(db, "skills"));
      skillCache = snap.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => skillOrder(a) - skillOrder(b));
      const cats = window.renderSkills ? window.renderSkills(skillCache, !seedFlags.skills) : [];
      $("category-options").innerHTML = cats.map((c) => `<option value="${esc(c)}"></option>`).join("");
      $("owner-skills").innerHTML = skillCache.length
        ? skillCache
            .map(
              (s) => `<li><span>${esc(s.name)} <em class="vis public">${esc(s.category)}</em></span><span>
                <button class="link" type="button" data-act="edit" data-id="${s.id}">Edit</button>
                <button class="link" type="button" data-act="delete" data-id="${s.id}">Delete</button></span></li>`
            )
            .join("")
        : `<li class="muted">No skills yet.</li>`;
    } catch (err) {
      console.error(err);
    }
  }

  const resetSkillForm = () => {
    skillForm.reset();
    skillForm.elements.id.value = "";
    $("skill-cancel").hidden = true;
  };
  $("skill-cancel").addEventListener("click", resetSkillForm);

  skillForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const f = skillForm.elements;
    const name = f.name.value.trim();
    const category = f.category.value.trim();
    if (!name || !category) return say("Add a skill name and a category.");
    const data = { name, category, icon: f.icon.value.trim().toLowerCase() };
    say("Saving…");
    try {
      const id = f.id.value;
      if (id) await setDoc(doc(db, "skills", id), data, { merge: true });
      else await setDoc(doc(collection(db, "skills")), { ...data, order: Date.now(), createdAt: serverTimestamp() });
      resetSkillForm();
      say("Saved.");
      loadSkills();
    } catch (err) {
      console.error(err);
      say("Save failed: " + (err.code || err.message));
    }
  });

  $("owner-skills").addEventListener("click", async (e) => {
    const b = e.target.closest("button[data-act]");
    const item = b && skillCache.find((x) => x.id === b.dataset.id);
    if (!item) return;
    if (b.dataset.act === "edit") {
      const f = skillForm.elements;
      f.id.value = item.id;
      f.name.value = item.name || "";
      f.category.value = item.category || "";
      f.icon.value = item.icon || "";
      $("skill-cancel").hidden = false;
      say("Editing. Save when done.");
      skillForm.scrollIntoView({ block: "start" });
    } else if (confirm("Delete this skill?")) {
      try {
        await deleteDoc(doc(db, "skills", item.id));
        if (skillForm.elements.id.value === item.id) resetSkillForm();
        loadSkills();
      } catch (err) {
        console.error(err);
        say("Delete failed: " + (err.code || err.message));
      }
    }
  });

  loadSummary();
  loadEducation();
  loadProjects();
  loadSkills();

  async function loadOwnerDocs() {
    const list = $("owner-docs");
    try {
      const snap = await getDocs(query(collection(db, "documents"), orderBy("createdAt", "desc")));
      list.innerHTML = snap.empty
        ? `<li class="muted">No documents yet.</li>`
        : snap.docs
            .map((d) => {
              const x = d.data();
              return `<li>
                <span>${esc(x.name)} <em class="vis ${x.visibility}">${x.visibility}</em></span>
                <span>
                  <button class="link" type="button" data-act="open" data-id="${d.id}" data-mime="${esc(x.mime)}" data-file="${esc(x.fileName)}">Open</button>
                  <button class="link" type="button" data-act="delete" data-id="${d.id}">Delete</button>
                </span>
              </li>`;
            })
            .join("");
    } catch (err) {
      console.error(err);
      list.innerHTML = `<li class="muted">Could not load documents.</li>`;
    }
  }

  $("owner-docs").addEventListener("click", async (e) => {
    const b = e.target.closest("button[data-act]");
    if (!b) return;
    try {
      if (b.dataset.act === "open") {
        await openDoc(b, false);
      } else if (b.dataset.act === "delete") {
        if (!confirm("Delete this document?")) return;
        await deleteChunks(b.dataset.id);
        await deleteDoc(doc(db, "documents", b.dataset.id));
        loadOwnerDocs();
        loadDocuments();
      }
    } catch (err) {
      console.error(err);
      say("Action failed: " + (err.code || err.message));
    }
  });
}
