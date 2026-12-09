import { useState } from 'react';
import { ImageBackground, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { ArrowRight, Check, ChevronRight, CircleDollarSign, ShieldCheck, Wrench } from 'lucide-react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Button, Label } from '@/components/ui';
import { useAppStore } from '@/stores/app-store';
import { colors, radius, spacing } from '@/theme';

const slides = [
  { eyebrow: 'SEU CARRO, MAIS SIMPLES', title: 'Tudo do seu carro.\nEm um só lugar.', subtitle: 'Cuide do seu veículo com clareza e tranquilidade.', icon: ShieldCheck, photo: 'https://images.unsplash.com/photo-1503376780353-7e6692767b70?auto=format&fit=crop&w=1200&q=90' },
  { eyebrow: 'CUIDADO EM DIA', title: 'Acompanhe cada\ndetalhe da garagem.', subtitle: 'Organize manutenções, documentos e despesas sem complicação.', icon: Wrench, photo: 'https://images.unsplash.com/photo-1486262715619-67b85e0b08d3?auto=format&fit=crop&w=1200&q=90' },
  { eyebrow: 'MAIS CONTROLE', title: 'Decisões melhores\npara o seu bolso.', subtitle: 'Ferramentas úteis para entender os custos e fazer bons planos.', icon: CircleDollarSign, photo: 'https://images.unsplash.com/photo-1464822759023-fed622ff2c3b?auto=format&fit=crop&w=1200&q=90' },
];
export default function OnboardingScreen() {
  const [step, setStep] = useState(0); const slide = slides[step]; const Icon = slide.icon; const finish = useAppStore((s) => s.completeOnboarding);
  function next() { if (step < slides.length - 1) setStep(step + 1); else { finish(); router.replace('/auth'); } }
  return <View style={styles.root}>
    <ImageBackground source={{ uri: slide.photo }} style={StyleSheet.absoluteFill}>
      <LinearGradient colors={['rgba(4,17,11,0.06)', 'rgba(4,17,11,0.62)', '#071A12']} locations={[0, 0.45, 0.78]} style={StyleSheet.absoluteFill} />
    </ImageBackground>
    <View style={styles.top}><View style={styles.logo}><View style={styles.mark}><Icon color={colors.background} size={17} strokeWidth={2.8} /></View><View style={styles.wordmark}><Label style={styles.brand}>carro</Label><Label style={styles.brandAccent}>de</Label><Label style={styles.brand}>bolso</Label></View></View><Pressable accessibilityRole="button" onPress={() => { finish(); router.replace('/auth'); }}><Label style={styles.skip}>Pular</Label></Pressable></View>
    <View style={styles.content}><Label style={styles.eyebrow}>{slide.eyebrow}</Label><Label style={styles.title}>{slide.title}</Label><Label style={styles.subtitle}>{slide.subtitle}</Label><View style={styles.features}><View style={styles.feature}><Check color={colors.highlight} size={15} /><Label style={styles.featureText}>Gratuito para motoristas</Label></View><View style={styles.feature}><Check color={colors.highlight} size={15} /><Label style={styles.featureText}>Seus dados, sob seu controle</Label></View></View>
      <View style={styles.footer}><View style={styles.dots}>{slides.map((_, i) => <View key={i} style={[styles.dot, step === i && styles.dotActive]} />)}</View><Button title={step === slides.length - 1 ? 'Começar agora' : 'Continuar'} icon={<ArrowRight size={18} color={colors.background} />} onPress={next} style={styles.cta} /></View>
      <Label style={styles.disclaimer}>Sua jornada com o carro começa aqui.</Label>
    </View>
  </View>;
}
const styles = StyleSheet.create({ root: { flex: 1, backgroundColor: colors.background }, top: { paddingTop: 62, paddingHorizontal: spacing.lg, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, logo: { flexDirection: 'row', alignItems: 'center', gap: 9 }, mark: { backgroundColor: colors.highlight, width: 29, height: 29, borderRadius: 10, alignItems: 'center', justifyContent: 'center' }, wordmark: { flexDirection: 'row' }, brand: { fontWeight: '800', fontSize: 16, letterSpacing: -0.4 }, brandAccent: { fontWeight: '800', fontSize: 16, letterSpacing: -0.4, color: colors.highlight }, skip: { fontSize: 14, color: 'rgba(242,248,244,0.8)' }, content: { flex: 1, justifyContent: 'flex-end', paddingHorizontal: spacing.lg, paddingBottom: spacing.lg }, eyebrow: { color: colors.highlight, fontSize: 11, letterSpacing: 2.2, fontWeight: '700', marginBottom: 14 }, title: { fontSize: 40, lineHeight: 46, fontWeight: '700', letterSpacing: -1.5, color: colors.text }, subtitle: { color: 'rgba(242,248,244,0.76)', fontSize: 16, lineHeight: 24, marginTop: 12, maxWidth: 320 }, features: { gap: 11, marginTop: 24 }, feature: { flexDirection: 'row', alignItems: 'center', gap: 9 }, featureText: { color: 'rgba(242,248,244,0.86)', fontSize: 13 }, footer: { marginTop: 42, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, dots: { flexDirection: 'row', gap: 6 }, dot: { width: 6, height: 6, borderRadius: 6, backgroundColor: 'rgba(242,248,244,0.35)' }, dotActive: { width: 22, backgroundColor: colors.highlight }, cta: { flex: 0, minWidth: 176 }, disclaimer: { textAlign: 'center', color: colors.muted, fontSize: 11, marginTop: 19 } });
