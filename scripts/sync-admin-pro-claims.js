import 'dotenv/config';
import admin from 'firebase-admin';

const PERPETUAL_EXPIRY_MS = new Date('2100-01-01T00:00:00Z').getTime();

const ACCOUNTS = [
  { email: 'enzorodriguez31@gmail.com', claims: { isAdmin: true, isPro: true }, label: 'Admin Principal' },
  { email: 'admin@asistentehs.com', claims: { isAdmin: true, isPro: true }, label: 'Admin' },
  { email: 'arielalaniz9@gmail.com', claims: { isPro: true }, label: 'PRO Vitalicio' }
];

if (!process.env.FIREBASE_SERVICE_ACCOUNT_KEY) {
  console.error('ERROR: Falta FIREBASE_SERVICE_ACCOUNT_KEY en .env');
  process.exit(1);
}

const serviceAccount = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_KEY);
if (!admin.apps.length) {
  admin.initializeApp({
    credential: admin.credential.cert(serviceAccount)
  });
}

const db = admin.firestore();

async function run() {
  for (const acc of ACCOUNTS) {
    try {
      const userRecord = await admin.auth().getUserByEmail(acc.email);
      const existingClaims = userRecord.customClaims || {};
      const nextClaims = {
        ...existingClaims,
        ...acc.claims,
        proExpiry: PERPETUAL_EXPIRY_MS
      };

      await admin.auth().setCustomUserClaims(userRecord.uid, nextClaims);

      await db
        .collection('users')
        .doc(userRecord.uid)
        .collection('data')
        .doc('subscriptionData')
        .set(
          {
            status: 'active',
            provider: 'admin',
            expiry: String(PERPETUAL_EXPIRY_MS),
            updatedAt: Date.now()
          },
          { merge: true }
        );

      const refreshed = await admin.auth().getUser(userRecord.uid);
      console.log(
        `[OK] ${acc.label} (${acc.email}) -> uid=${refreshed.uid}, emailVerified=${refreshed.emailVerified}, claims=${JSON.stringify(refreshed.customClaims)}`
      );
    } catch (err) {
      if (err?.code === 'auth/user-not-found') {
        console.log(`[SKIP] ${acc.label} (${acc.email}) -> No existe en Firebase Auth.`);
      } else {
        console.error(`[ERROR] ${acc.email}:`, err?.message || err);
      }
    }
  }
  process.exit(0);
}

run();
