import { Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Redirect, router } from 'expo-router';
import { Badge, Brand, Button, Screen, commonStyles } from '../../components/ui';
import { colors } from '../../theme/theme';
import { useAuth } from '../../context/AuthContext';
import { styles } from './styles';

export function WelcomeScreen() {
  const { session, isRecovery } = useAuth();
  if (session) return <Redirect href={isRecovery ? '/auth/reset-password' : '/dashboard'} />;
  return <Screen><Brand /><View style={styles.hero}>
    <View style={styles.orbit}><View style={styles.heroCircle}><Ionicons name="flash" size={84} color="white" /></View><View style={styles.smallCircle}><Ionicons name="bicycle-outline" size={28} color={colors.primary} /></View><View style={styles.storeCircle}><Ionicons name="storefront-outline" size={26} color={colors.primary} /></View><View style={styles.routeLine} /></View>
    <Badge label="HECHO PARA URCUQUÍ" tone="primary" />
    <Text style={styles.heroTitle}>Tu negocio.{'\n'}Su próxima{'\n'}<Text style={{ color: colors.primary }}>entrega.</Text></Text>
    <Text style={styles.heroSubtitle}>Conectamos negocios. Movemos entregas.</Text>
    <Text style={commonStyles.subtitle}>Encuentra repartidores independientes para los pedidos que tu negocio ya tiene listos.</Text>
  </View><View style={{ gap: 10 }}><Button title="Comenzar" icon="arrow-forward" onPress={() => router.push('/choose-role')} /><Button title="Ya tengo una cuenta" variant="secondary" onPress={() => router.push('/login')} /></View><Text style={styles.footnote}>Urcuquí · Yachay · Ecuador</Text></Screen>;
}
