jest.mock('@ng-bootstrap/ng-bootstrap');

import { ComponentFixture, TestBed, fakeAsync, inject, tick } from '@angular/core/testing';
import { HttpResponse, provideHttpClient, withXhr } from '@angular/common/http';
import { of } from 'rxjs';
import { NgbActiveModal } from '@ng-bootstrap/ng-bootstrap';

import { AnswerService } from '../service/answer.service';

import { AnswerDeleteDialogComponent } from './answer-delete-dialog.component';

describe('Answer Management Delete Component', () => {
  let comp: AnswerDeleteDialogComponent;
  let fixture: ComponentFixture<AnswerDeleteDialogComponent>;
  let service: AnswerService;
  let mockActiveModal: NgbActiveModal;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [AnswerDeleteDialogComponent],
      providers: [provideHttpClient(withXhr()), NgbActiveModal],
    })
      .overrideTemplate(AnswerDeleteDialogComponent, '')
      .compileComponents();
    fixture = TestBed.createComponent(AnswerDeleteDialogComponent);
    comp = fixture.componentInstance;
    service = TestBed.inject(AnswerService);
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
