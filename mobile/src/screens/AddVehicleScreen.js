import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  SafeAreaView,
  StatusBar,
  StyleSheet,
  Alert,
} from 'react-native';
import { createVehicle } from '../services/api';
import {
  BRAND_DARK,
  BRAND_LIGHT,
} from '../constants/brandColors';
import VehicleForm from '../components/VehicleForm';

const CURRENT_YEAR = new Date().getFullYear();
const MAX_YEAR = CURRENT_YEAR + 1;

export default function AddVehicleScreen({ navigation }) {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errors, setErrors] = useState({});

  const handleSubmit = useCallback(async (vehicleData) => {
    setErrors({});
    setIsSubmitting(true);
    try {
      const response = await createVehicle(vehicleData);
      if (response.data && response.data.success) {
        Alert.alert(
          'Vehicle Added',
          'Your vehicle has been added successfully.',
          [
            {
              text: 'OK',
              onPress: () => {
                navigation.goBack();
              },
            },
          ],
        );
      }
    } catch (err) {
      setIsSubmitting(false);
      if (err.response && err.response.status === 409) {
        setErrors({
          registrationNumber:
            'A vehicle with this registration number already exists.',
        });
        return;
      }
      if (err.response && err.response.data && err.response.data.error) {
        const backendError = err.response.data.error;
        setErrors({
          _form: backendError.message || 'Failed to add vehicle.',
        });
        Alert.alert('Error', backendError.message || 'Failed to add vehicle.');
        return;
      }
      if (err.message) {
        setErrors({ _form: err.message });
        Alert.alert('Error', err.message);
        return;
      }
      setErrors({ _form: 'Network error. Please try again.' });
      Alert.alert('Error', 'Network error. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  }, [navigation]);

  const validateForm = useCallback((data) => {
    const validationErrors = {};

    if (!data.vehicleName || !data.vehicleName.trim()) {
      validationErrors.vehicleName = 'Vehicle name is required.';
    } else if (data.vehicleName.trim().length > 100) {
      validationErrors.vehicleName = 'Vehicle name must be at most 100 characters.';
    }

    if (!data.registrationNumber) {
      validationErrors.registrationNumber = 'Registration number is required.';
    } else if (!/^[A-Z0-9-]{2,20}$/.test(data.registrationNumber)) {
      validationErrors.registrationNumber =
        'Registration number must contain 2-20 letters, numbers, or hyphens.';
    }

    if (!data.make || !data.make.trim()) {
      validationErrors.make = 'Make is required.';
    } else if (data.make.trim().length > 100) {
      validationErrors.make = 'Make must be at most 100 characters.';
    }

    if (!data.model || !data.model.trim()) {
      validationErrors.model = 'Model is required.';
    } else if (data.model.trim().length > 100) {
      validationErrors.model = 'Model must be at most 100 characters.';
    }

    if (!data.year) {
      validationErrors.year = 'Year is required.';
    } else {
      const yearNum = parseInt(data.year, 10);
      if (
        !Number.isInteger(yearNum) ||
        yearNum < 1886 ||
        yearNum > MAX_YEAR
      ) {
        validationErrors.year = `Year must be an integer between 1886 and ${MAX_YEAR}.`;
      }
    }

    if (!data.vehicleType) {
      validationErrors.vehicleType = 'Vehicle type is required.';
    }

    if (data.odometer === undefined || data.odometer === '') {
      validationErrors.odometer = 'Odometer is required.';
    } else {
      const odoNum = parseFloat(data.odometer);
      if (!Number.isFinite(odoNum) || odoNum < 0) {
        validationErrors.odometer = 'Odometer must be a non-negative number.';
      }
    }

    if (!data.odometerUnit) {
      validationErrors.odometerUnit = 'Odometer unit is required.';
    }

    if (!data.healthStatus) {
      validationErrors.healthStatus = 'Health status is required.';
    }

    return validationErrors;
  }, []);

  const handleFormSubmit = useCallback(async (vehicleData) => {
    const validationErrors = validateForm(vehicleData);
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      setIsSubmitting(false);
      return;
    }
    setErrors({});
    await handleSubmit(vehicleData);
  }, [validateForm, handleSubmit]);

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar barStyle="dark-content" backgroundColor={BRAND_LIGHT} />
      <View style={styles.header}>
        <Text style={styles.title}>Add Vehicle</Text>
      </View>
      <VehicleForm
        onSubmit={handleFormSubmit}
        isSubmitting={isSubmitting}
        errors={errors}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#F3F3F9',
  },
  header: {
    padding: 20,
    borderBottomWidth: 1,
    borderBottomColor: '#E5E5E5',
  },
  title: {
    color: BRAND_DARK,
    fontSize: 24,
    fontWeight: 'bold',
  },
});
