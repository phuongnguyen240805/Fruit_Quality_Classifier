const nextJest = require('next/jest');

const createJestConfig = nextJest({ dir: './' });
module.exports = createJestConfig({
  moduleNameMapper: { '^@/(.*)$': '<rootDir>/src/$1' },
  setupFilesAfterEnv: ['./jest.setup.js'],
  clearMocks: true,
  testEnvironment: 'jest-environment-jsdom',
  collectCoverage: false,
});
