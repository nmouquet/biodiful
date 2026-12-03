import { redirectLegacyHashUrl } from './legacy-hash-url';

describe('redirectLegacyHashUrl', () => {
  afterEach(() => window.history.replaceState(null, '', '/'));

  const redirect = (url: string): string => {
    window.history.replaceState(null, '', url);
    redirectLegacyHashUrl();
    return `${window.location.pathname}${window.location.search}${window.location.hash}`;
  };

  it('should rewrite a legacy hash route to a path', () => {
    expect(redirect('/#/about')).toBe('/about');
  });

  it('should keep nested routes and their query parameters', () => {
    expect(redirect('/#/survey/12/answer?judge=abc')).toBe('/survey/12/answer?judge=abc');
  });

  it('should keep a query string placed before the hash', () => {
    expect(redirect('/?lang=fr#/survey-detail/dans-la-foret')).toBe('/survey-detail/dans-la-foret?lang=fr');
  });

  it('should keep a fragment inside the hash route', () => {
    expect(redirect('/#/about#partners')).toBe('/about#partners');
  });

  it('should rewrite the legacy root hash to the root path', () => {
    expect(redirect('/#/')).toBe('/');
  });

  it('should stay on the same origin for legacy double-slash routes', () => {
    expect(redirect('/#//survey/12/present')).toBe('/survey/12/present');
  });

  it('should leave path URLs and plain anchors untouched', () => {
    expect(redirect('/about')).toBe('/about');
    expect(redirect('/about#partners')).toBe('/about#partners');
  });
});
