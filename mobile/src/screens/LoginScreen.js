import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  Image,
  SafeAreaView,
  StatusBar,
  ScrollView,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useAuth } from '../context/AuthContext';
import { BRAND_DARK, BRAND_LIGHT, WHITE, PLACEHOLDER_GRAY, DIVIDER_GRAY } from '../constants/brandColors';

export default function LoginScreen({ navigation }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [error, setError] = useState('');

  const { login, isLoading } = useAuth();
  const navigationRef = useNavigation();

  const handleLogin = async () => {
    setError('');
    const trimmedEmail = email.trim();
    if (!trimmedEmail.includes('@')) {
      setError('Please enter a valid email address');
      return;
    }
    if (!password || password.length < 6) {
      setError('Password must be at least 6 characters');
      return;
    }

    const success = await login({ email: trimmedEmail, password });
    if (success) {
      navigationRef.replace('Dashboard');
    }
  };

  const handleForgotPassword = () => {
    navigationRef.navigate('ForgotPassword');
  };

  const handleRegister = () => {
    navigationRef.navigate('Registration');
  };

  const togglePasswordVisibility = () => {
    setPasswordVisible((prev) => !prev);
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar barStyle="dark-content" backgroundColor={BRAND_LIGHT} />
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.keyboardView}
      >
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
          <View style={styles.card}>
            <View style={styles.headerRow}>
              <Image source={require('../../assets/telfay-logo.png')} style={styles.logo} resizeMode="contain" />
              <Text style={styles.brandName}>Telfay</Text>
            </View>
            <View style={styles.divider} />
            <View style={styles.headerContent}>
              <Text style={styles.eyebrow}>FLEET OPERATIONS WORKSPACE</Text>
              <Text style={styles.heading}>Welcome back.</Text>
              <Text style={styles.subtitle}>Sign in to continue to your Telfay dashboard.</Text>
            </View>

            <View style={styles.formGroup}>
              <Text style={styles.inputLabel}>Email</Text>
              <TextInput
                autoCapitalize="none"
                autoComplete="email"
                autoCorrect={false}
                placeholder="you@company.com"
                value={email}
                onChangeText={setEmail}
                keyboardType="email-address"
                style={styles.input}
              />
            </View>

            <View style={styles.formGroup}>
              <View style={styles.passwordInputContainer}>
                <TextInput
                  autoComplete="current-password"
                  autoCorrect={false}
                  placeholder="Password"
                  value={password}
                  onChangeText={setPassword}
                  secureTextEntry={!passwordVisible}
                  style={styles.input}
                />
                <TouchableOpacity
                  style={styles.passwordToggle}
                  onPress={togglePasswordVisibility}
                >
                  <Text style={styles.passwordToggleText}>
                    {passwordVisible ? 'Hide' : 'Show'}
                  </Text>
                </TouchableOpacity>
              </View>
              <TouchableOpacity
                style={styles.forgotLink}
                onPress={handleForgotPassword}
              >
                <Text style={styles.forgotLinkText}>Forgot Password?</Text>
              </TouchableOpacity>
            </View>

            {error && (
              <View style={styles.errorContainer}>
                <Text style={styles.errorText}>{error}</Text>
              </View>
            )}

            <TouchableOpacity
              style={styles.button}
              onPress={handleLogin}
              disabled={isLoading}
              activeOpacity={0.8}
            >
              <Text style={styles.buttonText}>
                {isLoading ? 'Signing in…' : 'Sign in'}
              </Text>
            </TouchableOpacity>

            <View style={styles.footerRow}>
              <Text style={styles.footerText}>New to Telfay?</Text>
              <TouchableOpacity style={styles.footerLink} onPress={handleRegister}>
                <Text style={styles.footerLinkText}>Create an account</Text>
              </TouchableOpacity>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#F3F3F9' },
  keyboardView: { flex: 1 },
  scrollContent: { flexGrow: 1, justifyContent: 'center', paddingHorizontal: 24 },
  card: {
    backgroundColor: WHITE,
    borderWidth: 1,
    borderColor: DIVIDER_GRAY,
    borderRadius: 16,
    padding: 32,
    alignSelf: 'center',
    width: '100%',
    maxWidth: 420,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 4,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
  },
  logo: { width: 40, height: 40 },
  brandName: {
    color: BRAND_DARK,
    fontSize: 20,
    fontWeight: '800',
    marginLeft: 8,
    letterSpacing: -0.5,
  },
  divider: { height: 1, backgroundColor: DIVIDER_GRAY, marginBottom: 24 },
  headerContent: { marginBottom: 24 },
  eyebrow: {
    color: '#6B7280',
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 1,
    marginBottom: 8,
  },
  heading: {
    color: '#111827',
    fontSize: 32,
    fontWeight: '600',
    marginBottom: 8,
    fontFamily: 'Georgia',
  },
  subtitle: {
    color: PLACEHOLDER_GRAY,
    fontSize: 15,
    marginBottom: 24,
    lineHeight: 22,
  },
  formGroup: { marginBottom: 16 },
  inputLabel: {
    color: '#111827',
    fontSize: 13,
    fontWeight: '600',
    marginBottom: 8,
  },
  input: {
    borderWidth: 1,
    borderColor: '#CCD0D6',
    borderRadius: 10,
    padding: 14,
    fontSize: 16,
    backgroundColor: WHITE,
    color: '#111827',
  },
  passwordInputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#CCD0D6',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 13,
    backgroundColor: WHITE,
  },
  passwordToggle: { padding: 8 },
  passwordToggleText: {
    color: BRAND_DARK,
    fontSize: 13,
    fontWeight: '600',
  },
  forgotLink: { marginTop: 8, alignSelf: 'flex-end' },
  forgotLinkText: {
    color: BRAND_DARK,
    fontSize: 13,
    fontWeight: '600',
  },
  errorContainer: { marginBottom: 12 },
  errorText: { color: '#DC2626', fontSize: 13, textAlign: 'center' },
  button: {
    marginTop: 4,
    backgroundColor: BRAND_DARK,
    borderRadius: 10,
    padding: 14,
    alignItems: 'center',
  },
  buttonText: { color: WHITE, fontSize: 16, fontWeight: '700' },
  footerRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 20,
  },
  footerText: { color: PLACEHOLDER_GRAY, fontSize: 14 },
  footerLink: { marginLeft: 4 },
  footerLinkText: {
    color: BRAND_DARK,
    fontSize: 14,
    fontWeight: '700',
  },
});
