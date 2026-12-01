import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

// These are native-boundary unit tests, not Android/FCM acceptance tests. The
// actual lifecycle module runs with an isolated simulated native boundary.
const boundary = `
export const state = { storage:new Map(), permissions:false, canAskAgain:true, tokenCalls:0, registerCalls:[], unregisterCalls:0, unregisterFails:false, cleared:0, badge:-1, blockInstallation:false, releaseInstallation:null };
export const Platform={OS:'android'}; export const AppState={currentState:'active'};
export const AndroidImportance={DEFAULT:3}; export const AndroidNotificationVisibility={PRIVATE:0};
export const constants={expoConfig:{extra:{eas:{projectId:'55555555-5555-4555-8555-555555555555'},push:{firebaseConfigured:false}}}};
export default constants; export const isDevice=true;
export const notificationRepository={registerDevice:async(userId,id,token)=>{state.registerCalls.push({userId,id,token});},unregisterDevice:async(userId)=>{state.lastUnregisterUser=userId;state.unregisterCalls++;if(state.unregisterFails)throw new Error('offline');}};
export const getItemAsync=async key=>{if(key==='urkuflash.push.installation'&&state.blockInstallation)return new Promise(resolve=>{state.releaseInstallation=()=>resolve(null);});return state.storage.get(key)??null;};
export const setItemAsync=async(key,value)=>{state.storage.set(key,value);};export const deleteItemAsync=async key=>{state.storage.delete(key);};
export function setNotificationHandler(handler){state.handler=handler;}
export const setNotificationChannelAsync=async()=>{};
export const getPermissionsAsync=async()=>({granted:state.permissions,canAskAgain:state.canAskAgain});
export const requestPermissionsAsync=async()=>({granted:state.permissions});
export const setBadgeCountAsync=async count=>{state.badge=count;return true;};
export const dismissAllNotificationsAsync=async()=>{state.cleared++;};export const cancelAllScheduledNotificationsAsync=async()=>{};
export const clearLastNotificationResponseAsync=async()=>{};export const getLastNotificationResponseAsync=async()=>null;
export const addNotificationResponseReceivedListener=()=>({remove(){}});export const addNotificationReceivedListener=()=>({remove(){}});export const addPushTokenListener=()=>({remove(){}});
export const scheduleNotificationAsync=async()=>{};
export const getExpoPushTokenAsync=async()=>{state.tokenCalls++;return{data:'ExponentPushToken[abcdefgh12345678]'};};
export const randomUUID=()=> '66666666-6666-4666-8666-666666666666';
`;
const boundaryUrl = `data:text/javascript,${encodeURIComponent(boundary)}`;
const user = '11111111-1111-4111-8111-111111111111';
test('native opt-in and logout isolate identity and fail safely without push infrastructure', async () => {
  const hooks = registerHooks({ resolve(specifier, context, nextResolve) {
    if (['react-native', 'expo-notifications', 'expo-secure-store', 'expo-crypto', 'expo-device', 'expo-constants'].includes(specifier) || (context.parentURL?.endsWith('/notifications/native.ts') && specifier === './repository')) return { url: boundaryUrl, shortCircuit: true };
    if (context.parentURL?.endsWith('/notifications/native.ts') && specifier === './domain') return { url: new URL('../src/notifications/domain.ts', import.meta.url).href, shortCircuit: true };
    return nextResolve(specifier, context);
  } });
  try {
    const native = await import('../src/notifications/native.ts');
    const { state, constants } = await import(boundaryUrl);
    native.setNotificationRuntime(user, false);
    assert.equal(native.hasRemotePushProject(), false);
    await assert.rejects(native.registerRemotePush(user));
    assert.equal(state.tokenCalls, 0, 'no FCM token request without verified configuration');
    assert.equal(await native.setLocalAlertsOptIn(user, true), false, 'permission denial does not silently opt in');
    constants.expoConfig.extra.push.firebaseConfigured = true;
    state.permissions = true;
    assert.equal(native.hasRemotePushProject(), true);
    state.blockInstallation = true;
    const pendingRegistration = assert.rejects(native.registerRemotePush(user), /sesión cambió/);
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(typeof state.releaseInstallation, 'function');
    native.setNotificationRuntime('22222222-2222-4222-8222-222222222222', false);
    state.releaseInstallation();
    await pendingRegistration;
    assert.equal(state.registerCalls.length, 0, 'account change during installation lookup must prevent the RPC');
    state.blockInstallation = false;
    native.setNotificationRuntime(user, false);
    await native.registerRemotePush(user);
    assert.equal(state.registerCalls[0].userId, user, 'server RPC receives the captured expected identity');
    assert.equal(state.storage.get(`urkuflash.push.owner.${user}`), user);
    state.unregisterFails = true;
    const result = await native.prepareNotificationSignOut(user);
    assert.deepEqual(result, { revocationPending: true });
    assert.equal(state.storage.get(`urkuflash.push.pending-revocation.${user}`), user);
    assert.equal(state.lastUnregisterUser, user);
    assert.equal(state.storage.get(`urkuflash.notifications.local.${user}`), 'false');
    assert.equal(state.badge, 0);
    assert.ok(state.cleared > 0);
    await assert.rejects(native.registerRemotePush(user), 'logout runtime cannot register an old identity');
    native.setNotificationRuntime(user, true); // A stale pre-logout query returns.
    const displayed = await state.handler.handleNotification({ request: { content: { data: { user_id: user, notification_id: '33333333-3333-4333-8333-333333333333' } } } });
    assert.equal(displayed.shouldShowBanner, false, 'stale refresh cannot resume local alerts after logout intent');
    await native.updateAppBadge(99);
    assert.equal(state.badge, 0, 'stale refresh cannot restore an old badge after logout intent');
    await assert.rejects(native.registerRemotePush(user), 'stale refresh cannot renew a push device after logout intent');
    state.unregisterFails = false;
    await native.retryPendingPushRevocation(user);
    assert.equal(state.storage.has(`urkuflash.push.owner.${user}`), false);
    assert.equal(state.storage.has(`urkuflash.push.pending-revocation.${user}`), false);
  } finally { hooks.deregister(); }
});
