// scripts/seedAdmin.ts — chạy bằng: npx ts-node scripts/seedAdmin.ts
import { initializeApp } from 'firebase/app';
import { getAuth, createUserWithEmailAndPassword } from 'firebase/auth';
import { getFirestore, doc, setDoc, serverTimestamp } from 'firebase/firestore';
import { auth, db } from '../src/config/firebase';

// ... import config ...

async function seedAdmin() {
    const cred = await createUserWithEmailAndPassword(
        auth, 'admin@nhatroapp.com', '123456'
    );
    await setDoc(doc(db, 'users', cred.user.uid), {
        uid: cred.user.uid,
        email: 'admin@nhatroapp.com',
        displayName: 'Quản trị viên',
        phone: '0901234567',
        role: 'admin',           // ← Quan trọng nhất
        status: 'active',
        avatarUrl: '',
        fcmToken: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        lastLoginAt: serverTimestamp(),
    });
    console.log('Admin created!');
}
seedAdmin();