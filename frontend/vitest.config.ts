import { fileURLToPath, URL } from 'node:url'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.{test,spec}.{ts,tsx}'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'lcov'],
      reportsDirectory: './coverage',
      // Línea base medida el 2026-12-17: 98.69 % sentencias, 96.56 % ramas, 98.76 % funciones,
      // 99.28 % líneas. Los umbrales van ~3-6 puntos por debajo para dejar aire al añadir
      // código nuevo; si `npm run test:coverage` los incumple, vitest sale con error y la CI
      // del frontend (que corre test:coverage) falla.
      thresholds: {
        statements: 95,
        branches: 90,
        functions: 95,
        lines: 95,
      },
      include: ['src/**/*.{ts,tsx}'],
      exclude: [
        'src/main.tsx',
        'src/**/*.d.ts',
        'src/**/types.ts',
        'src/**/index.ts',
        'src/**/*Dto.ts',
        'src/**/__fixtures__/**',
        'src/**/mocks/**',
        'src/test/**',
        'src/**/*.{test,spec}.{ts,tsx}',
      ],
    },
  },
})
