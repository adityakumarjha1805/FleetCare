import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import * as SecureStore from 'expo-secure-store';
import api, { storeTokens, clearTokens, getStoredTokens } from '../services/api';

const ACCESS_TOKEN_KEY = 'telfay_mobile_access_token';

const AuthContext = createContext();

export const useAuth = () => useContext(AuthContext);

export const AuthProvider = ({ children }) => {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [user, setUser] = useState(null);
  const [error, setError] = useState('');

  // Restore session on app launch — verify with backend before marking authenticated.
  const restoreSession = useCallback(async () => {
    setIsLoading(true);
    setError('');
    try {
      const { accessToken } = await getStoredTokens();
      if (!accessToken) {
        setIsAuthenticated(false);
        setUser(null);
        return;
      }

      // Verify session with backend before marking authenticated.
      const response = await api.get('/api/auth/me');
      if (response.data && response.data.success && response.data.data && response.data.data.user) {
        setUser(response.data.data.user);
        setIsAuthenticated(true);
      } else {
        await clearTokens();
        setIsAuthenticated(false);
        setUser(null);
      }
    } catch (err) {
      await clearTokens();
      setIsAuthenticated(false);
      setUser(null);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    restoreSession();
  }, [restoreSession]);

  const login = useCallback(async (credentials) => {
    setIsLoading(true);
    setError('');
    try {
      const response = await api.post('/api/auth/login-mobile', {
        email: credentials.email,
        password: credentials.password,
        deviceId: 'mobile',
      });

      if (response.data && response.data.success && response.data.data) {
        const { accessToken, refreshToken, user: userData } = response.data.data;
        await storeTokens(accessToken, refreshToken);
        setUser(userData);
        setIsAuthenticated(true);
        return true;
      }
      setError('Login failed. Please try again.');
      return false;
    } catch (err) {
      if (err.response && err.response.data && err.response.data.error) {
        setError(err.response.data.error.message || 'Login failed.');
      } else {
        setError('Network error. Please try again.');
      }
      return false;
    } finally {
      setIsLoading(false);
    }
  }, []);

  const register = useCallback(async (userDetails) => {
    setIsLoading(true);
    setError('');
    try {
      const response = await api.post('/api/auth/register-mobile', {
        name: userDetails.name,
        email: userDetails.email,
        password: userDetails.password,
        deviceId: 'mobile',
      });

      if (response.data && response.data.success && response.data.data) {
        const { accessToken, refreshToken, user: userData } = response.data.data;
        await storeTokens(accessToken, refreshToken);
        setUser(userData);
        setIsAuthenticated(true);
        return true;
      }
      setError('Registration failed. Please try again.');
      return false;
    } catch (err) {
      if (err.response && err.response.data && err.response.data.error) {
        setError(err.response.data.error.message || 'Registration failed.');
      } else {
        setError('Network error. Please try again.');
      }
      return false;
    } finally {
      setIsLoading(false);
    }
  }, []);

  const logout = useCallback(async () => {
    try {
      const { refreshToken } = await getStoredTokens();
      if (refreshToken) {
        await api.post('/api/auth/logout-mobile', {
          refreshToken,
        });
      }
    } catch {
      // Ignore logout errors — clear local state regardless.
    } finally {
      await clearTokens();
      setUser(null);
      setIsAuthenticated(false);
      setError('');
    }
  }, []);

  return (
    <AuthContext.Provider
      value={{
        isAuthenticated,
        isLoading,
        user,
        error,
        login,
        register,
        logout,
        restoreSession,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};
