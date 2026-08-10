import axios from 'axios';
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

export default api;
