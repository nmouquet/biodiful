import { ISurvey } from '../entities/survey/survey.model';

jest.mock('app/core/auth/account.service');
jest.mock('app/core/util/alert.service');
jest.mock('app/entities/survey/service/survey.service');

import { ComponentFixture, TestBed, waitForAsync } from '@angular/core/testing';
import { Router } from '@angular/router';
import { Subject, of } from 'rxjs';

import { AccountService } from 'app/core/auth/account.service';
import { Account } from 'app/core/auth/account.model';
import { SurveyService } from 'app/entities/survey/service/survey.service';

import HomeComponent from './home.component1';
import { AlertService } from 'app/core/util/alert.service';

describe('Home Component', () => {
  let comp: HomeComponent;
  let fixture: ComponentFixture<HomeComponent>;
  let mockAccountService: AccountService;
  let mockSurveyService: SurveyService;
  let mockAlertService: AlertService;
  let mockRouter: Router;
  const account: Account = {
    activated: true,
    authorities: [],
    email: '',
    firstName: null,
    langKey: '',
    lastName: null,
    login: 'login',
    imageUrl: null,
  };

  beforeEach(waitForAsync(() => {
    TestBed.configureTestingModule({
      imports: [HomeComponent],
      providers: [AccountService, SurveyService, AlertService],
    })
      .overrideTemplate(HomeComponent, '')
      .compileComponents();
  }));

  beforeEach(() => {
    fixture = TestBed.createComponent(HomeComponent);
    comp = fixture.componentInstance;
    mockAccountService = TestBed.inject(AccountService);
    mockAccountService.identity = jest.fn(() => of(null));
    mockAccountService.getAuthenticationState = jest.fn(() => of(null));

    mockSurveyService = TestBed.inject(SurveyService);
    mockSurveyService.query = jest.fn().mockImplementation(() => {
      const mockSurveys: ISurvey[] = [
        { id: 1, surveyName: 'Open Survey 1', open: true },
        { id: 2, surveyName: 'Open Survey 2', open: true },
        { id: 3, surveyName: 'Closed Survey', open: false },
      ];
      return of({ body: mockSurveys });
    });

    mockRouter = TestBed.inject(Router);
    jest.spyOn(mockRouter, 'navigate').mockImplementation(() => Promise.resolve(true));
  });

  describe('ngOnInit', () => {
    it('should synchronize account variable with current account', () => {
      // GIVEN
      const authenticationState = new Subject<Account | null>();
      mockAccountService.getAuthenticationState = jest.fn(() => authenticationState.asObservable());

      // WHEN
      comp.ngOnInit();

      // THEN
      expect(comp.account()).toBeNull();

      // WHEN
      authenticationState.next(account);

      // THEN
      expect(comp.account()).toEqual(account);

      // WHEN
      authenticationState.next(null);

      // THEN
      expect(comp.account()).toBeNull();
    });
  });

  describe('surveys lists', () => {
    it('should not list open external surveys, but list closed external surveys', () => {
      // GIVEN
      mockSurveyService.query = jest.fn(() =>
        of({
          body: [
            { id: 1, surveyName: 'Open Survey', open: true, external: false },
            { id: 2, surveyName: 'Open External Survey', open: true, external: true },
            { id: 3, surveyName: 'Closed Survey', open: false, external: false },
            { id: 4, surveyName: 'Closed External Survey', open: false, external: true },
            { id: 5, surveyName: 'Open Survey Without Flag', open: true },
          ],
        }),
      ) as any;

      // WHEN
      comp.ngOnInit();

      // THEN
      expect(comp.openSurveys().map(survey => survey.id)).toEqual([1, 5]);
      expect(comp.closedSurveys().map(survey => survey.id)).toEqual([3, 4]);
    });
  });

  describe('login', () => {
    it('should navigate to /login on login', () => {
      // WHEN
      comp.login();

      // THEN
      expect(mockRouter.navigate).toHaveBeenCalledWith(['/login']);
    });
  });

  describe('ngOnDestroy', () => {
    it('should destroy authentication state subscription on component destroy', () => {
      // GIVEN
      const authenticationState = new Subject<Account | null>();
      mockAccountService.getAuthenticationState = jest.fn(() => authenticationState.asObservable());

      // WHEN
      comp.ngOnInit();

      // THEN
      expect(comp.account()).toBeNull();

      // WHEN
      authenticationState.next(account);

      // THEN
      expect(comp.account()).toEqual(account);

      // WHEN
      comp.ngOnDestroy();
      authenticationState.next(null);

      // THEN
      expect(comp.account()).toEqual(account);
    });
  });
});
