jest.mock('@ng-bootstrap/ng-bootstrap');

import { ComponentFixture, TestBed, fakeAsync, inject, tick } from '@angular/core/testing';
import { HttpResponse, provideHttpClient, withXhr } from '@angular/common/http';
import { of } from 'rxjs';
import { NgbActiveModal } from '@ng-bootstrap/ng-bootstrap';

import { SurveyService } from '../service/survey.service';

import { SurveyDeleteDialogComponent } from './survey-delete-dialog.component';

describe('Survey Management Delete Component', () => {
  let comp: SurveyDeleteDialogComponent;
  let fixture: ComponentFixture<SurveyDeleteDialogComponent>;
  let service: SurveyService;
  let mockActiveModal: NgbActiveModal;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [SurveyDeleteDialogComponent],
      providers: [provideHttpClient(withXhr()), NgbActiveModal],
    })
      .overrideTemplate(SurveyDeleteDialogComponent, '')
      .compileComponents();
    fixture = TestBed.createComponent(SurveyDeleteDialogComponent);
    comp = fixture.componentInstance;
    service = TestBed.inject(SurveyService);
    mockActiveModal = TestBed.inject(NgbActiveModal);
  });

  describe('confirmDelete', () => {
    it('should call delete service on confirmDelete', inject(
      [],
      fakeAsync(() => {
        // GIVEN
        jest.spyOn(service, 'delete').mockReturnValue(of(new HttpResponse({ body: {} })));

        // WHEN
        comp.confirmDelete(123);
        tick();

        // THEN
        expect(service.delete).toHaveBeenCalledWith(123);
        expect(mockActiveModal.close).toHaveBeenCalledWith('deleted');
      }),
    ));

    it('should not call delete service on clear', () => {
      // GIVEN
      jest.spyOn(service, 'delete');

      // WHEN
      comp.cancel();

      // THEN
      expect(service.delete).not.toHaveBeenCalled();
      expect(mockActiveModal.close).not.toHaveBeenCalled();
      expect(mockActiveModal.dismiss).toHaveBeenCalled();
    });
  });
});
