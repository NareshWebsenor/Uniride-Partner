import { useAuthStore } from '@/store/authStore';
import { useRegistrationStore } from '@/store/registrationStore';

export function hasDriverSession() {
  const { token, sessionExpiresAt } = useAuthStore.getState();
  return Boolean(token && sessionExpiresAt && sessionExpiresAt > Date.now());
}

export function canDriverGoOnline() {
  return !hasPendingApplication() && hasDriverSession() && useAuthStore.getState().driverProfile?.status === 'active';
}

export function hasPendingApplication() {
  const status = useRegistrationStore.getState().draft?.status;
  return status === 'pending_review' || status === 'activation_pending';
}
