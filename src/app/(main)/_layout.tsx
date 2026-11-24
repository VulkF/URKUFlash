import { ActivityIndicator, Text } from 'react-native';
import { Redirect, Stack } from 'expo-router';
import { useAuth } from '../../context/AuthContext';
import { Brand, Button, Notice, Screen } from '../../components/ui';
import { colors } from '../../theme/theme';
import { getErrorMessage } from '../../domain/errors';

export default function MainLayout() {
  const { session, account, loading, error, isRecovery, refreshAccount, signOut } = useAuth();
  if (loading && !account) return <Screen><Brand /><ActivityIndicator size="large" color={colors.primary} /><Text>Preparando tu cuenta…</Text></Screen>;
  if (!session) return <Redirect href="/login" />;
  if (isRecovery) return <Redirect href="/auth/reset-password" />;
  if (!session.user.email_confirmed_at) return <Screen><Brand /><Notice>Confirma tu correo para continuar.</Notice><Button title="Cerrar sesión" onPress={() => { void signOut(); }} /></Screen>;
  if (!account) return <Screen><Brand /><Notice tone="danger">{error || 'No se pudo cargar tu perfil. Comprueba la configuración de Supabase.'}</Notice><Button title="Reintentar" onPress={() => { void refreshAccount(); }} /><Button title="Cerrar sesión" variant="secondary" onPress={() => { void signOut().catch((cause) => { console.warn(getErrorMessage(cause)); }); }} /></Screen>;
  return <Stack screenOptions={{ headerShown: false }} />;
}
