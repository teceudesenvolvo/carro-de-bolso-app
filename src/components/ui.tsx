import { PropsWithChildren } from 'react';
import { ActivityIndicator, Image, ImageStyle, Pressable, StyleProp, StyleSheet, Text, TextProps, TextStyle, View, ViewStyle } from 'react-native';
import { ArrowLeft } from 'lucide-react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { colors, radius, spacing, type } from '@/theme';

export function Label({ children, style, numberOfLines, accessibilityRole, accessibilityLiveRegion }: PropsWithChildren<Pick<TextProps, 'style' | 'numberOfLines' | 'accessibilityRole' | 'accessibilityLiveRegion'>>) {
  return <Text selectable numberOfLines={numberOfLines} accessibilityRole={accessibilityRole} accessibilityLiveRegion={accessibilityLiveRegion} style={[styles.text, style]}>{children}</Text>;
}
export function Surface({ children, style, onPress }: PropsWithChildren<{ style?: StyleProp<ViewStyle>; onPress?: () => void }>) {
  const body = <View style={[styles.surface, style]}>{children}</View>;
  return onPress ? <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => pressed ? { opacity: 0.86 } : undefined}>{body}</Pressable> : body;
}
export function Button({ title, onPress, icon, secondary = false, loading = false, style }: { title: string; onPress: () => void; icon?: React.ReactNode; secondary?: boolean; loading?: boolean; style?: StyleProp<ViewStyle> }) {
  return <Pressable accessibilityRole="button" onPress={onPress} disabled={loading} style={({ pressed }) => [styles.button, secondary && styles.buttonSecondary, { opacity: pressed ? 0.82 : 1 }, style]}>{loading ? <ActivityIndicator color={colors.highlight} /> : <>{icon}{<Label style={[styles.buttonText, secondary && { color: colors.highlight }]}>{title}</Label>}</>}</Pressable>;
}
export function BackButton({ onPress, style }: { onPress: () => void; style?: StyleProp<ViewStyle> }) {
  return <Pressable
    accessibilityRole="button"
    accessibilityLabel="Voltar"
    hitSlop={8}
    onPress={onPress}
    style={({ pressed }) => [styles.backButton, pressed && styles.backButtonPressed, style]}
  >
    <ArrowLeft size={20} color={colors.highlight} strokeWidth={2} />
  </Pressable>;
}
export function PageHeader({ onBack, eyebrow, title, subtitle, titleStyle, subtitleStyle }: {
  onBack: () => void;
  eyebrow?: string;
  title: string;
  subtitle?: string;
  titleStyle?: StyleProp<TextStyle>;
  subtitleStyle?: StyleProp<TextStyle>;
}) {
  return <View style={styles.pageHeader}>
    <View style={styles.pageHeaderRow}>
      <BackButton onPress={onBack} style={styles.pageBackButton} />
      <View style={styles.pageHeaderCopy}>
        {eyebrow ? <Label style={styles.pageEyebrow}>{eyebrow}</Label> : null}
        <Label style={[styles.pageTitle, titleStyle]}>{title}</Label>
      </View>
    </View>
    {subtitle ? <Label style={[styles.pageSubtitle, subtitleStyle]}>{subtitle}</Label> : null}
  </View>;
}
export function SectionTitle({ title, action, onAction }: { title: string; action?: string; onAction?: () => void }) {
  return <View style={styles.sectionTitle}><Label style={styles.sectionText}>{title}</Label>{action && <Pressable accessibilityRole="button" onPress={onAction}><Label style={styles.actionText}>{action}</Label></Pressable>}</View>;
}
export function Photo({ uri, style }: { uri: string; style?: StyleProp<ImageStyle | ViewStyle> }) {
  return <Image source={{ uri }} resizeMode="cover" style={style as StyleProp<ImageStyle>} onError={() => undefined} />;
}
export function Backdrop({ children, style }: PropsWithChildren<{ style?: StyleProp<ViewStyle> }>) {
  return <LinearGradient colors={[colors.background, '#0A2118', colors.background]} style={[{ flex: 1 }, style]}>{children}</LinearGradient>;
}
const styles = StyleSheet.create({ text: { color: colors.text, fontSize: type.body, fontWeight: '400' }, surface: { backgroundColor: colors.glass, borderColor: colors.border, borderWidth: 1, borderRadius: radius.lg, borderCurve: 'continuous', padding: spacing.md }, button: { minHeight: 50, borderRadius: radius.md, borderCurve: 'continuous', backgroundColor: colors.primary, paddingHorizontal: spacing.lg, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm }, buttonSecondary: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border }, buttonText: { fontSize: type.body, fontWeight: '700' }, backButton: { width: 44, height: 44, borderRadius: 22, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center', marginBottom: -6 }, backButtonPressed: { opacity: 0.72, backgroundColor: colors.glass }, pageHeader: { gap: 10 }, pageHeaderRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 }, pageBackButton: { flexShrink: 0, marginBottom: 0 }, pageHeaderCopy: { flex: 1, minWidth: 0, gap: 3, paddingTop: 1 }, pageEyebrow: { color: colors.highlight, fontSize: 9, letterSpacing: 1.4, fontWeight: '800' }, pageTitle: { fontSize: 25, lineHeight: 30, fontWeight: '800', letterSpacing: -0.6 }, pageSubtitle: { color: colors.muted, fontSize: 12, lineHeight: 18 }, sectionTitle: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing.md }, sectionText: { fontSize: type.title, fontWeight: '700', letterSpacing: -0.3 }, actionText: { color: colors.highlight, fontSize: type.small, fontWeight: '600' } });
