// Isomorphic Pusher channel + event name conventions (safe on server & client).

// Channels prefixed `private-` require a signed subscription from
// /api/pusher/auth, which checks the caller's session and membership.
// `public-readiness` feeds the public student board and stays open.
export const channels = {
  unit: (unitId: string) => `private-unit-${unitId}`,
  user: (userId: string) => `private-user-${userId}`,
  workroom: (slug: string) => `private-workroom-${slug}`,
  sharedTable: (tableId: string) => `private-shared-table-${tableId}`,
  adminNotices: "private-admin-notices",
  publicReadiness: "public-readiness",
};

export const events = {
  newNotice: "new-notice",
  readinessUpdated: "readiness-updated",
  noticeArchived: "notice-archived",
  userNotification: "user-notification",
  workroomMessage: "workroom-message",
} as const;
