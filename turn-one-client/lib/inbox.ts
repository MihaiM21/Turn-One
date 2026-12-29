import { getAuthToken } from "@/lib/auth-utils";
import { notifyInboxChanged } from "@/lib/inbox-events";
import { fetchWithAuth } from "@/lib/userService";

export interface Notification {
  id: string;
  notificationId: string;
  title: string;
  message: string;
  type: string;
  isRead: boolean;
  readAt: string | null;
  receivedAt: string;
  createdAt: string;
}

export interface NotificationStats {
  totalNotifications: number;
  unreadCount: number;
  readCount: number;
}

export const NOTIFICATIONS_SHOWN = 50;

const ask = async <T>(path: string, method = "GET"): Promise<T> => (await fetchWithAuth(path, getAuthToken() ?? "", { method })).data;

export const newestFirst = (list: Notification[]) => [...list].sort((a, b) => Date.parse(b.receivedAt) - Date.parse(a.receivedAt));

/** `INFO` as a word: `Info`. */
export const typeWord = (type: string) => type.charAt(0).toUpperCase() + type.slice(1).toLowerCase();

export const getNotifications = () => ask<Notification[]>(`Notification?limit=${NOTIFICATIONS_SHOWN}`).then(newestFirst);
export const getNotificationStats = () => ask<NotificationStats>("Notification/stats");
export const markRead = (notificationId: string) => ask<void>(`Notification/${notificationId}/read`, "POST").then(notifyInboxChanged);
export const markAllRead = () => ask<void>("Notification/read-all", "POST").then(notifyInboxChanged);
