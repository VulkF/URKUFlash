import { useEffect } from 'react';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AuthProvider, useAuth } from '../context/AuthContext';
import { CapabilitiesProvider } from '../context/CapabilitiesContext';
import { LocationProvider } from '../location/LocationProvider';
import { NotificationProvider } from '../notifications/NotificationProvider';
import { colors } from '../theme/theme';

void SplashScreen.preventAutoHideAsync().catch(() => undefined);
function RootNavigator() {
  const { loading } = useAuth();
  useEffect(() => { if (!loading) void SplashScreen.hideAsync(); }, [loading]);
  // Avoid an indefinite native splash on a device without connectivity.
  useEffect(() => { const timer = setTimeout(() => { void SplashScreen.hideAsync(); }, 8000); return () => clearTimeout(timer); }, []);
  return <><StatusBar style="dark" /><Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background }, animation: 'slide_from_right' }} /></>;
}
export default function RootLayout() { return <SafeAreaProvider><AuthProvider><CapabilitiesProvider><LocationProvider><NotificationProvider><RootNavigator /></NotificationProvider></LocationProvider></CapabilitiesProvider></AuthProvider></SafeAreaProvider>; }
