import {
  normalizeTagInput,
  isRoleTag,
  isInterestTag,
  RoleTag,
  InterestTag,
} from '../constants/tagOptions';

const findTagValue = (tags: string[], prefix: string) => {
  const tag = tags.find(
    (entry) => typeof entry === 'string' && entry.toUpperCase().startsWith(prefix),
  );
  if (!tag) {
    return null;
  }
  const [, raw] = tag.split(':');
  return raw?.trim() ?? null;
};

export const extractRoleFromTags = (tags: string[]): RoleTag | null => {
  const rawValue = findTagValue(tags, 'ROLE:');
  if (!rawValue) {
    return null;
  }
  const normalized = normalizeTagInput(rawValue);
  if (normalized && isRoleTag(normalized)) {
    return normalized;
  }
  return null;
};

export const extractInterestFromTags = (tags: string[]): InterestTag | null => {
  const rawValue = findTagValue(tags, 'INTEREST:');
  if (!rawValue) {
    return null;
  }
  const normalized = normalizeTagInput(rawValue);
  if (normalized && isInterestTag(normalized)) {
    return normalized;
  }
  return null;
};
