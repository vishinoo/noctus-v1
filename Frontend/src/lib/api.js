import axios from 'axios';
import toast from 'react-hot-toast';
import { supabase } from './supabase.js';

const api = axios.create({ baseURL: '/api', withCredentials: true });

api.interceptors.request.use(async (config) => {
  const { data: { session } } = await supabase.auth.getSession();
  if (session?.access_token) {
    config.headers.Authorization = `Bearer ${session.access_token}`;
  } else if (import.meta.env.DEV) {
    config.headers.Authorization = 'Bearer dev-token';
  }
  return config;
});

// Now that guests can browse public pages (pricing, shared agent links)
// without an account, the first sign a page is logged-out hits something
// that needs one is a bare 401 from the backend. Surface that as one clean,
// consistent prompt instead of leaving each call site to handle it (or not).
let loginToastShown = false;
api.interceptors.response.use(
  res => res,
  err => {
    if (err.response?.status === 401 && !loginToastShown) {
      loginToastShown = true;
      toast.error('Sign in to do that', { id: 'auth-required' });
      setTimeout(() => { loginToastShown = false; }, 4000);
    }
    return Promise.reject(err);
  }
);

export default api;
