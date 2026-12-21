import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { of } from 'rxjs';
import { provideTranslateService } from '@ngx-translate/core';

import { SurveyAnswerComponent } from './survey-answer.component';
import { ISurvey } from 'app/entities/survey/survey.model';
import { AnswerService } from 'app/entities/answer/service/answer.service';
import { Challenger } from 'app/shared/model/challenger.model';

describe('SurveyAnswerComponent - Pool Introduction', () => {
  let component: SurveyAnswerComponent;
  let fixture: ComponentFixture<SurveyAnswerComponent>;
  let answerService: AnswerService;

  const mockSurveyWithIntroduction: ISurvey = {
    id: 1,
    surveyName: 'Test Survey',
    surveyDescription: 'Test Description',
    formURL: 'https://forms.google.com/test?entry=',
    open: true,
    language: 'EN',
    uniqueChallengers: false,
    challengerPools: [
      {
        id: 1,
        poolOrder: 1,
        challengersURL: 'https://test-bucket.s3.us-east-1.amazonaws.com/pool-1/',
        numberOfMatches: 2,
        matchesDescription: 'Pool 1 description',
        introductionMessage: '<p>Welcome to Pool 1</p>',
      },
      {
        id: 2,
        poolOrder: 2,
        challengersURL: 'https://test-bucket.s3.us-east-1.amazonaws.com/pool-2/',
        numberOfMatches: 2,
        matchesDescription: 'Pool 2 description',
        introductionMessage: '<p>Welcome to Pool 2</p>',
      },
    ],
  };

  const mockSurveyWithoutIntroduction: ISurvey = {
    id: 2,
    surveyName: 'Test Survey No Intro',
    surveyDescription: 'Test Description',
    formURL: 'https://forms.google.com/test?entry=',
    open: true,
    language: 'EN',
    uniqueChallengers: false,
    challengerPools: [
      {
        id: 3,
        poolOrder: 1,
        challengersURL: 'https://test-bucket.s3.us-east-1.amazonaws.com/pool-3/',
        numberOfMatches: 2,
        matchesDescription: 'Pool 3 description',
      },
    ],
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [SurveyAnswerComponent],
      providers: [
        provideTranslateService(),
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: ActivatedRoute,
          useValue: {
            data: of({ survey: mockSurveyWithIntroduction }),
          },
        },
        AnswerService,
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(SurveyAnswerComponent);
    component = fixture.componentInstance;
    answerService = TestBed.inject(AnswerService);
  });

  describe('Pool Introduction Logic', () => {
    it('should create component', () => {
      expect(component).toBeTruthy();
    });

    it('should return introduction message for current pool', () => {
      component.survey = mockSurveyWithIntroduction;
      component.currentPoolIndex = 0;

      const introduction = component.getIntroductionForCurrentPool();

      expect(introduction).toBe('<p>Welcome to Pool 1</p>');
    });

    it('should return empty string when pool has no introduction message', () => {
      component.survey = mockSurveyWithoutIntroduction;
      component.currentPoolIndex = 0;

      const introduction = component.getIntroductionForCurrentPool();

      expect(introduction).toBe('');
    });

    it('should detect when to show pool introduction', () => {
      component.survey = mockSurveyWithIntroduction;
      component.currentPoolIndex = 0;
      component.poolIntroductionShown = new Set<number>();

      const shouldShow = component.shouldShowPoolIntroduction();

      expect(shouldShow).toBe(true);
    });

    it('should not show introduction if already shown for this pool', () => {
      component.survey = mockSurveyWithIntroduction;
      component.currentPoolIndex = 0;
      component.poolIntroductionShown = new Set<number>([0]);

      const shouldShow = component.shouldShowPoolIntroduction();

      expect(shouldShow).toBe(false);
    });

    it('should not show introduction if pool has no introduction message', () => {
      component.survey = mockSurveyWithoutIntroduction;
      component.currentPoolIndex = 0;
      component.poolIntroductionShown = new Set<number>();

      const shouldShow = component.shouldShowPoolIntroduction();

      expect(shouldShow).toBe(false);
    });

    it('should mark pool introduction as shown when started', () => {
      component.survey = mockSurveyWithIntroduction;
      component.currentPoolIndex = 0;
      component.poolIntroductionShown = new Set<number>();
      component.showPoolIntroduction.set(true);
      component.challengerPools.set([
        [
          { id: 'img1', url: 'url1' },
          { id: 'img2', url: 'url2' },
        ],
      ]);

      component.onPoolIntroductionStart();

      expect(component.poolIntroductionShown.has(0)).toBe(true);
      expect(component.showPoolIntroduction()).toBe(false);
    });

    it('should show introduction for second pool after first pool is complete', () => {
      component.survey = mockSurveyWithIntroduction;
      component.currentPoolIndex = 1;
      component.poolIntroductionShown = new Set<number>([0]); // First pool intro was shown

      const shouldShow = component.shouldShowPoolIntroduction();

      expect(shouldShow).toBe(true);
    });

    it('should get correct introduction message for second pool', () => {
      component.survey = mockSurveyWithIntroduction;
      component.currentPoolIndex = 1;

      const introduction = component.getIntroductionForCurrentPool();

      expect(introduction).toBe('<p>Welcome to Pool 2</p>');
    });

    it('should handle undefined introduction message gracefully', () => {
      component.survey = {
        ...mockSurveyWithIntroduction,
        challengerPools: [
          {
            id: 1,
            poolOrder: 1,
            challengersURL: 'https://test-bucket.s3.us-east-1.amazonaws.com/pool-1/',
            numberOfMatches: 2,
            matchesDescription: 'Pool 1 description',
            introductionMessage: undefined,
          },
        ],
      };
      component.currentPoolIndex = 0;

      const introduction = component.getIntroductionForCurrentPool();
      const shouldShow = component.shouldShowPoolIntroduction();

      expect(introduction).toBe('');
      expect(shouldShow).toBe(false);
    });
  });

  describe('Integration with Match Flow', () => {
    it('should initialize with showPoolIntroduction as false', () => {
      expect(component.showPoolIntroduction()).toBe(false);
    });

    it('should initialize with empty poolIntroductionShown set', () => {
      expect(component.poolIntroductionShown.size).toBe(0);
    });
  });
});

describe('SurveyAnswerComponent - Judge ID', () => {
  const classicSurvey: ISurvey = {
    id: 3,
    surveyName: 'Classic Survey',
    formURL: 'https://forms.google.com/test?entry=',
    open: true,
    language: 'EN',
    uniqueChallengers: false,
    external: false,
    challengerPools: [
      { id: 4, poolOrder: 1, challengersURL: 'https://test-bucket.s3.us-east-1.amazonaws.com/pool-4/', numberOfMatches: 2 },
    ],
  };
  const externalSurvey: ISurvey = { ...classicSurvey, id: 4, surveyName: 'External Survey', external: true };

  const createFixture = (survey: ISurvey, queryParams: Record<string, string> = {}): ComponentFixture<SurveyAnswerComponent> => {
    TestBed.configureTestingModule({
      imports: [SurveyAnswerComponent],
      providers: [
        provideTranslateService(),
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: ActivatedRoute,
          useValue: {
            data: of({ survey }),
            snapshot: { queryParamMap: convertToParamMap(queryParams) },
          },
        },
      ],
    });
    return TestBed.createComponent(SurveyAnswerComponent);
  };

  afterEach(() => {
    TestBed.inject(HttpTestingController).verify();
  });

  it('should generate the judge ID of a classic survey', () => {
    const component = createFixture(classicSurvey, { judgeId: 'ignored-judge' }).componentInstance;

    component.ngOnInit();

    expect(component.accessDenied()).toBe(false);
    expect(component.judgeId()).toMatch(/^C_3_judge_[0-9a-f-]{36}$/);
    TestBed.inject(HttpTestingController).expectOne(req => req.url === '/api/s3/list-media');
    TestBed.inject(HttpTestingController).expectOne(req => req.url.endsWith('/pools/4/weights'));
  });

  it('should use the judge ID provided in the URL for an external survey', () => {
    const component = createFixture(externalSurvey, { judgeId: 'external-judge_1' }).componentInstance;

    component.ngOnInit();

    expect(component.accessDenied()).toBe(false);
    expect(component.judgeId()).toBe('external-judge_1');
    expect(component.getFormUrl()).toBe('https://forms.google.com/test?entry=external-judge_1');
    TestBed.inject(HttpTestingController).expectOne(req => req.url === '/api/s3/list-media');
    TestBed.inject(HttpTestingController).expectOne(req => req.url.endsWith('/pools/4/weights'));
  });

  it.each<Record<string, string>>([{}, { judgeId: '' }, { judgeId: 'invalid judge' }, { judgeId: 'x'.repeat(256) }])(
    'should deny access to an external survey with query params %j',
    queryParams => {
      const component = createFixture(externalSurvey, queryParams).componentInstance;

      component.ngOnInit();

      expect(component.accessDenied()).toBe(true);
      expect(component.judgeId()).toBe('');
      // Challengers must not be loaded
      TestBed.inject(HttpTestingController).expectNone(req => req.url === '/api/s3/list-media');
      TestBed.inject(HttpTestingController).expectNone(req => req.url.includes('/weights'));
    },
  );

  it('should display the access denied message for an external survey without judge ID', () => {
    const fixture = createFixture(externalSurvey);

    fixture.detectChanges();

    const element: HTMLElement = fixture.nativeElement;
    expect(element.querySelector('.survey-no-access')).not.toBeNull();
    expect(element.querySelector('jhi-survey-answer-match')).toBeNull();
  });
});

describe('SurveyAnswerComponent - Weighted draw', () => {
  const POOL_1_URL = 'https://test-bucket.s3.fr-par.scw.cloud/pool-1/';
  const POOL_2_URL = 'https://test-bucket.s3.fr-par.scw.cloud/pool-2/';

  const survey: ISurvey = {
    id: 5,
    surveyName: 'Weighted Survey',
    formURL: 'https://forms.google.com/test?entry=',
    open: true,
    language: 'EN',
    uniqueChallengers: false,
    external: false,
    challengerPools: [
      { id: 11, poolOrder: 1, challengersURL: POOL_1_URL, numberOfMatches: 2 },
      { id: 12, poolOrder: 2, challengersURL: POOL_2_URL, numberOfMatches: 2 },
    ],
  };

  const mediaUrls = (folder: string, ...ids: string[]): string[] => ids.map(id => `${folder}${id}.jpg?X-Amz-Signature=test`);

  const challengers = (...ids: string[]): Challenger[] => ids.map(id => new Challenger(id, `https://bucket/${id}.jpg`, 'IMAGE'));

  let httpMock: HttpTestingController;

  const createComponent = (testedSurvey: ISurvey = survey): SurveyAnswerComponent => {
    TestBed.configureTestingModule({
      imports: [SurveyAnswerComponent],
      providers: [
        provideTranslateService(),
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: ActivatedRoute,
          useValue: {
            data: of({ survey: testedSurvey }),
            snapshot: { queryParamMap: convertToParamMap({}) },
          },
        },
      ],
    });
    httpMock = TestBed.inject(HttpTestingController);
    const component = TestBed.createComponent(SurveyAnswerComponent).componentInstance;
    component.survey = testedSurvey;
    return component;
  };

  const drawnIds = (component: SurveyAnswerComponent): (string | undefined)[] => [
    component.challengerOne()?.id,
    component.challengerTwo()?.id,
  ];

  afterEach(() => {
    httpMock.verify();
    jest.restoreAllMocks();
  });

  it('should load the media and the weights of each pool when the survey is opened', () => {
    const component = createComponent();

    component.ngOnInit();

    httpMock
      .expectOne(req => req.url === '/api/s3/list-media' && req.params.get('folderUrl') === POOL_1_URL)
      .flush({
        mediaUrls: mediaUrls(POOL_1_URL, 'image001', 'image002', 'image003'),
      });
    httpMock
      .expectOne(req => req.url === '/api/s3/list-media' && req.params.get('folderUrl') === POOL_2_URL)
      .flush({
        mediaUrls: mediaUrls(POOL_2_URL, 'image101', 'image102'),
      });
    // The weights file is read at each opening: the request is never cached by the browser (Cache-Control: no-store)
    httpMock.expectOne('api/surveys/5/pools/11/weights').flush({ image001: 0, image002: 1 });
    httpMock.expectOne('api/surveys/5/pools/12/weights').flush({});

    expect(component.poolWeights).toEqual([{ image001: 0, image002: 1 }, {}]);
    expect(component.challengerPools()[0].map(challenger => challenger.id)).toEqual(['image001', 'image002', 'image003']);
    // image001 has a weight of 0: the first match is image002 against image003
    expect(drawnIds(component).sort()).toEqual(['image002', 'image003']);
  });

  it('should draw uniformly when the weights cannot be retrieved', () => {
    const component = createComponent({ ...survey, challengerPools: [survey.challengerPools![0]] });

    component.ngOnInit();

    httpMock.expectOne(req => req.url === '/api/s3/list-media').flush({ mediaUrls: mediaUrls(POOL_1_URL, 'image001', 'image002') });
    httpMock.expectOne('api/surveys/5/pools/11/weights').flush('Server error', { status: 500, statusText: 'Internal Server Error' });

    expect(component.poolWeights).toEqual([{}]);
    expect(drawnIds(component).sort()).toEqual(['image001', 'image002']);
  });

  it('should not request the weights of a pool without ID', () => {
    const component = createComponent({ ...survey, challengerPools: [{ ...survey.challengerPools![0], id: undefined }] });

    component.ngOnInit();

    httpMock.expectOne(req => req.url === '/api/s3/list-media').flush({ mediaUrls: mediaUrls(POOL_1_URL, 'image001', 'image002') });
    httpMock.expectNone(req => req.url.includes('/weights'));

    expect(component.poolWeights).toEqual([{}]);
    expect(drawnIds(component).sort()).toEqual(['image001', 'image002']);
  });

  it('should never draw a media with a weight of 0', () => {
    const component = createComponent();
    component.currentPoolIndex = 0;
    component.poolWeights = [{ image001: 0, image003: 0.5 }];
    const pool = challengers('image001', 'image002', 'image003', 'image004');

    for (let i = 0; i < 500; i++) {
      component.initNextChallengers(pool);
      expect(drawnIds(component)).not.toContain('image001');
      expect(component.challengerOne()?.id).not.toBe(component.challengerTwo()?.id);
    }
  });

  it('should use the weights of the current pool', () => {
    const component = createComponent();
    component.currentPoolIndex = 1;
    component.poolWeights = [{ image002: 0 }, { image001: 0 }];
    const pool = challengers('image001', 'image002', 'image003');

    for (let i = 0; i < 200; i++) {
      component.initNextChallengers(pool);
      expect(drawnIds(component).sort()).toEqual(['image002', 'image003']);
    }
  });

  it('should draw the media proportionally to their weights', () => {
    // Weights 0.1, 0.5 and 1 (image003 is missing from the weights): 0.95 * 1.6 = 1.52 falls on image003 (cumulated weights 0.1, 0.6, 1.6)
    // Then 0 draws image001 among image001 and image002, and 0.1 (< 0.5) keeps the order
    jest.spyOn(Math, 'random').mockReturnValueOnce(0.95).mockReturnValueOnce(0).mockReturnValueOnce(0.1);
    const component = createComponent();
    component.currentPoolIndex = 0;
    component.poolWeights = [{ image001: 0.1, image002: 0.5 }];

    component.initNextChallengers(challengers('image001', 'image002', 'image003'));

    expect(drawnIds(component)).toEqual(['image003', 'image001']);
  });

  it('should remove the 2 drawn media from the pool with unique challengers', () => {
    const component = createComponent({ ...survey, uniqueChallengers: true });
    component.currentPoolIndex = 0;
    component.poolWeights = [{ image004: 0 }];
    const pool = challengers('image001', 'image002', 'image003', 'image004', 'image005');

    component.initNextChallengers(pool);
    const firstMatch = drawnIds(component);
    component.initNextChallengers(pool);
    const secondMatch = drawnIds(component);

    expect(pool.map(challenger => challenger.id)).toEqual(['image004']);
    expect([...firstMatch, ...secondMatch].sort()).toEqual(['image001', 'image002', 'image003', 'image005']);
  });

  it('should report an error instead of looping forever when the pool has not enough media left', () => {
    const alertSpy = jest.spyOn(window, 'alert').mockImplementation(() => undefined);
    jest.spyOn(console, 'log').mockImplementation(() => undefined);
    const component = createComponent();
    component.currentPoolIndex = 0;
    component.poolWeights = [{}];

    component.initNextChallengers(challengers('image001'));

    expect(alertSpy).toHaveBeenCalled();
    expect(drawnIds(component)).toEqual([undefined, undefined]);
  });

  it('should warn when the draw is uniform because less than 2 media have a weight above 0', () => {
    const warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    const component = createComponent();
    component.currentPoolIndex = 0;
    component.poolWeights = [{ image001: 0, image002: 0, image003: 1 }];

    component.initNextChallengers(challengers('image001', 'image002', 'image003'));

    expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining('uniform draw'));
    expect(component.challengerOne()).toBeDefined();
    expect(component.challengerTwo()).toBeDefined();
  });
});

describe('SurveyAnswerComponent - Pools loading', () => {
  const POOL_1_URL = 'https://test-bucket.s3.fr-par.scw.cloud/pool-1/';
  const POOL_2_URL = 'https://test-bucket.s3.fr-par.scw.cloud/pool-2/';
  const POOL_1_IDS = ['image001', 'image002', 'image003'];
  const POOL_2_IDS = ['image101', 'image102', 'image103'];

  const survey: ISurvey = {
    id: 6,
    surveyName: 'Survey with 2 pools',
    formURL: 'https://forms.google.com/test?entry=',
    open: true,
    language: 'EN',
    uniqueChallengers: false,
    external: false,
    challengerPools: [
      { id: 21, poolOrder: 1, challengersURL: POOL_1_URL, numberOfMatches: 2 },
      { id: 22, poolOrder: 2, challengersURL: POOL_2_URL, numberOfMatches: 2 },
    ],
  };

  let httpMock: HttpTestingController;
  let alertSpy: jest.SpyInstance;

  const createComponent = (testedSurvey: ISurvey = survey): SurveyAnswerComponent => {
    TestBed.configureTestingModule({
      imports: [SurveyAnswerComponent],
      providers: [
        provideTranslateService(),
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: ActivatedRoute,
          useValue: {
            data: of({ survey: testedSurvey }),
            snapshot: { queryParamMap: convertToParamMap({}) },
          },
        },
      ],
    });
    httpMock = TestBed.inject(HttpTestingController);
    return TestBed.createComponent(SurveyAnswerComponent).componentInstance;
  };

  const flushPool = (folderUrl: string, poolId: number, ids: string[]): void => {
    httpMock
      .expectOne(req => req.url === '/api/s3/list-media' && req.params.get('folderUrl') === folderUrl)
      .flush({ mediaUrls: ids.map(id => `${folderUrl}${id}.jpg?X-Amz-Signature=test`) });
    httpMock.expectOne(`api/surveys/6/pools/${poolId}/weights`).flush({});
  };

  const drawnIds = (component: SurveyAnswerComponent): (string | undefined)[] => [
    component.challengerOne()?.id,
    component.challengerTwo()?.id,
  ];

  const answerCurrentMatch = (component: SurveyAnswerComponent): void => {
    component.addWinner(component.challengerOne()!);
  };

  beforeEach(() => {
    alertSpy = jest.spyOn(window, 'alert').mockImplementation(() => undefined);
    jest.spyOn(console, 'log').mockImplementation(() => undefined);
  });

  afterEach(() => {
    httpMock.verify();
    jest.restoreAllMocks();
  });

  it('should wait for the first pool when the second pool is loaded first', () => {
    const component = createComponent();
    component.ngOnInit();

    flushPool(POOL_2_URL, 22, POOL_2_IDS);

    expect(alertSpy).not.toHaveBeenCalled();
    expect(drawnIds(component)).toEqual([undefined, undefined]);

    flushPool(POOL_1_URL, 21, POOL_1_IDS);

    expect(alertSpy).not.toHaveBeenCalled();
    expect(component.currentPoolIndex).toBe(0);
    expect(POOL_1_IDS).toEqual(expect.arrayContaining(drawnIds(component)));
  });

  it('should wait for the second pool when the participant reaches it before it is loaded', () => {
    const component = createComponent();
    component.ngOnInit();
    flushPool(POOL_1_URL, 21, POOL_1_IDS);

    answerCurrentMatch(component);
    answerCurrentMatch(component);

    // The 2 matches of the first pool are answered: the loader is displayed while the second pool is loading
    expect(alertSpy).not.toHaveBeenCalled();
    expect(component.currentPoolIndex).toBe(1);
    expect(drawnIds(component)).toEqual([undefined, undefined]);

    flushPool(POOL_2_URL, 22, POOL_2_IDS);

    expect(alertSpy).not.toHaveBeenCalled();
    expect(POOL_2_IDS).toEqual(expect.arrayContaining(drawnIds(component)));
  });

  it('should wait for the second pool when its introduction is closed before it is loaded', () => {
    const testedSurvey: ISurvey = {
      ...survey,
      challengerPools: [survey.challengerPools![0], { ...survey.challengerPools![1], introductionMessage: '<p>Pool 2</p>' }],
    };
    const component = createComponent(testedSurvey);
    component.ngOnInit();
    flushPool(POOL_1_URL, 21, POOL_1_IDS);
    answerCurrentMatch(component);
    answerCurrentMatch(component);
    expect(component.showPoolIntroduction()).toBe(true);

    component.onPoolIntroductionStart();

    expect(alertSpy).not.toHaveBeenCalled();
    expect(component.showPoolIntroduction()).toBe(false);
    expect(drawnIds(component)).toEqual([undefined, undefined]);

    flushPool(POOL_2_URL, 22, POOL_2_IDS);

    // The introduction is not displayed again
    expect(component.showPoolIntroduction()).toBe(false);
    expect(POOL_2_IDS).toEqual(expect.arrayContaining(drawnIds(component)));
  });

  it('should not draw the current match again when another pool is loaded', () => {
    const component = createComponent();
    component.ngOnInit();
    flushPool(POOL_1_URL, 21, POOL_1_IDS);
    const challengerOne = component.challengerOne();
    const challengerTwo = component.challengerTwo();
    const matchStarts = component.matchStarts;

    flushPool(POOL_2_URL, 22, POOL_2_IDS);

    expect(component.challengerOne()).toBe(challengerOne);
    expect(component.challengerTwo()).toBe(challengerTwo);
    expect(component.matchStarts).toBe(matchStarts);
    expect(component.challengerPools()[1].map(challenger => challenger.id)).toEqual(POOL_2_IDS);
  });

  it('should not remove media from the pool without displaying them when another pool is loaded, with unique challengers', () => {
    const component = createComponent({ ...survey, uniqueChallengers: true });
    component.ngOnInit();
    flushPool(POOL_1_URL, 21, ['image001', 'image002', 'image003', 'image004']);

    flushPool(POOL_2_URL, 22, POOL_2_IDS);

    // Only the 2 media of the displayed match are removed from the first pool
    const remainingIds = component.challengerPools()[0].map(challenger => challenger.id);
    expect(remainingIds).toHaveLength(2);
    expect([...remainingIds, ...drawnIds(component)].sort()).toEqual(['image001', 'image002', 'image003', 'image004']);
    // The second pool is untouched until the participant reaches it
    expect(component.challengerPools()[1]).toHaveLength(3);
  });
});
