import React from 'react';
import { View, Text, TouchableOpacity, ActivityIndicator, StyleSheet } from 'react-native';
import { BRAND_DARK, WHITE, TEXT_SECONDARY } from '../constants/brandColors';

export default function ErrorState({ message, onRetry, isRetrying }) {
  return (
    <View style={styles.container}>
      <Text style={styles.message}>{message || 'Something went wrong.'}</Text>
      {onRetry && (
        <TouchableOpacity
          style={styles.button}
          onPress={onRetry}
          disabled={isRetrying}
          activeOpacity={0.8}
        >
          {isRetrying ? (
            <ActivityIndicator size="small" color={WHITE} style={styles.spinner} />
          ) : (
            <Text style={styles.buttonText}>Retry</Text>
          )}
        </TouchableOpacity>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  message: {
    color: TEXT_SECONDARY,
    fontSize: 14,
    textAlign: 'center',
    marginBottom: 16,
  },
  button: {
    backgroundColor: BRAND_DARK,
    borderRadius: 8,
    paddingVertical: 10,
    paddingHorizontal: 20,
    alignItems: 'center',
  },
  buttonText: {
    color: WHITE,
    fontSize: 14,
    fontWeight: '700',
  },
  spinner: {
    marginRight: 6,
  },
});
