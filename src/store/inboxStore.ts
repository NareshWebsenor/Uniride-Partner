import { create } from "zustand";
import {
  createDemoConversations,
  MAX_CHAT_MESSAGE_LENGTH,
} from "@/constants/inbox";
import type { ChatTime, DemoConversation, DemoMessage } from "@/interface/inbox.type";
import type { DriverTrip } from "@/interface/trip.type";
import { logger } from "@/utils/logger";

interface InboxState {
  conversations: readonly DemoConversation[];
  markRead: (id: string) => void;
  send: (id: string, text: string) => boolean;
  openTripConversation: (trip: DriverTrip) => string;
  reset: () => void;
}
let sequence = 0;

function toChatTime(iso: string | null | undefined): ChatTime {
  const date = iso ? new Date(iso) : new Date();
  const valid = Number.isNaN(date.getTime()) ? new Date() : date;
  const hour24 = valid.getHours();
  return {
    hour: hour24 % 12 || 12,
    minute: valid.getMinutes(),
    period: hour24 >= 12 ? "pm" : "am",
  };
}

// Intentionally no persist middleware, API, socket or device contact integration.
export const useInboxStore = create<InboxState>((set, get) => ({
  conversations: createDemoConversations(),
  markRead: (id) => {
    if (!get().conversations.some((item) => item.id === id && item.unread > 0))
      return;
    set((state) => ({
      conversations: state.conversations.map((item) =>
        item.id === id ? { ...item, unread: 0 } : item
      ),
    }));
    logger.debug("inbox.preview_read", { scope: "inbox" });
  },
  openTripConversation: (trip) => {
    const id = trip.booking_id;
    const displayName = trip.passenger_name?.trim() || trip.booking_reference;
    const existing = get().conversations.find((item) => item.id === id);
    if (existing) {
      if (
        existing.displayName !== displayName ||
        existing.phone !== trip.passenger_phone
      ) {
        set((state) => ({
          conversations: state.conversations.map((item) =>
            item.id === id
              ? { ...item, displayName, phone: trip.passenger_phone }
              : item
          ),
        }));
      }
      return id;
    }
    const created: DemoConversation = {
      id,
      nameKey: "inbox.priya",
      displayName,
      bookingId: trip.booking_id,
      bookingReference: trip.booking_reference,
      phone: trip.passenger_phone,
      kind: "scheduled",
      schedule: "today",
      pickupTime: toChatTime(trip.pickup_at),
      age: "now",
      unread: 0,
      messages: [],
    };
    set((state) => ({
      conversations: [created, ...state.conversations],
    }));
    return id;
  },
  send: (id, raw) => {
    const text = raw.trim();
    if (
      !text ||
      text.length > MAX_CHAT_MESSAGE_LENGTH ||
      !get().conversations.some((item) => item.id === id)
    )
      return false;
    const now = new Date();
    const hour = now.getHours();
    const message: DemoMessage = {
      id: `local-${now.getTime()}-${++sequence}`,
      sender: "driver",
      content: { kind: "text", text },
      local: true,
      day: "today",
      time: {
        hour: hour % 12 || 12,
        minute: now.getMinutes(),
        period: hour >= 12 ? "pm" : "am",
      },
    };
    set((state) => ({
      conversations: state.conversations.map((item) =>
        item.id === id
          ? {
              ...item,
              age: "now",
              unread: 0,
              messages: [...item.messages, message],
            }
          : item
      ),
    }));
    logger.debug("inbox.preview_message_added", { scope: "inbox" });
    return true;
  },
  reset: () => set({ conversations: createDemoConversations() }),
}));
