const database = process.env.WALLET_TEST_DATABASE_URL;

if (!database && process.env.WALLET_ALLOW_SKIP_INTEGRATION !== '1') {
  throw new Error(
    'WALLET_TEST_DATABASE_URL is required for integration tests. ' +
      'Apply the migrations to a separate PostgreSQL database and set the URL, ' +
      'or set WALLET_ALLOW_SKIP_INTEGRATION=1 to skip these suites explicitly.',
  );
}

export const integrationDatabase = database;
export const describeIntegration = database ? describe : describe.skip;
