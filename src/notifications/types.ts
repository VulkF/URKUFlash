export type NotificationType = 'NEW_DELIVERY_REQUEST' | 'NEW_APPLICATION' | 'COURIER_SELECTED' | 'APPLICATION_REJECTED' | 'ORDER_PICKED_UP' | 'ORDER_IN_TRANSIT' | 'ORDER_DELIVERED' | 'ORDER_CANCELLED';
export interface UserNotification {
  id: string;
  user_id: string;
  type: NotificationType;
  title: string;
  body: string;
  request_id: string | null;
  event_key: string;
  created_at: string;
  read_at: string | null;
}
export interface NotificationPreferences {
  user_id: string;
  in_app_enabled: boolean;
  push_enabled: boolean;
  updated_at?: string;
}
export interface NotificationTarget { notificationId: string; userId: string }
