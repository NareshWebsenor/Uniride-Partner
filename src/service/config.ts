import {
  BASE_URL_DEV,
  BUCKET_URL,
  BASE_URL_PROD,
  GOOGLE_MAP_API_KEY,
  GOOGLE_ROUTES_API_KEY,
  DRIVER_API_BASE_URL_DEV,
  DRIVER_API_BASE_URL_PROD,
  UNIRIDE_WORKSPACE,
} from "@env";

let MODE: "DEV" | "PROD" = __DEV__ ? "DEV" : "PROD";

const configuredBaseUrl = MODE === "DEV" ? BASE_URL_DEV : BASE_URL_PROD;
export const BASE_URL = `${configuredBaseUrl}`.replace(/\/+$/, "");
export const SOCKET_URL = BASE_URL;
export const API_URL = `${BASE_URL}/api/v1`;
export const ASSETS_URL = `${BUCKET_URL}`;
export const GOOGLE_API_KEY = GOOGLE_MAP_API_KEY;
export const GOOGLE_ROUTES_KEY = GOOGLE_ROUTES_API_KEY;
// Driver endpoints are /v1, independent of the retained legacy /api/v1 client.
const driverOrigin = (__DEV__ ? DRIVER_API_BASE_URL_DEV : DRIVER_API_BASE_URL_PROD) ?? '';
const normalizedOrigin = driverOrigin.trim().replace(/\/+$/, '');
export const DRIVER_BASE_URL = /^https:\/\/[a-z0-9.-]+(?::\d+)?$/i.test(normalizedOrigin) ? normalizedOrigin : '';
export const DRIVER_API_URL = DRIVER_BASE_URL ? `${DRIVER_BASE_URL}/v1` : '';
export const DRIVER_WORKSPACE = (UNIRIDE_WORKSPACE ?? 'uniride').trim().toLowerCase();

export const ENDPOINTS = {
  DRIVER_AUTH: {
    ACTIVATE: '/driver-auth/activate',
    LOGIN: '/driver-auth/login',
    LOGOUT: '/driver-auth/logout',
  },
  DRIVER: {
    ME: '/driver/me',
    ME_PHOTO: '/driver/me/photo',
    AVAILABILITY: '/driver/availability',
  },
  DRIVER_TRIPS: {
    LOCATION: '/driver-trips/location',
    DEVICES: '/driver-trips/devices',
    RESPOND: (id: string) => `/driver-trips/offers/${encodeURIComponent(id)}/respond`,
    LIST: '/driver-trips',
    OFFERS: '/driver-trips/offers',
    ACTION: (bookingId: string) => `/driver-trips/${encodeURIComponent(bookingId)}/actions`,
  },
  DRIVER_SOCKET_PATH: '/driver-socket',
  DRIVER_REGISTRATION: {
    FORM: '/driver-registration/form',
    EMAIL_CODE: '/driver-registration/email-code',
    VERIFY: '/driver-registration/verify',
    PHONE: '/driver-registration/phone',
    PHONE_VERIFY: '/driver-registration/phone/verify',
    PASSWORD: '/driver-registration/password',
    DRIVE_MODE: '/driver-registration/drive-mode',
    PREFERENCES: '/driver-registration/preferences',
    VEHICLE_FIELDS: '/driver-registration/vehicle-fields',
    VEHICLE_FIELDS_SUBMIT: '/driver-registration/vehicle-fields/submit',
    DRIVER_FIELDS: '/driver-registration/driver-fields',
    FILES: '/driver-registration/files',
    DRIVER_FIELDS_SUBMIT: '/driver-registration/driver-fields/submit',
  },
  AUTH: {
    LOGIN: "auth/otp/send",
    OTP_VERIFY: "auth/otp/verify",
    RESEND_OTP: "auth/otp/resend",
    REFRESH_TOKEN: "auth/token/refresh",
    LOGOUT: "auth/logout",
  },
  CUSTOMER_AUTH: {
    REQUEST_PHONE_OTP: "customer-auth/otp/phone",
    REQUEST_EMAIL_OTP: "customer-auth/otp/email",
    VERIFY_OTP: "customer-auth/otp/verify",
    LOGOUT: "customer-auth/logout",
  },
  CUSTOMER: {
    CUSTOMERS: "customers",
    CUSTOMER_BY_ID: (id: string) => `customers/${id}`,
  },
  ONBOARDING: {
    ONBOARDING_STATUS: "onboarding/status",
  },
  USER: {
    USER: "onboarding/profile",
  },
  COMMON: {
    CONFIG: "config/all",
  },
  SERVICE: {
    SERVICE_PROVIDERS: "customer-services",
  },
};
