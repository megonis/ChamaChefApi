import { extractRoleFromTags, extractInterestFromTags } from './tagHelpers';

type PostLike = {
  role?: string | null;
  interest?: string | null;
  tags?: string[] | null;
};

export const resolvePostRole = (post?: PostLike | null) =>
  post?.role ?? (post?.tags ? extractRoleFromTags(post.tags) : null) ?? null;

export const resolvePostInterest = (post?: PostLike | null) =>
  post?.interest ?? (post?.tags ? extractInterestFromTags(post.tags) : null) ?? null;

export const resolvePostContext = (post?: PostLike | null) => ({
  role: resolvePostRole(post),
  interest: resolvePostInterest(post),
});
