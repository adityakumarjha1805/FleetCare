import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { STATUS_HEALTHY, STATUS_NEEDS_ATTENTION, STATUS_CRITICAL, WHITE, TEXT_SECONDARY } from '../constants/brandColors';

const STATUS_COLORS = {
  Healthy: STATUS_HEALTHY,
  'Needs Attention': STATUS_NEEDS_ATTENTION,
  Critical: STATUS_CRITICAL,
};

export default function VehicleStatusBadge({ status }) {
  const color = STATUS_COLORS[status] || TEXT_SECONDARY;

  return (
    <View style={[styles.badge, { backgroundColor: color }]}>
      <Text style={styles.text}>{status || 'Healthy'}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    alignSelf: 'flex-start',
  },
  text: {
    color: WHITE,
    fontSize: 11,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
});
