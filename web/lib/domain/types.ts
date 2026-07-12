/**
 * Shared domain contracts for the territorial health-risk prototype.
 *
 * Values produced by sensors are environmental signals. They must never be
 * interpreted as diagnoses or as proof that a pathogen is present.
 */

export type JsonPrimitive = string | number | boolean | null;
export type Metadata = Readonly<Record<string, JsonPrimitive>>;

export type DataSourceStatus =
  | "LIVE"
  | "CACHED"
  | "STALE"
  | "ESTIMATED"
  | "SIMULATED"
  | "UNAVAILABLE";

export type DataProvider =
  | "LOCAL_SENSOR"
  | "LOCAL_CONTROLLER"
  | "APAC"
  | "OPEN_METEO"
  | "TIDE"
  | "RECIFE_OPEN_DATA"
  | "MOSQLIMATE"
  | "INFODENGUE"
  | "INSTITUTIONAL_AGGREGATE"
  | "TERRITORIAL_MODEL";

export type DataGranularity =
  | "INSTALLATION_POINT"
  | "NEIGHBORHOOD"
  | "MUNICIPALITY"
  | "REGION";

export interface SourceEvidence {
  readonly id: string;
  readonly provider: DataProvider;
  readonly label: string;
  readonly status: DataSourceStatus;
  readonly observedAt: string;
  readonly receivedAt?: string;
  readonly granularity: DataGranularity;
  readonly reference?: string;
}

export type SensorQuality =
  | "VALID"
  | "SUSPECT"
  | "INVALID"
  | "MISSING"
  | "STALE";

export interface TelemetryIntegrityProof {
  readonly kind: "CHECKSUM" | "SIGNATURE";
  readonly algorithm: string;
  readonly value: string;
}

export type SensorMetricUnit = {
  readonly WATER_LEVEL: "cm";
  readonly FLOOD_PRESENCE: "boolean";
  readonly HUMIDITY: "%RH";
  readonly LOCAL_RAIN: "mm";
  readonly TEMPERATURE: "degC";
  readonly CONDUCTIVITY: "uS/cm";
  readonly TURBIDITY: "NTU";
  readonly ULTRASONIC_DISTANCE: "cm";
  readonly MANHOLE_OPEN: "boolean";
  readonly WASTE_ACCUMULATION: "%";
  readonly BATTERY_PERCENT: "%";
  readonly SUPPLY_VOLTAGE: "V";
  readonly DEVICE_TEMPERATURE: "degC";
};

export type SensorMetric = keyof SensorMetricUnit;

export interface SensorReading<M extends SensorMetric = SensorMetric> {
  readonly id: string;
  readonly deviceId: string;
  readonly sensorId: string;
  readonly neighborhoodId: string;
  readonly installationPointId: string;
  readonly observedAt: string;
  readonly receivedAt: string;
  readonly metric: M;
  readonly value: number | null;
  readonly unit: SensorMetricUnit[M];
  readonly quality: SensorQuality;
  readonly dataStatus: DataSourceStatus;
  readonly batteryPercent: number;
  readonly signalStrengthDbm: number | null;
  readonly firmwareVersion: string;
  readonly sequenceNumber: number;
  readonly isOfflineBuffered: boolean;
  readonly integrity: TelemetryIntegrityProof;
  readonly metadata: Metadata;
}

export type ConnectivityStatus = "ONLINE" | "OFFLINE" | "DEGRADED";
export type DeviceOperationalStatus =
  | "ACTIVE"
  | "DEGRADED"
  | "FAULT"
  | "MAINTENANCE"
  | "INACTIVE";
export type DeviceType = "SENSOR_NODE" | "GATEWAY" | "SEMAPHORE" | "HYBRID";
export type PowerSource = "MAINS" | "BATTERY" | "SOLAR";
export type PowerState = "NORMAL" | "LOW_POWER" | "CRITICAL_POWER";
export type EnclosureStatus = "SEALED" | "OPEN" | "DAMAGED" | "UNKNOWN";

export interface PowerSnapshot {
  readonly batteryPercent: number;
  readonly supplyVoltage: number;
  readonly powerSource: PowerSource;
  readonly powerState: PowerState;
  readonly charging: boolean;
  readonly lowPowerMode: boolean;
}

export interface IoTDevice {
  readonly id: string;
  readonly deviceCode: string;
  readonly name: string;
  readonly neighborhoodId: string;
  readonly installationPointId: string;
  readonly deviceType: DeviceType;
  readonly hardwareVersion: string;
  readonly firmwareVersion: string;
  readonly status: DeviceOperationalStatus;
  readonly installedAt: string;
  readonly lastSeenAt: string | null;
  readonly latitude: number;
  readonly longitude: number;
  readonly power: PowerSnapshot;
  readonly signalStrengthDbm: number | null;
  readonly connectivityStatus: ConnectivityStatus;
  readonly active: boolean;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface InstallationPoint {
  readonly id: string;
  readonly neighborhoodId: string;
  readonly name: string;
  readonly description: string;
  readonly latitude: number;
  readonly longitude: number;
  readonly pointType: "CANAL" | "STREET" | "DRAIN" | "HEALTH_UNIT" | "OTHER";
  readonly hydraulicExposure: number;
  readonly sanitationExposure: number;
  readonly populationExposure: number;
  readonly responsibleAgency: string;
  readonly installedAt: string;
  readonly active: boolean;
}

export interface SensorDefinition<M extends SensorMetric = SensorMetric> {
  readonly id: string;
  readonly deviceId: string;
  readonly sensorCode: string;
  readonly metric: M;
  readonly unit: SensorMetricUnit[M];
  readonly minValidValue: number;
  readonly maxValidValue: number;
  readonly calibrationDate: string;
  readonly calibrationDueDate: string;
  readonly status: "ACTIVE" | "FAULT" | "CALIBRATION_DUE" | "MAINTENANCE";
  readonly active: boolean;
}

export interface DeviceHeartbeat {
  readonly id: string;
  readonly deviceId: string;
  readonly emittedAt: string;
  readonly sequenceNumber: number;
  readonly uptimeSeconds: number;
  readonly firmwareVersion: string;
  readonly connectivityStatus: ConnectivityStatus;
  readonly power: PowerSnapshot;
  readonly restartCount: number;
  readonly lastRestartAt: string;
  readonly deviceTemperature: number;
  readonly enclosureStatus: EnclosureStatus;
  readonly dataStatus: DataSourceStatus;
  readonly integrity: TelemetryIntegrityProof;
}

export interface DeviceStatusEvent {
  readonly id: string;
  readonly deviceId: string;
  readonly emittedAt: string;
  readonly sequenceNumber: number;
  readonly status: DeviceOperationalStatus;
  readonly connectivityStatus: ConnectivityStatus;
  readonly queueDepth: number;
  readonly clockSynchronized: boolean;
  readonly actuatorHealthy: boolean;
  readonly dataStatus: DataSourceStatus;
  readonly faults: readonly string[];
}

export type TelemetryEvent =
  | { readonly kind: "SENSOR_READING"; readonly payload: SensorReading }
  | { readonly kind: "DEVICE_HEARTBEAT"; readonly payload: DeviceHeartbeat }
  | { readonly kind: "DEVICE_STATUS"; readonly payload: DeviceStatusEvent };

export const RISK_COMPONENT_KEYS = ["W", "R", "F", "M", "E", "V", "H", "I"] as const;
export type RiskComponentKey = (typeof RISK_COMPONENT_KEYS)[number];
export type RiskWeights = Readonly<Record<RiskComponentKey, number>>;

export interface RiskSignal {
  /** Normalized value from 0 to 100. */
  readonly value: number;
  readonly quality: SensorQuality;
  readonly source: SourceEvidence;
}

export interface RiskContext {
  /** Normalized water-level increase over the supplied window. */
  readonly waterRise?: {
    readonly delta: number;
    readonly windowMs: number;
  };
  readonly hydraulicExposure?: number;
  readonly sanitationExposure?: number;
  readonly waterAccumulationDurationMs?: number;
}

export type CompositeRuleId =
  | "RAPID_WATER_RISE"
  | "RAIN_TIDE_COMPOUND_RISK"
  | "EPIDEMIOLOGICAL_ENVIRONMENTAL_RISK"
  | "SANITATION_OVERFLOW_RISK";

export interface RapidWaterRiseRuleConfig {
  readonly enabled: boolean;
  readonly minimumDelta: number;
  readonly maximumWindowMs: number;
}

export interface RainTideRuleConfig {
  readonly enabled: boolean;
  readonly minimumObservedRain: number;
  readonly minimumForecastRain: number;
  readonly minimumTide: number;
  readonly minimumHydraulicExposure: number;
}

export interface EpidemiologicalEnvironmentalRuleConfig {
  readonly enabled: boolean;
  readonly minimumEpidemiologicalAlert: number;
  readonly minimumWaterLevel: number;
  readonly minimumVulnerability: number;
  readonly minimumAccumulationDurationMs: number;
}

export interface SanitationOverflowRuleConfig {
  readonly enabled: boolean;
  readonly minimumWaterLevel: number;
  readonly minimumObservedRain: number;
  readonly minimumSanitationExposure: number;
  readonly minimumVulnerability: number;
}

export interface CompositeRuleConfiguration {
  readonly rapidWaterRise: RapidWaterRiseRuleConfig;
  readonly rainTideCompoundRisk: RainTideRuleConfig;
  readonly epidemiologicalEnvironmentalRisk: EpidemiologicalEnvironmentalRuleConfig;
  readonly sanitationOverflowRisk: SanitationOverflowRuleConfig;
}

export interface ConfidenceConfiguration {
  readonly statusReliability: Readonly<Record<DataSourceStatus, number>>;
  readonly qualityReliability: Readonly<Record<SensorQuality, number>>;
  readonly offlineFactor: number;
  readonly missingSensorIntegrityFactor: number;
  readonly minimumOperationalConfidence: number;
}

export interface RiskEngineConfiguration {
  readonly version: string;
  readonly weights: RiskWeights;
  readonly thresholds: {
    readonly yellow: number;
    readonly red: number;
  };
  readonly confidence: ConfidenceConfiguration;
  readonly rules: CompositeRuleConfiguration;
}

export interface RiskEngineInput {
  readonly evaluatedAt: string;
  readonly installationPointId: string;
  readonly components: Readonly<Partial<Record<RiskComponentKey, RiskSignal>>>;
  /** S: integrity influences confidence only and never contributes to score. */
  readonly sensorIntegrity?: RiskSignal;
  readonly context: RiskContext;
  readonly operatingMode: "ONLINE" | "OFFLINE";
}

export interface ComponentContribution {
  readonly component: RiskComponentKey;
  readonly value: number | null;
  readonly weight: number;
  readonly contribution: number;
  readonly reliability: number;
  readonly available: boolean;
  readonly sourceId: string | null;
}

export interface CompositeRuleEvaluation {
  readonly id: CompositeRuleId;
  readonly triggered: boolean;
  readonly severity: "YELLOW" | "RED";
  readonly inputs: Readonly<Record<string, number | null>>;
  readonly thresholds: Readonly<Record<string, number>>;
  readonly explanation: string;
}

export type RiskClass = "LOW" | "MODERATE" | "HIGH" | "UNKNOWN";

export interface RiskEvaluation {
  readonly configurationVersion: string;
  readonly evaluatedAt: string;
  readonly installationPointId: string;
  readonly score: number;
  readonly riskClass: RiskClass;
  readonly confidenceScore: number;
  readonly components: Readonly<Partial<Record<RiskComponentKey, RiskSignal>>>;
  readonly weights: RiskWeights;
  readonly contributions: Readonly<Record<RiskComponentKey, ComponentContribution>>;
  readonly sensorIntegrity: number | null;
  readonly sources: readonly SourceEvidence[];
  readonly rules: readonly CompositeRuleEvaluation[];
  readonly triggeredRules: readonly CompositeRuleId[];
  readonly warnings: readonly string[];
  readonly missingData: readonly RiskComponentKey[];
  readonly hasSimulatedData: boolean;
  readonly hasEstimatedData: boolean;
  readonly operatingMode: "ONLINE" | "OFFLINE";
  readonly explanation: readonly string[];
}

export type AutomaticSemaphoreState = "GREEN" | "YELLOW" | "RED" | "FAULT";
export type SemaphoreStateCode = AutomaticSemaphoreState | "MANUAL";
export type SemaphoreOperatingMode = "AUTOMATIC" | "MANUAL";

export type FaultCode =
  | "PRIMARY_SENSOR_MISSING"
  | "IMPOSSIBLE_READING"
  | "CRITICAL_BATTERY"
  | "INVALID_CONFIGURATION"
  | "HEARTBEAT_TIMEOUT"
  | "INVALID_CLOCK"
  | "ACTUATOR_FAILURE"
  | "INSUFFICIENT_DATA";

export interface SemaphoreFault {
  readonly code: FaultCode;
  readonly reason: string;
  readonly detectedAt: string;
}

export interface SemaphoreObservation {
  readonly evaluatedAt: string;
  readonly risk: RiskEvaluation;
  readonly faults: readonly SemaphoreFault[];
  readonly relevantSourceStale: boolean;
  readonly secondarySensorFault: boolean;
}

export interface SemaphoreMachineConfiguration {
  readonly version: string;
  readonly thresholds: {
    readonly yellowEnter: number;
    readonly yellowExit: number;
    readonly redEnter: number;
    readonly redExit: number;
  };
  readonly consecutiveReadings: {
    readonly escalation: number;
    readonly reduction: number;
    readonly fault: number;
    readonly faultRecovery: number;
  };
  readonly debounceMs: number;
  readonly minimumStateDurationMs: Readonly<Record<AutomaticSemaphoreState, number>>;
  readonly minimumConfidence: number;
}

export interface PendingTransition {
  readonly target: AutomaticSemaphoreState;
  readonly count: number;
  readonly firstObservedAt: string;
  readonly lastObservedAt: string;
  readonly reason: string;
}

export interface ManualOverride {
  readonly id: string;
  readonly target: AutomaticSemaphoreState;
  readonly authorizedBy: string;
  readonly reason: string;
  readonly startedAt: string;
  readonly expiresAt: string;
  readonly previousAutomaticState: AutomaticSemaphoreState;
}

export interface SemaphoreMachineState {
  readonly code: SemaphoreStateCode;
  readonly displayedState: AutomaticSemaphoreState;
  readonly operatingMode: SemaphoreOperatingMode;
  readonly startedAt: string;
  readonly lastEvaluatedAt: string | null;
  readonly reason: string;
  readonly confidenceScore: number;
  readonly sources: readonly SourceEvidence[];
  readonly pendingTransition: PendingTransition | null;
  readonly manualOverride: ManualOverride | null;
  readonly revision: number;
}

export type SemaphoreTriggerType =
  | "INITIALIZATION"
  | "RISK_SCORE"
  | "COMPOSITE_RULE"
  | "FAULT"
  | "RECOVERY"
  | "MANUAL_OVERRIDE_STARTED"
  | "MANUAL_OVERRIDE_ENDED"
  | "MANUAL_OVERRIDE_EXPIRED";

export interface SemaphoreAuditEvent {
  readonly id: string;
  readonly previousState: SemaphoreStateCode;
  readonly previousDisplayedState: AutomaticSemaphoreState;
  readonly newState: SemaphoreStateCode;
  readonly newDisplayedState: AutomaticSemaphoreState;
  readonly changedAt: string;
  readonly triggerType: SemaphoreTriggerType;
  readonly riskScore: number | null;
  readonly confidenceScore: number;
  readonly explanation: string;
  readonly sources: readonly SourceEvidence[];
  readonly isManual: boolean;
  readonly actor: string | null;
  readonly manualOverrideId: string | null;
}

export interface SemaphoreEvaluationResult {
  readonly state: SemaphoreMachineState;
  readonly events: readonly SemaphoreAuditEvent[];
  readonly transitioned: boolean;
  readonly debounced: boolean;
  readonly blockedReason: string | null;
}

export interface ManualOverrideCommand {
  readonly id: string;
  readonly target: AutomaticSemaphoreState;
  readonly authorizedBy: string;
  readonly reason: string;
  readonly issuedAt: string;
  readonly expiresAt: string;
}

export type SimulationScenario =
  | "normal"
  | "attention"
  | "high-risk"
  | "fault"
  | "offline"
  | "recovery";

export interface SynchronizationSnapshot {
  readonly bufferedBefore: number;
  readonly uploadedSequenceNumbers: readonly number[];
  readonly bufferedAfter: number;
}

export interface SimulationFrame {
  readonly index: number;
  readonly scenario: SimulationScenario;
  readonly at: string;
  readonly readings: readonly SensorReading[];
  readonly heartbeat: DeviceHeartbeat;
  readonly deviceStatus: DeviceStatusEvent;
  readonly riskInput: RiskEngineInput;
  readonly synchronization: SynchronizationSnapshot;
}

export interface SimulationSequence {
  readonly scenario: SimulationScenario;
  readonly device: IoTDevice;
  readonly frames: readonly SimulationFrame[];
  readonly dataStatus: "SIMULATED";
}

export interface SimulationOptions {
  readonly startAt: string;
  readonly stepMs?: number;
  readonly frameCount?: number;
  readonly initialSequenceNumber?: number;
  readonly deviceId?: string;
  readonly neighborhoodId?: string;
  readonly installationPointId?: string;
}
