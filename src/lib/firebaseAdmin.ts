import { getApps, initializeApp, cert, App } from 'firebase-admin/app';
import { getAuth, Auth } from 'firebase-admin/auth';

function getFirebaseAdmin(): { app: App; auth: Auth } {
  const apps = getApps();
  let app: App;

  if (apps.length > 0) {
    app = apps[0];
  } else {
    const serviceAccountKeyRaw = process.env.FIREBASE_SERVICE_ACCOUNT_KEY;

    if (serviceAccountKeyRaw) {
      try {
        const serviceAccount = JSON.parse(serviceAccountKeyRaw);
        if (serviceAccount.private_key) {
          serviceAccount.private_key = serviceAccount.private_key.replace(/\\n/g, '\n');
        }

        app = initializeApp({
          credential: cert(serviceAccount),
          projectId: serviceAccount.project_id || process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
        });
      } catch (error) {
        console.error('Failed to parse FIREBASE_SERVICE_ACCOUNT_KEY JSON:', error);
        app = initializeApp({
          projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
        });
      }
    } else {
      app = initializeApp({
        projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
      });
    }
  }

  const auth = getAuth(app);
  return { app, auth };
}

const { app, auth } = getFirebaseAdmin();
export { app as firebaseAdminApp, auth as firebaseAdminAuth };
