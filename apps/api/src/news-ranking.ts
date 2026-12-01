import type { ArticleAdaptation } from '@start/types';

const simplify = (value: string) => value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
export function relevance(value: ArticleAdaptation, specialty: string | null | undefined, interests: string[], seen: boolean) {
  const tags = value.tags.map(simplify);
  const sectors = value.specialties.map(simplify);
  const direct = specialty && sectors.includes(simplify(specialty)) ? 6 : 0;
  const themes = interests.map(simplify).filter((interest) => tags.some((tag) => tag === interest || tag.includes(interest)));
  return direct + themes.length * 2 - (seen ? 1 : 0);
}
