import { useRef, useState } from 'react';
import { useAppTranslation } from '@/hooks/useAppTranslation';
import { useBiometricAppLock } from '@/context/BiometricAppLockContext';
import {
  type BiometricFailure,
  disableBiometricAppLock,
  enableBiometricAppLock,
} from '@/service/biometricAppLock';

export function useBiometricAppLockPreference() {
  const { t } = useAppTranslation();
  const { enabled, updateEnabled } = useBiometricAppLock();
  const pending = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<BiometricFailure | null>(null);

  const onValueChange = async (nextEnabled: boolean) => {
    if (pending.current || nextEnabled === enabled) {
      return;
    }
    pending.current = true;
    setBusy(true);
    setError(null);
    const result = nextEnabled
      ? await enableBiometricAppLock({
          title: t('appLock.promptTitle'),
          subtitle: t('appLock.promptSubtitle'),
          cancel: t('appLock.promptCancel'),
        })
      : await disableBiometricAppLock();
    if (result.success) {
      updateEnabled(nextEnabled);
    } else {
      setError(result.reason);
    }
    pending.current = false;
    setBusy(false);
  };

  return {
    enabled,
    busy,
    onValueChange,
    error: error ? t(`appLock.errors.${error}`) : null,
    dismissError: () => setError(null),
  };
}
