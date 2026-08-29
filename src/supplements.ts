import { SUPPLEMENT_DATABASE } from './constants';

export type OwnedSupplementRecord = {
  key: string;
  name: string;
};

export function resolveOwnedSupplements(ownedSupplementIds: string[]): OwnedSupplementRecord[] {
  return ownedSupplementIds.map((key) => ({
    key,
    name: SUPPLEMENT_DATABASE[key]?.name ?? key,
  }));
}
