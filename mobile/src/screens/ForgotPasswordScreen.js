import React, { useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet } from 'react-native';
import { useNavigation } from '@react-navigation/native';

export default function ForgotPasswordScreen({ navigation }) {
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const handleSubmit = async () => {
    setIsLoading(true);
    const trimmedEmail = email.trim();
    if (!trimmedEmail.includes('@')) {
      setError('Please enter a valid email address');
      setIsLoading(false);
      return;
    }
    // backend password-reset endpoint
    try {
      const response = await fetch('\\/api\\/auth\\/request-reset', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: trimmedEmail })
      });
      const data = await response.json();
      setIsLoading(false);
      if (response.ok) {
        setError('A password reset link has been sent to your email.');
      } else {
        setError(data.message || 'Failed to send reset email.');
      }
    } catch (error) {
      setIsLoading(false);
      setError('Network error. Please try again.');
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.headerView}>
        <Text style={styles.backButton} onPress={() => navigation.goBack()}>←</Text>
        <Text style={styles.title}>Forgot Password</Text>
      </View>
      <View style={styles.container}>
        <Text style={styles.instruction}>Enter your email address to receive a reset link.</Text>
        <View style={styles.inputGroup}>
          <TextInput
            placeholder="Email address"
            value={email}
            onChangeText={setEmail}
            keyboardType="email-address"
            autoCapitalize='none'
            style={styles.input}
          />
        </View>
        <View style={styles.messageGroup}>
          {error ? <Text style={styles.errorText}>{error}</Text> : null}
        </View>
        <View style={styles.buttonGroup}>
          {isLoading ? (
            <Text style={styles.loadingText}>Sending reset link...</Text>
          ) : (
            <TouchableOpacity style={styles.button} onPress={handleSubmit}>
              <Text style={styles.buttonText}>Send reset link</Text>
            </TouchableOpacity>
          )}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#E6F4FE' },
  headerView: { padding: 20, borderBottomWidth: 1, borderColor: '#E5E5E5' },
  backButton: { color: '#00376C', fontSize: 24 },
  title: { color: '#00376C', fontSize: 24, fontWeight: 'bold', textAlign: 'center', marginBottom: 20 },
  container: { padding: 20 },
  instruction: { color: '#6B7280', fontSize: 16, marginBottom: 20, textAlign: 'center' },
  inputGroup: { marginBottom: 15 },
  input: { borderWidth: 1, borderColor: '#CCD0D6', borderRadius: 8, padding: 12, fontSize: 16 },
  messageGroup: { marginBottom: 15 },
  errorText: { color: '#DC2626', fontSize: 14 },
  buttonGroup: { marginTop: 20, justifyContent: 'center' },
  button: { width: '100%', padding: 12, borderRadius: 8 },
  buttonText: { color: '#FFFFFF', fontSize: 16, fontWeight: 'bold' },
  loadingText: { color: '#6B7280', fontSize: 14 },
});
