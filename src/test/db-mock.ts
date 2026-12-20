import { vi } from "vitest";

/**
 * In-memory stand-in for `@/db`. No test ever connects to a real database.
 * Queue the rows each `db.select()` call should return, in call order.
 */
type Rows = unknown[];
type Chain = Record<string, unknown> & PromiseLike<Rows>;

const selectQueue: Rows[] = [];
export const updateCalls: { table: unknown; values: unknown }[] = [];

export function queueSelects(...results: Rows[]) {
  selectQueue.push(...results);
}

export function pendingSelects() {
  return selectQueue.length;
}

function makeChain(result: Rows): Chain {
  const chain = {} as Chain;
  for (const method of ["from", "where", "orderBy", "limit", "groupBy", "innerJoin", "leftJoin"]) chain[method] = () => chain;
  chain.then = ((resolve: (rows: Rows) => unknown, reject: (reason: unknown) => unknown) => Promise.resolve(result).then(resolve, reject)) as Chain["then"];
  return chain;
}

export const db = {
  select: vi.fn(() => makeChain(selectQueue.shift() ?? [])),
  update: vi.fn((table: unknown) => ({
    set: (values: unknown) => {
      updateCalls.push({ table, values });
      return { where: () => Promise.resolve([]) };
    },
  })),
  insert: vi.fn(() => ({ values: () => Promise.resolve([]) })),
  transaction: vi.fn(async (): Promise<unknown> => {
    throw new Error("db.transaction was not expected to run in this test");
  }),
};

export const pool = {};

export function resetDbMock() {
  selectQueue.length = 0;
  updateCalls.length = 0;
  db.select.mockClear();
  db.update.mockClear();
  db.insert.mockClear();
  db.transaction.mockReset();
  db.transaction.mockImplementation(async () => {
    throw new Error("db.transaction was not expected to run in this test");
  });
}
