import Dropdown from '@/components/inputs/Dropdown/Dropdown';
import React from 'react';
import { Image } from 'react-native';
import { rememberRegistrationUpload, useRegistrationStore } from '@/store/registrationStore';
import Renderer, { act } from 'react-test-renderer';
import RegistrationFields from '@/components/driverOnboarding/RegistrationFields';
import RegistrationFileField from '@/components/driverOnboarding/RegistrationFileField';
import OnboardingDateField from '@/components/driverOnboarding/OnboardingDateField';
import { Button, TextInput, Checkbox } from '@/components/ui';
import type { RegistrationField } from '@/interface/driverRegistration.type';

const mockChoose = jest.fn();
jest.mock('@/hooks/useRegistrationUpload', () => ({
  useRegistrationUpload: () => ({
    busy: false,
    error: '',
    canRetry: false,
    choose: mockChoose,
    retry: jest.fn(),
    reset: jest.fn(),
  }),
}));
const field = (value: Partial<RegistrationField>): RegistrationField => ({ key: 'name', label: 'Name from workspace', type: 'text', required: false, enabled: true, options: [], expiry: false, ...value });
let tree: Renderer.ReactTestRenderer;
beforeEach(() => { jest.clearAllMocks(); useRegistrationStore.setState({ uploadPreviewToken: null, uploadPreviews: {} }); });
afterEach(async () => { await act(async () => tree?.unmount()); });

test('server order/labels, disabled schema fields and verified email are respected', async () => {
  const change = jest.fn();
  await act(async () => {
    tree = Renderer.create(<RegistrationFields fields={[
      field({ key: 'hidden', enabled: false }), field({ key: 'email', type: 'email', label: 'Email from workspace' }), field({}),
    ]} answers={{ email: 'tampered@example.test', name: 'Ravi' }} email="verified@example.test" token="test-token"
      onChange={change} errors={{}} onApiError={jest.fn()} />);
  });
  const inputs = tree.root.findAllByType(TextInput);
  expect(inputs).toHaveLength(2);
  expect(inputs[0].props.label).toBe('Email from workspace');
  expect(inputs[0].props.value).toBe('verified@example.test');
  expect(inputs[0].props.editable).toBe(false);
  expect(inputs[1].props.value).toBe('Ravi');
  await act(async () => inputs[1].props.onChangeText('New name'));
  expect(change).toHaveBeenCalledWith('name', 'New name');
});

test('date, select, checkbox and file preserve API values and expiry behavior', async () => {
  const change = jest.fn();
  await act(async () => {
    tree = Renderer.create(<RegistrationFields fields={[
      field({ key: 'birth_date', type: 'date' }), field({ key: 'licence_expiry', type: 'date' }),
      field({ key: 'shift', type: 'select', options: ['Night', 'Day'] }),
      field({ key: 'terms', type: 'checkbox', required: true }),
      field({ key: 'licence', type: 'file', expiry: true }),
    ]} answers={{ shift: 'Day', terms: true, licence: { name: 'server.jpg' } }} email="verified@example.test" token="test-token"
      onChange={change} errors={{}} onApiError={jest.fn()} disabled />);
  });
  const dates = tree.root.findAllByType(OnboardingDateField);
  expect(dates[0].props.allowPast).toBe(true);
  expect(dates[1].props.allowPast).toBe(false);
  const dropdown = tree.root.findByType(Dropdown);
  expect(dropdown.props.data).toEqual(['Night', 'Day']);
  expect(dropdown.props.defaultValueIndex).toBe(1);
  expect(tree.root.findByType(Checkbox).props.value).toBe(true);
  expect(tree.root.findByType(RegistrationFileField).props.value).toEqual({ name: 'server.jpg' });
  expect(dates.every(date => date.props.disabled)).toBe(true);
});

test('address country normalizes to alpha-2 and postcode remains text', async () => {
  const change = jest.fn();
  await act(async () => {
    tree = Renderer.create(<RegistrationFields fields={[field({ key: 'home', type: 'address' })]}
      answers={{ home: { line1: 'Road', city: 'Dubai', country: 'AE', postcode: '00000' } }}
      email="verified@example.test" token="test-token" onChange={change} errors={{}} onApiError={jest.fn()} />);
  });
  const inputs = tree.root.findAllByType(TextInput);
  expect(inputs[4].props.value).toBe('00000');
  await act(async () => inputs[5].props.onChangeText('in'));
  expect(change).toHaveBeenCalledWith('home', { line1: 'Road', city: 'Dubai', country: 'IN', postcode: '00000' });
});

test('upload offers sources when empty, then direct delete and add again', async () => {
  const change = jest.fn();
  await act(async () => {
    tree = Renderer.create(
      <RegistrationFileField
        label="RC"
        token="test-token"
        onChange={change}
        onApiError={jest.fn()}
      />,
    );
  });
  const pressable = (id: string) =>
    tree.root
      .findAll(node => node.props.testID === id && typeof node.props.onPress === 'function');
  await act(async () => pressable('registration-file-add')[0].props.onPress());
  expect(pressable('upload-option-camera')).toHaveLength(1);
  expect(pressable('upload-option-gallery')).toHaveLength(1);
  expect(pressable('upload-option-files')).toHaveLength(1);
  expect(pressable('upload-option-delete')).toHaveLength(0);
  expect(pressable('upload-option-cancel')).toHaveLength(1);

  await act(async () => pressable('upload-option-camera')[0].props.onPress());
  expect(mockChoose).toHaveBeenCalledWith('camera');

  await act(async () => {
    tree.update(
      <RegistrationFileField
        label="RC"
        value={{ name: 'rc.jpg' }}
        token="test-token"
        onChange={change}
        onApiError={jest.fn()}
      />,
    );
  });
  await act(async () => pressable('registration-file-reselect')[0].props.onPress());
  expect(pressable('upload-option-gallery')).toHaveLength(1);
  await act(async () => pressable('upload-option-gallery')[0].props.onPress());
  expect(mockChoose).toHaveBeenCalledWith('gallery');
  expect(change).not.toHaveBeenCalled();
  const uploadedButtons = tree.root.findAllByType(Button);
  expect(uploadedButtons).toHaveLength(0);
  expect(pressable('registration-file-delete')[0].props.accessibilityLabel).toBe('Delete file');
  expect(JSON.stringify(tree.toJSON())).not.toContain('Replace file');
  await act(async () => pressable('registration-file-delete')[0].props.onPress());
  expect(change).toHaveBeenCalledWith(undefined);
  await act(async () => tree.update(<RegistrationFileField label="RC" token="test-token"
    onChange={change} onApiError={jest.fn()} />));
  expect(pressable('registration-file-add')[0].props.accessibilityLabel).toBe('Upload front');
  await act(async () => pressable('registration-file-add')[0].props.onPress());
  expect(pressable('upload-option-camera')).toHaveLength(1);
});

test('shows upload error without rendering Retry upload button', async () => {
  await act(async () => {
    tree = Renderer.create(
      <RegistrationFileField
        label="RC"
        token="test-token"
        error="Could not upload the file. Please try again."
        onChange={jest.fn()}
        onApiError={jest.fn()}
      />,
    );
  });
  const json = JSON.stringify(tree.toJSON());
  expect(json).toContain('Could not upload the file. Please try again.');
  expect(json).not.toContain('Retry upload');
});


test.each([false, true])('Files opens from the sheet without an outside button (imagesOnly=%s)', async imagesOnly => {
  await act(async () => {
    tree = Renderer.create(<RegistrationFileField label="Upload" token="test-token" imagesOnly={imagesOnly}
      onChange={jest.fn()} onApiError={jest.fn()} />);
  });
  const pressable = (id: string) => tree.root.findAll(node =>
    node.props?.testID === id && typeof node.props.onPress === 'function')[0];
  expect(tree.root.findAllByType(Button)).toHaveLength(0);
  await act(async () => pressable('registration-file-add').props.onPress());
  expect(pressable('upload-option-files').props.accessibilityLabel).toBe('Files');
  await act(async () => pressable('upload-option-files').props.onPress());
  expect(mockChoose).toHaveBeenCalledWith('document');
  expect(tree.root.findByType(RegistrationFileField).props.imagesOnly).toBe(imagesOnly);
});

test('profile photo is image-only, generic tel is visible, and valid_until prevents past dates', async () => {
  await act(async () => {
    tree = Renderer.create(<RegistrationFields fields={[
      field({ key: 'profile_photo', type: 'file' }),
      field({ key: 'emergency_tel', type: 'tel', label: 'Emergency telephone' }),
      field({ key: 'government_id_valid_until', type: 'date' }),
    ]} answers={{ emergency_tel: '+971501234567' }} email="verified@example.test" token="test-token"
      onChange={jest.fn()} errors={{}} onApiError={jest.fn()} />);
  });
  expect(tree.root.findByType(RegistrationFileField).props.imagesOnly).toBe(true);
  expect(tree.root.findByType(TextInput).props.value).toBe('+971501234567');
  expect(tree.root.findByType(OnboardingDateField).props.allowPast).toBe(false);
});


test('two document previews stay inside their boxes and deletion resets only its own field', async () => {
  rememberRegistrationUpload('token', 'front.jpg', { uri: 'file:///front.jpg', mime: 'image/jpeg', name: 'front.jpg', size: 100 });
  rememberRegistrationUpload('token', 'back.png', { uri: 'file:///back.png', mime: 'image/png', name: 'back.png', size: 100 });
  const frontChanged = jest.fn();
  const backChanged = jest.fn();
  const render = (front = true) => <>
    <RegistrationFileField label="Front of RC" token="token" value={front ? { name: 'front.jpg' } : undefined}
      onChange={frontChanged} onApiError={jest.fn()} />
    <RegistrationFileField label="Back of RC" token="token" value={{ name: 'back.png' }}
      onChange={backChanged} onApiError={jest.fn()} />
  </>;
  await act(async () => { tree = Renderer.create(render()); });
  const images = tree.root.findAllByType(Image);
  expect(images.map(node => node.props.source.uri)).toEqual(['file:///front.jpg', 'file:///back.png']);
  expect(images.every(node => node.props.resizeMode === 'contain')).toBe(true);
  expect(images.every(node => node.parent?.props.testID === 'registration-file-preview-container')).toBe(true);
  expect(JSON.stringify(tree.toJSON())).not.toContain('Uploaded:');
  const fields = tree.root.findAllByType(RegistrationFileField);
  await act(async () => fields[0].findAll(node => node.props.testID === 'registration-file-delete' && typeof node.props.onPress === 'function')[0].props.onPress());
  expect(frontChanged).toHaveBeenCalledWith(undefined);
  expect(backChanged).not.toHaveBeenCalled();
  await act(async () => tree.update(render(false)));
  expect(tree.root.findAllByType(Image).map(node => node.props.source.uri)).toEqual(['file:///back.png']);
  expect(tree.root.findAll(node => node.props?.testID === 'registration-file-add' && typeof node.props.onPress === 'function')).toHaveLength(1);
});

test('preview survives category remount but never crosses an invitation scope; PDF uses document state', async () => {
  rememberRegistrationUpload('token', 'image.webp', { uri: 'file:///image.webp', mime: 'image/webp', name: 'image.webp', size: 100 });
  const render = (token: string, name = 'image.webp') => <RegistrationFileField label="Document" token={token}
    value={{ name }} onChange={jest.fn()} onApiError={jest.fn()} />;
  await act(async () => { tree = Renderer.create(render('token')); });
  await act(async () => tree.unmount());
  await act(async () => { tree = Renderer.create(render('token')); });
  expect(tree.root.findByType(Image).props.source.uri).toBe('file:///image.webp');
  await act(async () => tree.update(render('different-token')));
  expect(tree.root.findAllByType(Image)).toHaveLength(0);
  expect(JSON.stringify(tree.toJSON())).toContain('Preview unavailable');
  await act(async () => tree.update(render('token', 'document.pdf')));
  expect(tree.root.findAllByType(Image)).toHaveLength(0);
  expect(JSON.stringify(tree.toJSON())).toContain('PDF uploaded');
});

test('an expired local URI has a deletable fallback without corrupting the uploaded answer', async () => {
  rememberRegistrationUpload('token', 'image.jpg', { uri: 'file:///missing.jpg', mime: 'image/jpeg', name: 'image.jpg', size: 100 });
  const changed = jest.fn();
  await act(async () => { tree = Renderer.create(<RegistrationFileField label="Photo" token="token"
    value={{ name: 'image.jpg' }} onChange={changed} onApiError={jest.fn()} />); });
  await act(async () => tree.root.findByType(Image).props.onError());
  expect(tree.root.findAllByType(Image)).toHaveLength(0);
  expect(JSON.stringify(tree.toJSON())).toContain('Preview unavailable');
  expect(changed).not.toHaveBeenCalled();
});
