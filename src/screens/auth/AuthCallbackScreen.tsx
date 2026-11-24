import { Text } from 'react-native';
import { Redirect, router } from 'expo-router';
import { Brand, Button, Notice, Screen, commonStyles } from '../../components/ui';
import { useAuth } from '../../context/AuthContext';

export function AuthCallbackScreen() {
  const { session, loading, isRecovery, error } = useAuth();
  if (session) return <Redirect href={isRecovery ? '/auth/reset-password' : '/dashboard'} />;
  return <Screen><Brand /><Text style={commonStyles.title}>{loading ? 'Validando tu enlace…' : 'Confirma tu acceso.'}</Text>{error ? <Notice tone="danger">{error}</Notice> : <Notice>Si el correo ya está confirmado, inicia sesión con tu contraseña.</Notice>}<Button title="Ir a iniciar sesión" onPress={() => router.replace('/login')} /></Screen>;
}
