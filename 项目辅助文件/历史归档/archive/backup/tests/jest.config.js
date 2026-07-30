export default {
  testEnvironment: 'node',
  transform: {},
  moduleNameMapper: {
    '^@prisma/client$': '<rootDir>/tests/__mocks__/prisma-client.js'
  },
  testMatch: ['**/tests/**/*.test.js'],
  setupFiles: ['./tests/setup.js'],
  clearMocks: false,
  resetMocks: false,
  restoreMocks: false
}