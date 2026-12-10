jest.mock('app/core/auth/account.service');
jest.mock('app/entities/survey/service/survey.service');

import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { provideTranslateService } from '@ngx-translate/core';
import { FaIconLibrary } from '@fortawesome/angular-fontawesome';

import { AccountService } from 'app/core/auth/account.service';
import { Account } from 'app/core/auth/account.model';
import { SurveyService } from 'app/entities/survey/service/survey.service';
import { ISurvey } from 'app/entities/survey/survey.model';
import { fontAwesomeIcons } from 'app/config/font-awesome-icons';
import { SurveyPresentationComponent } from './survey-presentation.component';

describe('SurveyPresentationComponent', () => {
  const classicSurvey: ISurvey = { id: 1, surveyName: 'Classic Survey', open: true, language: 'EN', external: false };
  const externalSurvey: ISurvey = { id: 2, surveyName: 'External Survey', open: true, language: 'EN', external: true };
  const adminAccount: Account = {
    activated: true,
    authorities: ['ROLE_ADMIN'],
    email: '',
    firstName: null,
    langKey: 'en',
    lastName: null,
    login: 'admin',
    imageUrl: null,
  };

  const createFixture = (
    survey: ISurvey,
    queryParams: Record<string, string> = {},
    account: Account | null = null,
  ): ComponentFixture<SurveyPresentationComponent> => {
    TestBed.configureTestingModule({
      imports: [SurveyPresentationComponent],
      providers: [
        provideTranslateService(),
        provideRouter([]),
        AccountService,
        SurveyService,
        {
          provide: ActivatedRoute,
          useValue: {
            data: of({ survey }),
            snapshot: { queryParamMap: convertToParamMap(queryParams), url: [] },
          },
        },
      ],
    });
    TestBed.inject(FaIconLibrary).addIcons(...fontAwesomeIcons);
    const accountService = TestBed.inject(AccountService);
    accountService.getAuthenticationState = jest.fn(() => of(account));
    const surveyService = TestBed.inject(SurveyService);
    surveyService.getSurveyJudgesCount = jest.fn(() => of(12)) as any;

    const fixture = TestBed.createComponent(SurveyPresentationComponent);
    fixture.detectChanges();
    return fixture;
  };

  const query = (fixture: ComponentFixture<SurveyPresentationComponent>, selector: string): Element | null =>
    (fixture.nativeElement as HTMLElement).querySelector(selector);

  describe('classic survey', () => {
    it('should display the answer button and the share links', () => {
      const fixture = createFixture(classicSurvey);

      expect(fixture.componentInstance.hasAccess()).toBe(true);
      expect(fixture.componentInstance.getAnswerQueryParams()).toEqual({});
      expect(query(fixture, '.start-survey')).not.toBeNull();
      expect(query(fixture, '.share-survey')).not.toBeNull();
      expect(query(fixture, '.survey-no-access')).toBeNull();
    });
  });

  describe('external survey', () => {
    it('should display the answer button, passing the judge ID, when a valid judge ID is provided', () => {
      const fixture = createFixture(externalSurvey, { judgeId: 'judge-1' });

      expect(fixture.componentInstance.hasAccess()).toBe(true);
      expect(fixture.componentInstance.getAnswerQueryParams()).toEqual({ judgeId: 'judge-1' });
      expect(query(fixture, '.start-survey')).not.toBeNull();
      expect(query(fixture, '.survey-no-access')).toBeNull();
    });

    it.each<Record<string, string>>([{}, { judgeId: '' }, { judgeId: 'invalid judge' }])(
      'should display the no access message with query params %j',
      queryParams => {
        const fixture = createFixture(externalSurvey, queryParams);

        expect(fixture.componentInstance.hasAccess()).toBe(false);
        expect(query(fixture, '.survey-no-access')).not.toBeNull();
        expect(query(fixture, '.start-survey')).toBeNull();
      },
    );

    it('should not display the share links', () => {
      const fixture = createFixture(externalSurvey, { judgeId: 'judge-1' });

      expect(query(fixture, '.share-survey')).toBeNull();
    });

    it('should still display the number of judges', () => {
      const fixture = createFixture(externalSurvey, { judgeId: 'judge-1' });

      expect(query(fixture, '.survey-total-answers')?.textContent).toContain('12');
    });

    it('should display the closed page, not the no access message, when the survey is closed', () => {
      const fixture = createFixture({ ...externalSurvey, open: false });

      expect(query(fixture, '.survey-closed')).not.toBeNull();
      expect(query(fixture, '.survey-no-access')).toBeNull();
      expect(query(fixture, '.start-survey')).toBeNull();
    });

    it('should not display the answer button to an admin without judge ID', () => {
      const fixture = createFixture({ ...externalSurvey, open: false }, {}, adminAccount);

      expect(query(fixture, '.start-survey')).toBeNull();
    });
  });
});
