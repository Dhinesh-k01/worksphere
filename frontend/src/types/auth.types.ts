export interface AuthUser {
  userId: string;
  email: string;
  firstName: string;
  lastName: string;
  roles: string[];
  permissions: string[];
  menuKeys: string[];
  employeeId?: string;
  clientId?: string;
  profilePhotoUrl?: string;
}

export interface AuthSessionData {
  accessToken: string;
  user: AuthUser;
}

export interface LoginInput {
  email: string;
  password: string;
}
