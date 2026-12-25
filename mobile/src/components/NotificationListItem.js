import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { WHITE, TEXT_PRIMARY, TEXT_SECONDARY, CARD_BORDER, BRAND_DARK } from '../constants/brandColors';

export default function NotificationListItem({ notification, onMarkRead }) {
  return (
    <TouchableOpacity
      style={[styles.container, !notification.read && styles.unread]}
      onPress={onMarkRead}
      activeOpacity={0.8}
    >
      <View style={styles.body}>
        <View style={styles.info}>
          <Text style={[styles.title, !notification.read && { fontWeight: '800' }]}>
            {notification.title || 'Notification'}
          </Text>
          <Text style={styles.message}>{notification.message || ''}</Text>
          <View style={styles.metaRow}>
            <Text style={styles.meta}>{notification.type || ''}</Text>
            <Text style={styles.meta}>
              {'  •  '}
              {notification.read ? 'Read' : 'Unread'}
            </Text>
            <Text style={styles.meta}>
              {'  •  '}
              {notification.createdAt ? new Date(notification.createdAt).toLocaleDateString() : ''}
            </Text>
          </View>
        </View>
        {!notification.read && (
          <View style={styles.dot} />
        )}
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: WHITE,
    borderWidth: 1,
    borderColor: CARD_BORDER,
    borderRadius: 12,
    padding: 14,
    marginBottom: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 4,
    elevation: 2,
  },
  unread: {
    borderLeftWidth: 4,
    borderLeftColor: BRAND_DARK,
  },
  body: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  info: { flex: 1 },
  title: {
    color: TEXT_PRIMARY,
    fontSize: 15,
    fontWeight: '700',
    marginBottom: 2,
  },
  message: {
    color: TEXT_SECONDARY,
    fontSize: 13,
    marginBottom: 8,
    lineHeight: 18,
  },
  metaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  meta: {
    color: TEXT_SECONDARY,
    fontSize: 12,
    marginRight: 8,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: BRAND_DARK,
    marginLeft: 12,
    marginTop: 2,
  },
});
