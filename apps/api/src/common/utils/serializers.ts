import { Prisma } from '@prisma/client';

export const publicUserSelect = {
  id: true,
  username: true,
  name: true,
  avatarUrl: true,
} satisfies Prisma.UserSelect;

export interface PublicUser {
  id: string;
  username: string;
  name: string;
  avatarUrl: string | null;
}

export function publicUser(user: {
  id: string;
  username: string;
  name: string;
  avatarUrl: string | null;
}): PublicUser {
  return {
    id: user.id,
    username: user.username,
    name: user.name,
    avatarUrl: user.avatarUrl,
  };
}
