import assert from 'node:assert/strict';
import test from 'node:test';
import { getDataPolicyCategory } from './data-policy';

test('sensitive logs require consent before cloud sync', () => {
  assert.equal(getDataPolicyCategory('moodLogs'), 'consentRequiredCloudSync');
  assert.equal(getDataPolicyCategory('weightLogs'), 'consentRequiredCloudSync');
});

test('PMS chat plaintext is never persisted', () => {
  assert.equal(getDataPolicyCategory('pmsChatMessages'), 'neverPersist');
  assert.equal(getDataPolicyCategory('pmsModelResponses'), 'neverPersist');
});

test('core cycle and Bestie relationship data are required cloud sync data', () => {
  assert.equal(getDataPolicyCategory('cycleData'), 'requiredCloudSync');
  assert.equal(getDataPolicyCategory('bestieRelationships'), 'requiredCloudSync');
});
