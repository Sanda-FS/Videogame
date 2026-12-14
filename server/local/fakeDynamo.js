// DynamoDB de mentira para probar db/dynamo.js y lambda.js sin AWS (sin Docker ni Java).
// Entiende justo los comandos y expresiones que arma db/dynamo.js, se porta como DynamoDB en lo
// que importa (llaves, condiciones, orden por SK, paginación, BatchWrite de 25, números válidos)
// y contesta con un pequeño retraso al azar para que aparezcan las carreras entre mensajes.

const clone = (v) => (v === undefined ? undefined : structuredClone(v));
const tick = () => new Promise((r) => setTimeout(r, Math.random() * 3));

function conditionError() {
  const err = new Error('The conditional request failed');
  err.name = 'ConditionalCheckFailedException';
  return err;
}

// Como el DocumentClient con removeUndefinedValues: quita undefined y rechaza NaN/Infinity
function marshal(v, path = 'item') {
  if (v === undefined) return undefined;
  if (typeof v === 'number' && !Number.isFinite(v)) throw new Error(`DynamoDB no acepta el número ${v} en ${path}`);
  if (Array.isArray(v)) return v.map((x, i) => (x === undefined ? null : marshal(x, `${path}[${i}]`)));
  if (v && typeof v === 'object') {
    const out = {};
    for (const [k, x] of Object.entries(v)) {
      const m = marshal(x, `${path}.${k}`);
      if (m !== undefined) out[k] = m;
    }
    return out;
  }
  return v;
}

export function createFakeDynamo({ pageSize = 40 } = {}) {
  const items = new Map(); // `${PK}\u0000${SK}` -> item
  const k = (PK, SK) => `${PK}\u0000${SK}`;
  let calls = 0;

  // Condiciones que usa dynamo.js
  function check(cond, existing, input) {
    if (!cond) return true;
    const names = input.ExpressionAttributeNames ?? {};
    const vals = input.ExpressionAttributeValues ?? {};
    const attr = (n) => existing?.[names[n] ?? n];
    if (cond === 'attribute_exists(PK)') return !!existing;
    if (cond === 'attribute_not_exists(PK)') return !existing;
    if (cond === 'attribute_not_exists(PK) OR #exp < :now') return !existing || attr('#exp') < vals[':now'];
    if (cond === '#o = :o') return !!existing && attr('#o') === vals[':o'];
    throw new Error(`fakeDynamo: condición no soportada: ${cond}`);
  }

  // UpdateExpression "SET #d.#k0 = :v0, ... REMOVE #d.#k1, ..."
  function applyUpdate(item, input) {
    const names = input.ExpressionAttributeNames ?? {};
    const vals = input.ExpressionAttributeValues ?? {};
    const path = (p) => p.split('.').map((n) => names[n] ?? n);
    const m = input.UpdateExpression.match(/^(?:SET (.+?))?\s*(?:REMOVE (.+))?$/);
    if (!m) throw new Error(`fakeDynamo: UpdateExpression no soportada: ${input.UpdateExpression}`);
    for (const part of (m[1] ?? '').split(',').map((s) => s.trim()).filter(Boolean)) {
      const [lhs, rhs] = part.split('=').map((s) => s.trim());
      const [top, field] = path(lhs);
      if (!(rhs in vals)) throw new Error(`fakeDynamo: falta el valor ${rhs}`);
      if (typeof item[top] !== 'object' || item[top] === null) throw new Error('fakeDynamo: la ruta del documento no existe');
      item[top][field] = marshal(clone(vals[rhs]), lhs);
    }
    for (const part of (m[2] ?? '').split(',').map((s) => s.trim()).filter(Boolean)) {
      const [top, field] = path(part);
      if (item[top]) delete item[top][field];
    }
  }

  async function send(cmd) {
    calls++;
    await tick();
    const input = cmd.input;
    switch (cmd.constructor.name) {
      case 'GetCommand':
        return { Item: clone(items.get(k(input.Key.PK, input.Key.SK))) };
      case 'PutCommand': {
        const key = k(input.Item.PK, input.Item.SK);
        if (!check(input.ConditionExpression, items.get(key), input)) throw conditionError();
        items.set(key, marshal(clone(input.Item)));
        return {};
      }
      case 'UpdateCommand': {
        const key = k(input.Key.PK, input.Key.SK);
        const existing = items.get(key);
        if (!check(input.ConditionExpression, existing, input)) throw conditionError();
        const item = existing ? clone(existing) : { ...input.Key };
        applyUpdate(item, input);
        items.set(key, item);
        return {};
      }
      case 'DeleteCommand': {
        const key = k(input.Key.PK, input.Key.SK);
        if (!check(input.ConditionExpression, items.get(key), input)) throw conditionError();
        items.delete(key);
        return {};
      }
      case 'QueryCommand': {
        const v = input.ExpressionAttributeValues;
        const ok =
          input.KeyConditionExpression === 'PK = :pk AND begins_with(SK, :sk)' ||
          input.KeyConditionExpression === 'PK = :pk';
        if (!ok) throw new Error(`fakeDynamo: KeyCondition no soportada: ${input.KeyConditionExpression}`);
        if (v[':sk'] === '') throw new Error('ValidationException: begins_with con texto vacío');
        let rows = [...items.values()]
          .filter((i) => i.PK === v[':pk'] && (v[':sk'] === undefined || i.SK.startsWith(v[':sk'])))
          .sort((a, b) => (a.SK < b.SK ? -1 : a.SK > b.SK ? 1 : 0));
        if (input.ScanIndexForward === false) rows.reverse();
        if (input.ExclusiveStartKey) {
          const at = rows.findIndex((r) => r.SK === input.ExclusiveStartKey.SK);
          rows = rows.slice(at + 1);
        }
        const size = Math.min(pageSize, input.Limit ?? Infinity);
        const page = rows.slice(0, size);
        const more = rows.length > size;
        return { Items: page.map(clone), ...(more ? { LastEvaluatedKey: { PK: page.at(-1).PK, SK: page.at(-1).SK } } : {}) };
      }
      case 'BatchWriteCommand': {
        const [[, reqs]] = Object.entries(input.RequestItems);
        if (reqs.length > 25) throw new Error('ValidationException: BatchWrite de más de 25');
        for (const r of reqs) items.delete(k(r.DeleteRequest.Key.PK, r.DeleteRequest.Key.SK));
        return { UnprocessedItems: {} };
      }
      default:
        throw new Error(`fakeDynamo: comando no soportado: ${cmd.constructor.name}`);
    }
  }

  return {
    send,
    items,
    get calls() {
      return calls;
    },
  };
}
