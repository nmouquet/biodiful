import { Component, OnInit, inject, ChangeDetectionStrategy } from '@angular/core';

import { RouterModule } from '@angular/router';
import { TranslateService } from '@ngx-translate/core';
import { TranslateDirective } from 'app/shared/language';
import { SURVEYS } from './surveys.data';
import { PARTNERS } from './partners.data';
import { PUBLICATIONS } from './publications.data';

@Component({
  selector: 'jhi-about',
  templateUrl: './about.component.html',
  styleUrl: './about.scss',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [TranslateDirective, RouterModule],
})
export default class AboutComponent implements OnInit {
  surveys = SURVEYS;
  partners = PARTNERS;
  publications = PUBLICATIONS;
  private translateService = inject(TranslateService);

  ngOnInit(): void {
    // ← ajouter ce bloc
    window.scrollTo(0, 0);
  }

  currentLang(): 'fr' | 'en' | 'es' {
    const lang = this.translateService.getCurrentLang();
    return lang === 'fr' || lang === 'es' ? lang : 'en';
  }
}
