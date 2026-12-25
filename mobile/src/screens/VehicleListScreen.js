import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  View,
  Text,
  ScrollView,
  RefreshControl,
  SafeAreaView,
  StatusBar,
  StyleSheet,
  FlatList,
  TouchableOpacity,
} from 'react-native';
import { useNavigation, useFocusEffect } from '@react-navigation/native';
import { useAuth } from '../context/AuthContext';
import { getVehicles } from '../services/api';
import {
  BRAND_DARK,
  BRAND_LIGHT,
  WHITE,
} from '../constants/brandColors';
import VehicleCard from '../components/VehicleCard';
import VehicleSearchBar from '../components/VehicleSearchBar';
import VehicleFilter from '../components/VehicleFilter';
import LoadingState from '../components/LoadingState';
import EmptyState from '../components/EmptyState';
import ErrorState from '../components/ErrorState';

export default function VehicleListScreen({ navigation }) {
  const { logout } = useAuth();
  const navigationRef = useNavigation();
  const mountedRef = useRef(false);

  const [vehicles, setVehicles] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterStatus, setFilterStatus] = useState('all');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);

  const fetchVehicles = useCallback(async () => {
    setError(null);
    try {
      const response = await getVehicles();
      if (!mountedRef.current) return;
      const data = response.data && response.data.success ? response.data.data : null;
      const list = Array.isArray(data && data.vehicles) ? data.vehicles : [];
      setVehicles(list);
    } catch (err) {
      if (!mountedRef.current) return;
      let message = 'Failed to load vehicles.';
      if (err.response && err.response.data && err.response.data.error) {
        message = err.response.data.error.message || message;
      } else if (err.message) {
        message = err.message;
      }
      setError(message);
    } finally {
      if (mountedRef.current) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    const run = async () => {
      await fetchVehicles();
    };
    run();
    return () => {
      mountedRef.current = false;
    };
  }, [fetchVehicles]);

  useFocusEffect(
    useCallback(() => {
      fetchVehicles();
    }, [fetchVehicles]),
  );

  const handleRefresh = useCallback(() => {
    setRefreshing(true);
    fetchVehicles();
  }, [fetchVehicles]);

  const handleRetry = useCallback(() => {
    setLoading(true);
    setError(null);
    fetchVehicles();
  }, [fetchVehicles]);

  const filteredVehicles = vehicles.filter((vehicle) => {
    const query = searchQuery.toLowerCase();
    const matchesSearch =
      !query ||
      (vehicle.vehicleName && vehicle.vehicleName.toLowerCase().includes(query)) ||
      (vehicle.registrationNumber &&
        vehicle.registrationNumber.toLowerCase().includes(query)) ||
      (vehicle.make && vehicle.make.toLowerCase().includes(query)) ||
      (vehicle.model && vehicle.model.toLowerCase().includes(query));
    const matchesFilter =
      filterStatus === 'all' || vehicle.healthStatus === filterStatus;
    return matchesSearch && matchesFilter;
  });

  const renderItem = useCallback(
    ({ item }) => (
      <VehicleCard vehicle={item} onPress={(v) => navigationRef.navigate('VehicleDetail', { vehicleId: v.id })} />
    ),
    [navigationRef],
  );

  const handleAddVehicle = () => {
    navigationRef.navigate('AddVehicle');
  };

  const handleLogout = () => {
    logout();
  };

  if (loading && !error) {
    return <LoadingState message="Loading vehicles…" />;
  }

  if (error && !loading) {
    return (
      <ErrorState message={error} onRetry={handleRetry} />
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
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.header}>
          <View style={styles.headerRow}>
            <TouchableOpacity style={styles.backButton} onPress={() => navigation.goBack()}>
              <Text style={styles.backButtonText}>←</Text>
            </TouchableOpacity>
            <Text style={styles.title}>Vehicles</Text>
            <View style={styles.spacer} />
          </View>
          <View style={styles.actionsRow}>
            <TouchableOpacity style={styles.addButton} onPress={handleAddVehicle}>
              <Text style={styles.addButtonText}>+ Add Vehicle</Text>
            </TouchableOpacity>
          </View>
        </View>

        <VehicleSearchBar value={searchQuery} onChangeText={setSearchQuery} />
        <VehicleFilter value={filterStatus} onFilterChange={setFilterStatus} />

        {filteredVehicles.length === 0 ? (
          <EmptyState
            title="No vehicles found"
            message="No vehicles match your search and filter criteria."
          />
        ) : (
          <FlatList
            data={filteredVehicles}
            keyExtractor={(item) => item.id || String(Math.random())}
            renderItem={renderItem}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.listContent}
            nestedScrollEnabled
          />
        )}

        <TouchableOpacity
          style={styles.logoutButton}
          onPress={handleLogout}
          activeOpacity={0.8}
        >
          <Text style={styles.logoutText}>Logout</Text>
        </TouchableOpacity>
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
    marginBottom: 20,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
  },
  backButton: {
    padding: 4,
  },
  backButtonText: {
    color: BRAND_DARK,
    fontSize: 24,
  },
  title: {
    color: BRAND_DARK,
    fontSize: 24,
    fontWeight: 'bold',
    textAlign: 'center',
    flex: 1,
  },
  spacer: { width: 44 },
  actionsRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    marginTop: 8,
  },
  addButton: {
    backgroundColor: BRAND_DARK,
    borderRadius: 8,
    paddingHorizontal: 16,
    paddingVertical: 10,
    alignItems: 'center',
  },
  addButtonText: {
    color: WHITE,
    fontSize: 14,
    fontWeight: '700',
  },
  listContent: {
    paddingHorizontal: 6,
    paddingBottom: 16,
  },
  logoutButton: {
    backgroundColor: '#DC2626',
    borderRadius: 8,
    paddingVertical: 12,
    alignItems: 'center',
    marginHorizontal: 16,
    marginBottom: 16,
  },
  logoutText: {
    color: WHITE,
    fontSize: 14,
    fontWeight: '700',
  },
});
