import axios from 'axios';
import * as SecureStore from 'expo-secure-store';

const ACCESS_TOKEN_KEY = 'telfay_mobile_access_token';
const REFRESH_TOKEN_KEY = 'telfay_mobile_refresh_token';

const api = axios.create({
  baseURL: process.env.EXPO_PUBLIC_API_URL,
  timeout: 30000,
  headers: {
    'Content-Type': 'application/json',
  },
});

let isRefreshing = false;
let refreshSubscribers = [];

function onRefreshed(accessToken) {
  refreshSubscribers.forEach((cb) => cb(accessToken));
  refreshSubscribers = [];
}

function addRefreshSubscriber(cb) {
  refreshSubscribers.push(cb);
}

async function getStoredTokens() {
  const accessToken = await SecureStore.getItemAsync(ACCESS_TOKEN_KEY);
  const refreshToken = await SecureStore.getItemAsync(REFRESH_TOKEN_KEY);
  return { accessToken, refreshToken };
}

async function storeTokens(accessToken, refreshToken) {
  await SecureStore.setItemAsync(ACCESS_TOKEN_KEY, accessToken);
  await SecureStore.setItemAsync(REFRESH_TOKEN_KEY, refreshToken);
}

async function clearTokens() {
  await SecureStore.deleteItemAsync(ACCESS_TOKEN_KEY);
  await SecureStore.deleteItemAsync(REFRESH_TOKEN_KEY);
}

async function refreshAccessToken(refreshToken) {
  const response = await api.post('/api/auth/refresh-token', {
    refreshToken,
  });
  const { accessToken, refreshToken: newRefreshToken } = response.data.data;
  await storeTokens(accessToken, newRefreshToken);
  return accessToken;
}

async function getDashboardSummary() {
  const response = await api.get('/api/reports/summary');
  return response.data;
}

async function getVehicles() {
  const response = await api.get('/api/vehicles');
  return response.data;
}

async function getMaintenance() {
  const response = await api.get('/api/maintenance');
  return response.data;
}

async function getNotifications() {
  const response = await api.get('/api/notifications');
  return response.data;
}

async function markNotificationRead(notificationId) {
  const response = await api.patch(`/api/notifications/${notificationId}/read`);
  return response.data;
}

async function getVehicleById(vehicleId) {
  const response = await api.get(`/api/vehicles/${vehicleId}`);
  return response.data;
}

async function createVehicle(vehicleData) {
  const response = await api.post('/api/vehicles', vehicleData);
  return response.data;
}

async function updateVehicle(vehicleId, vehicleData) {
  const response = await api.put(`/api/vehicles/${vehicleId}`, vehicleData);
  return response.data;
}

async function deleteVehicle(vehicleId) {
  const response = await api.delete(`/api/vehicles/${vehicleId}`);
  return response.data;
}

api.interceptors.request.use(
  async (config) => {
    const { accessToken } = await getStoredTokens();
    if (accessToken) {
      config.headers.Authorization = `Bearer ${accessToken}`;
    }
    return config;
  },
  (error) => Promise.reject(error),
);

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;

    if (error.response && error.response.status === 401) {
      if (originalRequest._retry) {
        // Already retried — clear credentials and reject.
        await clearTokens();
        return Promise.reject(error);
      }

      const { refreshToken } = await getStoredTokens();
      if (!refreshToken) {
        await clearTokens();
        return Promise.reject(error);
      }

      if (!isRefreshing) {
        isRefreshing = true;
        try {
          const newAccessToken = await refreshAccessToken(refreshToken);
          onRefreshed(newAccessToken);
        } catch (refreshError) {
          await clearTokens();
          refreshSubscribers.forEach((cb) => cb(refreshError));
          refreshSubscribers = [];
          return Promise.reject(refreshError);
        } finally {
          isRefreshing = false;
        }
      }

      return new Promise((resolve, reject) => {
        addRefreshSubscriber((token) => {
          if (token instanceof Error) {
            reject(token);
            return;
          }
          originalRequest.headers.Authorization = `Bearer ${token}`;
          resolve(api(originalRequest));
        });
      });
    }

    return Promise.reject(error);
  },
);

export { api, storeTokens, clearTokens, getStoredTokens, getDashboardSummary, getVehicles, getVehicleById, createVehicle, updateVehicle, deleteVehicle, getMaintenance, getNotifications, markNotificationRead };
export default api;
