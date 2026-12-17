// Konstanta global

export const PAGINATION = {
  DEFAULT_LIMIT: 20,
  MAX_LIMIT: 50,
};

export const VIDEO_STATUS = {
  PENDING_UPLOAD: "PENDING_UPLOAD",
  PROCESSING: "PROCESSING",
  READY: "READY",
  FAILED: "FAILED",
  DELETED: "DELETED",
};

export const NOTIFICATION_TYPES = {
  LIKE: "like",
  COMMENT: "comment",
  FOLLOW: "follow",
};

// Tautan dukungan resmi MokiBox (dipakai Pengaturan & halaman legal).
export const SUPPORT_ISSUES_URL =
  "https://github.com/pratamaWahyuadi/MokiBox-web/issues";

// Route dokumen legal (statis, di bawah layout utama yang butuh login).
export const LEGAL_PATHS = {
  privacy: "/settings/privacy",
  terms: "/settings/terms",
};
