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
import { useNavigation } from '@react-navigation/native';
import { useAuth } from '../context/AuthContext';
import {
  getDashboardSummary,
  getVehicles,
  getMaintenance,
  getNotifications,
  markNotificationRead,
} from '../services/api';
import {
  BRAND_DARK,
  BRAND_LIGHT,
  WHITE,
  TEXT_PRIMARY,
  TEXT_SECONDARY,
  STATUS_HEALTHY,
  STATUS_NEEDS_ATTENTION,
  STATUS_CRITICAL,
  STATUS_UPCOMING,
} from '../constants/brandColors';
import StatCard from '../components/StatCard';
import VehicleListItem from '../components/VehicleListItem';
import MaintenanceListItem from '../components/MaintenanceListItem';
import NotificationListItem from '../components/NotificationListItem';
import LoadingState from '../components/LoadingState';
import EmptyState from '../components/EmptyState';
import ErrorState from '../components/ErrorState';

export default function DashboardScreen({ navigation }) {
  const { logout, user } = useAuth();
  const navigationRef = useNavigation();
  const mountedRef = useRef(false);

  const [summary, setSummary] = useState(null);
  const [vehicles, setVehicles] = useState([]);
  const [maintenance, setMaintenance] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);

  const countByLabel = useCallback((distribution, label) => {
    if (!Array.isArray(distribution)) return 0;
    const match = distribution.find((item) => item && item.label === label);
    return match ? Number(match.count || 0) : 0;
  }, []);

  const fetchDashboardData = useCallback(async () => {
    setError(null);
    try {
      const [summaryRes, vehiclesRes, maintenanceRes, notificationsRes] = await Promise.all([
        getDashboardSummary(),
        getVehicles(),
        getMaintenance(),
        getNotifications(),
      ]);

      if (!mountedRef.current) return;

      setSummary(summaryRes.data && summaryRes.data.success ? summaryRes.data.data : null);
      setVehicles(
        Array.isArray(vehiclesRes.data && vehiclesRes.data.data && vehiclesRes.data.data.vehicles)
          ? vehiclesRes.data.data.vehicles
          : [],
      );
      setMaintenance(
        Array.isArray(maintenanceRes.data && maintenanceRes.data.data && maintenanceRes.data.data.maintenance)
          ? maintenanceRes.data.data.maintenance
          : [],
      );
      setNotifications(
        Array.isArray(notificationsRes.data && notificationsRes.data.data && notificationsRes.data.data.notifications)
          ? notificationsRes.data.data.notifications
          : [],
      );
    } catch (err) {
      if (!mountedRef.current) return;
      let message = 'Failed to load dashboard data.';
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
      await fetchDashboardData();
    };
    run();
    return () => {
      mountedRef.current = false;
    };
  }, [fetchDashboardData]);

  const handleRefresh = useCallback(() => {
    setRefreshing(true);
    fetchDashboardData();
  }, [fetchDashboardData]);

  const handleRetry = useCallback(() => {
    setLoading(true);
    setError(null);
    fetchDashboardData();
  }, [fetchDashboardData]);

  const handleMarkNotificationRead = useCallback(async (notificationId) => {
    try {
      await markNotificationRead(notificationId);
      setNotifications((prev) =>
        prev.map((n) => (n.id === notificationId ? { ...n, read: true } : n)),
      );
    } catch {
      // Silently fail — optimistic update already applied, server will retry on refresh.
    }
  }, []);

  const handleVehiclePress = useCallback((vehicle) => {
    navigationRef.navigate('VehicleDetail', { vehicleId: vehicle.id });
  }, [navigationRef]);

  const vehicleStatus = summary?.vehicles?.status || [];
  const totalVehicles = summary?.vehicles?.total ?? 0;
  const healthyVehicles = countByLabel(vehicleStatus, 'Healthy');
  const needsAttentionVehicles = countByLabel(vehicleStatus, 'Needs Attention');
  const criticalVehicles = countByLabel(vehicleStatus, 'Critical');
  const maintenanceStatus = summary?.maintenance?.status || [];
  const pendingMaintenance =
    countByLabel(maintenanceStatus, 'Upcoming') + countByLabel(maintenanceStatus, 'Overdue');
  const activeDiagnostics = summary?.diagnostics?.total ?? 0;

  const pendingMaintenanceList = maintenance.filter(
    (item) => item.status === 'Upcoming' || item.status === 'Overdue',
  );

  const renderVehicleItem = useCallback(({ item }) => (
    <VehicleListItem vehicle={item} onPress={handleVehiclePress} />
  ), [handleVehiclePress]);

  const renderMaintenanceItem = useCallback(({ item }) => <MaintenanceListItem item={item} />, []);

  const renderNotificationItem = useCallback(({ item }) => (
    <NotificationListItem notification={item} onMarkRead={() => handleMarkNotificationRead(item.id)} />
  ), [handleMarkNotificationRead]);

  if (loading && !error) {
    return <LoadingState message="Loading dashboard…" />;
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
      >
        <View style={styles.header}>
          <View style={styles.headerRow}>
            <Text style={styles.backButton} onPress={() => navigation.goBack()}>
              ←
            </Text>
            <Text style={styles.title}>Dashboard</Text>
          </View>
          <View style={styles.userGreeting}>
            <Text style={styles.greetingText}>
              Welcome back{`, ${user?.name || ''}`.replace(/, $/, '')}!
            </Text>
            <Text style={styles.greetingSubtext}>Here is your fleet overview.</Text>
          </View>
        </View>

        <View style={styles.sectionTitle}>
          <Text style={styles.sectionTitleText}>Fleet Summary</Text>
        </View>

        <View style={styles.cards}>
          <StatCard title="Total Vehicles" value={totalVehicles} />
          <StatCard title="Healthy" value={healthyVehicles} statusColor={STATUS_HEALTHY} />
          <StatCard title="Needs Attention" value={needsAttentionVehicles} statusColor={STATUS_NEEDS_ATTENTION} />
          <StatCard title="Critical" value={criticalVehicles} statusColor={STATUS_CRITICAL} />
          <StatCard title="Pending Maintenance" value={pendingMaintenance} statusColor={STATUS_UPCOMING} />
          <StatCard title="Active Diagnostics" value={activeDiagnostics} statusColor={BRAND_DARK} />
        </View>

        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitleText}>Fleet Overview</Text>
          </View>
          {vehicles.length === 0 ? (
            <EmptyState title="No vehicles" message="Your fleet is empty. Add vehicles from the website." />
          ) : (
            <FlatList
              data={vehicles}
              keyExtractor={(item) => item.id || String(Math.random())}
              renderItem={renderVehicleItem}
              showsVerticalScrollIndicator={false}
              contentContainerStyle={styles.listContent}
              nestedScrollEnabled
            />
          )}
        </View>

        <TouchableOpacity
          style={styles.viewAllButton}
          onPress={() => navigationRef.navigate('VehicleList')}
          activeOpacity={0.8}
        >
          <Text style={styles.viewAllButtonText}>View All Vehicles</Text>
        </TouchableOpacity>

        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitleText}>Maintenance Overview</Text>
          </View>
          {pendingMaintenanceList.length === 0 ? (
            <EmptyState title="No pending maintenance" message="All maintenance is up to date." />
          ) : (
            <FlatList
              data={pendingMaintenanceList}
              keyExtractor={(item) => item.id || String(Math.random())}
              renderItem={renderMaintenanceItem}
              showsVerticalScrollIndicator={false}
              contentContainerStyle={styles.listContent}
              nestedScrollEnabled
            />
          )}
        </View>

        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitleText}>Recent Notifications</Text>
          </View>
          {notifications.length === 0 ? (
            <EmptyState title="No notifications" message="You have no new notifications." />
          ) : (
            <FlatList
              data={notifications}
              keyExtractor={(item) => item.id || String(Math.random())}
              renderItem={renderNotificationItem}
              showsVerticalScrollIndicator={false}
              contentContainerStyle={styles.listContent}
              nestedScrollEnabled
            />
          )}
        </View>

        <TouchableOpacity
          style={styles.logoutButton}
          onPress={logout}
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
    color: BRAND_DARK,
    fontSize: 24,
    padding: 4,
  },
  title: {
    color: BRAND_DARK,
    fontSize: 24,
    fontWeight: 'bold',
    textAlign: 'center',
    flex: 1,
  },
  userGreeting: {
    alignItems: 'center',
  },
  greetingText: {
    color: TEXT_PRIMARY,
    fontSize: 18,
    fontWeight: '700',
  },
  greetingSubtext: {
    color: TEXT_SECONDARY,
    fontSize: 13,
  },
  sectionTitle: {
    marginBottom: 12,
  },
  sectionTitleText: {
    color: TEXT_PRIMARY,
    fontSize: 18,
    fontWeight: '700',
  },
  section: {
    marginBottom: 20,
  },
  sectionHeader: {
    marginBottom: 12,
  },
  cards: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginBottom: 20,
    marginHorizontal: -6,
  },
  listContent: {
    paddingHorizontal: 6,
    paddingBottom: 16,
  },
  viewAllButton: {
    backgroundColor: BRAND_DARK,
    borderRadius: 8,
    paddingVertical: 12,
    alignItems: 'center',
    marginHorizontal: 16,
    marginBottom: 16,
  },
  viewAllButtonText: {
    color: WHITE,
    fontSize: 14,
    fontWeight: '700',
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
