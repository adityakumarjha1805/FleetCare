import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { BRAND_DARK, WHITE, TEXT_SECONDARY, CARD_BORDER } from '../constants/brandColors';

const FILTER_OPTIONS = [
  { label: 'All', value: 'all' },
  { label: 'Healthy', value: 'Healthy' },
  { label: 'Needs Attention', value: 'Needs Attention' },
  { label: 'Critical', value: 'Critical' },
];

export default function VehicleFilter({ value, onFilterChange }) {
  return (
    <View style={styles.container}>
      <Text style={styles.label}>Filter by status</Text>
      <View style={styles.chips}>
        {FILTER_OPTIONS.map((option) => (
          <TouchableOpacity
            key={option.value}
            style={[styles.chip, option.value === value && styles.activeChip]}
            onPress={() => onFilterChange && onFilterChange(option.value)}
          >
            <Text style={[styles.chipText, option.value === value && styles.activeChipText]}>
              {option.label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginBottom: 16,
  },
  label: {
    color: TEXT_SECONDARY,
    fontSize: 13,
    fontWeight: '600',
    marginBottom: 8,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    backgroundColor: WHITE,
    borderWidth: 1,
    borderColor: CARD_BORDER,
    borderRadius: 20,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  activeChip: {
    backgroundColor: BRAND_DARK,
    borderColor: BRAND_DARK,
  },
  chipText: {
    color: TEXT_SECONDARY,
    fontSize: 13,
    fontWeight: '600',
  },
  activeChipText: {
    color: WHITE,
  },
});
