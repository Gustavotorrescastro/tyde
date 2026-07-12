import { sql } from "drizzle-orm";
import { index, integer, real, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

const timestamps = {
  createdAt: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
  updatedAt: text("updated_at").notNull().default(sql`CURRENT_TIMESTAMP`),
};

export const neighborhoods = sqliteTable("neighborhoods", {
  id: text("id").primaryKey(),
  code: text("code").notNull().unique(),
  name: text("name").notNull(),
  rpa: integer("rpa").notNull(),
  microregion: integer("microregion").notNull(),
  areaKm2: real("area_km2").notNull(),
  source: text("source").notNull(),
  ...timestamps,
});

export const installationPoints = sqliteTable("installation_points", {
  id: text("id").primaryKey(),
  neighborhoodId: text("neighborhood_id").notNull().references(() => neighborhoods.id),
  name: text("name").notNull(),
  description: text("description").notNull().default(""),
  latitude: real("latitude").notNull(),
  longitude: real("longitude").notNull(),
  pointType: text("point_type").notNull(),
  hydraulicExposure: real("hydraulic_exposure").notNull().default(0),
  sanitationExposure: real("sanitation_exposure").notNull().default(0),
  populationExposure: real("population_exposure").notNull().default(0),
  responsibleAgency: text("responsible_agency"),
  installedAt: text("installed_at"),
  active: integer("active", { mode: "boolean" }).notNull().default(true),
  ...timestamps,
}, (table) => [index("installation_points_neighborhood_idx").on(table.neighborhoodId)]);

export const iotDevices = sqliteTable("iot_devices", {
  id: text("id").primaryKey(),
  deviceCode: text("device_code").notNull().unique(),
  name: text("name").notNull(),
  neighborhoodId: text("neighborhood_id").notNull().references(() => neighborhoods.id),
  installationPointId: text("installation_point_id").notNull().references(() => installationPoints.id),
  deviceType: text("device_type").notNull(),
  hardwareVersion: text("hardware_version"),
  firmwareVersion: text("firmware_version"),
  status: text("status").notNull().default("PROVISIONING"),
  installedAt: text("installed_at"),
  lastSeenAt: text("last_seen_at"),
  latitude: real("latitude").notNull(),
  longitude: real("longitude").notNull(),
  powerSource: text("power_source").notNull().default("MAINS"),
  batteryPercent: real("battery_percent"),
  supplyVoltage: real("supply_voltage"),
  charging: integer("charging", { mode: "boolean" }).notNull().default(false),
  lowPowerMode: integer("low_power_mode", { mode: "boolean" }).notNull().default(false),
  signalStrength: real("signal_strength"),
  connectivityStatus: text("connectivity_status").notNull().default("OFFLINE"),
  lastRestartAt: text("last_restart_at"),
  restartCount: integer("restart_count").notNull().default(0),
  deviceTemperature: real("device_temperature"),
  enclosureStatus: text("enclosure_status"),
  active: integer("active", { mode: "boolean" }).notNull().default(true),
  ...timestamps,
}, (table) => [
  index("iot_devices_neighborhood_idx").on(table.neighborhoodId),
  index("iot_devices_installation_point_idx").on(table.installationPointId),
  index("iot_devices_last_seen_idx").on(table.lastSeenAt),
]);

export const sensors = sqliteTable("sensors", {
  id: text("id").primaryKey(),
  deviceId: text("device_id").notNull().references(() => iotDevices.id),
  sensorCode: text("sensor_code").notNull(),
  metric: text("metric").notNull(),
  unit: text("unit").notNull(),
  minValidValue: real("min_valid_value").notNull(),
  maxValidValue: real("max_valid_value").notNull(),
  calibrationDate: text("calibration_date"),
  calibrationDueDate: text("calibration_due_date"),
  status: text("status").notNull().default("ACTIVE"),
  active: integer("active", { mode: "boolean" }).notNull().default(true),
  ...timestamps,
}, (table) => [
  uniqueIndex("sensors_device_code_uidx").on(table.deviceId, table.sensorCode),
  index("sensors_calibration_due_idx").on(table.calibrationDueDate),
]);

export const sensorReadings = sqliteTable("sensor_readings", {
  id: text("id").primaryKey(),
  deviceId: text("device_id").notNull().references(() => iotDevices.id),
  sensorId: text("sensor_id").notNull().references(() => sensors.id),
  neighborhoodId: text("neighborhood_id").notNull().references(() => neighborhoods.id),
  installationPointId: text("installation_point_id").notNull().references(() => installationPoints.id),
  observedAt: text("observed_at").notNull(),
  receivedAt: text("received_at").notNull(),
  metric: text("metric").notNull(),
  value: real("value").notNull(),
  unit: text("unit").notNull(),
  quality: text("quality").notNull(),
  batteryPercent: real("battery_percent"),
  signalStrength: real("signal_strength"),
  firmwareVersion: text("firmware_version"),
  sequenceNumber: integer("sequence_number").notNull(),
  isOfflineBuffered: integer("is_offline_buffered", { mode: "boolean" }).notNull().default(false),
  checksum: text("checksum"),
  sourceStatus: text("source_status").notNull().default("LIVE"),
  metadata: text("metadata", { mode: "json" }).$type<Record<string, unknown>>().notNull().default({}),
  createdAt: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
}, (table) => [
  uniqueIndex("sensor_readings_device_sequence_uidx").on(table.deviceId, table.sequenceNumber),
  index("sensor_readings_point_observed_idx").on(table.installationPointId, table.observedAt),
  index("sensor_readings_sensor_observed_idx").on(table.sensorId, table.observedAt),
]);

export const semaphoreDevices = sqliteTable("semaphore_devices", {
  id: text("id").primaryKey(),
  deviceId: text("device_id").notNull().unique().references(() => iotDevices.id),
  neighborhoodId: text("neighborhood_id").notNull().references(() => neighborhoods.id),
  installationPointId: text("installation_point_id").notNull().references(() => installationPoints.id),
  currentState: text("current_state").notNull().default("FAULT"),
  effectiveState: text("effective_state"),
  currentRiskScore: real("current_risk_score").notNull().default(0),
  confidenceScore: real("confidence_score").notNull().default(0),
  stateStartedAt: text("state_started_at").notNull(),
  lastCommandAt: text("last_command_at"),
  lastLocalEvaluationAt: text("last_local_evaluation_at"),
  operatingMode: text("operating_mode").notNull().default("AUTOMATIC"),
  faultCode: text("fault_code"),
  active: integer("active", { mode: "boolean" }).notNull().default(true),
  ...timestamps,
}, (table) => [index("semaphore_devices_neighborhood_idx").on(table.neighborhoodId)]);

export const semaphoreStateHistory = sqliteTable("semaphore_state_history", {
  id: text("id").primaryKey(),
  semaphoreId: text("semaphore_id").notNull().references(() => semaphoreDevices.id),
  previousState: text("previous_state"),
  newState: text("new_state").notNull(),
  effectiveState: text("effective_state"),
  changedAt: text("changed_at").notNull(),
  triggerType: text("trigger_type").notNull(),
  riskScore: real("risk_score").notNull(),
  confidenceScore: real("confidence_score").notNull(),
  explanation: text("explanation").notNull(),
  source: text("source").notNull(),
  isManual: integer("is_manual", { mode: "boolean" }).notNull().default(false),
  metadata: text("metadata", { mode: "json" }).$type<Record<string, unknown>>().notNull().default({}),
}, (table) => [index("semaphore_history_device_changed_idx").on(table.semaphoreId, table.changedAt)]);

export const deviceConfigurations = sqliteTable("device_configurations", {
  id: text("id").primaryKey(),
  deviceId: text("device_id").notNull().references(() => iotDevices.id),
  version: integer("version").notNull(),
  thresholds: text("thresholds", { mode: "json" }).$type<Record<string, number>>().notNull(),
  hysteresis: text("hysteresis", { mode: "json" }).$type<Record<string, number>>().notNull(),
  samplingIntervalSeconds: integer("sampling_interval_seconds").notNull(),
  transmissionIntervalSeconds: integer("transmission_interval_seconds").notNull(),
  offlinePolicy: text("offline_policy", { mode: "json" }).$type<Record<string, unknown>>().notNull(),
  effectiveAt: text("effective_at").notNull(),
  createdBy: text("created_by").notNull(),
  createdAt: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
}, (table) => [uniqueIndex("device_configurations_device_version_uidx").on(table.deviceId, table.version)]);

export const deviceMaintenance = sqliteTable("device_maintenance", {
  id: text("id").primaryKey(),
  deviceId: text("device_id").notNull().references(() => iotDevices.id),
  performedAt: text("performed_at").notNull(),
  maintenanceType: text("maintenance_type").notNull(),
  responsible: text("responsible").notNull(),
  notes: text("notes").notNull().default(""),
  replacedComponents: text("replaced_components", { mode: "json" }).$type<string[]>().notNull().default([]),
  calibrationPerformed: integer("calibration_performed", { mode: "boolean" }).notNull().default(false),
  checklist: text("checklist", { mode: "json" }).$type<Record<string, boolean>>().notNull().default({}),
  nextMaintenanceAt: text("next_maintenance_at"),
  createdAt: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
}, (table) => [index("device_maintenance_due_idx").on(table.nextMaintenanceAt)]);

export const interventions = sqliteTable("interventions", {
  id: text("id").primaryKey(),
  neighborhoodId: text("neighborhood_id").notNull().references(() => neighborhoods.id),
  installationPointId: text("installation_point_id").references(() => installationPoints.id),
  interventionType: text("intervention_type").notNull(),
  status: text("status").notNull().default("PLANNED"),
  scheduledAt: text("scheduled_at").notNull(),
  completedAt: text("completed_at"),
  agency: text("agency").notNull(),
  responsible: text("responsible").notNull(),
  protocol: text("protocol"),
  reason: text("reason").notNull(),
  semaphoreState: text("semaphore_state").notNull(),
  riskScoreBefore: real("risk_score_before").notNull(),
  riskScoreAfter: real("risk_score_after"),
  result: text("result"),
  notes: text("notes").notNull().default(""),
  ...timestamps,
}, (table) => [
  index("interventions_neighborhood_status_idx").on(table.neighborhoodId, table.status),
  index("interventions_scheduled_idx").on(table.scheduledAt),
]);

export const providerSnapshots = sqliteTable("provider_snapshots", {
  id: text("id").primaryKey(),
  provider: text("provider").notNull(),
  status: text("status").notNull(),
  granularity: text("granularity").notNull(),
  observedAt: text("observed_at"),
  fetchedAt: text("fetched_at").notNull(),
  expiresAt: text("expires_at"),
  sourceUrl: text("source_url"),
  payload: text("payload", { mode: "json" }).$type<Record<string, unknown>>().notNull(),
  error: text("error"),
  createdAt: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
}, (table) => [index("provider_snapshots_provider_fetched_idx").on(table.provider, table.fetchedAt)]);

export const auditEvents = sqliteTable("audit_events", {
  id: text("id").primaryKey(),
  actorType: text("actor_type").notNull(),
  actorId: text("actor_id").notNull(),
  action: text("action").notNull(),
  resourceType: text("resource_type").notNull(),
  resourceId: text("resource_id").notNull(),
  occurredAt: text("occurred_at").notNull(),
  ipHash: text("ip_hash"),
  metadata: text("metadata", { mode: "json" }).$type<Record<string, unknown>>().notNull().default({}),
}, (table) => [index("audit_events_resource_idx").on(table.resourceType, table.resourceId, table.occurredAt)]);
