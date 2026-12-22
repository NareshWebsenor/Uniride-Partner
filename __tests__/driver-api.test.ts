import { driverClient, driverRequest, parseRetryAfter } from '@/service/rest/driverClient';
import { _makeAxiosGetRequest, _makeAxiosPostRequest, client } from '@/service/rest';
import { ENDPOINTS } from '@/service/config';
import { logoutDriverSession } from '@/service/rest/account';
import { updateDriverAvailability } from '@/service/rest/driverAvailability';
import { AxiosError } from 'axios';
import { clearDriverSession, getDriverSessionToken } from '@/service/driverSession';
import {
  activateDriver,
  getDriverProfile,
  loadRegistrationForm,
  loadVehicleOptions,
  loginDriver,
  saveRegistrationVehicle,
  sendEmailCode,
  setRegistrationDriveMode,
  setRegistrationPassword,
  setRegistrationPhone,
  submitRegistration,
  uploadRegistrationFile,
  verifyEmailCode,
  saveRegistrationPreferences,
  verifyRegistrationPhone,
} from '@/service/rest/auth';

jest.mock('@/service/config', () => ({ ...jest.requireActual('@/service/config'), DRIVER_API_URL: 'https://driver.example/v1', DRIVER_WORKSPACE: 'uniride' }));
jest.mock('@/service/driverSession', () => ({
  ...jest.requireActual('@/service/driverSession'),
  clearDriverSession: jest.fn().mockResolvedValue(undefined),
  getDriverSessionToken: jest.fn().mockResolvedValue('login-session'),
}));
jest.mock('react-native-keychain', () => ({}));
jest.mock('@/utils/helper.utils', () => ({ getAsyncStorage: jest.fn().mockResolvedValue(null) }));

let fetchMock: jest.SpyInstance<ReturnType<typeof fetch>, Parameters<typeof fetch>>;
const respond = (data: unknown, status = 200, headers = {}) => new Response(JSON.stringify(data), { status, headers });
const originalAdapter = driverClient.defaults.adapter;

beforeEach(() => {
  jest.clearAllMocks();
  fetchMock = jest.spyOn(global, 'fetch');
  // Fake server boundary, while exercising real Axios serialization, transforms,
  // configuration and cancellation. Production uses Axios's native adapter.
  driverClient.defaults.adapter = async config => {
    const response = await fetch(driverClient.getUri(config), {
      method: config.method?.toUpperCase(),
      headers: Object.fromEntries(Object.entries(config.headers.toJSON()).map(([key, value]) => [key, String(value)])),
      body: config.data,
      signal: config.signal instanceof AbortSignal ? config.signal : undefined,
    });
    return { data: await response.text(), status: response.status,
      statusText: response.statusText, headers: Object.fromEntries(response.headers.entries()), config };
  };
});
afterEach(() => { driverClient.defaults.adapter = originalAdapter; jest.restoreAllMocks(); jest.useRealTimers(); });

it('driver logout posts the session and workspace and accepts 204', async () => {
  fetchMock.mockResolvedValueOnce(new Response(null, { status: 204 }));
  await expect(logoutDriverSession()).resolves.toBeUndefined();
  expect(fetchMock).toHaveBeenCalledWith('https://driver.example/v1/driver-auth/logout', expect.objectContaining({
    method: 'POST',
    headers: expect.objectContaining({ Authorization: 'Bearer login-session', 'X-Uniride-Workspace': 'uniride' }),
  }));
});

it('driver logout rejects server failures without clearing the session', async () => {
  fetchMock.mockResolvedValueOnce(respond({ error: { code: 'unavailable' } }, 503));
  await expect(logoutDriverSession()).rejects.toMatchObject({ status: 503 });
  expect(clearDriverSession).not.toHaveBeenCalled();
});

it('shared GET helper and getDriverProfile use driver session and return body', async () => {
  fetchMock
    .mockResolvedValueOnce(respond({ id: 'user-1', driver_id: 'drv-1', email: 'driver@example.com', name: 'Ravi Kumar' }))
    .mockResolvedValueOnce(respond({ id: 'user-1' }));
  const legacyGet = jest.spyOn(client, 'get');
  await expect(getDriverProfile()).resolves.toEqual({
    id: 'user-1', driver_id: 'drv-1', email: 'driver@example.com', name: 'Ravi Kumar',
  });
  expect(fetchMock).toHaveBeenCalledWith('https://driver.example/v1/driver/me', expect.objectContaining({
    method: 'GET', headers: expect.objectContaining({ Authorization: 'Bearer login-session', 'X-Uniride-Workspace': 'uniride' }),
  }));
  expect(legacyGet).not.toHaveBeenCalled();

  await expect(_makeAxiosGetRequest('/driver/me', { search: 'a&b' }, { api: 'driver', authenticated: true }))
    .resolves.toMatchObject({ id: 'user-1' });
  expect(fetchMock).toHaveBeenLastCalledWith('https://driver.example/v1/driver/me?search=a%26b', expect.anything());
});

it('getDriverProfile normalizes driver_id and first_name/last_name payload from /driver/me', async () => {
  fetchMock.mockResolvedValueOnce(respond({
    availability: 'offline',
    driver_id: '01a25944-0d75-7790-a451-be68908ab90d',
    driver_type: 'salary_commission',
    email: 'naresh@gmail.com',
    first_name: 'Naresh Di',
    last_name: 'Gaddi',
    phone: '+919988776655',
    status: 'active',
  }));
  await expect(getDriverProfile()).resolves.toEqual({
    id: '01a25944-0d75-7790-a451-be68908ab90d',
    driver_id: '01a25944-0d75-7790-a451-be68908ab90d',
    email: 'naresh@gmail.com',
    name: 'Naresh Di Gaddi',
    first_name: 'Naresh Di',
    last_name: 'Gaddi',
    phone: '+919988776655',
    status: 'active',
    availability: 'offline',
    driver_type: 'salary_commission',
  });
});

it('getDriverProfile preserves photo, licence, documents, vehicle, and preferences from full /driver/me payload', async () => {
  fetchMock.mockResolvedValueOnce(respond({
    driver_id: '01a25944-0d75-7790-a451-be68908ab90d',
    code: 'DRV00009',
    first_name: 'Naresh Di',
    last_name: 'Gaddi',
    name: 'Naresh Di Gaddi',
    email: 'naresh@gmail.com',
    phone: '+919988776655',
    photo: { name: 'avatar.jpg', url: '/v1/driver/files/avatar.jpg' },
    driver_type: 'salary_commission',
    drive_mode: 'own_vehicle',
    status: 'active',
    availability: 'offline',
    service_eligibility: ['chauffeur'],
    licence: {
      number: '123456',
      expires_on: '2027-01-31',
      expiry_status: 'valid',
      issue_date: '2026-04-13',
      authority: 'test',
      file: { name: 'lic.jpg', url: '/v1/driver/files/lic.jpg' },
    },
    documents: [{
      key: 'government_id',
      label: 'Government ID',
      number: '9988776655',
      issue_date: '2026-08-17',
      valid_until: '2027-03-31',
      authority: '123456789',
      file: { name: 'gov.jpg', url: '/v1/driver/files/gov.jpg' },
      expiry_status: 'valid',
    }],
    vehicle: {
      vehicle_id: 'veh-1',
      code: 'VEH00040',
      name: 'Chevrolet Silverado Coach',
      brand: 'Chevrolet',
      model: 'Silverado Coach',
      category: 'Bike',
      registration_number: '123456789',
      color: 'white',
      year: 2020,
      passenger_capacity: 35,
      luggage_capacity: 35,
      operational_status: 'available',
      image_url: '/v1/driver/vehicle/image',
      insurance: { provider: null, expires_on: null, expiry_status: null },
      next_service_date: null,
    },
    preferences: { services: ['chauffeur'], driver_type: 'freelance' },
  }));
  const profile = await getDriverProfile();
  expect(profile.code).toBe('DRV00009');
  expect(profile.photo?.url).toBe('/v1/driver/files/avatar.jpg');
  expect(profile.licence?.number).toBe('123456');
  expect(profile.documents?.[0].key).toBe('government_id');
  expect(profile.vehicle?.name).toBe('Chevrolet Silverado Coach');
  expect(profile.preferences).toEqual({ services: ['chauffeur'], driver_type: 'freelance' });
});

it('driver fields uses invitation GET without body or login bearer', async () => {
  fetchMock.mockResolvedValue(respond({ ...formBody, fields: [nameField], answers: {} }));
  const legacyPost = jest.spyOn(client, 'post');
  await loadRegistrationForm('registration-token');
  expect(fetchMock).toHaveBeenCalledWith('https://driver.example/v1/driver-registration/driver-fields', expect.objectContaining({
    method: 'GET', body: undefined,
    headers: expect.objectContaining({ 'X-Driver-Invitation': 'registration-token', 'X-Uniride-Workspace': 'uniride' }),
  }));
  expect(fetchMock.mock.calls[0][1]?.headers).not.toHaveProperty('Authorization');
  expect(getDriverSessionToken).not.toHaveBeenCalled();
  expect(legacyPost).not.toHaveBeenCalled();
});

it('legacy helper calls keep their existing client', async () => {
  const post = jest.spyOn(client, 'post').mockResolvedValue({ success: true });
  await expect(_makeAxiosPostRequest(ENDPOINTS.AUTH.LOGIN, { example: true })).resolves.toEqual({ success: true });
  expect(post).toHaveBeenCalledWith(ENDPOINTS.AUTH.LOGIN, { example: true }, {});
  expect(fetchMock).not.toHaveBeenCalled();
});

it('maps Axios native timeout to the existing driver error contract', async () => {
  driverClient.defaults.adapter = async () => { throw new AxiosError('private details', 'ECONNABORTED'); };
  await expect(loadRegistrationForm('token')).rejects.toMatchObject({ code: 'timeout', message: '' });
});

it('caller cancellation aborts the Axios request without waiting for timeout', async () => {
  fetchMock.mockImplementation(() => new Promise(() => {}));
  const controller = new AbortController();
  const pending = expect(_makeAxiosPostRequest(ENDPOINTS.DRIVER_REGISTRATION.DRIVER_FIELDS, { token: 'token' }, {
    api: 'driver', signal: controller.signal,
  })).rejects.toMatchObject({ code: 'aborted' });
  controller.abort();
  await pending;
  expect(fetchMock.mock.calls[0][1]?.signal?.aborted).toBe(true);
});

it('phone and phone/verify endpoints send registration token and 4-digit code without login bearer', async () => {
  fetchMock.mockResolvedValueOnce(respond({ phone: '+919812345678', development_code: '4821' }));
  await expect(setRegistrationPhone('registration-token', '+919812345678')).resolves.toEqual({
    phone: '+919812345678', development_code: '4821',
  });
  expect(fetchMock).toHaveBeenCalledWith('https://driver.example/v1/driver-registration/phone', expect.objectContaining({
    method: 'POST', headers: expect.objectContaining({ 'Content-Type': 'application/json', 'X-Uniride-Workspace': 'uniride' }),
    body: JSON.stringify({ token: 'registration-token', phone: '+919812345678' }),
  }));

  fetchMock.mockResolvedValueOnce(respond({ phone: '+919812345678', phone_verified: true }));
  await expect(verifyRegistrationPhone('registration-token', '4821')).resolves.toEqual({
    phone: '+919812345678', phone_verified: true,
  });
  expect(fetchMock).toHaveBeenLastCalledWith('https://driver.example/v1/driver-registration/phone/verify', expect.objectContaining({
    method: 'POST', body: JSON.stringify({ token: 'registration-token', code: '4821' }),
  }));
  expect(getDriverSessionToken).not.toHaveBeenCalled();
});

it.each([null, {}, { phone: 919812345678 }, { phone: '' }, { phone: ' ' }])('rejects malformed phone response %o', async body => {
  fetchMock.mockResolvedValue(respond(body));
  await expect(setRegistrationPhone('registration-token', '+919812345678')).rejects.toMatchObject({ code: 'invalid_response' });
});

it.each([null, {}, { phone: '+919812345678', phone_verified: false }])('rejects invalid phone verify response %o', async body => {
  fetchMock.mockResolvedValue(respond(body));
  await expect(verifyRegistrationPhone('registration-token', '4821')).rejects.toMatchObject({ code: 'invalid_response' });
});

it('drive-mode accepts the December response without invitation flags', async () => {
  fetchMock.mockResolvedValueOnce(respond({ drive_mode: 'fleet_partner' }));
  await expect(setRegistrationDriveMode('registration-token', 'fleet_partner')).resolves.toEqual({
    drive_mode: 'fleet_partner',
  });
  expect(fetchMock).toHaveBeenCalledWith('https://driver.example/v1/driver-registration/drive-mode', expect.objectContaining({
    method: 'POST', body: JSON.stringify({ token: 'registration-token', drive_mode: 'fleet_partner' }),
    headers: expect.objectContaining({ 'X-Uniride-Workspace': 'uniride' }),
  }));
});

it.each([{}, { invitation_code_required: true }, { drive_mode: 'independent' }])('rejects invalid drive-mode response %o', async body => {
  fetchMock.mockResolvedValueOnce(respond(body));
  await expect(setRegistrationDriveMode('token', 'fleet_partner')).rejects.toMatchObject({ code: 'invalid_response' });
});

it('saves both service preferences with work preference and workspace, without bearer', async () => {
  const response = { preferred_services: ['ride', 'chauffeur'], preferred_driver_type: 'freelance' };
  fetchMock.mockResolvedValueOnce(respond(response));
  await expect(saveRegistrationPreferences('registration-token', ['ride', 'chauffeur'], 'freelance')).resolves.toEqual(response);
  expect(fetchMock).toHaveBeenCalledWith('https://driver.example/v1/driver-registration/preferences', expect.objectContaining({
    method: 'POST', body: JSON.stringify({ token: 'registration-token', services: ['ride', 'chauffeur'], driver_type: 'freelance' }),
    headers: expect.objectContaining({ 'Content-Type': 'application/json', 'X-Uniride-Workspace': 'uniride' }),
  }));
  expect(fetchMock.mock.calls[0][1]?.headers).not.toHaveProperty('Authorization');
});

it.each(['available', 'offline'] as const)('updateDriverAvailability posts %s with driver token', async availability => {
  fetchMock.mockResolvedValueOnce(respond({ driver_id: 'drv-1', availability }));
  await expect(updateDriverAvailability(availability)).resolves.toEqual({ driver_id: 'drv-1', availability });
  expect(fetchMock).toHaveBeenCalledWith('https://driver.example/v1/driver/availability', expect.objectContaining({
    method: 'POST',
    body: JSON.stringify({ availability }),
    headers: expect.objectContaining({
      Authorization: 'Bearer login-session',
      'Content-Type': 'application/json',
      'X-Uniride-Workspace': 'uniride',
    }),
  }));
});

it.each([
  {},
  { driver_id: '', availability: 'available' },
  { driver_id: 'drv-1', availability: 'invalid' },
  { driver_id: 'drv-1', availability: 'on_trip' },
  'bad',
])('updateDriverAvailability rejects invalid payload %j', async payload => {
  fetchMock.mockResolvedValueOnce(respond(payload));
  await expect(updateDriverAvailability('available')).rejects.toMatchObject({ code: 'invalid_response' });
});

it.each([
  {}, { preferred_services: [], preferred_driver_type: 'salary' },
  { preferred_services: ['delivery'], preferred_driver_type: 'salary' },
  { preferred_services: ['ride', 'ride'], preferred_driver_type: 'salary' },
  { preferred_services: ['ride'], preferred_driver_type: 'staff' },
])('rejects malformed preference response %o', async body => {
  fetchMock.mockResolvedValueOnce(respond(body));
  await expect(saveRegistrationPreferences('token', ['ride'], 'salary')).rejects.toMatchObject({ code: 'invalid_response' });
});

it('password endpoint sends only token and password with workspace, without login bearer', async () => {
  fetchMock.mockResolvedValue(respond({ password_set: true }));
  await expect(setRegistrationPassword('registration-token', 'Ravi@1234')).resolves.toEqual({ password_set: true });
  expect(fetchMock).toHaveBeenCalledWith('https://driver.example/v1/driver-registration/password', expect.objectContaining({
    method: 'POST', headers: expect.objectContaining({ 'Content-Type': 'application/json', 'X-Uniride-Workspace': 'uniride' }),
    body: JSON.stringify({ token: 'registration-token', password: 'Ravi@1234' }),
  }));
  expect(getDriverSessionToken).not.toHaveBeenCalled();
});

it.each([{ password_set: false }, {}, { password_set: 'true' }])('does not accept unsuccessful password response %o', async body => {
  fetchMock.mockResolvedValue(respond(body));
  await expect(setRegistrationPassword('registration-token', 'Ravi@1234')).rejects.toMatchObject({ code: 'invalid_response' });
});

it('submit excludes email, phone, and accept_terms from answers and sends accept_terms: true', async () => {
  fetchMock.mockResolvedValue(respond({ id: 'app', state: 'pending_review', fleet_required: false }));
  await expect(submitRegistration({
    token: 'token',
    answers: { first_name: 'Ravi', email: 'ravi@example.com', phone: '+919876543210', mobile_number: '9876543210', accept_terms: true },
    accept_terms: true,
  })).resolves.toEqual({ id: 'app', state: 'pending_review', fleet_required: false });
  expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toEqual({
    token: 'token', answers: { first_name: 'Ravi' }, accept_terms: true,
  });
});

it('registration sends email-only payload without a login bearer; 4-digit dev code dev-only', async () => {
  fetchMock.mockResolvedValue(respond({ message: 'Sent', expires_in: 600, email_sent: true, development_code: '1234' }));
  expect(await sendEmailCode({ email: 'driver@example.com' })).toEqual({ message: 'Sent', expires_in: 600, email_sent: true, development_code: '1234' });
  expect(fetchMock).toHaveBeenCalledWith('https://driver.example/v1/driver-registration/email-code', expect.objectContaining({
    method: 'POST', headers: expect.objectContaining({ 'Content-Type': 'application/json', 'X-Uniride-Workspace': 'uniride' }),
    body: JSON.stringify({ email: 'driver@example.com' }),
  }));
  expect(getDriverSessionToken).not.toHaveBeenCalled();
});

it('production discards development code even if misconfigured backend sends it', async () => {
  const original = Reflect.get(global, '__DEV__');
  Reflect.set(global, '__DEV__', false);
  try {
    fetchMock.mockResolvedValue(respond({ message: 'Sent', expires_in: 600, email_sent: true, development_code: '1234' }));
    expect(await sendEmailCode({ email: 'driver@example.com' })).not.toHaveProperty('development_code');
  } finally { Reflect.set(global, '__DEV__', original); }
});

it('authenticated driver API uses session and never refreshes after 401', async () => {
  fetchMock.mockResolvedValue(respond({ error: { code: 'unauthorized', message: 'Please log in' } }, 401));
  await expect(driverRequest('/driver/me', { authenticated: true })).rejects.toMatchObject({ status: 401, message: 'Please log in' });
  expect(fetchMock).toHaveBeenCalledTimes(1);
  expect(fetchMock.mock.calls[0][1]?.headers).toMatchObject({ Authorization: 'Bearer login-session' });
  expect(clearDriverSession).toHaveBeenCalledTimes(1);
});

it('public OTP 401 does not clear a logged-in session', async () => {
  fetchMock.mockResolvedValue(respond({ error: { code: 'invalid_code', message: 'Wrong code' } }, 401));
  await expect(verifyEmailCode('driver@example.com', '1234')).rejects.toMatchObject({ status: 401, message: 'Wrong code' });
  expect(clearDriverSession).not.toHaveBeenCalled();
});

it('preserves end-user server error and Retry-After', async () => {
  fetchMock.mockResolvedValue(respond({ error: { code: 'rate_limited', message: 'Wait before retrying', detail: 'private' } }, 429, { 'Retry-After': '71' }));
  await expect(sendEmailCode({ email: 'driver@example.com' })).rejects.toMatchObject({ status: 429, code: 'rate_limited', message: 'Wait before retrying', retryAfterSeconds: 71 });
});

it('parses HTTP-date retry header without negative or NaN countdowns', () => {
  jest.useFakeTimers().setSystemTime(new Date('2026-01-01T00:00:00Z'));
  expect(parseRetryAfter('Thu, 01 Jan 2026 00:01:00 GMT')).toBe(60);
  expect(parseRetryAfter('Wed, 31 Dec 2025 00:00:00 GMT')).toBe(0);
  expect(parseRetryAfter('invalid')).toBeUndefined();
});

it.each(['invited', 'changes_requested'] as const)('verifies editable %s state with phone flags', async state => {
  fetchMock.mockResolvedValue(respond({
    state, application_id: 'application', token: 'registration-token',
    phone_required: true, phone_verified: false, reason: 'Fix licence',
  }));
  await expect(verifyEmailCode('driver@example.com', '1234')).resolves.toEqual({
    state, application_id: 'application', token: 'registration-token',
    phone_required: true, phone_verified: false, reason: 'Fix licence',
  });
});

it.each(['pending_review', 'activation_pending', 'active'] as const)('verifies non-editable %s without exposing extra token', async state => {
  fetchMock.mockResolvedValue(respond({ state, application_id: 'application', token: 'extra' }));
  await expect(verifyEmailCode('driver@example.com', '1234')).resolves.toEqual({ state, application_id: 'application' });
});

it.each([{ state: 'unknown' }, { state: 'invited', token: 't' }, null])('rejects invalid verification response', async data => {
  fetchMock.mockResolvedValue(respond(data));
  await expect(verifyEmailCode('driver@example.com', '1234')).rejects.toMatchObject({ code: 'invalid_response' });
});

it('rejects malformed login and dynamic form', async () => {
  fetchMock.mockResolvedValue(respond({ session: 'token' }));
  await expect(loginDriver('driver@example.com', 'password')).rejects.toMatchObject({ code: 'invalid_response' });
  fetchMock.mockResolvedValue(respond({ fields: [] }));
  await expect(loadRegistrationForm('token')).rejects.toMatchObject({ code: 'invalid_response' });
});

it('uploads raw bytes with invitation header; no multipart or login bearer', async () => {
  const blob = new Blob(['test-file'], { type: 'application/pdf', lastModified: 0 });
  fetchMock.mockResolvedValueOnce(new Response(blob)).mockResolvedValueOnce(respond({ name: 'server-file.pdf' }, 201));
  await expect(uploadRegistrationFile('registration-token', { uri: 'file:///tmp/file.pdf', name: 'file.pdf', mime: 'application/pdf', size: blob.size })).resolves.toEqual({ name: 'server-file.pdf' });
  const request = fetchMock.mock.calls[1][1];
  expect(request?.headers).toMatchObject({ 'Content-Type': 'application/pdf', 'X-Uniride-Workspace': 'uniride', 'X-Driver-Invitation': 'registration-token' });
  expect(request?.headers).not.toHaveProperty('Authorization');
  expect(request?.body).toBeInstanceOf(Blob);
  expect(getDriverSessionToken).not.toHaveBeenCalled();
});

it('preserves React Native style Blob without JSON stringification during raw upload', async () => {
  class FakeRnBlob {
    _data = { blobId: 'native-blob', offset: 0, size: 12 };
    size = 12;
    type = 'image/jpeg';
  }
  const rnStyleBlob = new FakeRnBlob();
  let receivedData: unknown;
  driverClient.defaults.adapter = async config => {
    receivedData = config.data;
    return {
      data: JSON.stringify({ name: 'photo.jpg' }),
      status: 201,
      statusText: 'Created',
      headers: {},
      config,
    };
  };
  await expect(driverRequest('/driver-registration/files', {
    method: 'POST',
    rawBody: rnStyleBlob as unknown as Blob,
    headers: { 'X-Driver-Invitation': 'token', 'Content-Type': 'image/jpeg' },
  })).resolves.toEqual({ name: 'photo.jpg' });
  expect(receivedData).toBe(rnStyleBlob);
});

it.each([
  { size: 5 * 1024 * 1024 + 1, mime: 'image/png', code: 'file_too_large' },
  { size: 10, mime: 'image/heic', code: 'unsupported_file' },
  { size: -1, mime: 'image/png', code: 'invalid_file' },
])('rejects unsupported/oversized file before reading it', async ({ size, mime, code }) => {
  await expect(uploadRegistrationFile('token', { uri: 'file:///test', name: 'file', mime, size })).rejects.toMatchObject({ code });
  expect(fetchMock).not.toHaveBeenCalled();
});

it('rejects a blob larger than reported metadata', async () => {
  fetchMock.mockResolvedValueOnce(new Response(new Blob(['a'.repeat(5 * 1024 * 1024 + 1)])));
  await expect(uploadRegistrationFile('token', { uri: 'file:///test', name: 'file', mime: 'image/png', size: 1 })).rejects.toMatchObject({ status: 413 });
  expect(fetchMock).toHaveBeenCalledTimes(1);
});

it('reads unknown-size provider metadata and uploads only valid actual bytes', async () => {
  fetchMock.mockResolvedValueOnce(new Response(new Blob(['file bytes'])))
    .mockResolvedValueOnce(respond({ name: 'stored.pdf' }, 201));
  await expect(uploadRegistrationFile('token', { uri: 'content://documents/123', name: 'file.pdf', mime: 'application/pdf', size: 0 }))
    .resolves.toEqual({ name: 'stored.pdf' });
  expect(fetchMock).toHaveBeenCalledTimes(2);
});

it.each([0, 5 * 1024 * 1024 + 1])('unknown metadata cannot bypass actual byte limit: %s', async size => {
  fetchMock.mockResolvedValueOnce(new Response(new Blob(['a'.repeat(size)])));
  await expect(uploadRegistrationFile('token', { uri: 'content://documents/123', name: 'file.pdf', mime: 'application/pdf', size: 0 }))
    .rejects.toMatchObject({ code: size ? 'file_too_large' : 'invalid_file' });
  expect(fetchMock).toHaveBeenCalledTimes(1);
});

it('streams { uri } directly on React Native when reading the local blob fails', async () => {
  const originalNavigator = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  Object.defineProperty(globalThis, 'navigator', {
    configurable: true,
    value: { product: 'ReactNative' },
  });
  try {
    fetchMock
      .mockRejectedValueOnce(new TypeError('Network request failed'))
      .mockResolvedValueOnce(respond({ name: 'rn-stream.jpg' }, 201));
    await expect(
      uploadRegistrationFile('registration-token', {
        uri: 'file:///tmp/photo.jpg',
        name: 'photo.jpg',
        mime: 'image/jpeg',
        size: 0,
      }),
    ).resolves.toEqual({ name: 'rn-stream.jpg' });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const [url, init] = fetchMock.mock.calls[1];
    expect(url).toBe('https://driver.example/v1/driver-registration/files');
    expect(init?.method).toBe('POST');
    expect(init?.headers).toMatchObject({
      'X-Driver-Invitation': 'registration-token',
      'Content-Type': 'image/jpeg',
    });
    expect(init?.body).toEqual({ uri: 'file:///tmp/photo.jpg' });
  } finally {
    if (originalNavigator) {
      Object.defineProperty(globalThis, 'navigator', originalNavigator);
    } else {
      delete (globalThis as { navigator?: unknown }).navigator;
    }
  }
});

const formBody = {
  fleet_required: false, driver_fields_submitted: false,
  application_id: 'app', state: 'invited', source: 'self', email: 'test@example.com',
  driver_type: null, drive_mode: null, vehicle: null, form_version: 1,
  expires_at: '2030-01-01T00:00:00Z', reason: null,
};
const nameField = { key: 'first_name', label: 'First name', type: 'text', required: true, enabled: true, options: [], expiry: false };

it('ignores disabled unknown controls and their unsupported answers, keeping enabled order', async () => {
  const unknownField = { key: 'future_field', label: 'Future', type: 'new_widget', enabled: false };
  fetchMock.mockResolvedValueOnce(respond({ ...formBody,
    fields: [unknownField, nameField, { ...nameField, key: 'last_name' }],
    answers: { future_field: [1, 2], first_name: 'Ravi' },
  }));
  const result = await loadRegistrationForm('token');
  expect(result.fields.map(item => item.key)).toEqual(['first_name', 'last_name']);
  expect(result.answers).toEqual({ first_name: 'Ravi' });
});

it('fails closed on enabled unknown controls instead of silently submitting an incomplete form', async () => {
  fetchMock.mockResolvedValueOnce(respond({ ...formBody, answers: {}, fields: [{ ...nameField, type: 'new_widget' }] }));
  await expect(loadRegistrationForm('token')).rejects.toMatchObject({ code: 'invalid_response' });
});

it('times out and aborts hung transport', async () => {
  jest.useFakeTimers(); fetchMock.mockImplementation(() => new Promise(() => {}));
  const pending = expect(driverRequest('/driver-registration/driver-fields', { body: { token: 'token' } })).rejects.toMatchObject({ code: 'timeout' });
  await jest.advanceTimersByTimeAsync(30000); await pending;
  expect(fetchMock.mock.calls[0][1]?.signal?.aborted).toBe(true);
});

it('handles network and non-JSON dependency failure without raw error leakage', async () => {
  fetchMock.mockRejectedValueOnce(new Error('private raw details'));
  await expect(sendEmailCode({ email: 'driver@example.com' })).rejects.toMatchObject({ code: 'network', message: '' });
  fetchMock.mockResolvedValueOnce(new Response('proxy down', { status: 503 }));
  await expect(sendEmailCode({ email: 'driver@example.com' })).rejects.toMatchObject({ status: 503, message: '' });
});

const vehicleForm = [
  { key: 'color', group: 'basic', label: 'Color', required: true, parts: [] },
  { key: 'insurance', group: 'document', label: 'Insurance', required: true, parts: ['number', 'valid_until', 'file'] },
];
const vehicleOptionsBody = {
  form: vehicleForm,
  amenities: [{ amenity_id: 'ac', name: 'Air Conditioning', icon_url: null }],
  categories: [{ category_id: 'cat-1', name: 'Sedan', booking_tier: 'regular', image_url: null }],
  types: [{ type_id: 'car', name: 'Car' }],
  brands: [{ brand_id: 'b1', type_id: 'car', name: 'Toyota' }],
  models: [{ model_id: 'm1', brand_id: 'b1', type_id: 'car', name: 'Camry', passenger_capacity: null, luggage_capacity: null }],
};

it('normalizes catalog capacities and preserves the new form and amenities', async () => {
  fetchMock.mockResolvedValueOnce(respond(vehicleOptionsBody));
  await expect(loadVehicleOptions('token')).resolves.toEqual({
    ...vehicleOptionsBody,
    models: [{ model_id: 'm1', brand_id: 'b1', type_id: 'car', name: 'Camry', passenger_capacity: 0, luggage_capacity: 0, fuel_types: [] }],
  });
  fetchMock.mockResolvedValueOnce(respond({ code: 'bad_request', message: 'Vehicle catalog unavailable.' }, 400));
  await expect(loadVehicleOptions('token')).rejects.toMatchObject({
    status: 400, code: 'bad_request', message: 'Vehicle catalog unavailable.',
  });
});

it('preserves an explicitly empty vehicle form and does not fall back to legacy fields', async () => {
  fetchMock.mockResolvedValueOnce(respond({ ...vehicleOptionsBody, form: [], fields: [nameField], amenities: [], categories: [] }));
  const result = await loadVehicleOptions('token');
  expect(result.form).toEqual([]);
  expect(result.amenities).toEqual([]);
  expect(result.categories).toEqual([]);
  expect(result).not.toHaveProperty('fields');
});

it.each([
  { form: undefined, fields: [nameField] },
  { form: [{ ...vehicleForm[0], group: 'unsupported' }] },
  { form: [{ ...vehicleForm[1], parts: ['unsupported'] }] },
  { form: [vehicleForm[0], vehicleForm[0]] },
  { amenities: [{ amenity_id: 1, name: 'AC', icon_url: null }] },
  { categories: [{ name: 'Missing ID' }] },
])('rejects malformed vehicle schema without rendering an incomplete form %o', async patch => {
  fetchMock.mockResolvedValueOnce(respond({ ...vehicleOptionsBody, ...patch }));
  await expect(loadVehicleOptions('token')).rejects.toMatchObject({ code: 'invalid_response' });
});

it('saves the new nested vehicle payload and restores it separately from driver answers', async () => {
  const vehicle = {
    model_id: 'm1', category_id: 'c1', fuel_type_id: 'f1', year: 2022,
    registration_number: 'RJ14AB1234', colour: 'White',
    images: ['front.jpg'], amenity_ids: ['ac'], details: { vin: 'VIN123', current_km: 123 },
    documents: { insurance: { number: 'POL-9', valid_until: '2030-01-01', file: 'insurance.pdf' } },
  };
  fetchMock.mockResolvedValueOnce(respond({ id: 'app', state: 'pending_review' }));
  await expect(saveRegistrationVehicle('registration-token', vehicle)).resolves.toEqual({ id: 'app', state: 'pending_review' });
  expect(fetchMock).toHaveBeenCalledWith('https://driver.example/v1/driver-registration/vehicle-fields/submit', expect.objectContaining({
    method: 'POST', body: JSON.stringify({ token: 'registration-token', vehicle }),
    headers: expect.objectContaining({ 'X-Uniride-Workspace': 'uniride' }),
  }));
  fetchMock.mockResolvedValueOnce(respond({
    ...formBody, drive_mode: 'own_vehicle', vehicle, fields: [nameField], vehicle_form: vehicleForm,
    preferred_services: ['ride', 'chauffeur'], preferred_driver_type: 'freelance',
    password_set: true, terms_accepted: false, phone_required: true, phone_verified: true,
    answers: { first_name: 'Ravi' },
  }));
  const loaded = await loadRegistrationForm('registration-token');
  expect(loaded.vehicle).toEqual(vehicle);
  expect(loaded.answers).toEqual({ first_name: 'Ravi' });
  expect(loaded.vehicle_form).toEqual(vehicleForm);
  expect(loaded.preferred_services).toEqual(['ride', 'chauffeur']);
  expect(loaded.preferred_driver_type).toBe('freelance');
  expect(loaded).toMatchObject({ password_set: true, terms_accepted: false, phone_required: true, phone_verified: true });
});

it('accepts a vehicle without optional admin fields and keeps an empty vehicle_form', async () => {
  const vehicle = { model_id: 'm1', category_id: 'c1', registration_number: 'RJ14AB1234' };
  fetchMock.mockResolvedValueOnce(respond({ ...formBody, vehicle, vehicle_form: [], fields: [], answers: {} }));
  const loaded = await loadRegistrationForm('token');
  expect(loaded.vehicle).toEqual(vehicle);
  expect(loaded.vehicle_form).toEqual([]);
});

it.each([
  { preferred_services: ['invalid'] }, { preferred_driver_type: 'invalid' },
  { vehicle_form: [{ key: 'insurance', group: 'document', required: true, parts: ['file'] }] },
  { vehicle: { model_id: 'm1', registration_number: 'RJ14AB1234' } },
])('rejects malformed restored registration data %o', async patch => {
  fetchMock.mockResolvedValueOnce(respond({ ...formBody, fields: [], answers: {}, ...patch }));
  await expect(loadRegistrationForm('token')).rejects.toMatchObject({ code: 'invalid_response' });
});

it('normalizes fresh application null preferences to an empty service selection', async () => {
  fetchMock.mockResolvedValueOnce(respond({ ...formBody, fields: [], answers: {}, preferred_services: null, preferred_driver_type: null }));
  await expect(loadRegistrationForm('token')).resolves.toMatchObject({ preferred_services: [], preferred_driver_type: null });
});

it.each(['invited', 'changes_requested'] as const)('driver submit accepts own vehicle %s and preserves fleet_required', async state => {
  fetchMock.mockResolvedValueOnce(respond({ id: 'app', state, fleet_required: true }));
  await expect(submitRegistration({ token: 'token', answers: {}, accept_terms: true }))
    .resolves.toEqual({ id: 'app', state, fleet_required: true });
  expect(fetchMock).toHaveBeenCalledWith('https://driver.example/v1/driver-registration/driver-fields/submit',
    expect.objectContaining({ method: 'POST', body: JSON.stringify({ token: 'token', answers: {}, accept_terms: true }) }));
});
it.each([
  { id: 'app', state: 'pending_review' },
  { id: 'app', state: 'invited', fleet_required: false },
  { id: 'app', state: 'pending_review', fleet_required: true },
])('rejects ambiguous driver submission routing %o', async response => {
  fetchMock.mockResolvedValueOnce(respond(response));
  await expect(submitRegistration({ token: 'token', answers: {}, accept_terms: true })).rejects.toMatchObject({ code: 'invalid_response' });
});
it('vehicle fields uses invitation GET and sends neither body nor login bearer', async () => {
  fetchMock.mockResolvedValueOnce(respond(vehicleOptionsBody));
  await loadVehicleOptions('invitation');
  expect(fetchMock).toHaveBeenCalledWith('https://driver.example/v1/driver-registration/vehicle-fields', expect.objectContaining({
    method: 'GET', body: undefined,
    headers: expect.objectContaining({ 'X-Driver-Invitation': 'invitation', 'X-Uniride-Workspace': 'uniride' }),
  }));
  expect(fetchMock.mock.calls[0][1]?.headers).not.toHaveProperty('Authorization');
});

it.each(['available', 'offline'] as const)('updateDriverAvailability posts %s with driver token', async availability => {
  fetchMock.mockResolvedValueOnce(respond({ driver_id: 'drv-1', availability }));
  await expect(updateDriverAvailability(availability)).resolves.toEqual({ driver_id: 'drv-1', availability });
  expect(fetchMock).toHaveBeenCalledWith('https://driver.example/v1/driver/availability', expect.objectContaining({
    method: 'POST',
    body: JSON.stringify({ availability }),
    headers: expect.objectContaining({
      Authorization: 'Bearer login-session',
      'Content-Type': 'application/json',
      'X-Uniride-Workspace': 'uniride',
    }),
  }));
});

it.each([
  {},
  { driver_id: '', availability: 'available' },
  { driver_id: 'drv-1', availability: 'invalid' },
  { driver_id: 'drv-1', availability: 'on_trip' },
  'bad',
])('updateDriverAvailability rejects invalid payload %j', async payload => {
  fetchMock.mockResolvedValueOnce(respond(payload));
  await expect(updateDriverAvailability('available')).rejects.toMatchObject({ code: 'invalid_response' });
});

it('resumes from application state before the workspace unlocks driver fields', async () => {
  fetchMock.mockResolvedValueOnce(respond({
    state: 'changes_requested', email: 'test@example.com', password_set: true,
    preferred_services: ['ride'], preferred_driver_type: 'freelance', reason: 'Update photo',
  }));
  await expect(loadRegistrationForm('invitation', 'resume')).resolves.toMatchObject({
    password_set: true, preferred_services: ['ride'], preferred_driver_type: 'freelance', reason: 'Update photo',
  });
  expect(fetchMock).toHaveBeenCalledTimes(1);
  expect(fetchMock).toHaveBeenCalledWith('https://driver.example/v1/driver-registration/form',
    expect.objectContaining({ method: 'POST', body: JSON.stringify({ token: 'invitation' }) }));
});

it('combines a fields-only schema with saved application metadata', async () => {
  fetchMock.mockResolvedValueOnce(respond({ fields: [nameField], answers: { first_name: 'Sam' } }))
    .mockResolvedValueOnce(respond({ ...formBody, password_set: true, preferred_services: ['ride'] }));
  await expect(loadRegistrationForm('invitation')).resolves.toMatchObject({
    fields: [nameField], answers: { first_name: 'Sam' }, preferred_services: ['ride'],
  });
});

it('normalizes a minimal driver login and rejects an explicit MFA requirement', async () => {
  const login = {
    session: 'example', token_type: 'Bearer', expires_in: 43200,
    user: { actor_type: 'driver', driver_id: 'driver-id' },
  };
  fetchMock.mockResolvedValueOnce(respond(login))
    .mockResolvedValueOnce(respond({ ...login, user: { ...login.user, mfa_required: true } }));
  await expect(loginDriver('test@example.com', 'secret')).resolves.toMatchObject({
    user: { ...login.user, id: 'driver-id', email: 'test@example.com', permissions: [], name: '' },
  });
  await expect(loginDriver('test@example.com', 'secret')).rejects.toMatchObject({ code: 'mfa_required' });
});

it('activates only with an email token, 12+ characters and accepted terms', async () => {
  await expect(activateDriver('invitation', 'short', true)).rejects.toMatchObject({ status: 400 });
  await expect(activateDriver('invitation', 'long-password', false)).rejects.toMatchObject({ status: 400 });
  expect(fetchMock).not.toHaveBeenCalled();
  fetchMock.mockResolvedValueOnce(respond({}));
  await activateDriver('activation', 'long-password', true);
  expect(fetchMock).toHaveBeenCalledWith('https://driver.example/v1/driver-auth/activate',
    expect.objectContaining({ method: 'POST', body: JSON.stringify({
      token: 'activation', password: 'long-password', accept_terms: true,
    }) }));
});

it.each([
  ['offline', 'Complete your current trip before changing availability.'],
  ['available', 'Update your driving licence before going online.'],
] as const)('preserves the server message when switching to %s fails', async (target, message) => {
  fetchMock.mockResolvedValueOnce(respond({ error: { message } }, 400));
  await expect(updateDriverAvailability(target)).rejects.toMatchObject({ status: 400, message });
});
