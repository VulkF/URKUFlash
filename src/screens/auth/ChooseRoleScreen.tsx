import { Text, View, Pressable } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { BackHeader, Card, Screen, commonStyles } from '../../components/ui';
import { colors } from '../../theme/theme';
import type { Role } from '../../models/types';
import { styles } from './styles';

export function ChooseRoleScreen() {
  const options: { role: Role; title: string; description: string; icon: 'storefront-outline' | 'bicycle-outline' }[] = [{ role: 'RESTAURANT', title: 'Tengo un negocio', description: 'Publica solicitudes y elige a tu repartidor.', icon: 'storefront-outline' }, { role: 'COURIER', title: 'Quiero repartir', description: 'Encuentra entregas cerca de ti, a tu ritmo.', icon: 'bicycle-outline' }];
  return <Screen><BackHeader title="Tu cuenta" onBack={() => router.replace('/')} /><Text style={commonStyles.title}>¿Cómo te mueves?</Text><Text style={commonStyles.subtitle}>Elige tu tipo de cuenta. Esta elección será permanente.</Text>{options.map((option) => <Pressable key={option.role} accessibilityRole="button" onPress={() => router.push({ pathname: '/register', params: { role: option.role } })}><Card><View style={styles.roleIcon}><Ionicons name={option.icon} size={34} color={colors.primary} /></View><Text style={styles.roleTitle}>{option.title}</Text><Text style={commonStyles.subtitle}>{option.description}</Text><View style={commonStyles.row}><Text style={{ color: colors.primary, fontWeight: '700' }}>Crear cuenta</Text><Ionicons name="arrow-forward" size={20} color={colors.primary} /></View></Card></Pressable>)}</Screen>;
}
