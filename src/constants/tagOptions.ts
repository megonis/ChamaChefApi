export const ROLE_TAGS = ['COZINHEIRO', 'AUXILIAR', 'CHEF', 'CONFEITEIRO', 'GARCOM', 'OUTROS'] as const;
export const INTEREST_TAGS = ['FREELANCE', 'CONTRATO', 'AMBOS'] as const;

export type RoleTag = (typeof ROLE_TAGS)[number];
export type InterestTag = (typeof INTEREST_TAGS)[number];

export const normalizeTagInput = (value?: string | null) =>
  typeof value === 'string' ? value.trim().toUpperCase() : undefined;

export const isRoleTag = (value?: string | null): value is RoleTag => {
  if (!value) return false;
  return (ROLE_TAGS as readonly string[]).includes(value);
};

export const isInterestTag = (value?: string | null): value is InterestTag => {
  if (!value) return false;
  return (INTEREST_TAGS as readonly string[]).includes(value);
};
