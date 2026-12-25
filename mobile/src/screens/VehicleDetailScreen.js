import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  View,
  Text,
  ScrollView,
  RefreshControl,
  SafeAreaView,
  StatusBar,
  StyleSheet,
  TouchableOpacity,
  Alert,
} from 'react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import { getVehicleById, deleteVehicle } from '../services/api';
import {
  BRAND_DARK,
  BRAND_LIGHT,
  WHITE,
  TEXT_PRIMARY,
  TEXT_SECONDARY,
} from '../constants/brandColors';
import VehicleStatusBadge from '../components/VehicleStatusBadge';
import LoadingState from '../components/LoadingState';
import EmptyState from '../components/EmptyState';
import ErrorState from '../components/ErrorState';

export default function VehicleDetailScreen() {
  const navigation = useNavigation();
  const route = useRoute();
  const { vehicleId } = route.params || {};
  const [vehicle, setVehicle] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);
  const [deleting, setDeleting] = useState(false);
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
        setRefreshing(false);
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

  const handleRefresh = useCallback(() => {
    setRefreshing(true);
    fetchVehicle();
  }, [fetchVehicle]);

  const handleRetry = useCallback(() => {
    setLoading(true);
    setError(null);
    fetchVehicle();
  }, [fetchVehicle]);

  const handleEdit = () => {
    if (vehicle) {
      navigation.navigate('EditVehicle', { vehicleId: vehicle.id });
    }
  };

  const handleDelete = () => {
    Alert.alert(
      'Delete Vehicle',
      `Are you sure you want to delete "${vehicle.vehicleName || 'this vehicle'}"? This cannot be undone.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            setDeleting(true);
            try {
              await deleteVehicle(vehicleId);
              if (mountedRef.current) {
                navigation.goBack();
              }
            } catch (err) {
              setDeleting(false);
              let message = 'Failed to delete vehicle.';
              if (err.response && err.response.data && err.response.data.error) {
                message = err.response.data.error.message || message;
              } else if (err.message) {
                message = err.message;
              }
              setError(message);
            }
          },
        },
      ],
    );
  };

  const healthStatus = vehicle ? vehicle.healthStatus : 'Unknown';

  if (loading && !error && !vehicle) {
    return <LoadingState message="Loading vehicle…" />;
  }

  if (error && !vehicle) {
    return (
      <ErrorState message={error} onRetry={handleRetry} />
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
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={handleRefresh} />
        }
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.header}>
          <TouchableOpacity style={styles.backButton} onPress={() => navigation.goBack()}>
            <Text style={styles.backButtonText}>←</Text>
          </TouchableOpacity>
          <Text style={styles.title}>Vehicle Details</Text>
          <View style={styles.spacer} />
        </View>

        <View style={styles.card}>
          <View style={styles.fieldRow}>
            <Text style={styles.fieldLabel}>Vehicle Name</Text>
            <Text style={styles.fieldValue}>{vehicle.vehicleName || '—'}</Text>
          </View>
          <View style={styles.fieldRow}>
            <Text style={styles.fieldLabel}>Registration Number</Text>
            <Text style={styles.fieldValue}>{vehicle.registrationNumber || '—'}</Text>
          </View>
          <View style={styles.fieldRow}>
            <Text style={styles.fieldLabel}>Make</Text>
            <Text style={styles.fieldValue}>{vehicle.make || '—'}</Text>
          </View>
          <View style={styles.fieldRow}>
            <Text style={styles.fieldLabel}>Model</Text>
            <Text style={styles.fieldValue}>{vehicle.model || '—'}</Text>
          </View>
          <View style={styles.fieldRow}>
            <Text style={styles.fieldLabel}>Year</Text>
            <Text style={styles.fieldValue}>
              {vehicle.year !== undefined ? vehicle.year : '—'}
            </Text>
          </View>
          <View style={styles.fieldRow}>
            <Text style={styles.fieldLabel}>Type</Text>
            <Text style={styles.fieldValue}>{vehicle.vehicleType || '—'}</Text>
          </View>
          <View style={styles.fieldRow}>
            <Text style={styles.fieldLabel}>Odometer</Text>
            <Text style={styles.fieldValue}>
              {vehicle.odometer !== undefined
                ? `${vehicle.odometer} ${vehicle.odometerUnit || ''}`
                : '—'}
            </Text>
          </View>
          <View style={styles.fieldRow}>
            <Text style={styles.fieldLabel}>Health Status</Text>
            <View style={styles.statusRow}>
              <VehicleStatusBadge status={healthStatus} />
            </View>
          </View>
          <View style={styles.fieldRow}>
            <Text style={styles.fieldLabel}>Vehicle ID</Text>
            <Text style={styles.fieldValue}>{vehicle.vehicleId || '—'}</Text>
          </View>
          <View style={styles.fieldRow}>
            <Text style={styles.fieldLabel}>Created</Text>
            <Text style={styles.fieldValue}>
              {vehicle.createdAt ? new Date(vehicle.createdAt).toLocaleDateString() : '—'}
            </Text>
          </View>
          <View style={styles.fieldRow}>
            <Text style={styles.fieldLabel}>Updated</Text>
            <Text style={styles.fieldValue}>
              {vehicle.updatedAt ? new Date(vehicle.updatedAt).toLocaleDateString() : '—'}
            </Text>
          </View>
        </View>

        <View style={styles.actionsContainer}>
          <TouchableOpacity
            style={[styles.actionButton, styles.editButton]}
            onPress={handleEdit}
            disabled={deleting}
            activeOpacity={0.8}
          >
            <Text style={styles.actionButtonText}>Edit Vehicle</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.actionButton, styles.deleteButton]}
            onPress={handleDelete}
            disabled={deleting}
            activeOpacity={0.8}
          >
            <Text style={styles.actionButtonText}>
              {deleting ? 'Deleting…' : 'Delete Vehicle'}
            </Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: BRAND_LIGHT,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingBottom: 24,
  },
  header: {
    paddingVertical: 16,
    flexDirection: 'row',
    alignItems: 'center',
  },
  backButton: {
    padding: 4,
    marginRight: 8,
  },
  backButtonText: {
    color: BRAND_DARK,
    fontSize: 24,
  },
  title: {
    color: BRAND_DARK,
    fontSize: 20,
    fontWeight: 'bold',
    flex: 1,
  },
  spacer: { width: 44 },
  card: {
    backgroundColor: WHITE,
    borderWidth: 1,
    borderColor: '#E5E5E5',
    borderRadius: 12,
    padding: 16,
    marginBottom: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 4,
    elevation: 2,
  },
  fieldRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#F3F3F9',
  },
  fieldLabel: {
    color: TEXT_SECONDARY,
    fontSize: 13,
    fontWeight: '600',
  },
  fieldValue: {
    color: TEXT_PRIMARY,
    fontSize: 15,
    fontWeight: '600',
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  actionsContainer: {
    gap: 10,
  },
  actionButton: {
    borderRadius: 10,
    paddingVertical: 14,
    alignItems: 'center',
    flex: 1,
  },
  editButton: {
    backgroundColor: BRAND_DARK,
  },
  deleteButton: {
    backgroundColor: '#DC2626',
  },
  actionButtonText: {
    color: WHITE,
    fontSize: 15,
    fontWeight: '700',
  },
});
