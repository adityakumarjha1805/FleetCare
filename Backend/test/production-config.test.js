const assert = require('node:assert/strict');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { test } = require('node:test');

function runProductionScript(script, overrides = {}) {
  return spawnSync(
    process.execPath,
    ['-e', script],
    {
      cwd: path.resolve(__dirname, '..'),
      encoding: 'utf8',
      env: {
        ...process.env,
        NODE_ENV: 'production',
        MONGODB_URI: 'mongodb://127.0.0.1:27017/fleetcare?tls=true',
        FRONTEND_ORIGIN: 'https://fleetcare.example',
        JWT_SECRET: 'production-config-test-secret-32-bytes',
        VERCEL_PREVIEW_ORIGINS: '',
        ...overrides,
      },
    },
  );
}

function loadProductionConfig(overrides = {}) {
  return runProductionScript("require('./config/env')", overrides);
}

function runCorsPreflight({
  nodeEnv,
  frontendOrigin,
  requestOrigin,
  requestPath = '/api/auth/login',
  requestedMethod = 'POST',
}) {
  const script = [
    "const app = require('./app');",
    "const server = app.listen(0, '127.0.0.1', async () => {",
    '  try {',
    "    const response = await fetch('http://127.0.0.1:' + server.address().port + process.env.CORS_TEST_PATH, {",
    "      method: 'OPTIONS',",
    '      headers: {',
    "        Origin: process.env.CORS_TEST_ORIGIN,",
    "        'Access-Control-Request-Method': process.env.CORS_TEST_METHOD,",
    "        'Access-Control-Request-Headers': 'content-type,authorization',",
    '      },',
    '    });',
    "    console.log('CORS_RESULT:' + JSON.stringify({",
    '      status: response.status,',
    "      allowOrigin: response.headers.get('access-control-allow-origin'),",
    "      allowCredentials: response.headers.get('access-control-allow-credentials'),",
    "      allowMethods: response.headers.get('access-control-allow-methods'),",
    "      allowHeaders: response.headers.get('access-control-allow-headers'),",
    "      contentType: response.headers.get('content-type'),",
    '      body: await response.text(),',
    '    }));',
    '  } catch {',
    "    console.error('CORS preflight test request failed.');",
    '    process.exitCode = 1;',
    '  } finally {',
    '    server.close();',
    '  }',
    '});',
  ].join('\n');
  const result = runProductionScript(script, {
    NODE_ENV: nodeEnv,
    FRONTEND_ORIGIN: frontendOrigin,
    CORS_TEST_ORIGIN: requestOrigin,
    CORS_TEST_PATH: requestPath,
    CORS_TEST_METHOD: requestedMethod,
  });
  const output = result.stdout
    .split(/\r?\n/)
    .find((line) => line.startsWith('CORS_RESULT:'));

  return {
    ...result,
    cors: output ? JSON.parse(output.slice('CORS_RESULT:'.length)) : null,
  };
}

test('production configuration requires an HTTPS frontend origin', () => {
  const result = loadProductionConfig({
    FRONTEND_ORIGIN: 'http://fleetcare.example',
  });

  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /FRONTEND_ORIGIN must use HTTPS in production/);
});

test('production configuration requires TLS for mongodb connection strings', () => {
  const result = loadProductionConfig({
    MONGODB_URI: 'mongodb://127.0.0.1:27017/fleetcare',
  });

  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /MONGODB_URI must enable TLS in production/);
});

test('production configuration accepts HTTPS and TLS-enabled MongoDB settings', () => {
  const result = loadProductionConfig();

  assert.equal(result.status, 0, result.stderr);
});

test('only explicitly configured Vercel preview origins are allowed', () => {
  const result = runProductionScript(
    "const {isAllowedFrontendOrigin}=require('./config/env'); if (!isAllowedFrontendOrigin('https://fleetcare-feature-123-team-aditya1.vercel.app')) process.exit(1); if (isAllowedFrontendOrigin('https://fleetcare-other-456-team-aditya1.vercel.app')) process.exit(1); if (!isAllowedFrontendOrigin('https://fleetcare.example')) process.exit(1)",
    {
      VERCEL_PREVIEW_ORIGINS:
        'https://fleetcare-feature-123-team-aditya1.vercel.app',
    },
  );

  assert.equal(result.status, 0, result.stderr);
});

test('unlisted Vercel preview origins are not trusted by default', () => {
  const result = runProductionScript(
    "const {isAllowedFrontendOrigin}=require('./config/env'); if (isAllowedFrontendOrigin('https://fleetcare-feature-123-team-aditya1.vercel.app')) process.exit(1)",
  );

  assert.equal(result.status, 0, result.stderr);
});

test('localhost:3000 OPTIONS preflight succeeds before auth and POST validation in development', () => {
  const result = runCorsPreflight({
    nodeEnv: 'development',
    frontendOrigin: 'https://telfay2.vercel.app',
    requestOrigin: 'http://localhost:3000',
  });

  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(result.cors, {
    status: 204,
    allowOrigin: 'http://localhost:3000',
    allowCredentials: 'true',
    allowMethods: 'GET,POST,PUT,PATCH,DELETE,OPTIONS',
    allowHeaders: 'Content-Type,Authorization',
    contentType: null,
    body: '',
  });
});

test('OPTIONS preflight to an authenticated route does not invoke authentication', () => {
  const result = runCorsPreflight({
    nodeEnv: 'development',
    frontendOrigin: 'https://telfay2.vercel.app',
    requestOrigin: 'http://localhost:3000',
    requestPath: '/api/auth/me',
    requestedMethod: 'GET',
  });

  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.cors.status, 204);
  assert.equal(result.cors.allowOrigin, 'http://localhost:3000');
  assert.equal(result.cors.contentType, null);
  assert.equal(result.cors.body, '');
});

test('development rejects other localhost ports', () => {
  const result = runCorsPreflight({
    nodeEnv: 'development',
    frontendOrigin: 'https://telfay2.vercel.app',
    requestOrigin: 'http://localhost:3001',
  });

  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.cors.status, 403);
  assert.equal(result.cors.allowOrigin, null);
  assert.equal(result.cors.allowCredentials, null);
  assert.deepEqual(JSON.parse(result.cors.body), {
    success: false,
    error: { code: 'CORS_ORIGIN_DENIED', message: 'Origin not allowed by CORS' },
  });
});

test('production allows the configured Telfay origin and rejects localhost', () => {
  const allowed = runCorsPreflight({
    nodeEnv: 'production',
    frontendOrigin: 'https://telfay2.vercel.app',
    requestOrigin: 'https://telfay2.vercel.app',
  });
  assert.equal(allowed.status, 0, allowed.stderr);
  assert.equal(allowed.cors.status, 204);
  assert.equal(allowed.cors.allowOrigin, 'https://telfay2.vercel.app');
  assert.equal(allowed.cors.allowCredentials, 'true');

  const rejected = runCorsPreflight({
    nodeEnv: 'production',
    frontendOrigin: 'https://telfay2.vercel.app',
    requestOrigin: 'http://localhost:3000',
  });
  assert.equal(rejected.status, 0, rejected.stderr);
  assert.equal(rejected.cors.status, 403);
  assert.equal(rejected.cors.allowOrigin, null);
  assert.equal(rejected.cors.allowCredentials, null);
  assert.deepEqual(JSON.parse(rejected.cors.body), {
    success: false,
    error: { code: 'CORS_ORIGIN_DENIED', message: 'Origin not allowed by CORS' },
  });
});

test('development authentication cookies remain HttpOnly, SameSite Lax, and non-Secure', () => {
  const result = runProductionScript(
    "const {AUTH_COOKIE_OPTIONS}=require('./utils/authCookie'); if (AUTH_COOKIE_OPTIONS.secure || !AUTH_COOKIE_OPTIONS.httpOnly || AUTH_COOKIE_OPTIONS.sameSite !== 'lax') process.exit(1)",
    {
      NODE_ENV: 'development',
      FRONTEND_ORIGIN: 'https://telfay2.vercel.app',
      AUTH_COOKIE_SAME_SITE: '',
    },
  );

  assert.equal(result.status, 0, result.stderr);
});

test('preview origin configuration rejects non-exact or non-Vercel origins', () => {
  const result = loadProductionConfig({
    VERCEL_PREVIEW_ORIGINS: 'https://preview.example.com/path',
  });

  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /VERCEL_PREVIEW_ORIGINS must contain valid HTTPS Vercel origins/);
});

test('production authentication cookies default to secure cross-site mode', () => {
  const result = runProductionScript(
    "const {AUTH_COOKIE_OPTIONS}=require('./utils/authCookie'); if (!AUTH_COOKIE_OPTIONS.secure || !AUTH_COOKIE_OPTIONS.httpOnly || AUTH_COOKIE_OPTIONS.sameSite !== 'none') process.exit(1)",
    { AUTH_COOKIE_SAME_SITE: '' },
  );

  assert.equal(result.status, 0, result.stderr);
});

test('production authentication cookies are Secure and support approved cross-site mode', () => {
  const result = runProductionScript(
    "const {AUTH_COOKIE_OPTIONS}=require('./utils/authCookie'); if (!AUTH_COOKIE_OPTIONS.secure || !AUTH_COOKIE_OPTIONS.httpOnly || AUTH_COOKIE_OPTIONS.sameSite !== 'none') process.exit(1)",
    { AUTH_COOKIE_SAME_SITE: 'None' },
  );

  assert.equal(result.status, 0, result.stderr);
});
