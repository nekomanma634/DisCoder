import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  base: '/Discoder_Runtime/',
  plugins: [react()],
});