const assert = require('node:assert/strict');
const { test } = require('node:test');
const {
  createAdminAccount,
  readCreateAdminInput,
  readProductionConfiguration,
  runCreateAdmin,
} = require('../scripts/create-admin');

const environment = {
  NODE_ENV: 'production',
  MONGODB_URI: 'mongodb+srv://telfay-test.invalid.mongodb.net/fleetcare-test?retryWrites=true&w=majority',
  EXPECTED_ATLAS_HOST: 'telfay-test.invalid.mongodb.net',
  EXPECTED_PRODUCTION_DB: 'fleetcare-test',
  FRONTEND_ORIGIN: 'https://telfay.example',
  JWT_SECRET: 'a'.repeat(32),
  ADMIN_EMAIL: ' New.Admin@Example.com ',
  ADMIN_PASSWORD: 'strong-password',
};
const productionArgs = ['--production'];

test('create-admin tests use a credential-free test URI', () => {
  const uri = new URL(environment.MONGODB_URI);
  assert.equal(uri.username, '');
  assert.equal(uri.password, '');
  assert.equal(uri.hostname, 'telfay-test.invalid.mongodb.net');
  assert.equal(uri.pathname, '/fleetcare-test');
});

test('create-admin requires the explicit production flag', () => {
  assert.throws(
    () => readProductionConfiguration([], environment),
    /--production flag is required/,
  );
});

test('create-admin rejects a local MongoDB URI', () => {
  assert.throws(
    () => readProductionConfiguration(productionArgs, {
      ...environment,
      MONGODB_URI: 'mongodb://127.0.0.1:27017/fleetcare',
    }),
    /MongoDB Atlas host/,
  );
});

test('create-admin rejects a URI with the wrong production database name', () => {
  assert.throws(
    () => readProductionConfiguration(productionArgs, {
      ...environment,
      MONGODB_URI: 'mongodb+srv://telfay-test.invalid.mongodb.net/other-database',
    }),
    /does not match EXPECTED_PRODUCTION_DB/,
  );
});

test('create-admin rejects a URI for an unexpected Atlas host', () => {
  assert.throws(
    () => readProductionConfiguration(productionArgs, {
      ...environment,
      MONGODB_URI: 'mongodb+srv://different-telfay-test.invalid.mongodb.net/fleetcare-test',
    }),
    /explicitly configured MongoDB Atlas host/,
  );
});

test('create-admin rejects production URIs that explicitly disable TLS', () => {
  assert.throws(
    () => readProductionConfiguration(productionArgs, {
      ...environment,
      MONGODB_URI: `${environment.MONGODB_URI}&tls=false`,
    }),
    /must not disable TLS/,
  );
});

test('create-admin validates all required production environment variables before connecting', async () => {
  const missingUri = { ...environment };
  delete missingUri.MONGODB_URI;
  assert.throws(
    () => readProductionConfiguration(productionArgs, missingUri),
    /MONGODB_URI/,
  );

  const missingFrontendOrigin = { ...environment };
  delete missingFrontendOrigin.FRONTEND_ORIGIN;
  let connectCalled = false;
  await assert.rejects(
    runCreateAdmin({
      args: productionArgs,
      environment: missingFrontendOrigin,
      async connect() {
        connectCalled = true;
      },
      async disconnect() {},
    }),
    /FRONTEND_ORIGIN/,
  );
  assert.equal(connectCalled, false);

  const missingJwt = { ...environment };
  delete missingJwt.JWT_SECRET;
  assert.throws(
    () => readProductionConfiguration(productionArgs, missingJwt),
    /JWT_SECRET/,
  );
});

test('create-admin validates and normalizes its email and password input', () => {
  assert.deepEqual(readCreateAdminInput(environment), {
    email: 'new.admin@example.com',
    password: 'strong-password',
    name: 'Telfay Admin',
  });
  assert.throws(
    () => readCreateAdminInput({ ADMIN_PASSWORD: 'strong-password' }),
    /ADMIN_EMAIL and ADMIN_PASSWORD are required/,
  );
  assert.throws(
    () => readCreateAdminInput({ ADMIN_EMAIL: 'admin@example.com' }),
    /ADMIN_EMAIL and ADMIN_PASSWORD are required/,
  );
});

test('create-admin finds legacy mixed-case email records and leaves them unchanged', async () => {
  const existingAdmin = {
    email: 'NEW.ADMIN@example.com',
    role: 'admin',
    name: 'Existing Administrator',
  };
  const originalAdmin = { ...existingAdmin };
  let createCalled = false;

  await assert.rejects(
    createAdminAccount(
      { email: 'new.admin@example.com', password: 'strong-password', name: 'Admin' },
      {
        async exists(filter) {
          assert.ok(filter.email instanceof RegExp);
          assert.equal(filter.email.flags, 'i');
          assert.equal(filter.email.test(existingAdmin.email), true);
          return existingAdmin;
        },
        async create() {
          createCalled = true;
        },
      },
    ),
    /already exists; no account was changed/,
  );

  assert.equal(createCalled, false);
  assert.deepEqual(existingAdmin, originalAdmin);
});

test('create-admin creates a second administrator without modifying the existing one', async () => {
  const existingAdmin = {
    email: 'existing.admin@example.com',
    role: 'admin',
    name: 'Existing Administrator',
  };
  const originalAdmin = { ...existingAdmin };
  let created;
  let connectedWith;
  let disconnected = false;

  const result = await runCreateAdmin({
    args: productionArgs,
    environment,
    UserModel: {
      async exists(filter) {
        assert.ok(filter.email instanceof RegExp);
        assert.equal(filter.email.test(existingAdmin.email), false);
        return null;
      },
      async create(input) {
        created = input;
      },
    },
    async connect(configuration) {
      connectedWith = configuration;
    },
    async disconnect() {
      disconnected = true;
    },
  });

  assert.equal(result, 'Administrator account created.');
  assert.deepEqual(created, {
    name: 'Telfay Admin',
    email: 'new.admin@example.com',
    password: 'strong-password',
    role: 'admin',
    onboardingCompleted: true,
  });
  assert.equal(connectedWith.expectedAtlasHost, 'telfay-test.invalid.mongodb.net');
  assert.equal(connectedWith.expectedDatabase, 'fleetcare-test');
  assert.equal(connectedWith.uri, environment.MONGODB_URI);
  assert.deepEqual(existingAdmin, originalAdmin);
  assert.equal(disconnected, true);
});

test('create-admin refuses duplicate-key races without exposing database values', async () => {
  const duplicateError = Object.assign(new Error('duplicate key with sensitive details'), {
    code: 11000,
    keyValue: { email: 'private@example.com' },
  });

  await assert.rejects(
    createAdminAccount(
      { email: 'new.admin@example.com', password: 'strong-password', name: 'Admin' },
      {
        async exists() {
          return null;
        },
        async create() {
          throw duplicateError;
        },
      },
    ),
    (error) => {
      assert.match(error.message, /already exists/);
      assert.doesNotMatch(error.message, /private@example\.com|sensitive details/);
      return true;
    },
  );
});

test('create-admin sanitizes connection and database errors and closes the connection', async () => {
  let disconnectedAfterConnectFailure = false;
  await assert.rejects(
    runCreateAdmin({
      args: productionArgs,
      environment,
      async connect() {
        throw new Error('connection failed with a MongoDB URI and sensitive details');
      },
      async disconnect() {
        disconnectedAfterConnectFailure = true;
      },
    }),
    (error) => {
      assert.match(error.message, /Database connection failed/);
      assert.doesNotMatch(error.message, /MongoDB URI|sensitive details/);
      return true;
    },
  );
  assert.equal(disconnectedAfterConnectFailure, true);

  let createCalled = false;
  let disconnectedAfterQueryFailure = false;
  await assert.rejects(
    runCreateAdmin({
      args: productionArgs,
      environment,
      UserModel: {
        async exists() {
          throw new Error('database connection includes a credential');
        },
        async create() {
          createCalled = true;
        },
      },
      async connect() {},
      async disconnect() {
        disconnectedAfterQueryFailure = true;
      },
    }),
    (error) => {
      assert.match(error.message, /account creation was not attempted/);
      assert.doesNotMatch(error.message, /credential/);
      return true;
    },
  );
  assert.equal(createCalled, false);
  assert.equal(disconnectedAfterQueryFailure, true);
});

test('create-admin surfaces uncertain database write failures safely', async () => {
  await assert.rejects(
    runCreateAdmin({
      args: productionArgs,
      environment,
      UserModel: {
        async exists() {
          return null;
        },
        async create() {
          throw new Error('write failed with private connection details');
        },
      },
      async connect() {},
      async disconnect() {},
    }),
    (error) => {
      assert.match(error.message, /could not be confirmed/);
      assert.doesNotMatch(error.message, /private connection details/);
      return true;
    },
  );
});
