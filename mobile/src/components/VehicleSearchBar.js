import React from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet } from 'react-native';
import { WHITE, TEXT_PRIMARY, TEXT_SECONDARY, CARD_BORDER } from '../constants/brandColors';

export default function VehicleSearchBar({ value, onChangeText, placeholder }) {
  return (
    <View style={styles.container}>
      <TextInput
        placeholder={placeholder || 'Search vehicles…'}
        value={value || ''}
        onChangeText={onChangeText}
        autoCorrect={false}
        autoCapitalize="words"
        clearButtonMode="while-editing"
        style={styles.input}
      />
      <TouchableOpacity style={styles.clearButton} onPress={onChangeText ? () => onChangeText('') : undefined}>
        <Text style={styles.clearText}>×</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: WHITE,
    borderWidth: 1,
    borderColor: CARD_BORDER,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 4,
    elevation: 2,
  },
  input: {
    flex: 1,
    color: TEXT_PRIMARY,
    fontSize: 15,
  },
  clearButton: {
    padding: 4,
  },
  clearText: {
    color: TEXT_SECONDARY,
    fontSize: 18,
    fontWeight: '700',
  },
});
