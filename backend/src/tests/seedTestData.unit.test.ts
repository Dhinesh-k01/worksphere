import {
  assertNonProductionEnvironment,
  TEST_SEED_TAG,
} from '../scripts/seedTestData.js';

describe('Enterprise Test Data Seed safety tests', () => {
  it('refuses to run in production environment', () => {
    expect(() => assertNonProductionEnvironment('production')).toThrow(
      'Refusing to run test-data seed in production'
    );
  });

  it('allows non-production environments and defines a stable seed tag', () => {
    expect(() => assertNonProductionEnvironment('development')).not.toThrow();
    expect(() => assertNonProductionEnvironment('test')).not.toThrow();
    expect(TEST_SEED_TAG).toBe('ws-enterprise-test-seed-v1');
  });
});
