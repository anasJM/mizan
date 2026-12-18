export const ROLES = ['ADMIN', 'LAWYER', 'ASSISTANT'] as const;
export type Role = (typeof ROLES)[number];

/** A user as the rest of the app sees it: never carries the password hash. */
export type AuthUser = {
  id: string;
  name: string;
  email: string;
  role: Role;
  isActive: boolean;
};

/** A user who can be assigned to cases, as the assignee pickers show them. */
export type AssignableUser = {
  id: string;
  name: string;
  role: Role;
};

export type Paginated<T> = {
  data: T[];
  total: number;
  page: number;
  limit: number;
};

// Tells @nestjs/authentication our user type, so @CurrentUser(),
// AuthenticationContext and policies are typed with AuthUser.
declare module '@nestjs/authentication' {
  interface AuthenticationTypes {
    user: AuthUser;
  }
}
