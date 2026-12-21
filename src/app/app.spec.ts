import { provideHttpClient } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { App } from './app';

describe('App', () => {
  beforeEach(async () => {
    globalThis.localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [provideHttpClient()],
    }).compileComponents();
  });

  it('shows the patient list without the disclaimer or local-records notice', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    fixture.detectChanges();
    const compiled = fixture.nativeElement as HTMLElement;

    expect(compiled.querySelector('h1')?.textContent).toContain('Patients');
    expect(compiled.textContent).toContain('No patient records yet');
    expect(compiled.textContent).not.toContain('Educational demo.');
    expect(compiled.textContent).not.toContain('Not for medical decisions.');
    expect(compiled.textContent).not.toContain('Local records');
    expect(compiled.textContent).not.toContain('Saved in this browser only.');
    expect(compiled.querySelector('.notice-banner')).toBeNull();
    expect(compiled.querySelector('.privacy-card')).toBeNull();
    expect(compiled.textContent).not.toContain('DEMO ENVIRONMENT');
  });

  it('opens the new patient form from the navigation', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    fixture.detectChanges();

    const buttons = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll('button'),
    );
    buttons.find((button) => button.textContent?.includes('New patient'))?.click();
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('h1')?.textContent).toContain('New patient');
    expect(compiled.querySelector('input[name="patientName"]')).not.toBeNull();
    expect(compiled.querySelector('input[name="patientAge"]')).not.toBeNull();
  });

  it('prefills the patient edit form without a sex field', async () => {
    globalThis.localStorage.setItem(
      'oncepredict.patients.v1',
      JSON.stringify([
        {
          id: 'patient-edit',
          name: 'Edit Me',
          age: 39,
          sex: 'Female',
          createdAt: '2026-01-01T10:00:00.000Z',
          analyses: [],
        },
      ]),
    );

    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    fixture.detectChanges();
    const compiled = fixture.nativeElement as HTMLElement;

    compiled.querySelector<HTMLButtonElement>('.modify-button')?.click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(compiled.querySelector('h1')?.textContent).toContain('Modifier le patient');
    expect(compiled.querySelector<HTMLInputElement>('input[name="patientName"]')?.value).toBe('Edit Me');
    expect(compiled.querySelector<HTMLInputElement>('input[name="patientAge"]')?.value).toBe('39');
    expect(compiled.querySelector('select[name="patientSex"]')).toBeNull();
  });

  it('opens an existing analysis with its saved measurements for correction', async () => {
    globalThis.localStorage.setItem(
      'oncepredict.patients.v1',
      JSON.stringify([
        {
          id: 'patient-analysis-edit',
          name: 'Analysis Patient',
          age: 39,
          createdAt: '2026-01-01T10:00:00.000Z',
          analyses: [
            {
              id: 'analysis-edit',
              createdAt: '2026-01-02T10:00:00.000Z',
              prediction: 'benign',
              probabilities: { benign: 0.8, malignant: 0.2 },
              features: {
                'mean radius': 16,
                'mean texture': 20,
                'mean perimeter': 105,
                'mean area': 800,
                'mean smoothness': 0.1,
              },
            },
          ],
        },
      ]),
    );

    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    fixture.detectChanges();
    const compiled = fixture.nativeElement as HTMLElement;

    compiled.querySelector<HTMLButtonElement>('.patient-name-cell')?.click();
    await fixture.whenStable();
    fixture.detectChanges();
    compiled.querySelector<HTMLButtonElement>('.modify-analysis-button')?.click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(compiled.querySelector('h1')?.textContent).toContain('Modifier l’analyse');
    expect(compiled.querySelector<HTMLInputElement>('#parameter-0')?.value).toBe('16');
  });

  it('restores saved patient records from browser storage', async () => {
    globalThis.localStorage.setItem(
      'oncepredict.patients.v1',
      JSON.stringify([
        {
          id: 'patient-001',
          name: 'Saved Patient',
          age: 35,
          sex: 'Prefer not to say',
          createdAt: '2026-01-01T10:00:00.000Z',
          analyses: [],
        },
      ]),
    );

    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    fixture.detectChanges();

    expect((fixture.nativeElement as HTMLElement).textContent).toContain(
      'Saved Patient',
    );
    expect(globalThis.localStorage.getItem('oncepredict.patients.v1')).not.toContain(
      '"sex"',
    );
  });

  it('only deletes a patient after the confirmation is accepted', async () => {
    globalThis.localStorage.setItem(
      'oncepredict.patients.v1',
      JSON.stringify([
        {
          id: 'patient-delete',
          name: 'Delete Me',
          age: 48,
          sex: 'Female',
          createdAt: '2026-01-01T10:00:00.000Z',
          analyses: [],
        },
      ]),
    );

    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    fixture.detectChanges();
    const compiled = fixture.nativeElement as HTMLElement;

    compiled.querySelector<HTMLButtonElement>('.delete-button')?.click();
    fixture.detectChanges();
    expect(compiled.querySelector('[role="dialog"]')).not.toBeNull();

    Array.from(compiled.querySelectorAll('button'))
      .find((button) => button.textContent?.includes('Non, garder'))
      ?.click();
    fixture.detectChanges();
    expect(compiled.querySelector('[role="dialog"]')).toBeNull();
    expect(compiled.textContent).toContain('Delete Me');

    compiled.querySelector<HTMLButtonElement>('.delete-button')?.click();
    fixture.detectChanges();
    compiled.querySelector<HTMLButtonElement>('.delete-confirm-button')?.click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(compiled.textContent).not.toContain('Delete Me');
    expect(globalThis.localStorage.getItem('oncepredict.patients.v1')).toBe('[]');
  });
});
