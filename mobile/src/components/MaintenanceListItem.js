import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { WHITE, TEXT_PRIMARY, TEXT_SECONDARY, CARD_BORDER, STATUS_UPCOMING, STATUS_OVERDUE, STATUS_COMPLETED } from '../constants/brandColors';

const STATUS_COLORS = {
  Upcoming: STATUS_UPCOMING,
  Overdue: STATUS_OVERDUE,
  Completed: STATUS_COMPLETED,
};

export default function MaintenanceListItem({ item }) {
  const status = item.status || 'Unknown';
  const statusColor = STATUS_COLORS[status] || TEXT_SECONDARY;

  return (
    <View style={styles.container}>
      <View style={styles.row}>
        <View style={styles.info}>
          <Text style={styles.vehicleName}>{item.vehicleName || 'Vehicle unavailable'}</Text>
          <Text style={styles.type}>{item.type || 'Maintenance'}</Text>
          <Text style={styles.meta}>
            {item.maintenanceDate || ''}
            {item.maintenanceDate && item.odometer ? '  •  ' : ''}
            {item.odometer !== undefined && item.odometerUnit ? `${item.odometer} ${item.odometerUnit}` : ''}
          </Text>
        </View>
        <View style={[styles.statusBadge, { backgroundColor: statusColor }]}>
          <Text style={styles.statusText}>{status}</Text>
        </View>
      </View>
    </View>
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
  vehicleName: {
    color: TEXT_PRIMARY,
    fontSize: 15,
    fontWeight: '700',
    marginBottom: 2,
  },
  type: {
    color: TEXT_SECONDARY,
    fontSize: 13,
    marginBottom: 4,
  },
  meta: {
    color: TEXT_SECONDARY,
    fontSize: 13,
  },
  statusBadge: {
    backgroundColor: '#E5E7EB',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  statusText: {
    color: WHITE,
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
});
