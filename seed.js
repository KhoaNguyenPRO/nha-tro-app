const { initializeApp } = require('firebase/app');
const { getAuth, signInWithEmailAndPassword } = require('firebase/auth');
const { getFirestore, doc, setDoc } = require('firebase/firestore');

const app = initializeApp({
  apiKey: 'AIzaSyAB1Jm5fxvLiQOe9vBizcuJ83qt_spxEQg',
  authDomain: 'app-nha-tro-k-home.firebaseapp.com',
  projectId: 'app-nha-tro-k-home',
  storageBucket: 'app-nha-tro-k-home.firebasestorage.app',
  messagingSenderId: '545724158609',
  appId: '1:545724158609:web:715aa23f0a82f4595d2530'
});

const auth = getAuth(app);
const db = getFirestore(app);

signInWithEmailAndPassword(auth, 'admin@nhatroapp.com', '123456')
  .then(async (cred) => {
    const uid = cred.user.uid;
    console.log('UID:', uid);
    await setDoc(doc(db, 'users', uid), {
      uid,
      email: 'admin@nhatroapp.com',
      displayName: 'Admin',
      role: 'admin',
      status: 'active',
      phone: '0901234567',
      avatarUrl: '',
      fcmToken: '',
      lastLoginAt: null,
      address: '',
      dateOfBirth: null,
      gender: ''
    });
    console.log('Done! UID:', uid);
    process.exit(0);
  })
  .catch(e => {
    console.log('Error:', e.message);
    process.exit(1);
  });