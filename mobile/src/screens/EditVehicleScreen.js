import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  View,
  Text,
  SafeAreaView,
  StatusBar,
  StyleSheet,
  Alert,
} from 'react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import { getVehicleById, updateVehicle } from '../services/api';
import {
  BRAND_DARK,
  BRAND_LIGHT,
} from '../constants/brandColors';
import VehicleForm from '../components/VehicleForm';
import LoadingState from '../components/LoadingState';
import EmptyState from '../components/EmptyState';
import ErrorState from '../components/ErrorState';

const CURRENT_YEAR = new Date().getFullYear();
const MAX_YEAR = CURRENT_YEAR + 1;

export default function EditVehicleScreen() {
  const navigation = useNavigation();
  const route = useRoute();
  const { vehicleId } = route.params || {};
  const [vehicle, setVehicle] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const mountedRef = useRef(false);

  const fetchVehicle = useCallback(async () => {
    setError(null);
    try {
      const response = await getVehicleById(vehicleId);
      if (!mountedRef.current) return;
      const data = response.data && response.data.success ? response.data.data : null;
      setVehicle(data && data.vehicle ? data.vehicle : null);
    } catch (err) {
      if (!mountedRef.current) return;
      if (err.response && err.response.status === 404) {
        setError('Vehicle not found.');
      } else {
        let message = 'Failed to load vehicle details.';
        if (err.response && err.response.data && err.response.data.error) {
          message = err.response.data.error.message || message;
        } else if (err.message) {
          message = err.message;
        }
        setError(message);
      }
    } finally {
      if (mountedRef.current) {
        setLoading(false);
      }
    }
  }, [vehicleId]);

  useEffect(() => {
    mountedRef.current = true;
    const run = async () => {
      if (vehicleId) {
        await fetchVehicle();
      }
    };
    run();
    return () => {
      mountedRef.current = false;
    };
  }, [vehicleId, fetchVehicle]);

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

  const handleSubmit = useCallback(async (vehicleData) => {
    const validationErrors = validateForm(vehicleData);
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      setIsSubmitting(false);
      return;
    }

    setErrors({});
    setIsSubmitting(true);

    try {
      const payload = {
        vehicleName: vehicleData.vehicleName.trim(),
        registrationNumber: vehicleData.registrationNumber.replace(/\s+/g, '').toUpperCase(),
        make: vehicleData.make.trim(),
        model: vehicleData.model.trim(),
        year: vehicleData.year ? parseInt(vehicleData.year, 10) : undefined,
        vehicleType: vehicleData.vehicleType,
        odometer: vehicleData.odometer ? parseFloat(vehicleData.odometer) : undefined,
        odometerUnit: vehicleData.odometerUnit,
        healthStatus: vehicleData.healthStatus,
      };

      // Never send owner or organization — they are immutable and set server-side.
      delete payload.owner;
      delete payload.organization;

      const response = await updateVehicle(vehicleId, payload);

      if (response.data && response.data.success) {
        Alert.alert(
          'Vehicle Updated',
          'Your vehicle has been updated successfully.',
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
          _form: backendError.message || 'Failed to update vehicle.',
        });
        Alert.alert('Error', backendError.message || 'Failed to update vehicle.');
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
  }, [vehicleId, validateForm, navigation]);

  if (loading) {
    return <LoadingState message="Loading vehicle…" />;
  }

  if (error) {
    return (
      <ErrorState message={error} onRetry={fetchVehicle} />
    );
  }

  if (!vehicle) {
    return (
      <EmptyState title="No vehicle" message="Vehicle details are not available." />
    );
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar barStyle="dark-content" backgroundColor={BRAND_LIGHT} />
      <View style={styles.header}>
        <Text style={styles.title}>Edit Vehicle</Text>
      </View>
      <VehicleForm
        initialValues={{
          vehicleName: vehicle.vehicleName || '',
          registrationNumber: vehicle.registrationNumber || '',
          make: vehicle.make || '',
          model: vehicle.model || '',
          year: vehicle.year !== undefined ? String(vehicle.year) : '',
          vehicleType: vehicle.vehicleType || 'Car',
          odometer: vehicle.odometer !== undefined ? String(vehicle.odometer) : '',
          odometerUnit: vehicle.odometerUnit || 'km',
          healthStatus: vehicle.healthStatus || 'Healthy',
        }}
        onSubmit={handleSubmit}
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
