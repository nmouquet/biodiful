import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideTranslateService } from '@ngx-translate/core';
import { FaIconLibrary } from '@fortawesome/angular-fontawesome';
import { fas } from '@fortawesome/free-solid-svg-icons';

import { SurveyAnswerMatchComponent } from './survey-answer-match.component';
import { Challenger, MediaType } from 'app/shared/model/challenger.model';

describe('SurveyAnswerMatchComponent', () => {
  let component: SurveyAnswerMatchComponent;
  let fixture: ComponentFixture<SurveyAnswerMatchComponent>;
  let playSpy: jest.SpyInstance;
  let pauseSpy: jest.SpyInstance;

  const setChallengers = (type: MediaType, suffix = ''): void => {
    fixture.componentRef.setInput('challengerOne', new Challenger(`one${suffix}`, `https://example.com/one${suffix}`, type));
    fixture.componentRef.setInput('challengerTwo', new Challenger(`two${suffix}`, `https://example.com/two${suffix}`, type));
    fixture.detectChanges();
  };

  const query = (dataCy: string): HTMLElement | null => (fixture.nativeElement as HTMLElement).querySelector(`[data-cy="${dataCy}"]`);

  const fire = (element: HTMLElement, eventName: string): void => {
    element.dispatchEvent(new Event(eventName));
    fixture.detectChanges();
  };

  const setProgress = (media: HTMLMediaElement, currentTime: number, duration: number): void => {
    Object.defineProperty(media, 'duration', { configurable: true, value: duration });
    Object.defineProperty(media, 'currentTime', { configurable: true, writable: true, value: currentTime });
    fire(media, 'timeupdate');
  };

  beforeEach(async () => {
    // jsdom does not implement media playback
    playSpy = jest.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
    pauseSpy = jest.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => undefined);

    await TestBed.configureTestingModule({
      imports: [SurveyAnswerMatchComponent],
      providers: [provideTranslateService(), provideHttpClient()],
    }).compileComponents();

    TestBed.inject(FaIconLibrary).addIconPacks(fas);

    fixture = TestBed.createComponent(SurveyAnswerMatchComponent);
    component = fixture.componentInstance;
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe.each([
    ['VIDEO', 'leftVideo', 'rightVideo'],
    ['AUDIO', 'leftAudio', 'rightAudio'],
  ] as const)('%s: prevent parallel play', (type, leftCy, rightCy) => {
    let left: HTMLMediaElement;
    let right: HTMLMediaElement;

    beforeEach(() => {
      setChallengers(type);
      left = query(leftCy) as HTMLMediaElement;
      right = query(rightCy) as HTMLMediaElement;
    });

    it('should not lock any media when nothing is playing', () => {
      expect(component.leftLocked()).toBe(false);
      expect(component.rightLocked()).toBe(false);
      expect(left.classList).not.toContain('media-locked');
      expect(right.classList).not.toContain('media-locked');
      expect(query('leftMediaLocked')).toBeNull();
      expect(query('rightMediaLocked')).toBeNull();
    });

    it('should lock the right media while the left one is playing', () => {
      fire(left, 'play');

      expect(component.leftPlaying()).toBe(true);
      expect(component.rightLocked()).toBe(true);
      expect(component.leftLocked()).toBe(false);
      expect(right.classList).toContain('media-locked');
      expect(right.getAttribute('aria-disabled')).toBe('true');
      expect(left.classList).not.toContain('media-locked');
      expect(query('rightMediaLocked')).not.toBeNull();
      expect(query('leftMediaLocked')).toBeNull();
    });

    it('should lock the left media while the right one is playing', () => {
      fire(right, 'play');

      expect(component.rightPlaying()).toBe(true);
      expect(component.leftLocked()).toBe(true);
      expect(left.classList).toContain('media-locked');
      expect(query('leftMediaLocked')).not.toBeNull();
    });

    it('should immediately pause a locked media started anyway (e.g. from native controls)', () => {
      fire(left, 'play');
      fire(right, 'play');

      expect(pauseSpy).toHaveBeenCalledTimes(1);
      expect(pauseSpy.mock.contexts[0]).toBe(right);
      expect(component.rightPlaying()).toBe(false);
      expect(component.leftPlaying()).toBe(true);
    });

    it('should unlock the other media when the playing one is paused', () => {
      fire(left, 'play');
      fire(left, 'pause');

      expect(component.leftPlaying()).toBe(false);
      expect(component.rightLocked()).toBe(false);
      expect(right.classList).not.toContain('media-locked');
      expect(query('rightMediaLocked')).toBeNull();
    });

    it('should unlock the other media when the playing one has ended', () => {
      fire(right, 'play');
      fire(right, 'ended');

      expect(component.leftLocked()).toBe(false);
    });

    it('should allow playing the other media once the first one is paused', () => {
      fire(left, 'play');
      fire(left, 'pause');
      fire(right, 'play');

      expect(pauseSpy).not.toHaveBeenCalled();
      expect(component.rightPlaying()).toBe(true);
      expect(component.leftLocked()).toBe(true);
    });

    it('should reset playing state when challengers change', () => {
      fire(left, 'play');
      setChallengers(type, '-next');

      expect(component.leftPlaying()).toBe(false);
      expect(component.rightPlaying()).toBe(false);
      expect(component.rightLocked()).toBe(false);
    });
  });

  describe('AUDIO: custom play/pause button', () => {
    let leftAudio: HTMLAudioElement;
    let rightAudio: HTMLAudioElement;

    beforeEach(() => {
      setChallengers('AUDIO');
      leftAudio = query('leftAudio') as HTMLAudioElement;
      rightAudio = query('rightAudio') as HTMLAudioElement;
    });

    it('should play the audio when clicking the button', () => {
      query('leftAudioToggle')!.click();

      expect(playSpy).toHaveBeenCalledTimes(1);
      expect(playSpy.mock.contexts[0]).toBe(leftAudio);
    });

    it('should only mark audio as playing when the play event fires', () => {
      component.toggleLeftAudio(leftAudio);
      expect(component.leftPlaying()).toBe(false);

      fire(leftAudio, 'play');
      expect(component.leftPlaying()).toBe(true);
    });

    it('should not mark audio as playing when the browser refuses to play', async () => {
      playSpy.mockRejectedValueOnce(new Error('NotAllowedError'));

      component.toggleLeftAudio(leftAudio);
      await Promise.resolve();

      expect(component.leftPlaying()).toBe(false);
    });

    it('should pause the audio when clicking the button while playing', () => {
      fire(leftAudio, 'play');
      component.toggleLeftAudio(leftAudio);

      expect(pauseSpy).toHaveBeenCalledTimes(1);
      expect(pauseSpy.mock.contexts[0]).toBe(leftAudio);
    });

    it('should not play the locked audio when clicking its button', () => {
      fire(leftAudio, 'play');
      component.toggleRightAudio(rightAudio);

      expect(playSpy).not.toHaveBeenCalled();
      expect(query('rightAudioToggle')!.classList).toContain('media-locked');
    });

    it('should display a pause icon on the playing audio', () => {
      fire(rightAudio, 'play');

      expect(query('rightAudioToggle')!.querySelector('fa-icon svg')?.getAttribute('data-icon')).toBe('pause');
      expect(query('leftAudioToggle')!.querySelector('fa-icon svg')?.getAttribute('data-icon')).toBe('play');
    });
  });

  describe('media selection', () => {
    let emitted: Challenger[];

    beforeEach(() => {
      emitted = [];
      component.winnerSelected.subscribe(challenger => emitted.push(challenger));
    });

    it('should not allow submitting until both media have been played at least 90%', () => {
      setChallengers('VIDEO');
      const left = query('leftVideo') as HTMLVideoElement;
      const right = query('rightVideo') as HTMLVideoElement;

      setProgress(left, 95, 100);
      setProgress(right, 50, 100);
      component.selectLeft();

      expect(component.canSubmit()).toBe(false);
      expect(emitted).toEqual([]);

      setProgress(right, 90, 100);
      component.selectRight();

      expect(component.canSubmit()).toBe(true);
      expect(emitted.map(c => c.id)).toEqual(['two']);
    });

    it('should emit the clicked image', () => {
      setChallengers('IMAGE');
      component.onLeftImageLoad();
      component.onRightImageLoad();

      component.challengerClicked(component.challengerOne()!);

      expect(emitted.map(c => c.id)).toEqual(['one']);
    });
  });
});
