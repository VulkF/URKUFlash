import React, { ComponentProps, PropsWithChildren } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, TextInputProps, View, ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { colors, radius } from '../theme/theme';

type IconName = ComponentProps<typeof Ionicons>['name'];
export type Tone = 'primary' | 'success' | 'warning' | 'muted' | 'danger';
const tones: Record<Tone, { backgroundColor: string; color: string }> = {
  primary: { backgroundColor: colors.paleRed, color: colors.primary },
  success: { backgroundColor: colors.paleGreen, color: colors.success },
  warning: { backgroundColor: colors.paleAmber, color: '#83560D' },
  muted: { backgroundColor: '#F2EEEA', color: colors.muted },
  danger: { backgroundColor: '#FDEBE8', color: colors.danger },
};
export function Button({ title, onPress, loading, disabled, variant = 'primary', icon }: { title: string; onPress: () => void; loading?: boolean; disabled?: boolean; variant?: 'primary' | 'secondary' | 'ghost' | 'danger'; icon?: IconName }) {
  const filled = variant === 'primary' || variant === 'danger';
  const foreground = filled ? colors.surface : colors.primary;
  return <Pressable accessibilityRole="button" accessibilityState={{ disabled: disabled || loading, busy: loading }} disabled={disabled || loading} onPress={onPress} style={({ pressed }) => [styles.button, variant === 'primary' && { backgroundColor: colors.primary }, variant === 'danger' && { backgroundColor: colors.danger }, variant === 'secondary' && { backgroundColor: colors.paleRed }, variant === 'ghost' && { backgroundColor: 'transparent' }, (disabled || loading) && { opacity: 0.5 }, pressed && { opacity: 0.8 }]}>
    {loading ? <ActivityIndicator color={foreground} /> : icon ? <Ionicons name={icon} color={foreground} size={20} /> : null}
    <Text style={[styles.buttonText, { color: foreground }]}>{title}</Text>
  </Pressable>;
}
export function Field({ label, ...props }: TextInputProps & { label: string }) {
  return <View style={styles.field}><Text style={styles.label}>{label}</Text><TextInput placeholderTextColor="#9A9087" selectionColor={colors.primary} {...props} accessibilityLabel={props.accessibilityLabel ?? label} style={[styles.input, props.multiline && { minHeight: 96, textAlignVertical: 'top' }, props.style]} /></View>;
}
export function Card({ children, style }: PropsWithChildren<{ style?: ViewStyle }>) { return <View style={[styles.card, style]}>{children}</View>; }
export function Badge({ label, tone = 'muted' }: { label: string; tone?: Tone }) { return <View style={[styles.badge, { backgroundColor: tones[tone].backgroundColor }]}><Text style={[styles.badgeText, { color: tones[tone].color }]}>{label}</Text></View>; }
export function Notice({ children, tone = 'warning' }: PropsWithChildren<{ tone?: Tone }>) { return <View accessibilityRole="alert" style={[styles.notice, { backgroundColor: tones[tone].backgroundColor }]}><Ionicons name={tone === 'success' ? 'checkmark-circle-outline' : 'information-circle-outline'} size={21} color={tones[tone].color} /><Text style={[styles.noticeText, { color: tones[tone].color }]}>{children}</Text></View>; }
export function Screen({ children, refreshing, onRefresh, scroll = true }: PropsWithChildren<{ refreshing?: boolean; onRefresh?: () => void; scroll?: boolean }>) {
  return <SafeAreaView style={styles.safe} edges={['top', 'left', 'right', 'bottom']}><KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>{scroll ? <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" refreshControl={onRefresh ? <RefreshControl refreshing={!!refreshing} onRefresh={onRefresh} tintColor={colors.primary} colors={[colors.primary]} /> : undefined}>{children}</ScrollView> : children}</KeyboardAvoidingView></SafeAreaView>;
}
export function EmptyState({ title, description, icon = 'file-tray-outline' }: { title: string; description: string; icon?: IconName }) { return <View style={styles.empty}><View style={styles.emptyIcon}><Ionicons name={icon} size={30} color={colors.primary} /></View><Text style={styles.emptyTitle}>{title}</Text><Text style={styles.emptyDescription}>{description}</Text></View>; }
export function Brand({ compact }: { compact?: boolean }) { return <View style={styles.brand}><View style={[styles.brandIcon, compact && { width: 32, height: 32, borderRadius: 10 }]}><Ionicons name="flash" color="white" size={compact ? 21 : 28} /></View><Text style={[styles.brandName, compact && { fontSize: 21 }]}>URKU<Text style={{ color: colors.primary }}>Flash</Text></Text></View>; }
export function BackHeader({ title, onBack }: { title: string; onBack: () => void }) { return <View style={styles.backHeader}><Pressable accessibilityLabel="Volver" accessibilityRole="button" onPress={onBack} hitSlop={12} style={styles.backButton}><Ionicons name="arrow-back" size={22} color={colors.text} /></Pressable><Text style={styles.backTitle}>{title}</Text></View>; }
export function SectionHeading({ title, subtitle }: { title: string; subtitle?: string }) { return <View style={{ gap: 4, marginTop: 8 }}><Text style={styles.sectionTitle}>{title}</Text>{subtitle ? <Text style={styles.caption}>{subtitle}</Text> : null}</View>; }
export const commonStyles = StyleSheet.create({ title: { fontSize: 28, fontWeight: '800', color: colors.text, letterSpacing: -0.7 }, subtitle: { fontSize: 15, lineHeight: 23, color: colors.muted }, label: { fontSize: 13, color: colors.muted, fontWeight: '600' }, body: { fontSize: 15, lineHeight: 22, color: colors.text }, row: { flexDirection: 'row', alignItems: 'center', gap: 10 }, between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }, divider: { height: 1, backgroundColor: colors.border, marginVertical: 4 }, caption: { fontSize: 12, color: colors.muted, lineHeight: 18 } });
const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background }, flex: { flex: 1 }, content: { padding: 24, gap: 18, paddingBottom: 40, flexGrow: 1 },
  button: { minHeight: 52, borderRadius: radius.md, paddingHorizontal: 18, paddingVertical: 14, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 8 }, buttonText: { fontSize: 15, fontWeight: '700', textAlign: 'center' },
  field: { gap: 7 }, label: { color: colors.text, fontSize: 13, fontWeight: '600' }, input: { minHeight: 52, backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: radius.md, paddingHorizontal: 16, paddingVertical: 13, color: colors.text, fontSize: 15 },
  card: { padding: 18, gap: 13, borderRadius: 20, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border }, badge: { alignSelf: 'flex-start', paddingHorizontal: 10, paddingVertical: 6, borderRadius: radius.pill }, badgeText: { fontSize: 11, fontWeight: '700' },
  notice: { padding: 14, borderRadius: radius.md, flexDirection: 'row', alignItems: 'flex-start', gap: 9 }, noticeText: { flex: 1, fontSize: 13, lineHeight: 20 },
  empty: { alignItems: 'center', gap: 10, paddingVertical: 36, paddingHorizontal: 20 }, emptyIcon: { width: 62, height: 62, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.paleRed, borderRadius: 22, marginBottom: 4 }, emptyTitle: { fontSize: 17, fontWeight: '700', color: colors.text, textAlign: 'center' }, emptyDescription: { color: colors.muted, fontSize: 14, lineHeight: 22, textAlign: 'center' },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 10 }, brandIcon: { width: 44, height: 44, borderRadius: 14, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' }, brandName: { fontSize: 28, fontWeight: '900', letterSpacing: -0.8, color: colors.text },
  backHeader: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 8 }, backButton: { width: 40, height: 40, backgroundColor: colors.surface, borderRadius: 14, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' }, backTitle: { fontSize: 19, fontWeight: '700', color: colors.text, flex: 1 }, sectionTitle: { fontSize: 19, fontWeight: '800', color: colors.text, letterSpacing: -0.3 }, caption: { color: colors.muted, fontSize: 13, lineHeight: 20 },
});
