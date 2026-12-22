import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, Modal, StyleSheet, View } from 'react-native';
import Application from '@/navigations/Application';
import { useAuthStore } from '@/store/authStore';
import { clearDriverSession } from '@/service/driverSession';
import { logoutDriverSession } from '@/service/rest/account';
import {
  authenticateBiometricAppLock,
  type BiometricFailure,
  readBiometricAppLockPreference,
} from '@/service/biometricAppLock';
import { BiometricAppLockContext } from '@/context/BiometricAppLockContext';
import { BiometricLockScreen } from './BiometricLockScreen';
import { SplashContent } from '@/screens/splash/SplashScreen';
import { logger } from '@/utils/logger';
import { useAppTranslation } from '@/hooks/useAppTranslation';

export function BiometricAppLockGate() {
  const { t } = useAppTranslation();
  const token = useAuthStore(state => state.token);
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [unlocked, setUnlocked] = useState(false);
  const [foreground, setForeground] = useState(AppState.currentState !== 'background');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<BiometricFailure | null>(null);
  const [route, setRoute] = useState<string>();
  const generation = useRef(0);
  const inFlight = useRef(false);
  const mounted = useRef(true);
  const background = useRef(!foreground);
  const prompt = useRef({ title: '', subtitle: '', cancel: '' });
  prompt.current = {
    title: t('appLock.promptTitle'),
    subtitle: t('appLock.promptSubtitle'),
    cancel: t('appLock.promptCancel'),
  };

  useEffect(() => {
    mounted.current = true;
    let cancelled = false;
    readBiometricAppLockPreference().then(value => {
      if (!cancelled) setEnabled(value);
    }).catch(() => {
      if (cancelled) return;
      setEnabled(true);
      setError('storage');
      logger.warn('app_lock.preference_failed', { scope: 'security' });
    });
    return () => {
      cancelled = true;
      mounted.current = false;
      generation.current++;
    };
  }, []);

  const updateEnabled = useCallback((next: boolean) => {
    // Enabling has already verified the device in the preference handler.
    setUnlocked(!background.current);
    setError(null);
    setEnabled(next);
  }, []);
  const context = useMemo(() => ({ enabled: enabled === true, updateEnabled }), [enabled, updateEnabled]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', state => {
      // iOS can become inactive for the native biometric sheet itself.
      if (state === 'background' && !background.current) {
        background.current = true;
        generation.current++;
        setForeground(false);
        setUnlocked(false);
        setError(null);
      } else if (state === 'active' && background.current) {
        background.current = false;
        setForeground(true);
      }
    });
    return () => subscription.remove();
  }, []);

  useEffect(() => {
    if (!token) {
      generation.current++;
      setError(null);
      setUnlocked(false);
    } else if (route === 'LoginScreen' && !background.current) {
      // A new password login already verified this driver. A restored session starts on Splash.
      setUnlocked(true);
    }
  }, [token, route]);

  const locked = Boolean(enabled && token && !unlocked);
  const authenticate = useCallback(async () => {
    if (!token || inFlight.current || background.current) return;
    const event = generation.current;
    inFlight.current = true;
    setBusy(true);
    setError(null);
    try {
      const result = await authenticateBiometricAppLock(prompt.current);
      const session = useAuthStore.getState();
      if (!mounted.current || event !== generation.current || session.token !== token) return;
      if (!session.sessionExpiresAt || session.sessionExpiresAt <= Date.now()) {
        await clearDriverSession();
      } else if (result.success) {
        setUnlocked(true);
        logger.info('app_lock.unlocked', { scope: 'security' });
      } else {
        setError(result.reason);
        logger.warn('app_lock.authentication_failed', { scope: 'security' });
      }
    } catch {
      if (mounted.current && event === generation.current) setError('storage');
    } finally {
      inFlight.current = false;
      if (mounted.current) setBusy(false);
    }
  }, [token]);

  useEffect(() => {
    if (locked && foreground && !busy && !error && route && route !== 'SplashScreen' && route !== 'LoginScreen') {
      void authenticate();
    }
  }, [locked, foreground, busy, error, route, authenticate]);

  const login = async () => {
    if (inFlight.current || !token) return;
    inFlight.current = true;
    setBusy(true);
    try {
      await logoutDriverSession();
    } catch {
      logger.warn('app_lock.remote_logout_failed', { scope: 'security' });
    } finally {
      try {
        if (useAuthStore.getState().token === token) await clearDriverSession();
      } catch {
        logger.warn('app_lock.session_clear_failed', { scope: 'security' });
      }
      inFlight.current = false;
      if (mounted.current) setBusy(false);
    }
  };

  if (enabled === null) return <SplashContent />;
  return (
    <BiometricAppLockContext.Provider value={context}>
      <View style={styles.root} pointerEvents={locked ? 'none' : 'auto'}
        accessibilityElementsHidden={locked}
        importantForAccessibility={locked ? 'no-hide-descendants' : 'auto'}>
        <Application onRouteChange={setRoute} />
      </View>
      {locked ? (
        <Modal visible animationType="none" onRequestClose={() => {}}>
          <BiometricLockScreen mode="locked" authenticating={busy || !foreground}
            error={error} onRetry={authenticate} onLogin={login} />
        </Modal>
      ) : null}
    </BiometricAppLockContext.Provider>
  );
}

const styles = StyleSheet.create({ root: { flex: 1 } });
