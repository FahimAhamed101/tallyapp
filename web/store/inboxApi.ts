import { api } from './api';

/**
 * Endpoints for the three things the operator controls directly rather than
 * merely observing: the in-app banners, the notices pushed to user inboxes, and
 * the support queue users write into.
 *
 * Injected here rather than added to `adminApi` so that saving copy does not
 * invalidate a single one of the statistics the dashboard watches — the two
 * concerns share a cache but not a lifetime.
 */

export interface AdminBanner {
  slot: 'wallet' | 'menu';
  title: string;
  body: string;
  note: string;
  footer: string;
  signature: string;
  active: boolean;
  /** True while the slot still shows the built-in copy. */
  isDefault: boolean;
  updatedAt: string;
  updatedBy: string;
}

export interface BannerInput {
  slot: string;
  title: string;
  body: string;
  note: string;
  footer: string;
  signature: string;
  active: boolean;
}

export interface SentNotice {
  id: string;
  title: string;
  body: string;
  createdAt: string;
  sentBy: string;
  userId: string;
  ownerName: string;
  ownerPhone: string;
}

export interface SupportTicket {
  id: string;
  title: string;
  body: string;
  read: boolean;
  answered: boolean;
  createdAt: string;
  userId: string;
  ownerName: string;
  ownerPhone: string;
}

export const inboxApi = api.injectEndpoints({
  endpoints: (build) => ({
    // ---- banners ---------------------------------------------------------
    banners: build.query<{ banners: AdminBanner[] }, void>({
      query: () => '/admin/banners',
      providesTags: [{ type: 'Banner', id: 'LIST' }],
    }),

    saveBanner: build.mutation<
      { ok: boolean; banner: AdminBanner; message: string },
      BannerInput
    >({
      query: (body) => ({ url: '/admin/banners', method: 'PUT', body }),
      invalidatesTags: [{ type: 'Banner', id: 'LIST' }],
    }),

    // ---- notices ---------------------------------------------------------
    sentNotifications: build.query<{ items: SentNotice[] }, void>({
      query: () => '/admin/notifications',
      providesTags: [{ type: 'Notification', id: 'LIST' }],
    }),

    /**
     * `userId: 'all'` broadcasts. The response says how many inboxes received
     * it, which is the only honest confirmation available — the app is not
     * connected, so nothing is "delivered", only written.
     */
    sendNotification: build.mutation<
      { ok: boolean; sent: number; message: string },
      { userId: string; title: string; body: string }
    >({
      query: (body) => ({ url: '/admin/notifications', method: 'POST', body }),
      invalidatesTags: [
        { type: 'Notification', id: 'LIST' },
        // The toolbar badge is denormalised onto the profile, so the user rows
        // that display it are stale as soon as anything is sent.
        { type: 'User', id: 'LIST' },
        'Stats',
      ],
    }),

    // ---- support queue ---------------------------------------------------
    supportTickets: build.query<{ items: SupportTicket[] }, void>({
      query: () => '/admin/support',
      providesTags: (result) =>
        result
          ? [
              ...result.items.map((t) => ({ type: 'Support' as const, id: t.id })),
              { type: 'Support' as const, id: 'LIST' },
            ]
          : [{ type: 'Support' as const, id: 'LIST' }],
    }),

    replySupport: build.mutation<
      { ok: boolean; message: string },
      { id: string; body: string }
    >({
      query: ({ id, body }) => ({
        url: `/admin/support/${id}`,
        method: 'POST',
        body: { body },
      }),
      invalidatesTags: (_r, _e, { id }) => [
        { type: 'Support', id },
        { type: 'Support', id: 'LIST' },
        { type: 'Notification', id: 'LIST' },
      ],
    }),
  }),
});

export const {
  useBannersQuery,
  useSaveBannerMutation,
  useSentNotificationsQuery,
  useSendNotificationMutation,
  useSupportTicketsQuery,
  useReplySupportMutation,
} = inboxApi;