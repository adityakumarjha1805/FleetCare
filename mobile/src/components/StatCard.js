import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { WHITE, TEXT_PRIMARY, TEXT_SECONDARY, CARD_BORDER } from '../constants/brandColors';

export default function StatCard({ title, value, statusColor }) {
  return (
    <View style={[styles.card, statusColor && { borderLeftWidth: 4, borderLeftColor: statusColor }]}>
      <Text style={styles.title}>{title}</Text>
      <Text style={styles.value}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: WHITE,
    borderWidth: 1,
    borderColor: CARD_BORDER,
    borderRadius: 12,
    padding: 16,
    minWidth: 150,
    marginRight: 12,
    marginBottom: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 2,
  },
  title: {
    color: TEXT_SECONDARY,
    fontSize: 13,
    fontWeight: '600',
    marginBottom: 6,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  value: {
    color: TEXT_PRIMARY,
    fontSize: 24,
    fontWeight: '800',
  },
});
