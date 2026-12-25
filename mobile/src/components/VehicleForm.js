import React, { useState } from 'react';
import {
  View,
  ScrollView,
  TextInput,
  Text,
  TouchableOpacity,
  Picker,
  ActivityIndicator,
  StyleSheet,
} from 'react-native';
import {
  BRAND_DARK,
  WHITE,
  TEXT_PRIMARY,
  TEXT_SECONDARY,
  CARD_BORDER,
  STATUS_CRITICAL,
} from '../constants/brandColors';

const VEHICLE_TYPES = ['Truck', 'Van', 'Car', 'Pickup', 'Other'];
const ODOMETER_UNITS = ['km', 'miles'];
const HEALTH_STATUSES = ['Healthy', 'Needs Attention', 'Critical'];

const CURRENT_YEAR = new Date().getFullYear();
const MAX_YEAR = CURRENT_YEAR + 1;

export default function VehicleForm({
  initialValues = {},
  onSubmit,
  isSubmitting,
  errors,
}) {
  const [formValues, setFormValues] = useState({
    vehicleName: initialValues.vehicleName || '',
    registrationNumber: initialValues.registrationNumber || '',
    make: initialValues.make || '',
    model: initialValues.model || '',
    year: initialValues.year !== undefined ? String(initialValues.year) : '',
    vehicleType: initialValues.vehicleType || 'Car',
    odometer: initialValues.odometer !== undefined ? String(initialValues.odometer) : '',
    odometerUnit: initialValues.odometerUnit || 'km',
    healthStatus: initialValues.healthStatus || 'Healthy',
  });

  const handleChange = (field, value) => {
    setFormValues((prev) => ({ ...prev, [field]: value }));
  };

  const normalizeRegistration = (value) => {
    return typeof value === 'string' ? value.replace(/\s+/g, '').toUpperCase() : value;
  };

  const handleSubmit = async (e) => {
    if (e) e.preventDefault();
    const payload = {
      vehicleName: formValues.vehicleName.trim(),
      registrationNumber: normalizeRegistration(formValues.registrationNumber),
      make: formValues.make.trim(),
      model: formValues.model.trim(),
      year: formValues.year ? parseInt(formValues.year, 10) : undefined,
      vehicleType: formValues.vehicleType,
      odometer: formValues.odometer ? parseFloat(formValues.odometer) : undefined,
      odometerUnit: formValues.odometerUnit,
      healthStatus: formValues.healthStatus,
    };
    if (onSubmit) await onSubmit(payload);
  };

  return (
    <ScrollView
      contentContainerStyle={styles.scrollContent}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.formGroup}>
        <Text style={styles.label}>Vehicle Name</Text>
        <TextInput
          autoCapitalize="words"
          autoCorrect={false}
          placeholder="e.g. Fleet Truck 01"
          value={formValues.vehicleName}
          onChangeText={(v) => handleChange('vehicleName', v)}
          style={[styles.input, errors.vehicleName && styles.inputError]}
        />
        {errors.vehicleName && <Text style={styles.errorText}>{errors.vehicleName}</Text>}
      </View>

      <View style={styles.formGroup}>
        <Text style={styles.label}>Registration Number</Text>
        <TextInput
          autoCapitalize="characters"
          autoCorrect={false}
          placeholder="e.g. ABC-123"
          value={formValues.registrationNumber}
          onChangeText={(v) => handleChange('registrationNumber', normalizeRegistration(v))}
          style={[styles.input, errors.registrationNumber && styles.inputError]}
        />
        {errors.registrationNumber && <Text style={styles.errorText}>{errors.registrationNumber}</Text>}
      </View>

      <View style={styles.formGroup}>
        <Text style={styles.label}>Make</Text>
        <TextInput
          autoCapitalize="words"
          autoCorrect={false}
          placeholder="e.g. Ford"
          value={formValues.make}
          onChangeText={(v) => handleChange('make', v)}
          style={[styles.input, errors.make && styles.inputError]}
        />
        {errors.make && <Text style={styles.errorText}>{errors.make}</Text>}
      </View>

      <View style={styles.formGroup}>
        <Text style={styles.label}>Model</Text>
        <TextInput
          autoCapitalize="words"
          autoCorrect={false}
          placeholder="e.g. Transit"
          value={formValues.model}
          onChangeText={(v) => handleChange('model', v)}
          style={[styles.input, errors.model && styles.inputError]}
        />
        {errors.model && <Text style={styles.errorText}>{errors.model}</Text>}
      </View>

      <View style={styles.formGroup}>
        <Text style={styles.label}>Year</Text>
        <TextInput
          keyboardType="numeric"
          autoCorrect={false}
          placeholder={`1886–${MAX_YEAR}`}
          value={formValues.year}
          onChangeText={(v) => handleChange('year', v.replace(/[^0-9]/g, ''))}
          style={[styles.input, errors.year && styles.inputError]}
        />
        {errors.year && <Text style={styles.errorText}>{errors.year}</Text>}
      </View>

      <View style={styles.formGroup}>
        <Text style={styles.label}>Vehicle Type</Text>
        <Picker
          selectedValue={formValues.vehicleType}
          onValueChange={(value) => handleChange('vehicleType', value)}
          style={[styles.picker, errors.vehicleType && styles.pickerError]}
        >
          {VEHICLE_TYPES.map((type) => (
            <Picker.Item key={type} label={type} value={type} />
          ))}
        </Picker>
        {errors.vehicleType && <Text style={styles.errorText}>{errors.vehicleType}</Text>}
      </View>

      <View style={styles.formGroup}>
        <Text style={styles.label}>Odometer</Text>
        <TextInput
          keyboardType="numeric"
          autoCorrect={false}
          placeholder="e.g. 45000"
          value={formValues.odometer}
          onChangeText={(v) => handleChange('odometer', v.replace(/[^0-9.]/g, ''))}
          style={[styles.input, errors.odometer && styles.inputError]}
        />
        {errors.odometer && <Text style={styles.errorText}>{errors.odometer}</Text>}
      </View>

      <View style={styles.formGroup}>
        <Text style={styles.label}>Odometer Unit</Text>
        <Picker
          selectedValue={formValues.odometerUnit}
          onValueChange={(value) => handleChange('odometerUnit', value)}
          style={[styles.picker, errors.odometerUnit && styles.pickerError]}
        >
          {ODOMETER_UNITS.map((unit) => (
            <Picker.Item key={unit} label={unit.toUpperCase()} value={unit} />
          ))}
        </Picker>
        {errors.odometerUnit && <Text style={styles.errorText}>{errors.odometerUnit}</Text>}
      </View>

      <View style={styles.formGroup}>
        <Text style={styles.label}>Health Status</Text>
        <Picker
          selectedValue={formValues.healthStatus}
          onValueChange={(value) => handleChange('healthStatus', value)}
          style={[styles.picker, errors.healthStatus && styles.pickerError]}
        >
          {HEALTH_STATUSES.map((status) => (
            <Picker.Item key={status} label={status} value={status} />
          ))}
        </Picker>
        {errors.healthStatus && <Text style={styles.errorText}>{errors.healthStatus}</Text>}
      </View>

      {isSubmitting && (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={BRAND_DARK} />
        </View>
      )}

      <TouchableOpacity
        style={[styles.submitButton, isSubmitting && styles.disabledButton]}
        onPress={handleSubmit}
        disabled={isSubmitting}
        activeOpacity={0.8}
      >
        <Text style={styles.submitButtonText}>
          {isSubmitting ? 'Saving…' : 'Save Vehicle'}
        </Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scrollContent: { padding: 16, paddingBottom: 40 },
  formGroup: { marginBottom: 16 },
  label: {
    color: TEXT_SECONDARY,
    fontSize: 13,
    fontWeight: '600',
    marginBottom: 8,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  input: {
    borderWidth: 1,
    borderColor: CARD_BORDER,
    borderRadius: 10,
    padding: 14,
    fontSize: 16,
    backgroundColor: WHITE,
    color: TEXT_PRIMARY,
  },
  inputError: {
    borderColor: STATUS_CRITICAL,
  },
  picker: {
    borderWidth: 1,
    borderColor: CARD_BORDER,
    borderRadius: 10,
    padding: 14,
    fontSize: 16,
    backgroundColor: WHITE,
    color: TEXT_PRIMARY,
    minHeight: 50,
  },
  pickerError: {
    borderColor: STATUS_CRITICAL,
  },
  errorText: {
    color: STATUS_CRITICAL,
    fontSize: 12,
    marginTop: 4,
  },
  loadingContainer: {
    marginVertical: 16,
    alignItems: 'center',
  },
  submitButton: {
    backgroundColor: BRAND_DARK,
    borderRadius: 10,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 8,
  },
  disabledButton: {
    opacity: 0.6,
  },
  submitButtonText: {
    color: WHITE,
    fontSize: 16,
    fontWeight: '800',
  },
});
