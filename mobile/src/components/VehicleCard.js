import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { WHITE, TEXT_PRIMARY, TEXT_SECONDARY, CARD_BORDER } from '../constants/brandColors';
import VehicleStatusBadge from './VehicleStatusBadge';

export default function VehicleCard({ vehicle, onPress }) {
  return (
    <TouchableOpacity
      style={styles.container}
      onPress={() => onPress && onPress(vehicle)}
      activeOpacity={0.8}
    >
      <View style={styles.headerRow}>
        <View style={styles.info}>
          <Text style={styles.name}>{vehicle.vehicleName || 'Unnamed Vehicle'}</Text>
          <Text style={styles.registration}>{vehicle.registrationNumber || '—'}</Text>
        </View>
        <VehicleStatusBadge status={vehicle.healthStatus || 'Healthy'} />
      </View>

      <View style={styles.detailsRow}>
        <View style={styles.detail}>
          <Text style={styles.detailLabel}>Make / Model</Text>
          <Text style={styles.detailValue}>
            {(vehicle.make || '')} {(vehicle.model || '')}
          </Text>
        </View>
        <View style={styles.detail}>
          <Text style={styles.detailLabel}>Year</Text>
          <Text style={styles.detailValue}>{vehicle.year || '—'}</Text>
        </View>
        <View style={styles.detail}>
          <Text style={styles.detailLabel}>Type</Text>
          <Text style={styles.detailValue}>{vehicle.vehicleType || '—'}</Text>
        </View>
      </View>

      <View style={styles.detailsRow}>
        <View style={styles.detail}>
          <Text style={styles.detailLabel}>Odometer</Text>
          <Text style={styles.detailValue}>
            {vehicle.odometer !== undefined ? `${vehicle.odometer} ${vehicle.odometerUnit || ''}` : '—'}
          </Text>
        </View>
        <View style={styles.detail}>
          <Text style={styles.detailLabel}>Status</Text>
          <Text style={styles.detailValue}>{vehicle.healthStatus || 'Healthy'}</Text>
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
    padding: 16,
    marginBottom: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 4,
    elevation: 2,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 12,
  },
  info: { flex: 1 },
  name: {
    color: TEXT_PRIMARY,
    fontSize: 17,
    fontWeight: '800',
    marginBottom: 4,
  },
  registration: {
    color: TEXT_SECONDARY,
    fontSize: 13,
    fontWeight: '600',
  },
  detailsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
  detail: {
    flex: 1,
    minWidth: '30%',
    marginBottom: 8,
  },
  detailLabel: {
    color: TEXT_SECONDARY,
    fontSize: 11,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 4,
  },
  detailValue: {
    color: TEXT_PRIMARY,
    fontSize: 14,
    fontWeight: '700',
  },
});
