// Compatibility export for existing consumers. New integrations use ./auth.
export { sendEmailCode, verifyEmailCode, setRegistrationPassword, loadRegistrationForm,
  saveRegistrationPreferences, setRegistrationDriveMode, loadVehicleOptions, saveRegistrationVehicle, submitRegistration, loginDriver, uploadRegistrationFile } from './auth';
