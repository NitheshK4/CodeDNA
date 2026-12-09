import assert from 'node:assert/strict';
import test from 'node:test';
import { POST as askPost } from '@/app/api/ask/route';
import { GET as graphGet } from '@/app/api/graph/route';
import { GET as healthGet } from '@/app/api/health/route';
import { POST as impactPost } from '@/app/api/impact-analysis/route';

test('GET /api/health returns deterministic demo repository summary', async () => {
  const res = await healthGet();
  assert.equal(res.status, 200);
  const json = (await res.json()) as {
    status: string;
    repository: string;
    endpoints: string[];
    stats: { modules: number; databaseTables: number };
  };
  assert.equal(json.status, 'ok');
  assert.equal(json.repository, 'acme/commerce-api');
  assert.equal(json.stats.modules, 31);
  assert.equal(json.stats.databaseTables, 30);
  assert.ok(json.endpoints.includes('POST /api/ask'));
});

test('GET /api/graph filters by circular, language, layer, health, flow, and validates inputs', async () => {
  const cycleRes = await graphGet(new Request('http://localhost/api/graph?circular=true'));
  assert.equal(cycleRes.status, 200);
  assert.equal(cycleRes.headers.get('cache-control'), 'no-store');
  const cycleJson = (await cycleRes.json()) as {
    modules: { id: string }[];
    edges: { isCircular?: boolean }[];
    counts: { cycles: number };
    cycles: string[][];
    metrics: Record<string, { total: number }>;
  };
  assert.deepEqual(
    cycleJson.modules.map((m) => m.id).sort(),
    ['modules/auth', 'modules/orders', 'modules/payments', 'modules/users']
  );
  assert.ok(cycleJson.edges.every((e) => e.isCircular));
  assert.equal(cycleJson.counts.cycles, 2);
  assert.equal(cycleJson.cycles.length, 2);
  assert.ok(cycleJson.metrics['modules/orders']?.total >= 2);

  const ordersCycleRes = await graphGet(
    new Request('http://localhost/api/graph?circular=true&module=orders')
  );
  assert.equal(ordersCycleRes.status, 200);
  const ordersCycleJson = (await ordersCycleRes.json()) as {
    modules: { id: string }[];
    edges: { id: string }[];
  };
  assert.deepEqual(
    ordersCycleJson.modules.map((m) => m.id).sort(),
    ['modules/orders', 'modules/payments']
  );
  assert.equal(ordersCycleJson.edges.length, 2);

  const badLangRes = await graphGet(new Request('http://localhost/api/graph?language=Rust'));
  assert.equal(badLangRes.status, 400);

  const lowerLangRes = await graphGet(new Request('http://localhost/api/graph?language=python'));
  assert.equal(lowerLangRes.status, 200);
  const lowerLangJson = (await lowerLangRes.json()) as {
    modules: { id: string; language: string }[];
  };
  assert.ok(lowerLangJson.modules.some((m) => m.id === 'modules/fraud'));
  assert.ok(lowerLangJson.modules.every((m) => m.language === 'Python'));

  const badCircularRes = await graphGet(new Request('http://localhost/api/graph?circular=maybe'));
  assert.equal(badCircularRes.status, 400);

  const layerRes = await graphGet(new Request('http://localhost/api/graph?layer=analytics'));
  assert.equal(layerRes.status, 200);
  const layerJson = (await layerRes.json()) as { modules: { layer: string }[] };
  assert.ok(layerJson.modules.length >= 3);
  assert.ok(layerJson.modules.every((m) => m.layer === 'analytics'));

  const badLayerRes = await graphGet(new Request('http://localhost/api/graph?layer=kernel'));
  assert.equal(badLayerRes.status, 400);

  const healthRes = await graphGet(new Request('http://localhost/api/graph?health=at_risk'));
  assert.equal(healthRes.status, 200);
  const healthJson = (await healthRes.json()) as { modules: { health: string }[] };
  assert.ok(healthJson.modules.length >= 2);
  assert.ok(healthJson.modules.every((m) => m.health === 'at_risk'));

  const badHealthRes = await graphGet(new Request('http://localhost/api/graph?health=critical'));
  assert.equal(badHealthRes.status, 400);

  const flowRes = await graphGet(new Request('http://localhost/api/graph?flow=checkout'));
  assert.equal(flowRes.status, 200);
  const flowJson = (await flowRes.json()) as {
    edges: { inCheckoutFlow?: boolean }[];
  };
  assert.ok(flowJson.edges.length >= 5);
  assert.ok(flowJson.edges.every((e) => e.inCheckoutFlow));

  const badFlowRes = await graphGet(new Request('http://localhost/api/graph?flow=refund'));
  assert.equal(badFlowRes.status, 400);
});

test('POST /api/ask validates query input, JSON structure, and returns grounded AskResponse', async () => {
  const malformedRes = await askPost(
    new Request('http://localhost/api/ask', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{not-valid-json',
    })
  );
  assert.equal(malformedRes.status, 400);

  const arrayBodyRes = await askPost(
    new Request('http://localhost/api/ask', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(['query']),
    })
  );
  assert.equal(arrayBodyRes.status, 400);

  const oversizedRes = await askPost(
    new Request('http://localhost/api/ask', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query: 'a'.repeat(501) }),
    })
  );
  assert.equal(oversizedRes.status, 400);

  const badRes = await askPost(
    new Request('http://localhost/api/ask', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query: '   ' }),
    })
  );
  assert.equal(badRes.status, 400);

  const ctrlCharRes = await askPost(
    new Request('http://localhost/api/ask', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query: 'validateUser\u0000' }),
    })
  );
  assert.equal(ctrlCharRes.status, 400);

  const okRes = await askPost(
    new Request('http://localhost/api/ask', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query: 'What happens if I delete validateUser()?' }),
    })
  );
  assert.equal(okRes.status, 200);
  assert.equal(okRes.headers.get('cache-control'), 'no-store');
  const data = (await okRes.json()) as { confidence: string; evidence: unknown[] };
  assert.equal(data.confidence, 'High');
  assert.ok(data.evidence.length > 0);
});

test('POST /api/impact-analysis validates inputs and computes blast radius', async () => {
  const arrayBodyRes = await impactPost(
    new Request('http://localhost/api/impact-analysis', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify([]),
    })
  );
  assert.equal(arrayBodyRes.status, 400);

  const badChangeRes = await impactPost(
    new Request('http://localhost/api/impact-analysis', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ targetId: 'validateUser', changeType: 'drop_table' }),
    })
  );
  assert.equal(badChangeRes.status, 400);

  const badTargetRes = await impactPost(
    new Request('http://localhost/api/impact-analysis', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ targetId: 'unknownSymbol', changeType: 'delete' }),
    })
  );
  assert.equal(badTargetRes.status, 400);

  const okRes = await impactPost(
    new Request('http://localhost/api/impact-analysis', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ targetId: 'validateUser', changeType: 'rename' }),
    })
  );
  assert.equal(okRes.status, 200);
  assert.equal(okRes.headers.get('cache-control'), 'no-store');
  const data = (await okRes.json()) as { riskScore: number; target: { id: string } };
  assert.equal(data.target.id, 'validateUser');
  assert.ok(data.riskScore > 0);

  const fraudRes = await impactPost(
    new Request('http://localhost/api/impact-analysis', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ targetId: 'scoreCheckoutRisk', changeType: 'modify_behavior' }),
    })
  );
  assert.equal(fraudRes.status, 200);
  const fraudData = (await fraudRes.json()) as {
    target: { id: string; moduleId: string };
    recommendations: { title: string }[];
  };
  assert.equal(fraudData.target.id, 'scoreCheckoutRisk');
  assert.equal(fraudData.target.moduleId, 'modules/fraud');
  assert.ok(fraudData.recommendations.length > 0);
});
