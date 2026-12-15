import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { DiagnosisApiService } from './diagnosis-api.service';

describe('DiagnosisApiService', () => {
  let service: DiagnosisApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        DiagnosisApiService,
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });
    service = TestBed.inject(DiagnosisApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('sends the measurements to the prediction endpoint and returns its result', () => {
    const features = {
      'mean radius': 14.1273,
      'mean texture': 19.2896,
      'mean perimeter': 91.969,
      'mean area': 654.889,
      'mean smoothness': 0.09636,
    };
    let response: unknown;

    service.predict(features).subscribe((result) => (response = result));

    const request = http.expectOne('/predict');
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ features });
    request.flush({
      prediction: 'benign',
      probabilities: { benign: 0.97, malignant: 0.03 },
    });

    expect(response).toEqual({
      prediction: 'benign',
      probabilities: { benign: 0.97, malignant: 0.03 },
    });
  });

  it('rejects malformed probability responses', () => {
    let error: unknown;

    service.predict({
      'mean radius': 14.1273,
      'mean texture': 19.2896,
      'mean perimeter': 91.969,
      'mean area': 654.889,
      'mean smoothness': 0.09636,
    }).subscribe({ error: (requestError: unknown) => (error = requestError) });

    http.expectOne('/predict').flush({
      prediction: 'benign',
      probabilities: { benign: 0.7, malignant: 0.1 },
    });

    expect(error).toEqual(new Error('The API returned invalid class probabilities.'));
  });
});
