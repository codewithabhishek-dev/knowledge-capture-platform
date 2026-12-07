export interface AuthenticatedUser {
  id: string;
  email: string | null;
  name: string | null;
  avatarUrl: string | null;
}
