import { initializeApp } from "firebase/app";
import { getAuth, GoogleAuthProvider, setPersistence, browserLocalPersistence } from "firebase/auth";

const firebaseConfig = {
    apiKey: "AIzaSyBLnyqhJg9BqKF2a_Zj379QbYdogyi9_MI",
    authDomain: "interview-platform-b7da1.firebaseapp.com",
    projectId: "interview-platform-b7da1",
    storageBucket: "interview-platform-b7da1.firebasestorage.app",
    messagingSenderId: "407304130892",
    appId: "1:407304130892:web:92c7109005b3ac625effe9"
};

const app = initializeApp(firebaseConfig);

export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();

setPersistence(auth, browserLocalPersistence);
