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
  const { getFirestore, collection, getDocs, setDoc, deleteDoc, doc, query, orderBy, where, serverTimestamp } =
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
    if (owner) loadOwnerDocs();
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
  document.querySelectorAll(".tab").forEach((t) =>
    t.addEventListener("click", () => {
      document.querySelectorAll(".tab").forEach((x) => x.classList.toggle("active", x === t));
      $("tab-docs").hidden = t.dataset.tab !== "docs";
      $("tab-exp").hidden = t.dataset.tab !== "exp";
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
