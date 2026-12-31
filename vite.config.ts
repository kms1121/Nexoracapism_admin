import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// The Go API uses 8080 and the app 8081, so the admin site takes 8082.
export default defineConfig({
  plugins: [react()],
  server: { port: 8082, strictPort: true },
  preview: { port: 8082, strictPort: true },
});
