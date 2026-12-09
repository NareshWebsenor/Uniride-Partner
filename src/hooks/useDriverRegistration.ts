import { registrationSummary } from '@/utils/registrationSummary';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useAppTranslation } from '@/hooks/useAppTranslation';
import { useRetryCountdown } from '@/hooks/useRetryCountdown';
import {
  clearRegistrationCredential,
  getRegistrationCredential,
  savePendingDriverSession,
  saveRegistrationCredential,
} from '@/service/driverSession';
import {
  loadRegistrationForm,
  loadVehicleOptions,
  saveRegistrationVehicle,
  setRegistrationDriveMode,
  submitRegistration,
  saveRegistrationPreferences,
} from '@/service/rest/auth';
import { DriverApiError } from '@/service/rest/driverClient';
import {
  beginRegistrationDraft,
  saveRegistrationStatus,
  useRegistrationStore,
} from '@/store/registrationStore';
import { cleanAnswers, validateAnswers } from '@/utils/registrationValidation';
import {
  buildVehicle,
  emptyVehicleDraft,
  resolveVehicleFields,
  validateVehicle,
  vehicleToDraft,
} from '@/utils/registrationVehicle';
import { driverErrorMessage } from '@/utils/driverApiError';
import type {
  Answer,
  RegistrationCredential,
  RegistrationForm,
  VehicleDraft,
  VehicleOptions,
} from '@/interface/driverRegistration.type';
import type { TRootStack } from '@/interface/navigation.type';

export type RegistrationStep =
  | 'mode'
  | 'services'
  | 'workPreference'
  | 'vehicleFields'
  | 'form'
  | 'review';

export function useDriverRegistration() {
  const navigation = useNavigation<NativeStackNavigationProp<TRootStack>>();
  const { t } = useAppTranslation();
  const draft = useRegistrationStore(state => state.draft);
  const storageError = useRegistrationStore(state => state.storageError);
  const [credential, setCredential] = useState<RegistrationCredential | null>(
    null,
  );
  const [form, setForm] = useState<RegistrationForm | null>(null);
  const [options, setOptions] = useState<VehicleOptions | null>(null);
  const [step, setStep] = useState<RegistrationStep>('mode');
  const [vehicleAccess, setVehicleAccess] = useState(false);
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [uploads, setUploads] = useState(0);
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [vehicleErrors, setVehicleErrors] = useState<Record<string, string>>(
    {},
  );
  const [lockedUntil, setLockedUntil] = useState(0);
  const cooldown = useRetryCountdown(lockedUntil);
  const active = useRef(true);
  const credentialRef = useRef<RegistrationCredential | null>(null);
  const running = useRef(false);

  const errorHandler = async (failure: unknown) => {
    if (!active.current) return;
    const message = driverErrorMessage(failure);
    setError(message);
    if (failure instanceof DriverApiError && failure.status === 429) {
      setLockedUntil(Date.now() + (failure.retryAfterSeconds ?? 60) * 1000);
    }
    if (
      failure instanceof DriverApiError &&
      [401, 409].includes(failure.status)
    ) {
      try {
        await clearRegistrationCredential();
        const email =
          credentialRef.current?.email ??
          useRegistrationStore.getState().draft?.email;
        if (active.current) {
          navigation.reset({
            index: 0,
            routes: [
              {
                name: 'LoginScreen',
                params: { email, register: true, notice: message },
              },
            ],
          });
        }
      } catch {
        if (active.current) setError(t('driverRegistration.storageFailed'));
      }
    }
  };

  const run = async (operation: () => Promise<void>) => {
    if (running.current || lockedUntil > Date.now()) return;
    running.current = true;
    setBusy(true);
    setError('');
    try {
      await operation();
    } catch (failure) {
      await errorHandler(failure);
    } finally {
      running.current = false;
      if (active.current) setBusy(false);
    }
  };

  const updateCredential = async (nextCred: RegistrationCredential) => {
    await saveRegistrationCredential(nextCred);
    if (!active.current) return;
    credentialRef.current = nextCred;
    setCredential(nextCred);
  };

  const applyForm = async (response: RegistrationForm) => {
    await beginRegistrationDraft(response);
    if (!active.current) return;
    setForm(response);
    setAgreed(response.terms_accepted === true);
  };

  const openVehicleFields = async (token: string, response: RegistrationForm) => {
    const catalog = await loadVehicleOptions(token);
    if (!active.current) return;
    setOptions(catalog);
    const vehicle = useRegistrationStore.getState().draft?.vehicle ??
      (response.vehicle ? vehicleToDraft(response.vehicle, catalog) : emptyVehicleDraft());
    useRegistrationStore.getState().setVehicle({
      ...vehicle,
      amenity_ids: vehicle.amenity_ids.filter(id => catalog.amenities.some(item => item.amenity_id === id)),
    });
    setStep('vehicleFields');
  };

  const finishRegistration = async (id: string, email: string) => {
    const summary = form && draft ? registrationSummary(form, draft, options) : undefined;
    const activeCred = credentialRef.current ?? credential;
    if (activeCred?.token && typeof savePendingDriverSession === 'function') {
      await savePendingDriverSession({
        token: activeCred.token,
        applicationId: id || activeCred.applicationId,
        email: email || activeCred.email,
        name: summary?.name,
        expiresAt: activeCred.expiresAt,
      });
    }
    // Persist the terminal state before deleting the consumed invitation.
    await saveRegistrationStatus(id, email, 'pending_review', summary);
    await clearRegistrationCredential();
    if (active.current) navigation.reset({
      index: 0,
      routes: [{ name: 'MainStack' }],
    });
  };

  const load = () =>
    void run(async () => {
      const saved = await getRegistrationCredential();
      if (!active.current) return;
      if (!saved) {
        navigation.replace('LoginScreen', {
          register: true,
          notice: t('driverRegistration.verifyAgain'),
        });
        return;
      }
      if ((saved.phoneRequired && !saved.phoneVerified) || !saved.passwordSet) {
        navigation.replace('LoginScreen');
        return;
      }
      setCredential(saved);
      credentialRef.current = saved;
      const response = await loadRegistrationForm(saved.token);
      if (!active.current) return;
      if (
        response.state === 'pending_review' ||
        response.state === 'activation_pending'
      ) {
        if (typeof savePendingDriverSession === 'function') {
          await savePendingDriverSession({
            token: saved.token,
            applicationId: response.application_id || saved.applicationId,
            email: response.email || saved.email,
            expiresAt: response.expires_at ?? saved.expiresAt,
          });
        }
        await saveRegistrationStatus(
          response.application_id,
          response.email,
          response.state,
        );
        await clearRegistrationCredential();
        if (active.current) {
          navigation.replace('MainStack');
        }
        return;
      }
      if (response.state === 'active') {
        await clearRegistrationCredential();
        if (active.current) {
          navigation.replace('LoginScreen', {
            email: response.email,
            notice: t('driverRegistration.activeNotice'),
          });
        }
        return;
      }
      const nextCred: RegistrationCredential = {
        ...saved,
        ...(response.expires_at && Number.isFinite(Date.parse(response.expires_at))
          ? { expiresAt: response.expires_at }
          : {}),
      };
      await updateCredential(nextCred);
      await applyForm(response);
      const effectiveMode = response.drive_mode ?? nextCred.driveMode ?? null;
      if (effectiveMode && !useRegistrationStore.getState().draft?.driveMode) {
        useRegistrationStore.getState().setDriveMode(effectiveMode);
      }
      if (!effectiveMode || useRegistrationStore.getState().draft?.driveMode !== effectiveMode ||
          (!nextCred.driveModeSet && !response.drive_mode)) {
        setStep('mode');
        return;
      }
      if (response.driver_fields_submitted && response.fleet_required) {
        setVehicleAccess(true);
        setStep('review');
        await openVehicleFields(saved.token, response);
        return;
      }
      setStep('services');
    });

  useEffect(() => {
    active.current = true;
    load();
    return () => {
      active.current = false;
    };
    // Loading is per screen entry, not on translated copy changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const onBusyChange = useCallback(
    (uploading: boolean) =>
      setUploads(count => Math.max(0, count + (uploading ? 1 : -1))),
    [],
  );
  const onApiError = (failure: unknown) => {
    if (
      failure instanceof DriverApiError &&
      [401, 409, 429].includes(failure.status)
    ) {
      void errorHandler(failure);
    }
  };
  const updateAnswer = useCallback((key: string, value: Answer | undefined) => {
    useRegistrationStore.getState().updateAnswer(key, value);
    setVehicleAccess(false);
    setFieldErrors(previous => {
      if (!(key in previous)) return previous;
      const remaining = { ...previous };
      delete remaining[key];
      return remaining;
    });
  }, []);
  const updateVehicle = useCallback((value: VehicleDraft) => {
    useRegistrationStore.getState().setVehicle(value);
    setVehicleErrors({});
  }, []);

  const vehicleFields = resolveVehicleFields(options, form);

  const next = () => {
    if (!form || !credential || !draft || busy || uploads || cooldown) return;
    setError('');
    if (step === 'mode') {
      const selectedMode = draft.driveMode;
      if (!selectedMode) {
        setError(t('driverRegistration.chooseMode'));
        return;
      }
      void run(async () => {
        await setRegistrationDriveMode(credential.token, selectedMode);
        setVehicleAccess(false);
        setOptions(null);
        if (!active.current) return;
        await updateCredential({ ...credential, driveMode: selectedMode, driveModeSet: true });
        if (active.current) setStep('services');
      });
    } else if (step === 'services') {
      if (!draft.services.length) {
        setError(t('driverRegistration.preferencesRequired'));
        return;
      }
      setStep('workPreference');
    } else if (step === 'workPreference') {
      if (!draft.driveMode || !draft.services.length || !draft.driverType ||
          (draft.driveMode === 'own_vehicle' && draft.driverType === 'salary')) {
        setError(t('driverRegistration.preferencesRequired'));
        return;
      }
      const driverType = draft.driverType;
      const driveMode = draft.driveMode;
      void run(async () => {
        await saveRegistrationPreferences(credential.token, draft.services, driverType);
        if (!active.current) return;
        const response = await loadRegistrationForm(credential.token);
        if (!active.current) return;
        await applyForm(response);
        // A sparse state response must not discard preferences just saved above.
        useRegistrationStore.getState().setDriveMode(driveMode);
        useRegistrationStore.getState().setServices(draft.services);
        useRegistrationStore.getState().setDriverType(driverType);
        setVehicleAccess(false);
        setStep('form');
      });
    } else if (step === 'vehicleFields' && draft.vehicle && options && vehicleAccess) {
      const errors = validateVehicle(draft.vehicle, options, vehicleFields);
      setVehicleErrors(errors);
      if (Object.keys(errors).length) return;
      const vehiclePayload = buildVehicle(draft.vehicle, options, vehicleFields);
      void run(async () => {
        const response = await saveRegistrationVehicle(credential.token, vehiclePayload);
        await finishRegistration(response.id, form.email);
      });
    } else if (step === 'form') {
      const errors = validateAnswers(form.fields, draft.answers, form.email);
      setFieldErrors(errors);
      if (Object.keys(errors).length) return;
      setStep('review');
    } else if (step === 'review') {
      if (vehicleAccess) {
        void run(() => openVehicleFields(credential.token, form));
        return;
      }
      const errors = validateAnswers(form.fields, draft.answers, form.email);
      if (Object.keys(errors).length) {
        setFieldErrors(errors);
        setStep('form');
        return;
      }
      if (!draft.driveMode) {
        setStep('mode');
        return;
      }
      if (!agreed) {
        setError(t('driverRegistration.acceptTermsRequired'));
        return;
      }
      void run(async () => {
        const response = await submitRegistration({
          token: credential.token,
          answers: cleanAnswers(form.fields, draft.answers, form.email),
          accept_terms: true,
        });
        if (!active.current) return;
        if (response.fleet_required) {
          setVehicleAccess(true);
          await openVehicleFields(credential.token, form);
        } else {
          await finishRegistration(response.id, form.email);
        }
      });
    }
  };

  const back = useCallback(() => {
    if (running.current || uploads > 0) return true;
    if (step === 'mode') {
      navigation.replace('LoginScreen', { email: draft?.email, register: true });
    } else if (step === 'services') {
      setStep('mode');
    } else if (step === 'workPreference') {
      setStep('services');
    } else if (step === 'vehicleFields') {
      setVehicleAccess(false);
      setStep('form');
    } else if (step === 'form') {
      setVehicleAccess(false);
      setStep('workPreference');
    } else {
      setStep('form');
    }
    return true;
  }, [
    step,
    uploads,
    draft?.email,
    draft?.driveMode,
    navigation,
  ]);

  return {
    credential,
    form,
    draft,
    options,
    vehicleFields,
    vehicleAccess,
    step,
    agreed,
    setAgreed,
    busy,
    uploading: uploads > 0,
    error,
    fieldErrors,
    vehicleErrors,
    storageError,
    cooldown,
    next,
    back,
    load,
    onApiError,
    onBusyChange,
    updateAnswer,
    updateVehicle,
  };
}
