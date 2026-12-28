const { test } = require('node:test');
const assert = require('node:assert/strict');
const ts = require('typescript');
const { readFileSync } = require('node:fs');

require.extensions['.ts'] = (mod, path) => {
  mod._compile(ts.transpileModule(readFileSync(path, 'utf8'), {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, esModuleInterop: true },
  }).outputText, path);
};
const sheets = require('../src/lib/sheets.ts');
const factory = require('../src/lib/factory.ts');
const { getWebImage } = require('../src/lib/web-images.ts');

function ticket(id, state, maintenance) {
  const row = Array(16).fill('');
  row[0] = id;
  row[2] = 'Máy A01';
  row[8] = row[9] = maintenance ? 'Bảo trì' : 'Không';
  row[15] = state;
  return row;
}
for (const [state, expected] of [['Chờ sửa', 'Bảo trì'], ['Đang sửa', 'Bảo trì'], ['Đã khắc phục', 'Rảnh']]) {
  test('scheduled service: ' + state, async t => {
    const data = {
      'Danh sách Máy': [[], ['1', 'Cụm A', 'Máy A01']],
      'Máy lỗi': [[], ticket('A01-BT-123', state, true)],
      'Cụm A': [[], ['A01-BT-123', 'Máy A01', '', '', '', '', '', '', 'Bảo trì']],
    };
    if (expected === 'Rảnh') data['Cụm A'].push(['done', 'Máy A01', '', '', '', '', '', '', 'Rảnh']);
    t.mock.method(sheets, 'batchGetTabs', async () => data);
    const snapshot = await factory.loadFactorySnapshot();
    const m = snapshot.machines.find(m => m.id === '1');
    assert.equal(m.status, expected);
    assert.equal(Boolean(m.openError), expected !== 'Rảnh');
    const stats = factory.computeDashboardStats(snapshot);
    assert.equal(stats.machineCounts.error, 0);
    assert.equal(stats.openErrorsCount, 0);
    assert.equal(stats.machineCounts.maintenance, expected === 'Rảnh' ? 0 : 1);
  });
}

test('real fault takes priority over scheduled service', async t => {
  t.mock.method(sheets, 'batchGetTabs', async () => ({
    'Danh sách Máy': [[], ['1', 'Cụm A', 'Máy A01']],
    'Máy lỗi': [[], ticket('fault', 'Chờ sửa', false), ticket('old', 'Chờ sửa', true)],
  }));
  const snapshot = await factory.loadFactorySnapshot();
  assert.equal(snapshot.machines[0].status, 'Lỗi');
  const stats = factory.computeDashboardStats(snapshot);
  assert.equal(stats.openErrorsCount, 1);
  assert.equal(stats.openMaintenanceCount, 1);
});

test('idle machine error and maintenance stay completely separated', async t => {
  const errRow = Array(16).fill('');
  errRow[0] = '24/12/26-A02-LOI-123';
  errRow[1] = 'Cụm A';
  errRow[2] = 'Máy A02';
  errRow[7] = 'Báo lỗi máy';
  errRow[8] = 'Lỗi máy';
  errRow[9] = 'Không';
  errRow[10] = 'Lỗi màn hình';
  errRow[15] = 'Chờ sửa';

  const maintRow = Array(16).fill('');
  maintRow[0] = '24/12/26-A01-BT-123';
  maintRow[1] = 'Cụm A';
  maintRow[2] = 'Máy A01';
  maintRow[7] = 'Bảo trì / Bảo dưỡng';
  maintRow[8] = 'Bảo trì';
  maintRow[9] = 'Bảo trì';
  maintRow[10] = 'Vệ sinh định kỳ';
  maintRow[15] = 'Chờ sửa';

  t.mock.method(sheets, 'batchGetTabs', async () => ({
    'Danh sách Máy': [[], ['1', 'Cụm A', 'Máy A01'], ['2', 'Cụm A', 'Máy A02']],
    'Máy lỗi': [[], maintRow, errRow],
    'Cụm A': [
      [],
      ['24/12/26-A01-BT-123', 'Máy A01', '', '', '', '', 'Bảo trì / Bảo dưỡng', 'Vệ sinh định kỳ', 'Bảo trì'],
      ['24/12/26-A02-LOI-123', 'Máy A02', '', '', '', '', 'Báo lỗi máy', 'Lỗi màn hình', 'Lỗi'],
    ],
  }));

  const snapshot = await factory.loadFactorySnapshot();
  const a01 = snapshot.machines.find(m => m.tenMay === 'Máy A01');
  const a02 = snapshot.machines.find(m => m.tenMay === 'Máy A02');
  assert.equal(a01.status, 'Bảo trì');
  assert.equal(a01.openError.isMaintenance, true);
  assert.equal(a02.status, 'Lỗi');
  assert.equal(a02.openError.isMaintenance, false);

  const stats = factory.computeDashboardStats(snapshot);
  assert.equal(stats.machineCounts.maintenance, 1);
  assert.equal(stats.machineCounts.error, 1);
  assert.equal(stats.openMaintenanceCount, 1);
  assert.equal(stats.openErrorsCount, 1);
});

test('report uses one fresh scoped read, no stale fallback', async t => {
  const read = t.mock.method(sheets, 'batchGetTabs', async tabs => Object.fromEntries(tabs.map(tab => [tab, []])));
  await factory.loadPrintErrorSnapshot('Cụm A');
  assert.equal(read.mock.callCount(), 1);
  assert.deepEqual(read.mock.calls[0].arguments, [
    ['Cụm A','Dự án','Máy lỗi','Phân bổ Cụm máy','Tài khoản Web','Tổ đội'], 'AB', true, false,
  ]);
});

test('concurrent photos share the ID index and only fetch selected rows', async t => {
  const read = t.mock.method(sheets, 'readSheetRanges', async ranges => {
    if (ranges[0].endsWith('A2:A')) return [[['one'],['two'],['three']]];
    return [['one'],['three']].map(([id]) => [[id,'','','data:image/jpeg;base64,YWJj']]);
  });
  const [one, again, three] = await Promise.all(['one','one','three'].map(getWebImage));
  assert.equal(one, again);
  assert.equal(three.buf.toString(), 'abc');
  assert.equal(read.mock.callCount(), 2);
  assert.deepEqual(read.mock.calls[1].arguments[0], ["'Kho Ảnh Web'!A2:D2","'Kho Ảnh Web'!A4:D4"]);
});

test('one atomic request, no replay after quota rejection', async t => {
  const { privateKey } = require('node:crypto').generateKeyPairSync('rsa', { modulusLength: 2048 });
  process.env.GOOGLE_SERVICE_ACCOUNT_JSON = JSON.stringify({
    client_email: 'test@example.invalid', private_key: privateKey.export({type:'pkcs8',format:'pem'}),
  });
  const writes = [];
  t.mock.method(global, 'fetch', async (url, init) => {
    if (url.endsWith('/token')) return Response.json({access_token:'mock'});
    if (url.includes('?fields=')) return Response.json({ sheets: [
      {properties:{title:'Cụm A',sheetId:0}}, {properties:{title:'Máy lỗi',sheetId:7}},
    ] });
    assert.ok(url.endsWith(':batchUpdate'));
    writes.push(JSON.parse(init.body).requests);
    return new Response('', {status:429});
  });
  await assert.rejects(sheets.commitSheetRows([
    {range:"'Cụm A'!I12",values:[['Lỗi']]},
    {range:"'Cụm A'!J12:K12",values:[['image','']]},
  ], [{tab:'Máy lỗi',row:['id', 3]}]), sheets.SheetsBusyError);
  assert.equal(writes.length, 1);
  assert.equal(writes[0].length, 3);
  assert.deepEqual(writes[0][0].updateCells.start, {sheetId:0,rowIndex:11,columnIndex:8});
  assert.equal(writes[0][2].appendCells.sheetId, 7);
});

test('only a missing optional team tab may be treated as empty', async t => {
  const { loadPostProcessTeams } = require('../src/lib/post-process.ts');
  const { privateKey } = require('node:crypto').generateKeyPairSync('rsa', { modulusLength: 2048 });
  process.env.GOOGLE_SERVICE_ACCOUNT_JSON = JSON.stringify({
    client_email: 'test@example.invalid', private_key: privateKey.export({type:'pkcs8',format:'pem'}),
  });
  let message = "Unable to parse range: 'Tổ Hậu kỳ'";
  t.mock.method(global, 'fetch', async url => {
    if (url.endsWith('/token')) return Response.json({access_token:'mock'});
    return Response.json({error:{message}}, {status:400});
  });
  assert.deepEqual(await loadPostProcessTeams(true), []);
  message = "Unable to parse range: 'Máy lỗi'";
  await assert.rejects(sheets.getTabRows('Máy lỗi', true), sheets.MissingSheetRangeError);
  message = 'Invalid argument';
  await assert.rejects(loadPostProcessTeams(true), /HTTP 400/);
  t.mock.method(sheets, 'getTabRows', async () => [[], ['team', 'Tổ 1', 'lead', '', 'a,b']]);
  assert.deepEqual(await loadPostProcessTeams(true), [
    {id:'team', name:'Tổ 1', leadId:'lead', memberIds:['a','b']},
  ]);
});

test('independent grant keeps management across all job changes', () => {
  const auth = require('../src/lib/auth.ts');
  const {buildUserTeamContext} = require('../src/lib/teams.ts');
  for (const title of auth.ROLE_OPTIONS) {
    const row = ['test-id','Minh',title,'','Hoạt động','','','','','Toàn quyền: test-id'];
    const role = auth.effectiveAccountRole(row);
    assert.ok(auth.isTopBossRole(role) && auth.isTechRole(role) && auth.isSlicerRole(role));
    const ctx = buildUserTeamContext({maNv:'test-id',tenNv:'Minh',vaiTro:title}, [[],row], []);
    assert.ok(ctx.isBoss && ctx.isManager && ctx.canCreateOrEditProject && ctx.canFillProjectFiles);
    assert.equal(ctx.allowedClusters,null);
    assert.equal(ctx.isPostProcessMember || ctx.isPostProcessHead || ctx.isPostProcessLead,false);
    assert.equal(row[2],title);
  }
});

test('no grant by name, copied cell, locked account or pending approval', () => {
  const auth = require('../src/lib/auth.ts');
  const {buildUserTeamContext} = require('../src/lib/teams.ts');
  const user = {maNv:'other',tenNv:'Minh',vaiTro:'Quản lý'};
  const row = ['other','Minh','Nhân viên vận hành','','Hoạt động','','','','','Toàn quyền: test-id'];
  assert.equal(buildUserTeamContext(user,[[],row],[]).isBoss,false);
  row[9]='Toàn quyền: other';
  for (const status of ['Đã khóa','Chờ duyệt','']) {
    row[4]=status;
    assert.equal(auth.effectiveAccountRole(row),'');
    const ctx=buildUserTeamContext(user,[[],row],[]);
    assert.ok(ctx.isLocked && !ctx.isBoss && !ctx.canCreateOrEditProject);
  }
});

test('AI fault classifier separates real workshop faults and learns from repair history', () => {
  const { classifyPrintFault, learnRulesFromErrorHistory } = require('../src/lib/error-classifier.ts');

  for (const desc of [
    'Lệch bước / Trượt bước',
    'gãy sp',
    'Hãy sp',
    'Bong bàn / Tuột mẫu',
    'Tách lớp',
    'Hết nhựa / Gãy sợi nhựa',
    'Mất điện / Đứng máy giữa chừng',
  ]) {
    const res = classifyPrintFault({ nhomLoi: 'Lỗi do máy', tinhTrangLoi: desc });
    assert.equal(res.needsHardwareRepair, false, `${desc} should be ready_to_print`);
    assert.equal(res.category, 'ready_to_print');
  }

  for (const desc of [
    'Gãy bánh răng đùn',
    'Kẹt nhựa cụm đùn',
    'Tắc đầu phun / Tắc nhựa',
    'Lỗi trục X / Y / Z',
    'Lỗi main extruder',
    'Lỗi màn',
    'Lệch bước / Trượt bước, tắc nhựa',
    'Lệch bước / Trượt bước / Mòn nhựa phần ren đùn',
  ]) {
    const res = classifyPrintFault({ nhomLoi: 'Lỗi do máy', tinhTrangLoi: desc });
    assert.equal(res.needsHardwareRepair, true, `${desc} should need hardware repair`);
    assert.equal(res.category, 'hardware_repair');
  }

  const learned = learnRulesFromErrorHistory([
    { moTaLoi: 'Hiện tượng rung bất thường X', bienPhapSua: 'Thay bánh răng extruder' },
    { moTaLoi: 'Mẫu xù đáy', bienPhapSua: 'Home all' },
    { moTaLoi: 'Mẫu xù đáy', bienPhapSua: 'Cân lại bàn' },
  ]);
  assert.equal(
    classifyPrintFault({ nhomLoi: 'Lỗi do máy', tinhTrangLoi: 'Hiện tượng rung bất thường X', learnedRules: learned }).needsHardwareRepair,
    true
  );
  assert.equal(
    classifyPrintFault({ nhomLoi: 'Lỗi do máy', tinhTrangLoi: 'Mẫu xù đáy', learnedRules: learned }).needsHardwareRepair,
    false
  );

  // Built-in safety rules must resist erroneous operator overrides
  const poisoned = new Map([
    ['tắc đầu phun tắc nhựa', { key: 'tắc đầu phun tắc nhựa', sampleText: 'Tắc đầu phun / Tắc nhựa', needsHardwareRepair: false, hardwareVotes: 0, resumeVotes: 5, source: 'operator', reason: 'wrong' }],
    ['tách lớp tách nhựa', { key: 'tách lớp tách nhựa', sampleText: 'Tách lớp / Tách nhựa', needsHardwareRepair: true, hardwareVotes: 5, resumeVotes: 0, source: 'operator', reason: 'wrong' }],
    ['mất điện đứng máy giữa chừng', { key: 'mất điện đứng máy giữa chừng', sampleText: 'Mất điện / Đứng máy giữa chừng', needsHardwareRepair: true, hardwareVotes: 5, resumeVotes: 0, source: 'operator', reason: 'wrong' }],
  ]);
  assert.equal(
    classifyPrintFault({ nhomLoi: 'Lỗi do máy', tinhTrangLoi: 'Tắc đầu phun / Tắc nhựa', learnedRules: poisoned }).needsHardwareRepair,
    true
  );
  assert.equal(
    classifyPrintFault({ nhomLoi: 'Lỗi do máy', tinhTrangLoi: 'Tách lớp / Tách nhựa', learnedRules: poisoned }).needsHardwareRepair,
    false
  );
  assert.equal(
    classifyPrintFault({ nhomLoi: 'Lỗi do máy', tinhTrangLoi: 'Mất điện / Đứng máy giữa chừng', learnedRules: poisoned }).needsHardwareRepair,
    false
  );
});

test('machine plastic mount history and dashboard plasticOverview aggregate accurately', async t => {
  const kvt = [
    ['Mã VT', 'Tên VT', 'Loại', 'ĐVT', 'Định mức', 'Đầu kỳ'],
    ['NHUA-1KG', 'Nhựa cuộn 1Kg', 'Nhựa', 'Kg', '100', '1000'],
    ['NHUA-3KG', 'Nhựa cuộn 3Kg', 'Nhựa', 'Kg', '50', '0'],
    ['LK-BEC-04', 'Béc 0.4', 'Linh kiện', 'Cái', '10', '20'],
  ];
  const bd = [
    ['ID', 'Ngày', 'Giờ', 'Loại phiếu', 'Mã VT', 'SL', '', '', 'Đối tượng', '', '', 'Người lập', 'Ảnh', 'Ghi chú'],
    ['1', '26/12/2026', '08:00', 'Nhập kho nhựa tổng', 'NHUA-1KG', '500', '', '', '', '', '', 'Admin', '', ''],
    ['2', '26/12/2026', '09:00', 'Xuất nhựa cho Dự án', 'NHUA-1KG', '200', '', '', 'Dự án X', '', '', 'Admin', '', ''],
    ['3', '26/12/2026', '10:00', 'Thu hồi / Hoàn trả', 'NHUA-1KG', '20', '', '', 'Dự án X', '', '', 'Admin', '', ''],
    ['4', '26/12/2026', '10:15', 'Xuất linh kiện', 'LK-BEC-04', '5', '', '', 'Cụm A', '', '', 'Admin', '', ''],
    ['5', '26/12/2026', '11:00', 'Lấy nhựa lắp máy', '', '1', '', '', 'Dự án X', '', '', 'NV A', '', 'Máy A01 | Tượng 1'],
    ['6', '27/12/2026', '07:30', 'Lấy nhựa lắp máy', '', '3', '', '', 'Dự án X', '', '', 'NV B', '', 'a01 | Tượng 2'],
  ];
  const cumA = [
    ['ID', 'Tên máy', 'Ngày', 'Giờ', 'Ca', 'NV', 'Dự án', 'Tên file', 'Trạng thái', 'Ảnh mẫu', 'Ảnh BB', 'Ảnh mẫu2', 'Ảnh BB2', 'KL Tổng'],
    ['r1', 'Máy A01', '26/12/2026', '12:00', 'Sáng', 'NV A', 'Dự án X', 'f1.gcode', 'Hoàn thành', '', '', '', '', '50000'],
  ];
  const proj = [
    ['Dự án', 'Cụm CT', 'Tên file', 'Trạng thái'],
    ['Dự án X', 'Tượng 1', 'f1.gcode', 'Hoàn thành'],
  ];

  t.mock.method(sheets, 'batchGetTabs', async () => ({
    'Danh sách Máy': [[], ['1', 'Cụm A', 'Máy A01']],
    'Kho vật tư': kvt,
    'Biến động Kho': bd,
    'Cụm A': cumA,
    'Dự án': proj,
  }));

  const snapshot = await factory.loadFactorySnapshot();
  const a01 = snapshot.machines.find(m => m.qrCode === 'A01');
  assert.equal(a01.totalPlasticMounts, 2);
  assert.equal(a01.totalPlasticMountedKg, 4);
  assert.equal(a01.recentPlasticMounts.length, 2);
  assert.equal(a01.recentPlasticMounts[0].id, '6');
  assert.equal(a01.recentPlasticMounts[0].soKg, 3);
  assert.equal(a01.recentPlasticMounts[0].cumChiTiet, 'Tượng 2');

  const stats = factory.computeDashboardStats(snapshot);
  // NHUA-1KG: 1000 + 500 - 200 + 20 = 1320 (LK-BEC-04 excluded)
  assert.equal(stats.plasticOverview.warehouseRemainingKg, 1320);
  // Issued to projects: 200 - 20 = 180; weighed used: 50 kg
  assert.equal(stats.plasticOverview.totalIssuedToProjectsKg, 180);
  assert.equal(stats.plasticOverview.totalWeighedUsedKg, 50);
  assert.equal(stats.plasticOverview.projectsRemainingKg, 130);
  assert.equal(stats.plasticOverview.factoryTotalRemainingKg, 1450);
  assert.equal(stats.plasticOverview.totalWarehouseSupplyKg, 1500);
  assert.equal(stats.plasticOverview.totalMountedKg, 4);
  assert.equal(stats.plasticOverview.warehouseItems.some(i => i.maVt === 'LK-BEC-04'), false);
});

test('when plastic stock and project allocations are 0, remaining totals stay 0 even with historical runs', async t => {
  const kvt = [
    ['Mã VT', 'Tên VT', 'Loại', 'ĐVT', 'Định mức', 'Đầu kỳ'],
    ['NHUA-1KG', 'Nhựa cuộn 1Kg', 'Nhựa', 'Kg', '100', '0'],
  ];
  const bd = [
    ['ID', 'Ngày', 'Giờ', 'Loại phiếu', 'Mã VT', 'SL', '', '', 'Đối tượng', '', '', 'Người lập', 'Ảnh', 'Ghi chú'],
    ['1', '26/12/2026', '11:00', 'Lấy nhựa lắp máy', '', '1', '', '', 'Dự án X', '', '', 'NV A', '', 'Máy A01 | Tượng 1'],
  ];
  const cumA = [
    ['ID', 'Tên máy', 'Ngày', 'Giờ', 'Ca', 'NV', 'Dự án', 'Tên file', 'Trạng thái', 'Ảnh mẫu', 'Ảnh BB', 'Ảnh mẫu2', 'Ảnh BB2', 'KL Tổng'],
    ['r1', 'Máy A01', '26/12/2026', '12:00', 'Sáng', 'NV A', 'Dự án X', 'f1.gcode', 'Hoàn thành', '', '', '', '', '50000'],
  ];
  const proj = [
    ['Dự án', 'Cụm CT', 'Tên file', 'Trạng thái'],
    ['Dự án X', 'Tượng 1', 'f1.gcode', 'Hoàn thành'],
  ];

  t.mock.method(sheets, 'batchGetTabs', async () => ({
    'Danh sách Máy': [[], ['1', 'Cụm A', 'Máy A01']],
    'Kho vật tư': kvt,
    'Biến động Kho': bd,
    'Cụm A': cumA,
    'Dự án': proj,
  }));

  const snapshot = await factory.loadFactorySnapshot();
  const a01 = snapshot.machines.find(m => m.qrCode === 'A01');
  assert.equal(a01.totalPlasticMounts, 1);
  assert.equal(a01.totalPlasticMountedKg, 1);

  const stats = factory.computeDashboardStats(snapshot);
  assert.equal(stats.plasticOverview.warehouseRemainingKg, 0);
  assert.equal(stats.plasticOverview.projectsRemainingKg, 0);
  assert.equal(stats.plasticOverview.factoryTotalRemainingKg, 0);
  assert.equal(stats.plasticOverview.totalIssuedToProjectsKg, 0);
  assert.equal(stats.plasticOverview.totalWeighedUsedKg, 50);
  assert.equal(stats.projects[0].nhuaCapKg, 0);
  assert.equal(stats.projects[0].nhuaConKg, 0);
  assert.equal(stats.projects[0].clusters[0].nhuaConThuaKg, 0);
});
