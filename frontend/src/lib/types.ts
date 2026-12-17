// Shapes returned by the backend API (see backend/src/modules/*/).

export type Role = "ADMIN" | "LAWYER" | "ASSISTANT";

export type User = {
  id: string;
  name: string;
  email: string;
  role: Role;
  isActive: boolean;
};

export type Paginated<T> = {
  data: T[];
  total: number;
  page: number;
  limit: number;
};
