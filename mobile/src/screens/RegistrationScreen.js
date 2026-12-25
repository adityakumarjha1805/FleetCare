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

export default function RegistrationScreen({ navigation }) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [confirmPasswordVisible, setConfirmPasswordVisible] = useState(false);
  const [error, setError] = useState('');

  const { register, isLoading } = useAuth();
  const navigationRef = useNavigation();

  const handleBack = () => navigationRef.goBack();

  const handleRegister = async () => {
    setError('');
    if (!name.trim()) {
      setError('Full name is required');
      return;
    }
    if (!email.trim() || !email.includes('@')) {
      setError('Please enter a valid email address');
      return;
    }
    if (!password || password.length < 6) {
      setError('Password must be at least 6 characters');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match');
      return;
    }

    const success = await register({
      name: name.trim(),
      email: email.trim(),
      password,
    });
    if (success) {
      navigationRef.replace('Dashboard');
    }
  };

  const togglePasswordVisibility = () => {
    setPasswordVisible((prev) => !prev);
  };

  const toggleConfirmPasswordVisibility = () => {
    setConfirmPasswordVisible((prev) => !prev);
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
              <TouchableOpacity style={styles.backButton} onPress={handleBack}>
                <Text style={styles.backButtonText}>←</Text>
              </TouchableOpacity>
              <Image source={require('../../assets/telfay-logo.png')} style={styles.logo} resizeMode="contain" />
              <Text style={styles.brandName}>Telfay</Text>
            </View>
            <View style={styles.divider} />
            <View style={styles.headerContent}>
              <Text style={styles.eyebrow}>FLEET OPERATIONS WORKSPACE</Text>
              <Text style={styles.heading}>Create your account.</Text>
              <Text style={styles.subtitle}>
                Set up your Telfay account to manage your vehicles.
              </Text>
            </View>

            <View style={styles.formGroup}>
              <Text style={styles.inputLabel}>Full name</Text>
              <TextInput
                autoCapitalize="words"
                autoComplete="name"
                autoCorrect={false}
                placeholder="John Doe"
                value={name}
                onChangeText={setName}
                style={styles.input}
              />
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
                  autoComplete="new-password"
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
            </View>

            <View style={styles.formGroup}>
              <View style={styles.passwordInputContainer}>
                <TextInput
                  autoComplete="new-password"
                  autoCorrect={false}
                  placeholder="Confirm password"
                  value={confirmPassword}
                  onChangeText={setConfirmPassword}
                  secureTextEntry={!confirmPasswordVisible}
                  style={styles.input}
                />
                <TouchableOpacity
                  style={styles.passwordToggle}
                  onPress={toggleConfirmPasswordVisibility}
                >
                  <Text style={styles.passwordToggleText}>
                    {confirmPasswordVisible ? 'Hide' : 'Show'}
                  </Text>
                </TouchableOpacity>
              </View>
              <View style={styles.passwordHint}>
                <Text style={styles.passwordHintText}>• 6+ characters</Text>
              </View>
            </View>

            {error && (
              <View style={styles.errorContainer}>
                <Text style={styles.errorText}>{error}</Text>
              </View>
            )}

            <TouchableOpacity
              style={styles.button}
              onPress={handleRegister}
              disabled={isLoading}
              activeOpacity={0.8}
            >
              <Text style={styles.buttonText}>
                {isLoading ? 'Creating account…' : 'Create account'}
              </Text>
            </TouchableOpacity>

            <View style={styles.footerRow}>
              <Text style={styles.footerText}>Already have an account?</Text>
              <TouchableOpacity style={styles.footerLink} onPress={handleBack}>
                <Text style={styles.footerLinkText}>Sign in</Text>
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
  backButton: { padding: 4 },
  backButtonText: { color: BRAND_DARK, fontSize: 24 },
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
  passwordHint: { marginTop: 4 },
  passwordHintText: { color: PLACEHOLDER_GRAY, fontSize: 12 },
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
