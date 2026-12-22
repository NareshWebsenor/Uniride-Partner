import { ENDPOINTS } from '../config';
import { logger } from '@/utils/logger';
import { unregisterDriverPush } from '../driverPush';
import { driverRequest, DriverApiError } from './driverClient';

export const logoutDriverSession = async (): Promise<void> => {
  logger.info('driver_logout.started', { scope: 'auth' });
  const resume = await unregisterDriverPush();
  try {
    const result = await driverRequest<{ logged_out: boolean } | undefined>(ENDPOINTS.DRIVER_AUTH.LOGOUT, {
      method: 'POST',
      authenticated: true,
    });
    // Older deployments return an empty HTTP 204.
    if (result && result.logged_out !== true) throw new DriverApiError(200, 'invalid_response');
  } catch (error) {
    resume?.();
    throw error;
  }
  logger.info('driver_logout.succeeded', { scope: 'auth' });
};

// Retained only for the deferred biometric gate session cleanup.
export const logoutCustomerSession = async (): Promise<void> => {
  try {
    logger.info('account.logout.start', { scope: 'auth' });
    const { client } = await import('./index');
    await client.post(ENDPOINTS.CUSTOMER_AUTH.LOGOUT, undefined, {
      timeout: 10_000,
    });
    logger.info('account.logout.success', { scope: 'auth' });
  } catch (error: unknown) {
    const status =
      typeof error === 'object' &&
      error !== null &&
      'status' in error &&
      typeof error.status === 'number'
        ? error.status
        : undefined;
    logger.warn('account.logout.error', {
      scope: 'auth',
      status,
    });
    throw error;
  }
};
