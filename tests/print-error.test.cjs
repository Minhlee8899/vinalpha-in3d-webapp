const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { test } = require('node:test');
const { runInNewContext } = require('node:vm');
const ts = require('typescript');

const source = readFileSync(new URL('../src/app/api/print/error/route.ts',
  require('node:url').pathToFileURL(__filename)), 'utf8');
const { outputText } = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
});

function harness({ initialState = 'Đang in', allow = true } = {}) {
  const run = {
    tab: 'Cụm A', id: 'test-run', rowNum: 12, tenMay: 'A01',
    duAn: 'TEST', cumChiTiet: 'A', tenFile: 'piece', trangThai: initialState,
  };
  const calls = { loads: [], appends: [], batches: [], alerts: [], audits: [] };
  const hooks = { beforeLoad: async () => {}, beforeWrite: async () => {} };
  const notify = (type) => async () => {
    calls.alerts.push(type);
    return { ok: true };
  };
  const modules = {
    'next/server': { NextResponse: { json: (body, options) => Response.json(body, options) } },
    '@/lib/auth': { getCurrentUser: () => ({ tenNv: 'Test operator', maNv: 'test' }) },
    '@/lib/constants': { ERROR_GROUPS: ['Lỗi do máy', 'Lỗi do file'], validateErrorDescription: () => null },
    '@/lib/factory': {
      CLUSTER_TABS: ['Cụm A'],
      loadFactorySnapshot: async (...args) => {
        calls.loads.push(args);
        await hooks.beforeLoad();
        return { runs: [{ ...run }], data: {}, errorRows: [], projectRows: [] };
      },
      parseAllocationRows: () => [],
    },
    '@/lib/sheets': {
      appendRow: async (...args) => { calls.appends.push(args); },
      batchUpdateCells: async (updates) => {
        await hooks.beforeWrite();
        calls.batches.push(updates);
        const update = updates.find((u) => u.range === "'Cụm A'!I12");
        assert.ok(update, 'save includes the status transition');
        run.trangThai = update.values[0][0];
      },
      appendAuditLog: async (...args) => { calls.audits.push(args); },
      getVnNowParts: () => ({ dateTimeStr: '14/12/2026 15:16:00' }),
    },
    '@/lib/teams': {
      canUserAccessCluster: () => ({ ok: true }),
      canUserOperateStatue: () => ({ ok: allow, error: 'Không có quyền' }),
      loadLiveUserTeamContext: async () => ({ ctx: {} }),
    },
    '@/lib/telegram': {
      notifyFileErrorDrop: notify('file-drop'),
      notifyFileNeedCut: notify('file-cut'),
      notifyMachineError: notify('machine'),
    },
  };

  const exports = {};
  runInNewContext(outputText, {
    exports,
    console: { warn() {} },
    require(name) {
      assert.ok(Object.hasOwn(modules, name), `Unexpected dependency: ${name}`);
      return modules[name];
    },
  });

  function submit(patch = {}) {
    return exports.POST({
      json: async () => ({
        tab: run.tab,
        runId: run.id,
        nhomLoi: 'Lỗi do máy',
        tinhTrangLoi: 'Sự cố kiểm thử',
        phuongAn: 'Bỏ',
        klLoiGram: 30,
        anhMau: 'test-photo',
        anhBienBan: 'test-evidence',
        ...patch,
      }),
    });
  }

  return { submit, calls, hooks };
}

test('fresh report saves and sends; repeating it does not write or send again', async () => {
  const { submit, calls } = harness();
  assert.equal((await submit()).status, 200);
  const repeated = await submit();
  assert.equal(repeated.status, 409);
  assert.equal((await repeated.json()).code, 'ERROR_ALREADY_REPORTED');
  assert.deepEqual(calls.alerts, ['machine']);
  assert.equal(calls.batches.length, 1);
  assert.equal(calls.appends.length, 1);
  assert.equal(calls.audits.length, 1);
  assert.equal(calls.loads.length, 2);
  for (const [bypass, tabs, options] of calls.loads) {
    assert.equal(bypass, true);
    assert.equal(tabs.length, 0);
    assert.equal(options.allowStale, false);
  }
});

test('same report submitted concurrently is not processed twice', async () => {
  const { submit, calls, hooks } = harness();
  let signalEntered;
  let release;
  const entered = new Promise((resolve) => { signalEntered = resolve; });
  hooks.beforeLoad = () => new Promise((resolve) => {
    release = resolve;
    signalEntered();
  });
  const first = submit();
  await entered;
  try {
    const second = await submit();
    assert.equal(second.status, 409);
    assert.equal((await second.json()).code, 'ERROR_REPORT_IN_PROGRESS');
  } finally {
    release();
  }
  assert.equal((await first).status, 200);
  assert.deepEqual(calls.alerts, ['machine']);
  assert.equal(calls.batches.length, 1);
});

test('an in-print machine error requiring a cut still notifies both intended channels', async () => {
  const { submit, calls } = harness();
  assert.equal((await submit({ phuongAn: 'Cắt', chieuCaoCat: 80 })).status, 200);
  assert.deepEqual(calls.alerts, ['machine', 'file-cut']);
  assert.equal(calls.appends.length, 3);
});

test('a completed run is not overwritten or sent to Telegram', async () => {
  const { submit, calls } = harness({ initialState: 'Chờ bàn giao' });
  const response = await submit();
  assert.equal(response.status, 409);
  assert.equal((await response.json()).code, 'PRINT_RUN_NOT_ACTIVE');
  assert.equal(calls.batches.length, 0);
  assert.equal(calls.appends.length, 0);
  assert.deepEqual(calls.alerts, []);
});

test('no permission still returns 403 before reporting a prior state', async () => {
  const { submit, calls } = harness({ initialState: 'Lỗi', allow: false });
  assert.equal((await submit()).status, 403);
  assert.equal(calls.batches.length, 0);
  assert.deepEqual(calls.alerts, []);
});

test('a failed fresh read sends nothing and the next request can proceed', async () => {
  const { submit, calls, hooks } = harness();
  hooks.beforeLoad = async () => { throw new Error('Mocked Sheets error'); };
  assert.equal((await submit()).status, 500);
  assert.equal(calls.batches.length, 0);
  assert.deepEqual(calls.alerts, []);
  hooks.beforeLoad = async () => {};
  assert.equal((await submit()).status, 200);
  assert.deepEqual(calls.alerts, ['machine']);
});

test('an unsuccessful write does not send an alert', async () => {
  const { submit, calls, hooks } = harness();
  hooks.beforeWrite = async () => { throw new Error('Mocked write error'); };
  assert.equal((await submit({ nhomLoi: 'Lỗi do file' })).status, 500);
  assert.equal(calls.audits.length, 0);
  assert.deepEqual(calls.alerts, []);
});
