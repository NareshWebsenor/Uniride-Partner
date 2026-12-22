export type TripStatus = "completed" | "scheduled" | "cancelled" | "missed";
export type TripTab = "completed" | "upcoming" | "incomplete";

export type DriverTripState =
  | "assigned"
  | "en_route"
  | "arrived"
  | "in_progress"
  | "started"
  | "completed"
  | "cancelled"
  | "no_show";
export type DriverTripRole = "driver" | "standby";
export type DriverTripAction = "en_route" | "arrived" | "start" | "complete" | "no_show";

export interface DriverCoordinates {
  lat: number;
  lng: number;
}

export interface TripActionOption {
  action: DriverTripAction;
  label: string;
  available_at: string | null;
}

export interface TripStop {
  label: string;
  location: DriverCoordinates | null;
  wait_minutes?: number;
  airport?: string;
  notes?: string;
}

export interface DriverTrip {
  next_actions?: TripActionOption[];
  stops?: TripStop[];
  trip_notes?: string;
  pax_notes?: string;
  meet_and_greet?: string | boolean;
  alternate_phone?: string;
  booking_id: string;
  booking_reference: string;
  service_name: string;
  pickup_at: string;
  expected_end_at: string | null;
  pickup_label: string;
  dropoff_label: string | null;
  pickup_location: DriverCoordinates | null;
  dropoff_location: DriverCoordinates | null;
  trip_state: DriverTripState | string;
  passenger_name: string | null;
  passenger_phone: string | null;
  passengers: number;
  luggage: number;
  arrived_at: string | null;
  started_at: string | null;
  role: DriverTripRole;
  vehicle_label: string | null;
  assignment_id: string | null;
}

export interface DriverSocketMessage {
  type:
    | "connected"
    | "trip.assigned"
    | "trip.updated"
    | "trip.unassigned"
    | "offer.new"
    | "session.ended"
    | "pong"
    | string;
  [key: string]: unknown;
}

/** Local reference data only; this is not a backend response contract. */
export interface DemoTrip {
  id: string;
  status: TripStatus;
  hour: number;
  minute: number;
  period: "am" | "pm";
  reverseRoute: boolean;
  fare: number;
  commissionPercent: number;
  distanceKm: number;
  durationSeconds: number;
}
