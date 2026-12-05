import test from 'node:test';
import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';
import { requireAuth, requireRole } from '../src/middleware/auth.js';

test('requireAuth accepts a signed bearer token', () => {
  const previousSecret = process.env.JWT_SECRET;
  process.env.JWT_SECRET = 'test-secret';
  const token = jwt.sign({ id: 'buyer-1', role: 'buyer' }, process.env.JWT_SECRET);
  const req = { headers: { authorization: `Bearer ${token}` } };
  let nextCalled = false;

  try {
    requireAuth(req, {}, (error) => {
      assert.equal(error, undefined);
      nextCalled = true;
    });
    assert.equal(nextCalled, true);
    assert.deepEqual(req.user, { id: 'buyer-1', role: 'buyer' });
  } finally {
    if (previousSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = previousSecret;
  }
});

test('requireAuth rejects malformed tokens and missing secrets explicitly', () => {
  const previousSecret = process.env.JWT_SECRET;
  process.env.JWT_SECRET = 'test-secret';
  let error;
  requireAuth({ headers: { authorization: 'Bearer invalid' } }, {}, (value) => {
    error = value;
  });
  assert.equal(error.statusCode, 401);

  delete process.env.JWT_SECRET;
  requireAuth({ headers: { authorization: 'Bearer token' } }, {}, (value) => {
    error = value;
  });
  assert.equal(error.statusCode, 500);
  if (previousSecret === undefined) delete process.env.JWT_SECRET;
  else process.env.JWT_SECRET = previousSecret;
});

test('requireRole denies users without an allowed role', () => {
  let error;
  requireRole('artisan', 'admin')(
    { user: { id: 'buyer-1', role: 'buyer' } },
    {},
    (value) => { error = value; }
  );
  assert.equal(error.statusCode, 403);
});
