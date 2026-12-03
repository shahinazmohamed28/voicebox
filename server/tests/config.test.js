describe('production configuration guard', () => {
  const original = { ...process.env };

  afterEach(() => {
    process.env = { ...original };
    jest.resetModules();
  });

  test('refuses to boot in production when required secrets are missing', () => {
    process.env.NODE_ENV = 'production';
    delete process.env.JWT_ACCESS_SECRET;
    delete process.env.JWT_REFRESH_SECRET;
    delete process.env.DATABASE_URL;
    delete process.env.CLIENT_URL;

    jest.isolateModules(() => {
      expect(() => require('../src/config')).toThrow(/Refusing to start in production/);
    });
  });

  test('boots in production when every required value is present', () => {
    process.env.NODE_ENV = 'production';
    process.env.JWT_ACCESS_SECRET = 'prod-access';
    process.env.JWT_REFRESH_SECRET = 'prod-refresh';
    process.env.DATABASE_URL = 'postgres://user:pass@host/db';
    process.env.CLIENT_URL = 'https://voicebox.example';

    jest.isolateModules(() => {
      const config = require('../src/config');
      expect(config.isProduction).toBe(true);
      expect(config.jwtAccessSecret).toBe('prod-access');
      expect(config.minFeedbackResponses).toBe(5);
    });
  });

  test('development still works without any secret, so a fresh clone runs', () => {
    process.env.NODE_ENV = 'development';
    delete process.env.JWT_ACCESS_SECRET;
    delete process.env.JWT_REFRESH_SECRET;

    jest.isolateModules(() => {
      const config = require('../src/config');
      expect(config.isProduction).toBe(false);
      expect(config.jwtAccessSecret).toBe('dev-access-secret');
    });
  });
});
