const mongoose = require('mongoose');
const User = require('../models/User');

class CreateAdminError extends Error {
  constructor(message) {
    super(message);
    this.name = 'CreateAdminError';
  }
}

function readProductionConfiguration(args, environment = process.env) {
  if (!args.includes('--production')) {
    throw new CreateAdminError(
      'The --production flag is required to create an administrator.',
    );
  }
  if (args.some((argument) => argument !== '--production')) {
    throw new CreateAdminError('Unsupported create-admin argument.');
  }

  const requiredVariables = [
    'NODE_ENV',
    'MONGODB_URI',
    'EXPECTED_ATLAS_HOST',
    'EXPECTED_PRODUCTION_DB',
    'FRONTEND_ORIGIN',
    'JWT_SECRET',
  ];
  const missingVariables = requiredVariables.filter(
    (name) => typeof environment[name] !== 'string' || !environment[name].trim(),
  );
  if (missingVariables.length) {
    throw new CreateAdminError(
      `Missing required production environment variable(s): ${missingVariables.join(', ')}`,
    );
  }
  if (environment.NODE_ENV !== 'production') {
    throw new CreateAdminError('NODE_ENV must be production.');
  }

  const frontendOriginValue = environment.FRONTEND_ORIGIN.trim();
  let frontendOrigin;
  try {
    frontendOrigin = new URL(frontendOriginValue);
  } catch {
    throw new CreateAdminError('FRONTEND_ORIGIN must be a valid HTTPS origin.');
  }
  if (
    frontendOrigin.protocol !== 'https:' ||
    frontendOrigin.origin !== frontendOriginValue
  ) {
    throw new CreateAdminError('FRONTEND_ORIGIN must be a valid HTTPS origin.');
  }
  if (Buffer.byteLength(environment.JWT_SECRET.trim(), 'utf8') < 32) {
    throw new CreateAdminError('JWT_SECRET must be at least 32 bytes long.');
  }

  const mongoUriValue = environment.MONGODB_URI.trim();
  let mongoUri;
  try {
    mongoUri = new URL(mongoUriValue);
  } catch {
    throw new CreateAdminError('MONGODB_URI must be a valid MongoDB Atlas URI.');
  }

  const expectedAtlasHost = environment.EXPECTED_ATLAS_HOST.trim().toLowerCase();
  const expectedDatabase = environment.EXPECTED_PRODUCTION_DB.trim();
  let uriDatabase;
  try {
    uriDatabase = decodeURIComponent(mongoUri.pathname.replace(/^\/+/, '').split('/')[0] || '');
  } catch {
    throw new CreateAdminError('MONGODB_URI contains an invalid database name.');
  }

  if (
    mongoUri.protocol !== 'mongodb+srv:' ||
    !mongoUri.hostname.toLowerCase().endsWith('.mongodb.net') ||
    mongoUri.hostname.toLowerCase() !== expectedAtlasHost
  ) {
    throw new CreateAdminError(
      'MONGODB_URI must target the explicitly configured MongoDB Atlas host.',
    );
  }
  if (!uriDatabase || uriDatabase !== expectedDatabase) {
    throw new CreateAdminError(
      'MONGODB_URI database does not match EXPECTED_PRODUCTION_DB.',
    );
  }

  for (const option of ['tls', 'ssl']) {
    if (
      mongoUri.searchParams.has(option) &&
      mongoUri.searchParams.get(option)?.toLowerCase() !== 'true'
    ) {
      throw new CreateAdminError('MONGODB_URI must not disable TLS.');
    }
  }

  return {
    uri: mongoUriValue,
    expectedAtlasHost,
    expectedDatabase,
  };
}

function readCreateAdminInput(environment = process.env) {
  const email = environment.ADMIN_EMAIL?.trim().toLowerCase();
  const password = environment.ADMIN_PASSWORD;
  const name = (environment.ADMIN_NAME || 'Telfay Admin').trim();

  if (!email || typeof password !== 'string' || !password) {
    throw new CreateAdminError('ADMIN_EMAIL and ADMIN_PASSWORD are required');
  }
  if (
    email.length > 254 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
  ) {
    throw new CreateAdminError('ADMIN_EMAIL must be a valid email address');
  }
  if (!name || name.length > 100) {
    throw new CreateAdminError('ADMIN_NAME must contain 1-100 characters');
  }
  if (password.length < 8 || Buffer.byteLength(password, 'utf8') > 72) {
    throw new CreateAdminError('ADMIN_PASSWORD must contain 8-72 UTF-8 bytes');
  }

  return { email, password, name };
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

async function createAdminAccount({ email, password, name }, UserModel = User) {
  let existingAccount;
  try {
    existingAccount = await UserModel.exists({
      email: new RegExp(`^${escapeRegex(email)}$`, 'i'),
    });
  } catch {
    throw new CreateAdminError(
      'Unable to check whether the email is already registered; account creation was not attempted.',
    );
  }

  if (existingAccount) {
    throw new CreateAdminError(
      'An account with ADMIN_EMAIL already exists; no account was changed.',
    );
  }

  try {
    await UserModel.create({
      name,
      email,
      password,
      role: 'admin',
      onboardingCompleted: true,
    });
  } catch (error) {
    if (error?.code === 11000) {
      throw new CreateAdminError(
        'An account with ADMIN_EMAIL already exists; no account was changed.',
      );
    }
    throw new CreateAdminError(
      'Administrator creation could not be confirmed. Verify the account before retrying.',
    );
  }
}

async function connectToProductionDatabase(configuration) {
  await mongoose.connect(configuration.uri, { serverSelectionTimeoutMS: 10000 });
  if (mongoose.connection.name !== configuration.expectedDatabase) {
    throw new CreateAdminError(
      'Connected database does not match EXPECTED_PRODUCTION_DB; no account was created.',
    );
  }
  return mongoose.connection;
}

async function runCreateAdmin({
  args = process.argv.slice(2),
  environment = process.env,
  connect = connectToProductionDatabase,
  disconnect = () => mongoose.disconnect(),
  UserModel = User,
} = {}) {
  const configuration = readProductionConfiguration(args, environment);
  const input = readCreateAdminInput(environment);
  let operationError;
  let result;

  try {
    await connect(configuration);
  } catch (error) {
    operationError = error instanceof CreateAdminError
      ? error
      : new CreateAdminError(
          'Database connection failed; account creation was not attempted.',
        );
  }

  if (!operationError) {
    try {
      await createAdminAccount(input, UserModel);
      result = 'Administrator account created.';
    } catch (error) {
      operationError = error instanceof CreateAdminError
        ? error
        : new CreateAdminError(
            'Administrator creation failed; database details were not displayed.',
          );
    }
  }

  try {
    await disconnect();
  } catch {
    if (operationError) {
      throw new CreateAdminError(
        `${operationError.message} Database connection cleanup also failed.`,
      );
    }
    throw new CreateAdminError(
      'Administrator creation completed, but the database connection did not close cleanly. Verify the account before retrying.',
    );
  }

  if (operationError) throw operationError;
  return result;
}

async function main() {
  try {
    console.log(await runCreateAdmin());
  } catch (error) {
    console.error(
      error instanceof CreateAdminError
        ? error.message
        : 'Administrator creation failed; database details were not displayed.',
    );
    process.exitCode = 1;
  }
}

if (require.main === module) {
  main();
}

module.exports = {
  CreateAdminError,
  createAdminAccount,
  readProductionConfiguration,
  readCreateAdminInput,
  runCreateAdmin,
};
