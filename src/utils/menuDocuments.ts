import { DRIVER_BASE_URL, DRIVER_WORKSPACE } from "@/service/config";
import type {
  DocumentDraft,
  DocumentKind,
  VehicleModelDraft,
} from "@/interface/driverOnboarding.type";
import type {
  DriverFileRef,
  DriverProfile,
  DriverProfileVehicle,
} from "@/interface/driverRegistration.type";
import {
  localDateString,
  parseLocalDate,
  uploadValid,
  vehicleValid,
} from "./driverOnboarding";

export const documentEditRoutes = {
  license: "DrivingLicenseScreen",
  government: "GovernmentIdScreen",
  photo: "ProfilePictureScreen",
  rc: "VehicleRcScreen",
  pollution: "PollutionCertificateScreen",
  insurance: "VehicleInsuranceScreen",
} as const;

export function hasMenuVehicle(vehicle: VehicleModelDraft): boolean {
  return vehicle.submitted && vehicleValid(vehicle);
}

export function documentUploaded(
  kind: DocumentKind,
  document: DocumentDraft
): boolean {
  return (
    document.submitted &&
    uploadValid(document.front, kind === "photo") &&
    (!["license", "government", "rc"].includes(kind) ||
      uploadValid(document.back))
  );
}

export function documentStatus(
  kind: DocumentKind,
  document: DocumentDraft,
  now = new Date()
) {
  if (!documentUploaded(kind, document)) return "notUploaded";
  const expiry = parseLocalDate(document.validUntil);
  const today = parseLocalDate(localDateString(now));
  if (expiry && today) {
    const days = Math.round((expiry.getTime() - today.getTime()) / 86_400_000);
    if (days < 0) return "expired";
    if (days <= 30) return "expiring";
  }
  return "uploaded";
}

const MONTHS = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
] as const;

export function formatDocumentDate(raw: string | null | undefined): string {
  if (!raw?.trim()) return "";
  const parsed = parseLocalDate(raw.trim());
  if (!parsed) return raw.trim();
  const day = String(parsed.getDate()).padStart(2, "0");
  const month = MONTHS[parsed.getMonth()];
  return `${day} ${month} ${parsed.getFullYear()}`;
}

export type ServerMenuDocument = {
  key: string;
  label?: string;
  number?: string;
  provider?: string;
  issueDate?: string;
  validUntil?: string;
  authority?: string;
  expiryStatus?: string;
  file?: DriverFileRef | null;
};

const VEHICLE_DOC_KEYS = new Set([
  "rc",
  "registration_certificate",
  "insurance",
  "vehicle_insurance",
  "pollution",
  "puc",
  "pollution_certificate",
]);

export function resolveDriverAssetSource(
  url: string | null | undefined,
  token?: string | null,
): { uri: string; headers?: Record<string, string> } | null {
  const trimmed = url?.trim();
  if (!trimmed) return null;
  let uri = "";
  if (/^https?:\/\//i.test(trimmed)) {
    uri = trimmed;
  } else if (DRIVER_BASE_URL) {
    uri = `${DRIVER_BASE_URL}${trimmed.startsWith("/") ? "" : "/"}${trimmed}`;
  }
  if (!DRIVER_BASE_URL || !uri.startsWith(`${DRIVER_BASE_URL}/`) || /[\\\r\n]/.test(uri)) return null;
  const headers: Record<string, string> = {};
  if (DRIVER_WORKSPACE) headers["X-Uniride-Workspace"] = DRIVER_WORKSPACE;
  if (token) headers.Authorization = `Bearer ${token}`;
  return Object.keys(headers).length ? { uri, headers } : { uri };
}

export function driverProfileDocuments(
  profile: DriverProfile | null | undefined,
): ServerMenuDocument[] {
  if (!profile) return [];
  const items: ServerMenuDocument[] = [];
  if (profile.licence) {
    items.push({
      key: "license",
      number: profile.licence.number ?? undefined,
      issueDate: profile.licence.issue_date ?? undefined,
      validUntil: profile.licence.expires_on ?? undefined,
      authority: profile.licence.authority ?? undefined,
      expiryStatus: profile.licence.expiry_status ?? undefined,
      file: profile.licence.file ?? null,
    });
  }
  for (const doc of profile.documents ?? []) {
    items.push({
      key: doc.key,
      label: doc.label ?? undefined,
      number: doc.number ?? undefined,
      issueDate: doc.issue_date ?? undefined,
      validUntil: doc.valid_until ?? undefined,
      authority: doc.authority ?? undefined,
      expiryStatus: doc.expiry_status ?? undefined,
      file: doc.file ?? null,
    });
  }
  return items;
}

export function driverPersonalDocuments(
  profile: DriverProfile | null | undefined,
): ServerMenuDocument[] {
  return driverProfileDocuments(profile).filter(
    (doc) => !VEHICLE_DOC_KEYS.has(doc.key.toLowerCase()),
  );
}

export function driverVehicleDocuments(
  profile: DriverProfile | null | undefined,
): ServerMenuDocument[] {
  if (!profile) return [];
  const items = driverProfileDocuments(profile).filter((doc) =>
    VEHICLE_DOC_KEYS.has(doc.key.toLowerCase()),
  );
  const ins = profile.vehicle?.insurance;
  const hasInsuranceData = Boolean(
    ins && (ins.provider || ins.expires_on || ins.expiry_status),
  );
  if (
    hasInsuranceData &&
    !items.some((doc) => doc.key.toLowerCase().includes("insurance"))
  ) {
    items.push({
      key: "insurance",
      provider: ins?.provider ?? undefined,
      validUntil: ins?.expires_on ?? undefined,
      expiryStatus: ins?.expiry_status ?? undefined,
      file: null,
    });
  }
  return items;
}

export function findServerDocument(
  profile: DriverProfile | null | undefined,
  kind: DocumentKind,
  documentKey?: string,
): ServerMenuDocument | undefined {
  const docs = driverProfileDocuments(profile);
  if (documentKey) return docs.find((doc) => doc.key === documentKey);
  if (kind === "license") return docs.find((doc) => doc.key === "license");
  if (kind === "government") return docs.find((doc) => doc.key !== "license");
  return docs.find((doc) => doc.key === kind);
}

export function formatServerVehicleTitle(
  vehicle: DriverProfileVehicle | null | undefined,
): string {
  if (!vehicle) return "";
  const brandModel = [vehicle.brand, vehicle.model].filter(Boolean).join(" ").trim();
  return vehicle.name?.trim() || brandModel || vehicle.registration_number?.trim() || "";
}
