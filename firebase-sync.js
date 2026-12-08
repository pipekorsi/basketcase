// Saves the meal plan online (Firestore) so every device sees the same plan.
// Anyone can read it; only the signed-in accounts allowed by the Firestore rules can change it.
// If this file fails to load (offline, blocked), the site still works from the plan saved on the device.
import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js';
import { getAuth, onAuthStateChanged, signInWithEmailAndPassword, signOut }
  from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js';
import { getFirestore, doc, getDoc, setDoc }
  from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js';

const firebaseConfig = {
  apiKey: 'AIzaSyCbZorHB8QvayGmdxjPkq3_kjXCHpFbxBE',
  authDomain: 'basketcase-74b31.firebaseapp.com',
  projectId: 'basketcase-74b31',
  storageBucket: 'basketcase-74b31.firebasestorage.app',
  messagingSenderId: '573111908984',
  appId: '1:573111908984:web:2f134962abbc0c1ff64b8d'
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const ref = doc(db, 'plans', 'main');

const api = {
  user: null,
  signIn: (email, password) => signInWithEmailAndPassword(auth, email, password),
  signOut: () => signOut(auth),
  // Returns { json, updatedAt } or null when nothing has been saved yet.
  async load() {
    const snap = await getDoc(ref);
    if (!snap.exists()) return null;
    const d = snap.data();
    return { json: d.json, updatedAt: d.updatedAt || 0 };
  },
  save: (json, updatedAt) => setDoc(ref, { json, updatedAt, by: auth.currentUser ? auth.currentUser.email : null })
};
window.BasketSync = api;
let first = true;
onAuthStateChanged(auth, (u) => {
  api.user = u ? { email: u.email } : null;
  window.dispatchEvent(new Event('basketsync'));
  first = false;
});
