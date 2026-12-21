import { TestBed } from '@angular/core/testing';

import { sampleWithNewData, sampleWithRequiredData } from '../survey.test-samples';

import { SurveyFormService } from './survey-form.service';

describe('Survey Form Service', () => {
  let service: SurveyFormService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(SurveyFormService);
  });

  describe('Service methods', () => {
    describe('createSurveyFormGroup', () => {
      it('should create a new form with FormControl', () => {
        const formGroup = service.createSurveyFormGroup();

        expect(formGroup.controls).toEqual(
          expect.objectContaining({
            id: expect.any(Object),
            surveyName: expect.any(Object),
            surveyDescription: expect.any(Object),
            contactsDescription: expect.any(Object),
            friendlyURL: expect.any(Object),
            photoURL: expect.any(Object),
            logosURL: expect.any(Object),
            formURL: expect.any(Object),
            open: expect.any(Object),
            language: expect.any(Object),
            uniqueChallengers: expect.any(Object),
            external: expect.any(Object),
            challengerPools: expect.any(Object),
          }),
        );
      });

      it('passing ISurvey should create a new form with FormGroup', () => {
        const formGroup = service.createSurveyFormGroup(sampleWithRequiredData);

        expect(formGroup.controls).toEqual(
          expect.objectContaining({
            id: expect.any(Object),
            surveyName: expect.any(Object),
            surveyDescription: expect.any(Object),
            contactsDescription: expect.any(Object),
            friendlyURL: expect.any(Object),
            photoURL: expect.any(Object),
            logosURL: expect.any(Object),
            formURL: expect.any(Object),
            open: expect.any(Object),
            language: expect.any(Object),
            uniqueChallengers: expect.any(Object),
            external: expect.any(Object),
            challengerPools: expect.any(Object),
          }),
        );
      });
    });

    describe('getSurvey', () => {
      it('should return NewSurvey for default Survey initial value', () => {
        const formGroup = service.createSurveyFormGroup(sampleWithNewData);

        const survey = service.getSurvey(formGroup) as any;

        expect(survey).toMatchObject(sampleWithNewData);
      });

      it('should return NewSurvey for empty Survey initial value', () => {
        const formGroup = service.createSurveyFormGroup();

        const survey = service.getSurvey(formGroup) as any;

        expect(survey).toMatchObject({});
      });

      it('should return ISurvey', () => {
        const formGroup = service.createSurveyFormGroup(sampleWithRequiredData);

        const survey = service.getSurvey(formGroup) as any;

        expect(survey).toMatchObject(sampleWithRequiredData);
      });
    });

    describe('resetForm', () => {
      it('passing ISurvey should not enable id FormControl', () => {
        const formGroup = service.createSurveyFormGroup();
        expect(formGroup.controls.id.disabled).toBe(true);

        service.resetForm(formGroup, sampleWithRequiredData);

        expect(formGroup.controls.id.disabled).toBe(true);
      });

      it('passing NewSurvey should disable id FormControl', () => {
        const formGroup = service.createSurveyFormGroup(sampleWithRequiredData);
        expect(formGroup.controls.id.disabled).toBe(true);

        service.resetForm(formGroup, { id: null });

        expect(formGroup.controls.id.disabled).toBe(true);
      });
    });

    describe('createChallengerPoolFormGroup', () => {
      it('should create a challenger pool form group with all fields', () => {
        const poolFormGroup = service.createChallengerPoolFormGroup();

        expect(poolFormGroup.controls).toEqual(
          expect.objectContaining({
            id: expect.any(Object),
            poolOrder: expect.any(Object),
            challengersURL: expect.any(Object),
            numberOfMatches: expect.any(Object),
            matchesDescription: expect.any(Object),
            introductionMessage: expect.any(Object),
            weightsURL: expect.any(Object),
          }),
        );
      });

      it('should populate form with pool data including introductionMessage and weightsURL', () => {
        const poolData = {
          id: 1,
          poolOrder: 1,
          challengersURL: 'https://test.s3.amazonaws.com/pool-1/',
          numberOfMatches: 10,
          matchesDescription: 'Test description',
          introductionMessage: 'Welcome to pool 1',
          weightsURL: 'https://test.s3.amazonaws.com/pool-1/weights.json',
        };

        const poolFormGroup = service.createChallengerPoolFormGroup(poolData);

        expect(poolFormGroup.value).toEqual(poolData);
      });

      it('should handle undefined introductionMessage', () => {
        const poolData = {
          id: 1,
          poolOrder: 1,
          challengersURL: 'https://test.s3.amazonaws.com/pool-1/',
          numberOfMatches: 10,
          matchesDescription: 'Test description',
        };

        const poolFormGroup = service.createChallengerPoolFormGroup(poolData);

        expect(poolFormGroup.value.introductionMessage).toBeNull();
      });

      it('should handle undefined weightsURL as an optional field', () => {
        const poolData = {
          id: 1,
          poolOrder: 1,
          challengersURL: 'https://test.s3.amazonaws.com/pool-1/',
          numberOfMatches: 10,
          matchesDescription: 'Test description',
        };

        const poolFormGroup = service.createChallengerPoolFormGroup(poolData);

        expect(poolFormGroup.value.weightsURL).toBeNull();
        expect(poolFormGroup.controls.weightsURL.valid).toBe(true);
        expect(poolFormGroup.valid).toBe(true);
      });

      it('should return the weightsURL of the pools in getSurvey', () => {
        const weightsURL = 'https://test.s3.amazonaws.com/pool-1/weights.json';
        const formGroup = service.createSurveyFormGroup({
          id: 1,
          challengerPools: [
            {
              id: 1,
              poolOrder: 1,
              challengersURL: 'https://test.s3.amazonaws.com/pool-1/',
              numberOfMatches: 10,
              matchesDescription: 'Test description',
              weightsURL,
            },
          ],
        });

        const survey = service.getSurvey(formGroup);

        expect(survey.challengerPools?.[0].weightsURL).toBe(weightsURL);
      });
    });
  });
});
