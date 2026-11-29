import { localities } from './data';
import { canonicalLocalityName } from './locality-name';
import { normalizeArabic } from './site';
import type { RoleModel } from './role-models';

// Only match an explicit locality label. A similar name or a parent district
// does not establish a person's birth place or a connection to another village.
export function localityForRoleModel(person: Pick<RoleModel, 'locality'>) {
  const labels = person.locality.split(/[·،]/).map((value) => normalizeArabic(canonicalLocalityName(value.trim())));
  return localities.find((place) => place.name !== 'مركز نقادة' && labels.includes(normalizeArabic(place.name)));
}

export function roleModelsForLocality(people: RoleModel[], localityName: string) {
  const target = normalizeArabic(canonicalLocalityName(localityName));
  return people.filter((person) => {
    const place = localityForRoleModel(person);
    return place && normalizeArabic(place.name) === target;
  });
}
