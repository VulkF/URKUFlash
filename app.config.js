const fs = require('node:fs');
const path = require('node:path');

module.exports = ({ config: expo }) => {

// Optional public client configuration only. Private FCM service-account keys
// belong in Expo/Supabase server secrets and are never read by this config.
const firebasePath = path.join(__dirname, '.local', 'firebase', 'google-services.json');
const firebaseConfigured = fs.existsSync(firebasePath);
const projectId = process.env.EXPO_PUBLIC_EAS_PROJECT_ID;
if (projectId && !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(projectId)) throw new Error('EXPO_PUBLIC_EAS_PROJECT_ID must be the public Expo project UUID.');
if (firebaseConfigured) {
  const firebase = JSON.parse(fs.readFileSync(firebasePath, 'utf8'));
  if (firebase.private_key || firebase.type === 'service_account') throw new Error('Never use a private service-account file as Android Firebase client config.');
  if (!firebase.client?.some((client) => client.client_info?.android_client_info?.package_name === expo.android.package)) throw new Error('Firebase Android client config must match ec.urkuflash.app.');
}
return {
  ...expo,
  android: { ...expo.android, ...(firebaseConfigured ? { googleServicesFile: firebasePath } : {}) },
  extra: {
    ...expo.extra,
    ...(projectId ? { eas: { projectId } } : {}),
    push: { firebaseConfigured },
  },
};
};
