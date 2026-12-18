// Set DEMO to false after your Flask backend and Firebase project are ready.
export const CONFIG = {
  DEMO: true,                          // true = fake responses, OTP is 123456 (no backend needed)
  API_URL: "http://localhost:5000/api",
  FIREBASE: {                          // Firebase console → Project settings → Your apps → Web
    apiKey: "YOUR_API_KEY",
    authDomain: "YOUR_PROJECT.firebaseapp.com",
    projectId: "YOUR_PROJECT",
    appId: "YOUR_APP_ID",
  },
};
