import { Component, OnInit, inject, signal, ChangeDetectionStrategy } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { Challenger, MediaType } from 'app/shared/model/challenger.model';
import { Observable, catchError, forkJoin, of, tap } from 'rxjs';
import { NewAnswer } from 'app/entities/answer/answer.model';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { ISurvey } from 'app/entities/survey/survey.model';
import dayjs from 'dayjs/esm';
import { SurveyAnswerMatchComponent } from 'app/survey/survey-answer-match/survey-answer-match.component';
import { SurveyAnswerPoolIntroComponent } from 'app/survey/survey-answer-pool-intro/survey-answer-pool-intro.component';
import { AnswerService } from 'app/entities/answer/service/answer.service';
import { v4 as uuidv4 } from 'uuid';
import { HttpClient } from '@angular/common/http';
import SharedModule from 'app/shared/shared.module';
import { JUDGE_ID_QUERY_PARAM, isValidJudgeId } from 'app/survey/judge-id';
import { SurveyService } from 'app/entities/survey/service/survey.service';
import { IChallengerPool, MediaWeights } from 'app/entities/challenger-pool/challenger-pool.model';
import { drawPair } from 'app/survey/weighted-draw';

interface S3MediaListResponse {
  mediaUrls: string[];
}

const VIDEO_EXTENSIONS = ['.mp4', '.webm', '.mov', '.avi'];
const AUDIO_EXTENSIONS = ['.mp3', '.wav', '.ogg', '.m4a'];

@Component({
  selector: 'jhi-survey-answer',
  templateUrl: './survey-answer.component.html',
  styles: [],
  standalone: true,
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [SharedModule, SurveyAnswerMatchComponent, SurveyAnswerPoolIntroComponent],
})
export class SurveyAnswerComponent implements OnInit {
  survey!: ISurvey;
  totalNbOfMatches = 0;
  judgeId = signal('');
  answers = signal<NewAnswer[]>([]);
  // Array containing the pools of challengers:
  challengerPools = signal<Challenger[][]>([]);
  // Draw weights of the media of each pool, in the same order as challengerPools (no weights: uniform draw)
  poolWeights: MediaWeights[] = [];
  currentPoolIndex = 0;
  challengerOne = signal<Challenger | undefined>(undefined);
  challengerTwo = signal<Challenger | undefined>(undefined);
  isAllMatchesCompleted = signal(false);
  // An external survey cannot be answered without a valid judge ID in the URL
  accessDenied = signal(false);
  showPoolIntroduction = signal(false);
  poolIntroductionShown = new Set<number>();
  matchStarts!: dayjs.Dayjs;
  socialFormUrl!: SafeResourceUrl;

  private readonly activatedRoute = inject(ActivatedRoute);
  private readonly sanitizer = inject(DomSanitizer);
  private readonly answerService = inject(AnswerService);
  private readonly http = inject(HttpClient);
  private readonly surveyService = inject(SurveyService);

  ngOnInit(): void {
    this.activatedRoute.data.subscribe(({ survey }) => {
      this.survey = survey;
    });

    // TODO send GA event with survey ID?

    if (!this.initJudgeId()) {
      this.accessDenied.set(true);
      return;
    }

    this.initChallengers();

    this.socialFormUrl = this.sanitizer.bypassSecurityTrustResourceUrl(this.getFormUrl());
  }

  initChallengers(): void {
    // Sort pools by poolOrder and fetch challengers for each
    const sortedPools = [...(this.survey.challengerPools ?? [])].sort((a, b) => (a.poolOrder ?? 0) - (b.poolOrder ?? 0));

    sortedPools.forEach((pool, index) => {
      if (pool.challengersURL) {
        // Call backend endpoints to list media files from S3 and to read the weights file of the pool, which is read
        // when the participant opens the survey so that its latest version is used
        forkJoin({
          media: this.http.get<S3MediaListResponse>('/api/s3/list-media', {
            params: { folderUrl: pool.challengersURL },
          }),
          weights: this.getPoolWeights(pool),
        })
          .pipe(
            tap(({ media, weights }) => {
              this.poolWeights[index] = weights;
              this.onGetChallengersSuccess(media, index);
            }),
            catchError(error => {
              this.onError(`Failed to retrieve challengers for Pool ${index + 1} - ${error.message ?? 'Unknown error'}`);
              throw error;
            }),
          )
          .subscribe();
      }
    });
  }

  onGetChallengersSuccess(response: S3MediaListResponse, poolIndex: number): void {
    // Process the list of media URLs returned by the backend
    const challengersPool: Challenger[] = [];

    // Detect media type from first file
    const mediaType = response.mediaUrls.length > 0 ? this.detectMediaType(response.mediaUrls[0]) : 'IMAGE';

    for (const mediaUrl of response.mediaUrls) {
      // Extract filename from URL for the challenger ID
      const urlParts = mediaUrl.split('/');
      const filename = urlParts[urlParts.length - 1];
      // Remove file extension for cleaner ID
      const id = filename.replace(/\.[^/.]+$/, '');
      challengersPool.push(new Challenger(id, mediaUrl, mediaType));
    }

    if (challengersPool.length === 0) {
      this.onError(`No media files found in Pool ${poolIndex + 1}`);
      return;
    }

    // Update the challengerPools array
    const currentPools = this.challengerPools();
    currentPools[poolIndex] = challengersPool;
    this.challengerPools.set(currentPools);

    this.initNbOfMatches();

    // Draw a match only if the participant is waiting for the media of this pool: the media of the other pools are
    // only stored, so that the match being answered is not drawn again (which would also remove its media from the
    // pool without displaying them, with unique challengers)
    this.updateCurrentPoolIndex();
    if (poolIndex === this.currentPoolIndex) {
      this.initNextMatch();
    }
  }

  initNbOfMatches(): void {
    // Calculate total number of matches across all pools
    this.totalNbOfMatches = 0;
    const sortedPools = [...(this.survey.challengerPools ?? [])].sort((a, b) => (a.poolOrder ?? 0) - (b.poolOrder ?? 0));

    sortedPools.forEach(pool => {
      this.totalNbOfMatches += pool.numberOfMatches ?? 0;
    });

    if (this.totalNbOfMatches < 1) {
      this.totalNbOfMatches = 10;
    }
  }

  /**
   * Initializes the judge ID: provided in the URL for an external survey, generated otherwise.
   *
   * @returns false if the survey is external and no valid judge ID is provided in the URL
   */
  initJudgeId(): boolean {
    if (this.survey.external) {
      const judgeId = this.activatedRoute.snapshot.queryParamMap.get(JUDGE_ID_QUERY_PARAM);
      if (!isValidJudgeId(judgeId)) {
        return false;
      }
      this.judgeId.set(judgeId);
    } else {
      this.judgeId.set(`C_${this.survey.id}_judge_${uuidv4()}`);
    }
    return true;
  }

  getFormUrl(): string {
    return (this.survey.formURL ?? '') + encodeURIComponent(this.judgeId());
  }

  initNextMatch(): void {
    // Determine the current pool index based on how many answers have been recorded
    this.updateCurrentPoolIndex();

    // Check if we should show the pool introduction
    if (this.shouldShowPoolIntroduction()) {
      this.showPoolIntroduction.set(true);
      return;
    }

    this.startMatchOfCurrentPool();
  }

  /**
   * Draws the 2 challengers of the next match from the current pool.
   * If the media of the current pool are not loaded yet, the loader is displayed instead:
   * the match is drawn when they are loaded (see onGetChallengersSuccess).
   */
  startMatchOfCurrentPool(): void {
    const currentPool = this.challengerPools()[this.currentPoolIndex] as Challenger[] | undefined;
    if (!currentPool) {
      // Hide the previous match, so that it cannot be answered again while the current pool is loading
      this.challengerOne.set(undefined);
      this.challengerTwo.set(undefined);
      return;
    }

    this.initNextChallengers(currentPool);
    this.matchStarts = dayjs();
  }

  initNextChallengers(challengersPool: Challenger[]): void {
    // Draw 2 different challengers, according to the weights of the pool (uniform draw without weights)
    const weights = this.poolWeights[this.currentPoolIndex] ?? {};
    const pair = drawPair(challengersPool, weights);
    if (!pair) {
      // Less than 2 different challengers left in the pool
      this.onError(`Not enough media left in Pool ${this.currentPoolIndex + 1} to draw a match`);
      this.challengerOne.set(undefined);
      this.challengerTwo.set(undefined);
      return;
    }
    if (pair.uniform && Object.keys(weights).length > 0) {
      console.warn(`Less than 2 media with a weight above 0 in Pool ${this.currentPoolIndex + 1}: uniform draw`);
    }

    this.challengerOne.set(challengersPool[pair.first]);
    this.challengerTwo.set(challengersPool[pair.second]);

    // Check whether challengers should only be presented once (tirage sans remise)
    if (this.survey.uniqueChallengers) {
      // Remove the highest index first, so that the other index is still valid
      for (const index of [pair.first, pair.second].sort((a, b) => b - a)) {
        challengersPool.splice(index, 1);
      }
    }
  }

  /**
   * Gets the draw weights of the media of a pool. Never fails: without weights, the draw is uniform.
   */
  getPoolWeights(pool: IChallengerPool): Observable<MediaWeights> {
    if (pool.id === undefined) {
      return of({});
    }
    return this.surveyService.getPoolWeights(this.survey.id, pool.id);
  }

  addWinner(winner: Challenger): void {
    // console.debug('Winner added: ' + JSON.stringify(winner));
    // Add a new Answer from the winner
    const matchEnds = dayjs();
    const newAnswer: NewAnswer = {
      id: null,
      judgeID: this.judgeId(),
      challenger1: this.challengerOne()?.id ?? null,
      challenger2: this.challengerTwo()?.id ?? null,
      winner: winner.id,
      startTime: this.matchStarts,
      endTime: matchEnds,
      poolNumber: this.currentPoolIndex + 1, // Pool number is 1-indexed
      survey: { id: this.survey.id },
    };

    this.answers().push(newAnswer);

    // Determine whether to display next challengers
    if (this.answers().length < this.totalNbOfMatches) {
      this.initNextMatch();
    } else {
      // If we've got enough winners, save the answers and display socio-pro questions
      // console.debug('Answers: ' + JSON.stringify(this.answers()));

      this.isAllMatchesCompleted.set(true);
      this.answerService
        .createAll(this.answers())
        .pipe(
          tap(() => {
            this.onSaveResponseSuccess();
          }),
          catchError(error => {
            this.onError(`Failed to save the list of responses -  ${error.message ?? 'Unknown error'}`);
            throw error;
          }),
        )
        .subscribe();
    }
  }

  updateCurrentPoolIndex(): void {
    // Determine which pool we're on based on how many answers have been recorded
    const sortedPools = [...(this.survey.challengerPools ?? [])].sort((a, b) => (a.poolOrder ?? 0) - (b.poolOrder ?? 0));

    let cumulativeMatches = 0;
    for (let i = 0; i < sortedPools.length; i++) {
      cumulativeMatches += sortedPools[i].numberOfMatches ?? 0;
      if (this.answers().length < cumulativeMatches) {
        this.currentPoolIndex = i;
        return;
      }
    }

    // Default to the last pool if we're somehow beyond all pools
    this.currentPoolIndex = Math.max(0, sortedPools.length - 1);
  }

  getCurrentMatchNumber(): number {
    return this.answers().length + 1;
  }

  getDescriptionForCurrentPool(): string {
    const sortedPools = [...(this.survey.challengerPools ?? [])].sort((a, b) => (a.poolOrder ?? 0) - (b.poolOrder ?? 0));
    const currentPool = sortedPools[this.currentPoolIndex];
    return currentPool.matchesDescription ?? '';
  }

  getIntroductionForCurrentPool(): string {
    const sortedPools = [...(this.survey.challengerPools ?? [])].sort((a, b) => (a.poolOrder ?? 0) - (b.poolOrder ?? 0));
    const currentPool = sortedPools[this.currentPoolIndex];
    return currentPool.introductionMessage ?? '';
  }

  shouldShowPoolIntroduction(): boolean {
    const sortedPools = [...(this.survey.challengerPools ?? [])].sort((a, b) => (a.poolOrder ?? 0) - (b.poolOrder ?? 0));
    const currentPool = sortedPools[this.currentPoolIndex];

    // Show introduction if:
    // 1. Current pool has an introduction message
    // 2. We haven't shown the introduction for this pool yet
    return !!currentPool.introductionMessage && !this.poolIntroductionShown.has(this.currentPoolIndex);
  }

  onPoolIntroductionStart(): void {
    // Mark this pool's introduction as shown
    this.poolIntroductionShown.add(this.currentPoolIndex);
    this.showPoolIntroduction.set(false);

    // Now start the first match for this pool
    this.startMatchOfCurrentPool();
  }

  getPercentAdvancement(): number {
    return (this.getCurrentMatchNumber() * 100) / this.totalNbOfMatches;
  }

  private detectMediaType(url: string): MediaType {
    // Remove query parameters (for presigned URLs)
    const urlWithoutQuery = url.split('?')[0];
    const ext = urlWithoutQuery.substring(urlWithoutQuery.lastIndexOf('.')).toLowerCase();

    if (VIDEO_EXTENSIONS.includes(ext)) {
      return 'VIDEO';
    }
    if (AUDIO_EXTENSIONS.includes(ext)) {
      return 'AUDIO';
    }
    return 'IMAGE';
  }

  private onError(errorMessage: string): void {
    // eslint-disable-next-line no-console
    console.log(errorMessage);
    alert('An error occurred. Please try again later.');
  }

  private onSaveResponseSuccess(): void {
    // alert('Save success!');
    if (this.survey.formURL) {
      window.location.href = this.getFormUrl();
    }
  }
}
