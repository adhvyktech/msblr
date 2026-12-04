import type { RouteObject } from 'react-router-dom';
import Login from './pages/Login';
import AdminLogin from './pages/AdminLogin';
import ChangePassword from './pages/ChangePassword';

// /admin-login is intentionally not linked from anywhere in the UI.
export const authRoutes: RouteObject[] = [{ path: '/login', element: <Login /> }, { path: '/admin-login', element: <AdminLogin /> }];
export const adminRoutes: RouteObject[] = [{ path: 'account/password', element: <ChangePassword /> }];
