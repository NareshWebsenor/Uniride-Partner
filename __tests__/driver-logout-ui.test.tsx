import { useAuthStore } from '@/store/authStore';
import { saveRegistrationStatus, useRegistrationStore } from '@/store/registrationStore';
import React from 'react';
import Renderer, { act } from 'react-test-renderer';
import { BottomSheet, Button, Text } from '@/components/ui';
import LogoutSheet from '@/screens/main/menu/LogoutSheet';
import { logoutDriverSession } from '@/service/rest/account';
import { clearDriverSession } from '@/service/driverSession';
import { useDriverOnboardingStore } from '@/store/driverOnboardingStore';
import i18n from '@/localizations';

const mockReset = jest.fn();
jest.mock('@react-navigation/native', () => ({ useNavigation: () => ({ reset: mockReset }) }));
jest.mock('@/service/rest/account', () => ({ logoutDriverSession: jest.fn() }));
jest.mock('@/service/driverSession', () => ({ clearDriverSession: jest.fn() }));
jest.mock('@/components/ui', () => {
  const ReactModule = require('react');
  const { View } = require('react-native');
  const component = (props: object) => ReactModule.createElement(View, props);
  return { BottomSheet: component, Button: (props: object) => component(props), Text: (props: object) => component(props) };
});

let tree: Renderer.ReactTestRenderer;
const close = jest.fn();
const confirm = () => tree.root.findAllByType(Button)[0];
beforeEach(async () => {
  jest.clearAllMocks();
  useAuthStore.setState({ token: "test-session" });
  jest.mocked(logoutDriverSession).mockResolvedValue(undefined);
  jest.mocked(clearDriverSession).mockResolvedValue(undefined);
  jest.spyOn(useDriverOnboardingStore.getState(), 'clear');
  await act(async () => { tree = Renderer.create(<LogoutSheet visible onClose={close} />); });
});
afterEach(async () => { await act(async () => tree.unmount()); jest.restoreAllMocks(); });

test('waits for API success, blocks duplicate requests/dismissal, then clears and resets', async () => {
  let finish!: () => void;
  jest.mocked(logoutDriverSession).mockImplementationOnce(() => new Promise<void>(resolve => { finish = resolve; }));
  let pending!: Promise<void>;
  await act(async () => { pending = confirm().props.onPress(); });
  expect(confirm().props.loading).toBe(true);
  expect(clearDriverSession).not.toHaveBeenCalled();
  expect(mockReset).not.toHaveBeenCalled();
  await act(async () => {
    await confirm().props.onPress();
    tree.root.findByType(BottomSheet).props.onClose();
  });
  expect(logoutDriverSession).toHaveBeenCalledTimes(1);
  expect(close).not.toHaveBeenCalled();
  await act(async () => { finish(); await pending; });
  expect(clearDriverSession).toHaveBeenCalledTimes(1);
  expect(useDriverOnboardingStore.getState().clear).toHaveBeenCalledTimes(1);
  expect(mockReset).toHaveBeenCalledWith({ index: 0, routes: [{ name: 'LoginScreen', params: { register: false } }] });
});

test('API failure preserves session and draft, shows error, and allows retry', async () => {
  jest.mocked(logoutDriverSession).mockRejectedValueOnce(new Error('network'));
  await act(async () => { await confirm().props.onPress(); });
  expect(clearDriverSession).not.toHaveBeenCalled();
  expect(useDriverOnboardingStore.getState().clear).not.toHaveBeenCalled();
  expect(mockReset).not.toHaveBeenCalled();
  expect(tree.root.findAllByType(Text).some(node => node.props.children === i18n.t('ride.auth.logoutError'))).toBe(true);
  expect(confirm().props.loading).toBe(false);
  await act(async () => { await confirm().props.onPress(); });
  expect(mockReset).toHaveBeenCalledTimes(1);
});

test('pending account without a login session logs out locally and clears pending entry', async () => {
  useAuthStore.setState({ token: null });
  await saveRegistrationStatus('app', 'test@example.invalid', 'pending_review');
  await act(async () => { await confirm().props.onPress(); });
  expect(logoutDriverSession).not.toHaveBeenCalled();
  expect(useRegistrationStore.getState().draft).toBeNull();
  expect(mockReset).toHaveBeenCalledWith({ index: 0, routes: [{ name: 'LoginScreen', params: { register: false } }] });
});
