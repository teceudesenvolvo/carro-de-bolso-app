import { useEffect, useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { ArrowLeft, ArrowRight, CarFront, Mail, Phone, ShieldCheck, UserRound } from 'lucide-react-native';
import { FontAwesome } from '@expo/vector-icons';
import { createUserWithEmailAndPassword, GoogleAuthProvider, sendPasswordResetEmail, signInWithCredential, signInWithEmailAndPassword, updateProfile } from 'firebase/auth';
import { useIdTokenAuthRequest } from 'expo-auth-session/providers/google';
import * as WebBrowser from 'expo-web-browser';
import { Button, Label, Surface } from '@/components/ui';
import { auth } from '@/config/firebase';
import { ensureUserProfile, updateUserContact } from '@/features/data/firestore-data';
import { colors, radius, spacing } from '@/theme';

WebBrowser.maybeCompleteAuthSession();
const googleWebClientId = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID;
const googleIosClientId = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID;
const googleAndroidClientId = process.env.EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID;
const googleIosRedirectUri = googleIosClientId
  ? `com.googleusercontent.apps.${googleIosClientId.split('.')[0]}:/oauthredirect`
  : undefined;

export default function AuthScreen() {
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [request, response, promptAsync] = useIdTokenAuthRequest({
    webClientId: googleWebClientId,
    iosClientId: googleIosClientId,
    androidClientId: googleAndroidClientId,
    scopes: ['openid', 'profile', 'email'],
  }, {
    native: Platform.OS === 'ios' ? googleIosRedirectUri : undefined,
  });

  useEffect(() => {
    if (response?.type !== 'success') return;
    const idToken = response.authentication?.idToken ?? ('params' in response && typeof response.params?.id_token === 'string' ? response.params.id_token : undefined);
    if (!idToken || !auth) { setFormError('O Google não retornou uma credencial válida.'); return; }
    setSubmitting(true);
    void signInWithCredential(auth, GoogleAuthProvider.credential(idToken))
      .then(({ user }) => ensureUserProfile(user))
      .then(() => router.replace('/(tabs)'))
      .catch((error: unknown) => setFormError(authErrorMessage(error)))
      .finally(() => setSubmitting(false));
  }, [response]);

  async function submit() {
    setFormError('');
    if (!auth) { setFormError('Firebase não configurado. Confira o arquivo .env e reinicie o Expo.'); return; }
    if (!/^\S+@\S+\.\S+$/.test(email.trim()) || password.length < 6) {
      setFormError('Informe um e-mail válido e uma senha com pelo menos 6 caracteres.'); return;
    }
    if (mode === 'signup' && name.trim().length < 2) { setFormError('Informe seu nome.'); return; }
    const phoneDigits = phone.replace(/\D/g, '');
    if (mode === 'signup' && (phoneDigits.length < 10 || phoneDigits.length > 13)) { setFormError('Informe um telefone válido com DDD.'); return; }
    setSubmitting(true);
    try {
      if (mode === 'signup') {
        const credential = await createUserWithEmailAndPassword(auth, email.trim(), password);
        await updateProfile(credential.user, { displayName: name.trim() });
        await ensureUserProfile(credential.user);
        await updateUserContact(credential.user.uid, phoneDigits);
        router.replace('/vehicle/new?onboarding=1');
        return;
      } else {
        const credential = await signInWithEmailAndPassword(auth, email.trim(), password);
        await ensureUserProfile(credential.user);
      }
      router.replace('/(tabs)');
    } catch (error) {
      setFormError(authErrorMessage(error));
    } finally { setSubmitting(false); }
  }

  async function resetPassword() {
    if (!auth) { setFormError('Firebase não configurado.'); return; }
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) { setFormError('Informe seu e-mail para receber o link de redefinição.'); return; }
    try { await sendPasswordResetEmail(auth, email.trim()); Alert.alert('Confira seu e-mail', 'Enviamos um link para redefinir sua senha.'); }
    catch (error) { setFormError(authErrorMessage(error)); }
  }

  async function signInGoogle() {
    setFormError('');
    const supported = Platform.OS === 'web' ? googleWebClientId : Platform.OS === 'ios' ? googleIosClientId : googleAndroidClientId;
    if (!supported) { setFormError(`Falta o OAuth Client ID do Google para ${Platform.OS === 'ios' ? 'iOS' : Platform.OS === 'android' ? 'Android' : 'Web'}.`); return; }
    if (!request) { setFormError('O login Google ainda está sendo preparado. Tente novamente.'); return; }
    setSubmitting(true);
    try { const result = await promptAsync(); if (result.type !== 'success') setSubmitting(false); }
    catch (error) { setFormError(authErrorMessage(error)); setSubmitting(false); }
  }

  return <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.root}><ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
    <Pressable accessibilityRole="button" accessibilityLabel="Voltar" onPress={() => router.back()} style={styles.back}><ArrowLeft size={20} color={colors.text} /></Pressable>
    <View style={styles.brandMark}><CarFront size={25} color={colors.background} strokeWidth={2.5} /></View><Label style={styles.eyebrow}>CARRO DE BOLSO</Label><Label style={styles.title}>{mode === 'login' ? 'Bom ter você\nde volta.' : 'Sua vida com o carro, mais simples.'}</Label><Label style={styles.subtitle}>{mode === 'login' ? 'Entre para continuar de onde parou.' : 'Crie sua conta para salvar sua garagem e seus gastos.'}</Label>
    {mode === 'signup' ? <Label style={styles.step}>ETAPA 1 DE 2 · SUA CONTA</Label> : null}
    <Surface style={styles.form}>{mode === 'signup' && <>
      <Field icon={<UserRound size={17} color={colors.muted} />} placeholder="Seu nome completo" value={name} onChangeText={setName} autoCapitalize="words" autoComplete="name" />
      <Field icon={<Phone size={17} color={colors.muted} />} placeholder="Telefone com DDD" value={phone} onChangeText={(value) => { setPhone(value); setFormError(''); }} keyboardType="phone-pad" autoComplete="tel" />
    </>}
      <Field icon={<Mail size={17} color={colors.muted} />} placeholder="Seu e-mail" value={email} onChangeText={(value) => { setEmail(value); setFormError(''); }} keyboardType="email-address" autoCapitalize="none" autoComplete="email" />
      <Field icon={<ShieldCheck size={17} color={colors.muted} />} placeholder="Sua senha" value={password} onChangeText={(value) => { setPassword(value); setFormError(''); }} secureTextEntry autoComplete={mode === 'login' ? 'password' : 'new-password'} />
      {formError ? <Label accessibilityRole="alert" style={styles.formError}>{formError}</Label> : null}
      {mode === 'login' ? <Pressable accessibilityRole="button" onPress={() => { void resetPassword(); }} style={styles.forgot}><Label style={styles.forgotText}>Esqueci minha senha</Label></Pressable> : null}
      <Button title={submitting ? 'Aguarde…' : mode === 'login' ? 'Entrar' : 'Criar minha conta'} icon={<ArrowRight size={17} color={colors.background} />} onPress={() => { void submit(); }} loading={submitting} />
      {mode === 'login' ? <>
        <View style={styles.divider}><View style={styles.line} /><Label style={styles.or}>ou continue com</Label><View style={styles.line} /></View>
        <Button title="Google" icon={<FontAwesome name="google" size={17} color="#4285F4" />} secondary onPress={() => { void signInGoogle(); }} loading={submitting} />
      </> : null}
    </Surface>
    <View style={styles.switchRow}><Label style={styles.switchText}>{mode === 'login' ? 'Ainda não tem conta?' : 'Já tem uma conta?'}</Label><Pressable accessibilityRole="button" onPress={() => { setMode(mode === 'login' ? 'signup' : 'login'); setFormError(''); }}><Label style={styles.switchLink}>{mode === 'login' ? ' Criar conta' : ' Entrar'}</Label></Pressable></View>
    <Label style={styles.legal}>Seus veículos e despesas ficam vinculados à sua conta.</Label>
  </ScrollView></KeyboardAvoidingView>;
}

function authErrorMessage(error: unknown): string {
  const code = typeof error === 'object' && error && 'code' in error ? String(error.code) : '';
  const messages: Record<string, string> = {
    'auth/email-already-in-use': 'Já existe uma conta com este e-mail. Entre ou recupere sua senha.',
    'auth/invalid-email': 'O e-mail informado não é válido.',
    'auth/invalid-credential': 'E-mail ou senha incorretos.',
    'auth/user-not-found': 'Não encontramos uma conta com este e-mail.',
    'auth/wrong-password': 'Senha incorreta. Tente novamente ou redefina sua senha.',
    'auth/weak-password': 'Escolha uma senha com pelo menos 6 caracteres.',
    'auth/network-request-failed': 'Sem conexão. Verifique sua internet e tente novamente.',
    'auth/operation-not-allowed': 'Este método de login ainda não está ativado no Firebase.',
    'auth/account-exists-with-different-credential': 'Este e-mail já usa outro método de login.',
  };
  return messages[code] ?? (error instanceof Error ? error.message : 'Não foi possível autenticar. Tente novamente.');
}

function Field(props: React.ComponentProps<typeof TextInput> & { icon: React.ReactNode }) { const { icon, ...inputProps } = props; return <View style={styles.field}>{icon}<TextInput placeholderTextColor={colors.muted} style={styles.input} {...inputProps} /></View>; }
const styles = StyleSheet.create({ root: { flex: 1, backgroundColor: colors.background }, content: { padding: spacing.lg, paddingTop: 56, paddingBottom: 32 }, back: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center', marginBottom: 30 }, brandMark: { width: 48, height: 48, borderRadius: 16, backgroundColor: colors.highlight, alignItems: 'center', justifyContent: 'center', marginBottom: 15 }, eyebrow: { fontSize: 10, fontWeight: '800', letterSpacing: 2.1, color: colors.highlight }, title: { color: colors.text, fontSize: 34, lineHeight: 40, fontWeight: '700', letterSpacing: -1.15, marginTop: 10 }, subtitle: { color: colors.muted, fontSize: 14, marginTop: 9 }, step: { color: colors.highlight, fontSize: 10, fontWeight: '800', letterSpacing: 1.1, marginTop: 20 }, form: { marginTop: 29, gap: 12 }, field: { minHeight: 53, borderRadius: radius.md, backgroundColor: colors.background2, borderWidth: 1, borderColor: colors.border, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 15 }, input: { flex: 1, color: colors.text, minHeight: 50, fontSize: 14 }, formError: { color: colors.red, fontSize: 12, lineHeight: 18 }, forgot: { alignSelf: 'flex-end', paddingVertical: 4 }, forgotText: { color: colors.highlight, fontSize: 12, fontWeight: '600' }, divider: { flexDirection: 'row', alignItems: 'center', gap: 11, marginVertical: 3 }, line: { height: 1, flex: 1, backgroundColor: colors.border }, or: { color: colors.muted, fontSize: 11 }, switchRow: { marginTop: 22, flexDirection: 'row', justifyContent: 'center' }, switchText: { color: colors.muted, fontSize: 13 }, switchLink: { color: colors.highlight, fontSize: 13, fontWeight: '700' }, legal: { marginTop: 23, color: colors.muted, fontSize: 10, lineHeight: 15, textAlign: 'center' } });
