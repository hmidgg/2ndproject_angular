import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';

export type DiagnosisLabel = 'benign' | 'malignant';

export interface ClinicalFeatures {
  'mean radius': number;
  'mean texture': number;
  'mean perimeter': number;
  'mean area': number;
  'mean smoothness': number;
}

export interface PredictionResponse {
  prediction: DiagnosisLabel;
  probabilities: Record<DiagnosisLabel, number>;
}

@Injectable({ providedIn: 'root' })
export class DiagnosisApiService {
  private readonly http = inject(HttpClient);

  predict(features: ClinicalFeatures): Observable<PredictionResponse> {
    return this.http
      .post<unknown>('/predict', { features })
      .pipe(map((response) => this.parseResponse(response)));
  }

  private parseResponse(response: unknown): PredictionResponse {
    if (!isRecord(response) || !isRecord(response['probabilities'])) {
      throw new Error('The API returned an invalid prediction response.');
    }

    const prediction = response['prediction'];
    const benign = response['probabilities']['benign'];
    const malignant = response['probabilities']['malignant'];

    if (
      (prediction !== 'benign' && prediction !== 'malignant') ||
      typeof benign !== 'number' ||
      typeof malignant !== 'number' ||
      !Number.isFinite(benign) ||
      !Number.isFinite(malignant) ||
      benign < 0 ||
      benign > 1 ||
      malignant < 0 ||
      malignant > 1 ||
      Math.abs(benign + malignant - 1) > 0.02
    ) {
      throw new Error('The API returned invalid class probabilities.');
    }

    return {
      prediction,
      probabilities: { benign, malignant },
    };
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

export function getPredictionErrorMessage(error: unknown): string {
  if (error instanceof HttpErrorResponse) {
    if (error.status === 0) {
      return 'Could not reach the FastAPI service. Confirm it is running on port 8000.';
    }

    if (error.status === 404) {
      return 'FastAPI could not find POST /predict. Make sure your backend defines that route or update the frontend endpoint to match it.';
    }

    const detail = isRecord(error.error) ? error.error['detail'] : null;
    if (typeof detail === 'string' && detail.trim()) {
      return detail;
    }

    return `The FastAPI service returned an error (HTTP ${error.status}).`;
  }

  if (error instanceof Error) {
    return error.message;
  }

  return 'The analysis request failed. Please try again.';
}
