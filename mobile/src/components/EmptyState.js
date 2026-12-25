import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { TEXT_SECONDARY } from '../constants/brandColors';

export default function EmptyState({ title, message }) {
  return (
    <View style={styles.container}>
      <Text style={styles.title}>{title || 'No data available'}</Text>
      <Text style={styles.message}>{message || ''}</Text>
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
  title: {
    color: TEXT_SECONDARY,
    fontSize: 16,
    fontWeight: '600',
    marginBottom: 6,
    textAlign: 'center',
  },
  message: {
    color: TEXT_SECONDARY,
    fontSize: 13,
    textAlign: 'center',
  },
});
