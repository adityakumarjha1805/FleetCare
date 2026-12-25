import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { WHITE, TEXT_PRIMARY, TEXT_SECONDARY, CARD_BORDER, STATUS_HEALTHY, STATUS_NEEDS_ATTENTION, STATUS_CRITICAL } from '../constants/brandColors';

const STATUS_COLORS = {
  Healthy: STATUS_HEALTHY,
  'Needs Attention': STATUS_NEEDS_ATTENTION,
  Critical: STATUS_CRITICAL,
};

export default function VehicleListItem({ vehicle, onPress }) {
  const healthStatus = vehicle.healthStatus || 'Unknown';
  const statusColor = STATUS_COLORS[healthStatus] || TEXT_SECONDARY;

  return (
    <TouchableOpacity
      style={styles.container}
      onPress={() => onPress && onPress(vehicle)}
      activeOpacity={0.8}
    >
      <View style={styles.row}>
        <View style={styles.info}>
          <Text style={styles.name}>{vehicle.vehicleName || 'Unnamed Vehicle'}</Text>
          <Text style={styles.subtitle}>
            {vehicle.make && vehicle.model ? `${vehicle.make} ${vehicle.model}` : vehicle.make || vehicle.model || ''}
          </Text>
          <Text style={styles.meta}>
            {vehicle.registrationNumber ? vehicle.registrationNumber : ''}
            {vehicle.registrationNumber && vehicle.year ? '  •  ' : ''}
            {vehicle.year ? vehicle.year : ''}
          </Text>
        </View>
        <View style={styles.statusWrapper}>
          <View style={[styles.statusDot, { backgroundColor: statusColor }]} />
          <Text style={[styles.statusText, { color: statusColor }]}>
            {healthStatus}
          </Text>
        </View>
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: WHITE,
    borderWidth: 1,
    borderColor: CARD_BORDER,
    borderRadius: 12,
    padding: 14,
    marginBottom: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 4,
    elevation: 2,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  info: { flex: 1 },
  name: {
    color: TEXT_PRIMARY,
    fontSize: 16,
    fontWeight: '700',
    marginBottom: 2,
  },
  subtitle: {
    color: TEXT_SECONDARY,
    fontSize: 14,
    marginBottom: 4,
  },
  meta: {
    color: TEXT_SECONDARY,
    fontSize: 13,
  },
  statusWrapper: {
    alignItems: 'center',
  },
  statusDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    marginBottom: 4,
  },
  statusText: {
    color: TEXT_PRIMARY,
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
});
