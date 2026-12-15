import { DatePipe, isPlatformBrowser } from '@angular/common';
import {
  afterNextRender,
  Component,
  computed,
  inject,
  PLATFORM_ID,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  ClinicalFeatures,
  DiagnosisApiService,
  DiagnosisLabel,
  getPredictionErrorMessage,
  PredictionResponse,
} from './diagnosis-api.service';

type ClinicalFeature = keyof ClinicalFeatures;
type WorkspaceView =
  | 'patients'
  | 'new-patient'
  | 'edit-patient'
  | 'patient'
  | 'analysis';

interface ClinicalParameter {
  key: ClinicalFeature;
  label: string;
  unit: string;
  value: number;
  min: number;
  max: number;
  step: number;
  range: string;
}

interface PatientAnalysis {
  id: string;
  createdAt: string;
  updatedAt?: string;
  prediction: DiagnosisLabel;
  probabilities: PredictionResponse['probabilities'];
  features: ClinicalFeatures;
}

interface Patient {
  id: string;
  name: string;
  age: number;
  createdAt: string;
  analyses: PatientAnalysis[];
}

const STORAGE_KEY = 'oncepredict.patients.v1';

@Component({
  imports: [DatePipe, FormsModule],
  selector: 'app-root',
  templateUrl: './app.html',
})
export class App {
  private readonly api = inject(DiagnosisApiService);
  private readonly platformId = inject(PLATFORM_ID);

  protected readonly view = signal<WorkspaceView>('patients');
  protected readonly patients = signal<Patient[]>([]);
  protected readonly selectedPatientId = signal<string | null>(null);
  protected readonly selectedAnalysisId = signal<string | null>(null);
  protected readonly selectedPatient = computed(
    () =>
      this.patients().find(
        (patient) => patient.id === this.selectedPatientId(),
      ) ?? null,
  );
  protected readonly filteredPatients = computed(() => {
    const query = this.patientSearch().trim().toLowerCase();
    if (!query) {
      return this.patients();
    }

    return this.patients().filter(
      (patient) =>
        patient.name.toLowerCase().includes(query) ||
        patient.id.toLowerCase().includes(query),
    );
  });
  protected readonly patientSearch = signal('');
  protected readonly errorMessage = signal<string | null>(null);
  protected readonly storageError = signal<string | null>(null);
  protected readonly result = signal<PredictionResponse | null>(null);
  protected readonly loading = signal(false);
  protected readonly patientName = signal('');
  protected readonly patientAge = signal<number | null>(null);
  protected readonly pendingDeletion = signal<Patient | null>(null);

  protected readonly parameters = signal<ClinicalParameter[]>([
    {
      key: 'mean radius',
      label: 'Mean radius',
      unit: 'mm',
      value: 14.1273,
      min: 0.1,
      max: 40,
      step: 0.01,
      range: '6.98 – 28.11 mm',
    },
    {
      key: 'mean texture',
      label: 'Mean texture',
      unit: 'score',
      value: 19.2896,
      min: 0.1,
      max: 50,
      step: 0.01,
      range: '9.71 – 39.28',
    },
    {
      key: 'mean perimeter',
      label: 'Mean perimeter',
      unit: 'mm',
      value: 91.969,
      min: 0.1,
      max: 300,
      step: 0.01,
      range: '43.79 – 188.5 mm',
    },
    {
      key: 'mean area',
      label: 'Mean area',
      unit: 'mm²',
      value: 654.889,
      min: 0.1,
      max: 3000,
      step: 0.1,
      range: '143.5 – 2501 mm²',
    },
    {
      key: 'mean smoothness',
      label: 'Mean smoothness',
      unit: 'ratio',
      value: 0.09636,
      min: 0.001,
      max: 0.3,
      step: 0.0001,
      range: '0.053 – 0.163',
    },
  ]);

  private readonly defaultParameters = this.parameters();

  constructor() {
    afterNextRender(() => this.restorePatients());
  }

  protected showPatients(): void {
    this.view.set('patients');
    this.storageError.set(null);
  }

  protected showNewPatient(): void {
    this.selectedPatientId.set(null);
    this.patientName.set('');
    this.patientAge.set(null);
    this.selectedAnalysisId.set(null);
    this.storageError.set(null);
    this.view.set('new-patient');
  }

  protected startPatientEdit(patientId: string): void {
    const patient = this.patients().find((entry) => entry.id === patientId);
    if (!patient) {
      this.storageError.set('Patient record was not found.');
      return;
    }

    this.selectedPatientId.set(patient.id);
    this.selectedAnalysisId.set(null);
    this.patientName.set(patient.name);
    this.patientAge.set(patient.age);
    this.storageError.set(null);
    this.view.set('edit-patient');
  }

  protected cancelPatientForm(): void {
    const patientId = this.selectedPatientId();
    if (this.view() === 'edit-patient' && patientId) {
      this.openPatient(patientId);
      return;
    }
    this.showPatients();
  }

  protected savePatientDetails(): void {
    const name = this.patientName().trim();
    const age = this.patientAge();

    if (!name || age === null || !Number.isInteger(age) || age < 0 || age > 120) {
      this.storageError.set('Enter a patient name and an age from 0 to 120.');
      return;
    }

    if (this.view() === 'edit-patient') {
      const patientId = this.selectedPatientId();
      const patient = this.patients().find((entry) => entry.id === patientId);
      if (!patient) {
        this.storageError.set('Patient record was not found.');
        return;
      }

      const updatedPatients = this.patients().map((entry) =>
        entry.id === patient.id ? { ...entry, name, age } : entry,
      );
      if (this.savePatients(updatedPatients)) {
        this.openPatient(patient.id);
      }
      return;
    }

    this.addPatient();
  }

  protected addPatient(): void {
    const name = this.patientName().trim();
    const age = this.patientAge();

    if (!name || age === null || !Number.isInteger(age) || age < 0 || age > 120) {
      this.storageError.set('Enter a patient name and an age from 0 to 120.');
      return;
    }

    const patient: Patient = {
      id: this.createRecordId(),
      name,
      age,
      createdAt: new Date().toISOString(),
      analyses: [],
    };

    if (this.savePatients([patient, ...this.patients()])) {
      this.openPatient(patient.id);
    }
  }

  protected openPatient(patientId: string): void {
    this.selectedPatientId.set(patientId);
    this.selectedAnalysisId.set(null);
    this.errorMessage.set(null);
    this.storageError.set(null);
    this.result.set(null);
    this.view.set('patient');
  }

  protected requestPatientDeletion(patientId: string): void {
    const patient = this.patients().find((entry) => entry.id === patientId);
    if (!patient) {
      this.storageError.set('Patient record was not found.');
      return;
    }

    this.storageError.set(null);
    this.pendingDeletion.set(patient);
  }

  protected cancelPatientDeletion(): void {
    this.pendingDeletion.set(null);
  }

  protected confirmPatientDeletion(): void {
    const patient = this.pendingDeletion();
    if (!patient) {
      return;
    }

    const updatedPatients = this.patients().filter(
      (entry) => entry.id !== patient.id,
    );
    if (!this.savePatients(updatedPatients)) {
      return;
    }

    if (this.selectedPatientId() === patient.id) {
      this.selectedPatientId.set(null);
      this.result.set(null);
      this.view.set('patients');
    }
    this.pendingDeletion.set(null);
  }

  protected startAnalysis(patientId: string): void {
    if (!this.patients().some((patient) => patient.id === patientId)) {
      this.storageError.set('Patient record was not found. Return to the patient list.');
      return;
    }

    this.selectedPatientId.set(patientId);
    this.selectedAnalysisId.set(null);
    this.resetParameters();
    this.errorMessage.set(null);
    this.storageError.set(null);
    this.result.set(null);
    this.view.set('analysis');
  }

  protected startAnalysisEdit(patientId: string, analysisId: string): void {
    const patient = this.patients().find((entry) => entry.id === patientId);
    const analysis = patient?.analyses.find((entry) => entry.id === analysisId);
    if (!patient || !analysis) {
      this.storageError.set('The saved analysis could not be found.');
      return;
    }

    this.selectedPatientId.set(patient.id);
    this.selectedAnalysisId.set(analysis.id);
    this.parameters.update((parameters) =>
      parameters.map((parameter) => ({
        ...parameter,
        value: analysis.features[parameter.key],
      })),
    );
    this.errorMessage.set(null);
    this.storageError.set(null);
    this.result.set(null);
    this.view.set('analysis');
  }

  protected updateParameter(key: ClinicalFeature, value: number): void {
    this.parameters.update((parameters) =>
      parameters.map((parameter) =>
        parameter.key === key ? { ...parameter, value } : parameter,
      ),
    );
    this.result.set(null);
    this.errorMessage.set(null);
  }

  protected resetParameters(): void {
    this.parameters.set(this.defaultParameters.map((parameter) => ({ ...parameter })));
    this.result.set(null);
    this.errorMessage.set(null);
  }

  protected runAnalysis(): void {
    const patient = this.selectedPatient();
    if (!patient) {
      this.errorMessage.set('Choose a patient record before running an analysis.');
      return;
    }

    const values = this.parameters();
    const invalidParameter = values.find(
      (parameter) =>
        !Number.isFinite(parameter.value) ||
        parameter.value < parameter.min ||
        parameter.value > parameter.max,
    );

    if (invalidParameter) {
      this.result.set(null);
      this.errorMessage.set(
        `${invalidParameter.label} must be between ${invalidParameter.min} and ${invalidParameter.max}.`,
      );
      return;
    }

    const features: ClinicalFeatures = {
      'mean radius': this.valueFor('mean radius'),
      'mean texture': this.valueFor('mean texture'),
      'mean perimeter': this.valueFor('mean perimeter'),
      'mean area': this.valueFor('mean area'),
      'mean smoothness': this.valueFor('mean smoothness'),
    };

    this.loading.set(true);
    this.errorMessage.set(null);
    this.storageError.set(null);
    this.result.set(null);
    const analysisIdToUpdate = this.selectedAnalysisId();

    this.api.predict(features).subscribe({
      next: (response) => {
        this.result.set(response);
        const currentPatient = this.patients().find(
          (entry) => entry.id === patient.id,
        );
        if (!currentPatient) {
          this.errorMessage.set('This patient file no longer exists.');
          return;
        }

        const existingAnalysis = currentPatient.analyses.find(
          (analysis) => analysis.id === analysisIdToUpdate,
        );
        if (analysisIdToUpdate && !existingAnalysis) {
          this.errorMessage.set('This saved analysis no longer exists.');
          return;
        }

        const updatedAt = new Date().toISOString();
        const analysis: PatientAnalysis = {
          id: existingAnalysis?.id ?? this.createRecordId(),
          createdAt: existingAnalysis?.createdAt ?? updatedAt,
          ...(existingAnalysis ? { updatedAt } : {}),
          prediction: response.prediction,
          probabilities: response.probabilities,
          features,
        };
        const updatedPatient: Patient = {
          ...currentPatient,
          analyses: analysisIdToUpdate
            ? currentPatient.analyses.map((entry) =>
                entry.id === analysisIdToUpdate ? analysis : entry,
              )
            : [analysis, ...currentPatient.analyses],
        };
        const updatedPatients = this.patients().map((entry) =>
          entry.id === currentPatient.id ? updatedPatient : entry,
        );

        if (this.savePatients(updatedPatients)) {
          if (this.selectedPatientId() === patient.id) {
            this.selectedAnalysisId.set(null);
            this.view.set('patient');
          }
        } else {
          this.storageError.set(
            'The analysis completed, but this browser could not save it to the patient record.',
          );
        }
      },
      error: (error: unknown) => {
        this.errorMessage.set(getPredictionErrorMessage(error));
        this.loading.set(false);
      },
      complete: () => this.loading.set(false),
    });
  }

  protected confidence(response: PredictionResponse): number {
    return this.percentage(response.probabilities[response.prediction]);
  }

  protected percentage(value: number): number {
    return Math.round(value * 1000) / 10;
  }

  protected latestPrediction(patient: Patient): DiagnosisLabel | null {
    return patient.analyses[0]?.prediction ?? null;
  }

  private restorePatients(): void {
    if (!isPlatformBrowser(this.platformId)) {
      return;
    }

    try {
      const saved = globalThis.localStorage.getItem(STORAGE_KEY);
      if (saved === null) {
        return;
      }

      const parsed: unknown = JSON.parse(saved);
      if (!isPatientArray(parsed)) {
        throw new Error('Stored patient records have an unsupported format.');
      }
      const normalizedPatients = parsed.map(
        ({ id, name, age, createdAt, analyses }) => ({
          id,
          name,
          age,
          createdAt,
          analyses,
        }),
      );
      this.patients.set(normalizedPatients);

      if (parsed.some((patient) => isRecord(patient) && 'sex' in patient)) {
        this.savePatients(normalizedPatients);
      }
    } catch (error: unknown) {
      this.storageError.set(
        error instanceof Error
          ? error.message
          : 'Could not load patient records from this browser.',
      );
    }
  }

  private savePatients(patients: Patient[]): boolean {
    if (!isPlatformBrowser(this.platformId)) {
      this.storageError.set('Patient records can only be saved in a browser.');
      return false;
    }

    try {
      globalThis.localStorage.setItem(STORAGE_KEY, JSON.stringify(patients));
      this.patients.set(patients);
      this.storageError.set(null);
      return true;
    } catch {
      this.storageError.set(
        'Could not save patient records in this browser. Check available local storage.',
      );
      return false;
    }
  }

  private valueFor(key: ClinicalFeature): number {
    const parameter = this.parameters().find((entry) => entry.key === key);
    if (!parameter) {
      throw new Error(`Missing clinical parameter: ${key}`);
    }
    return parameter.value;
  }

  private createRecordId(): string {
    if (typeof globalThis.crypto?.randomUUID === 'function') {
      return globalThis.crypto.randomUUID();
    }

    return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
  }
}

function isPatientArray(value: unknown): value is Patient[] {
  if (!Array.isArray(value)) {
    return false;
  }

  return value.every(
    (patient: unknown) =>
      isRecord(patient) &&
      typeof patient['id'] === 'string' &&
      typeof patient['name'] === 'string' &&
      typeof patient['age'] === 'number' &&
      Number.isInteger(patient['age']) &&
      typeof patient['createdAt'] === 'string' &&
      Array.isArray(patient['analyses']) &&
      patient['analyses'].every(isPatientAnalysis),
  );
}

function isPatientAnalysis(value: unknown): value is PatientAnalysis {
  if (
    !isRecord(value) ||
    typeof value['id'] !== 'string' ||
    typeof value['createdAt'] !== 'string' ||
    (value['updatedAt'] !== undefined &&
      typeof value['updatedAt'] !== 'string') ||
    (value['prediction'] !== 'benign' && value['prediction'] !== 'malignant') ||
    !isRecord(value['probabilities']) ||
    !isRecord(value['features'])
  ) {
    return false;
  }

  const probabilities = value['probabilities'];
  const features = value['features'];
  const featureKeys: ClinicalFeature[] = [
    'mean radius',
    'mean texture',
    'mean perimeter',
    'mean area',
    'mean smoothness',
  ];
  const benignProbability = probabilities['benign'];
  const malignantProbability = probabilities['malignant'];

  return (
    typeof benignProbability === 'number' &&
    Number.isFinite(benignProbability) &&
    benignProbability >= 0 &&
    benignProbability <= 1 &&
    typeof malignantProbability === 'number' &&
    Number.isFinite(malignantProbability) &&
    malignantProbability >= 0 &&
    malignantProbability <= 1 &&
    Math.abs(benignProbability + malignantProbability - 1) <= 0.02 &&
    featureKeys.every(
      (key) =>
        typeof features[key] === 'number' &&
        Number.isFinite(features[key]),
    )
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}
