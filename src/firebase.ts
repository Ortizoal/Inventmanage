import { initializeApp } from 'firebase/app';
import { initializeFirestore, doc, getDocFromServer } from 'firebase/firestore';

const firebaseConfig = {
  projectId: "gen-lang-client-0367991563",
  appId: "1:70147362806:web:54ad757d094befa0a3c1d7",
  apiKey: "AIzaSyD-eKai-b2tiCUYK08fw_Mo075kIzROby0",
  authDomain: "gen-lang-client-0367991563.firebaseapp.com",
  storageBucket: "gen-lang-client-0367991563.firebasestorage.app",
  messagingSenderId: "70147362806"
};

const app = initializeApp(firebaseConfig);

// Initialize Firestore with the specific custom database ID provided in the config
export const db = initializeFirestore(app, {}, "ai-studio-stocksyncpro-4ed90d07-6b76-478a-a8ee-281c4f1c8ffb");

// Test the connection as requested by the Firebase integration guide
async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    console.log("Firebase connection established successfully.");
  } catch (error) {
    console.warn("Firebase connection test warning: ", error);
  }
}

testConnection();
