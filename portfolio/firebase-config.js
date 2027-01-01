// Paste your Firebase web app config here (Firebase console > Project settings > Your apps > Web app).
export const firebaseConfig = {
  apiKey: "AIzaSyDt09OidWjngMe_XHbGMI3EKcJwBzsLW7M",
  authDomain: "tonylynn-portfolio.firebaseapp.com",
  projectId: "tonylynn-portfolio",
  storageBucket: "tonylynn-portfolio.firebasestorage.app",
  messagingSenderId: "656133203576",
  appId: "1:656133203576:web:4a6caeb5fdc2e3f731af8d",
};

// The email of the owner account you create in Firebase Authentication.
// Its password is your PIN. The same email must appear in firestore.rules and storage.rules.
export const ownerEmail = "tlmabasa.it@gmail.com";

export const isConfigured = !firebaseConfig.apiKey.startsWith("YOUR_");
