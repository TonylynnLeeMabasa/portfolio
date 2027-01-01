import { firebaseConfig, isConfigured } from "./firebase-config.js";

const $ = (id) => document.getElementById(id);
const status = $("status");
const esc = (s = "") =>
  String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

if (!isConfigured) {
  status.textContent = "Add your Firebase config to firebase-config.js first.";
} else {
  const V = "10.12.2";
  const base = `https://www.gstatic.com/firebasejs/${V}`;
  const { initializeApp } = await import(`${base}/firebase-app.js`);
  const { getAuth, onAuthStateChanged, signInWithEmailAndPassword, signOut } = await import(`${base}/firebase-auth.js`);
  const { getFirestore, collection, addDoc, getDocs, deleteDoc, doc, query, orderBy, serverTimestamp } =
    await import(`${base}/firebase-firestore.js`);

  const app = initializeApp(firebaseConfig);
  const auth = getAuth(app);
  const db = getFirestore(app);

  onAuthStateChanged(auth, (user) => {
    $("login").hidden = !!user;
    $("dashboard").hidden = !user;
    status.textContent = user ? `Signed in as ${user.email}` : "";
    if (user) refresh();
  });

  $("login").addEventListener("submit", async (e) => {
    e.preventDefault();
    const f = new FormData(e.target);
    try {
      await signInWithEmailAndPassword(auth, f.get("email"), f.get("password"));
    } catch (err) {
      status.textContent = "Sign-in failed: " + err.code;
    }
  });
  $("logout").addEventListener("click", () => signOut(auth));

  async function refresh() {
    const exp = await getDocs(query(collection(db, "experiences"), orderBy("createdAt", "desc")));
    $("exp-list").innerHTML = exp.docs
      .map((d) => `<li>${esc(d.data().title)} · ${esc(d.data().company)} <button class="link" data-exp="${d.id}">Delete</button></li>`)
      .join("");
  }

  $("exp-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target));
    await addDoc(collection(db, "experiences"), { ...f, createdAt: serverTimestamp() });
    e.target.reset();
    refresh();
  });

  document.body.addEventListener("click", async (e) => {
    const t = e.target;
    if (t.dataset.exp) {
      await deleteDoc(doc(db, "experiences", t.dataset.exp));
      refresh();
    }
  });
}

