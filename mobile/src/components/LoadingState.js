import React from 'react';
import { View, Text, ActivityIndicator, StyleSheet } from 'react-native';
import { BRAND_DARK, TEXT_SECONDARY, BRAND_LIGHT } from '../constants/brandColors';

export default function LoadingState({ message }) {
  return (
    <View style={styles.container}>
      <ActivityIndicator size="large" color={BRAND_DARK} />
      <Text style={styles.message}>{message || 'Loading…'}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: BRAND_LIGHT,
    padding: 24,
  },
  message: {
    marginTop: 12,
    color: TEXT_SECONDARY,
    fontSize: 14,
    textAlign: 'center',
  },
});
