import { supabase } from '../services/supabase';
import type { NotificationPreferences, UserNotification } from './types';

const notificationColumns = 'id,user_id,type,title,body,request_id,event_key,created_at,read_at';
async function call<T = void>(name: string, params: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await supabase.rpc(name, params);
  if (error) throw error;
  return data as T;
}
export const notificationRepository = {
  async list(userId: string, limit = 50): Promise<UserNotification[]> {
    const { data, error } = await supabase.from('notifications').select(notificationColumns).eq('user_id', userId).order('created_at', { ascending: false }).order('id', { ascending: false }).limit(Math.max(1, Math.min(500, limit)));
    if (error) throw error;
    return (data ?? []) as UserNotification[];
  },
  async get(id: string, userId: string): Promise<UserNotification | null> {
    const { data, error } = await supabase.from('notifications').select(notificationColumns).eq('id', id).eq('user_id', userId).maybeSingle();
    if (error) throw error;
    return data as UserNotification | null;
  },
  async unreadCount(userId: string): Promise<number> {
    const { count, error } = await supabase.from('notifications').select('id', { count: 'exact', head: true }).eq('user_id', userId).is('read_at', null);
    if (error) throw error;
    return count ?? 0;
  },
  async preferences(userId: string): Promise<NotificationPreferences> {
    const { data, error } = await supabase.from('notification_preferences').select('user_id,in_app_enabled,push_enabled,updated_at').eq('user_id', userId).maybeSingle();
    if (error) throw error;
    return data ?? { user_id: userId, in_app_enabled: true, push_enabled: false };
  },
  async pushCapability(): Promise<boolean> {
    const data = await call<Record<string, unknown>>('get_app_capabilities');
    return data?.push === true;
  },
  markRead: (userId: string, ids: string[] | null = null) => call('mark_notifications_read', { p_expected_user_id: userId, p_ids: ids }),
  updatePreferences: (userId: string, preferences: Pick<NotificationPreferences, 'in_app_enabled' | 'push_enabled'>) => call('update_notification_preferences', { p_expected_user_id: userId, p_in_app_enabled: preferences.in_app_enabled, p_push_enabled: preferences.push_enabled }),
  registerDevice: (userId: string, installationId: string, token: string) => call<string>('register_push_device', { p_expected_user_id: userId, p_installation_id: installationId, p_expo_push_token: token }),
  async unregisterDevice(userId: string, installationId: string, signal?: AbortSignal): Promise<void> {
    const operation = supabase.rpc('unregister_push_device', { p_expected_user_id: userId, p_installation_id: installationId });
    const { error } = await (signal ? operation.abortSignal(signal) : operation);
    if (error) throw error;
  },
};
