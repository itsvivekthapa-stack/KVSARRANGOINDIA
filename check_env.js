import dotenv from 'dotenv';
dotenv.config();
console.log('ID:', process.env.VITE_SUPABASE_PROJECT_ID);
console.log('URL:', process.env.VITE_SUPABASE_URL);
