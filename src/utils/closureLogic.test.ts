import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FO_COLOR_SEQUENCE,
  getConnectionIndicators,
  indicatorsToConnectionType,
} from './foColors';
import { generateTechnicalTextReport } from './reportGenerator';
import {
  detectImportConflicts,
  parseBackupJson,
  syncCoreRows,
  validateClosureForm,
} from './closureValidation';
import { buildClosureWorkbook } from './excelExport';
import { formatFileSizeKb, validateLocationAttachmentData } from './imageUpload';
import {
  buildTelegramPhotoCaption,
  isValidTelegramBotToken,
  isValidTelegramChatId,
  mapTelegramApiError,
  redactTelegramToken,
  splitTelegramMessage,
} from './telegramFormat';
import { classifyServiceKind, validateTxPowerLogic } from './txPowerValidation';
import type { ClosureRecord, CoreConnectionRecord } from '../types/closure';

test('FO 12-color standard matches exact Indonesian sequence', () => {
  assert.deepEqual(
    FO_COLOR_SEQUENCE.map((c) => c.name),
    [
      'Biru',
      'Orange',
      'Hijau',
      'Coklat',
      'Abu-abu',
      'Putih',
      'Merah',
      'Hitam',
      'Kuning',
      'Ungu',
      'Pink',
      'Toska',
    ],
  );
});

test('TX, RX, MIDI, and NONE connection indicator rules', () => {
  assert.deepEqual(getConnectionIndicators('TX'), { sideA: true, sideB: false });
  assert.deepEqual(getConnectionIndicators('RX'), { sideA: false, sideB: true });
  assert.deepEqual(getConnectionIndicators('MIDI'), { sideA: true, sideB: true });
  assert.deepEqual(getConnectionIndicators('NONE'), { sideA: false, sideB: false });
  assert.equal(indicatorsToConnectionType(true, false), 'TX');
  assert.equal(indicatorsToConnectionType(false, true), 'RX');
  assert.equal(indicatorsToConnectionType(true, true), 'MIDI');
  assert.equal(indicatorsToConnectionType(false, false), 'NONE');
});

test('generateTechnicalTextReport matches Section 7 reference and handles differing tubes losslessly', () => {
  const closure = {
    area: 'Siduk - N Sandai',
    location: 'KM 1.5 Dari N Sandai / KM 56.6 Dari Siduk',
    coordinate: '',
    sideA: 'SIDUK',
    sideB: 'N SANDAI',
  };

  const cores: CoreConnectionRecord[] = [
    {
      id: 'core_1',
      closureId: 'cl_1',
      ownerId: 'u_1',
      coreNumber: 1,
      connectionType: 'TX',
      tubeA: 'Orange',
      coreA: 'Biru',
      tubeB: 'Orange',
      coreB: 'Biru',
      serviceDescription: 'DWDM',
      updatedAt: '2026-01-01T00:00:00Z',
    },
    {
      id: 'core_2',
      closureId: 'cl_1',
      ownerId: 'u_1',
      coreNumber: 2,
      connectionType: 'RX',
      tubeA: 'Orange',
      coreA: 'Coklat',
      tubeB: 'Orange',
      coreB: 'Coklat',
      serviceDescription: 'XL',
      updatedAt: '2026-01-01T00:00:00Z',
    },
    {
      id: 'core_3',
      closureId: 'cl_1',
      ownerId: 'u_1',
      coreNumber: 3,
      connectionType: 'TX',
      tubeA: 'Abu-abu',
      coreA: 'Hijau',
      tubeB: 'Abu-abu',
      coreB: 'Hijau',
      serviceDescription: 'METRO',
      updatedAt: '2026-01-01T00:00:00Z',
    },
  ];

  const report = generateTechnicalTextReport(closure, cores);
  assert.equal(
    report,
    [
      'SIDUK - N SANDAI',
      '',
      'KM 1.5 Dari N Sandai / KM 56.6 Dari Siduk',
      '',
      'Tikor: Not entered',
      '',
      'Tube Orange',
      '1. Biru 🟢 - Biru (DWDM)',
      '2. Coklat - Coklat 🟢 (XL)',
      '',
      'Tube Abu-Abu',
      '3. Hijau 🟢 - Hijau (METRO)',
    ].join('\n'),
  );

  // Differing tube colors + MIDI + missing service description
  const crossTubeCores: CoreConnectionRecord[] = [
    {
      id: 'core_4',
      closureId: 'cl_1',
      ownerId: 'u_1',
      coreNumber: 4,
      connectionType: 'MIDI',
      tubeA: 'Biru',
      coreA: 'Merah',
      tubeB: 'Hijau',
      coreB: 'Kuning',
      serviceDescription: '',
      updatedAt: '2026-01-01T00:00:00Z',
    },
  ];

  const crossReport = generateTechnicalTextReport(
    { ...closure, coordinate: '-1.2345, 110.6789' },
    crossTubeCores,
  );
  assert.ok(crossReport.includes('Tikor: -1.2345, 110.6789'));
  assert.ok(crossReport.includes('Tube Biru (SIDUK) → Tube Hijau (N SANDAI)'));
  assert.ok(crossReport.includes('4. Merah 🟢 - Kuning 🟢'));
  assert.ok(!crossReport.includes('()'));
});

test('syncCoreRows preserves existing core edits and adjusts row count', () => {
  const initial = syncCoreRows([], 3, 'cl_1', 'u_1');
  assert.equal(initial.length, 3);
  initial[1].serviceDescription = 'BACKBONE';
  initial[1].connectionType = 'MIDI';

  const expanded = syncCoreRows(initial, 5, 'cl_1', 'u_1');
  assert.equal(expanded.length, 5);
  assert.equal(expanded[1].serviceDescription, 'BACKBONE');
  assert.equal(expanded[1].connectionType, 'MIDI');
  assert.equal(expanded[4].coreNumber, 5);

  const shrunk = syncCoreRows(expanded, 2, 'cl_1', 'u_1');
  assert.equal(shrunk.length, 2);
  assert.equal(shrunk[1].serviceDescription, 'BACKBONE');
});

test('validateClosureForm rejects empty required fields without silent fallback', () => {
  const errors = validateClosureForm({
    area: ' ',
    location: '',
    coordinate: '',
    sideA: 'SIDUK',
    sideB: '',
    activeCoreCount: 0,
  });
  assert.ok(errors.area);
  assert.ok(errors.location);
  assert.ok(errors.sideB);
  assert.ok(errors.activeCoreCount);
  assert.equal(errors.sideA, undefined);
  assert.equal(errors.coordinate, undefined);
});

test('buildClosureWorkbook generates ExcelJS workbook with expected headers, colors, and TX dots', async () => {
  const wb = await buildClosureWorkbook(
    {
      area: 'Siduk - N Sandai',
      location: 'KM 1.5 Dari N Sandai',
      coordinate: '',
      sideA: 'SIDUK',
      sideB: 'N SANDAI',
    },
    [
      {
        id: 'core_1',
        closureId: 'cl_1',
        ownerId: 'u_1',
        coreNumber: 1,
        connectionType: 'MIDI',
        tubeA: 'Orange',
        coreA: 'Biru',
        tubeB: 'Hijau',
        coreB: 'Putih',
        serviceDescription: 'DWDM',
        updatedAt: '2026-01-01T00:00:00Z',
      },
    ],
  );

  const sheet = wb.getWorksheet('Splice Documentation');
  assert.ok(sheet);
  assert.equal(sheet.getCell('A1').value, 'AREA : SIDUK - N SANDAI');
  assert.equal(sheet.getCell('A3').value, 'TIKOR : Not entered');
  assert.equal(sheet.getCell('B4').value, 'SIDE A : SIDUK');
  assert.equal(sheet.getCell('E4').value, 'SIDE B : N SANDAI');
  assert.equal(sheet.getCell('B5').value, 'TX');
  assert.equal(sheet.getCell('C5').value, 'TUBE A');
  assert.equal(sheet.getCell('D5').value, 'SPLICE CORE A');
  assert.equal(sheet.getCell('E5').value, 'SPLICE CORE B');
  assert.equal(sheet.getCell('F5').value, 'TUBE B');
  assert.equal(sheet.getCell('G5').value, 'TX');
  assert.equal(sheet.getCell('B6').value, '●');
  assert.equal(sheet.getCell('G6').value, '●');
  assert.equal(sheet.getCell('C6').value, 'ORANGE');
  assert.equal(sheet.getCell('H6').value, 'DWDM');
});

test('parseBackupJson and detectImportConflicts protect existing records', () => {
  const backupJson = JSON.stringify({
    app: 'FO Closure Manager',
    version: 1,
    exportedAt: '2026-11-24T00:00:00Z',
    records: [
      {
        closure: {
          id: 'cl_existing',
          ownerId: 'u_1',
          area: 'Area A',
          location: 'KM 1',
          coordinate: '',
          sideA: 'A',
          sideB: 'B',
          activeCoreCount: 1,
          createdAt: '2026-11-24T00:00:00Z',
          updatedAt: '2026-11-24T00:00:00Z',
        },
        cores: [
          {
            id: 'core_1',
            closureId: 'cl_existing',
            ownerId: 'u_1',
            coreNumber: 1,
            connectionType: 'TX',
            tubeA: 'Biru',
            coreA: 'Biru',
            tubeB: 'Biru',
            coreB: 'Biru',
            serviceDescription: 'METRO',
            updatedAt: '2026-11-24T00:00:00Z',
          },
        ],
      },
      {
        closure: {
          id: 'cl_new',
          ownerId: 'u_1',
          area: 'Area B',
          location: 'KM 2',
          coordinate: '',
          sideA: 'C',
          sideB: 'D',
          activeCoreCount: 1,
          createdAt: '2026-11-24T00:00:00Z',
          updatedAt: '2026-11-24T00:00:00Z',
        },
        cores: [
          {
            id: 'core_1',
            closureId: 'cl_new',
            ownerId: 'u_1',
            coreNumber: 1,
            connectionType: 'RX',
            tubeA: 'Orange',
            coreA: 'Orange',
            tubeB: 'Orange',
            coreB: 'Orange',
            serviceDescription: 'XL',
            updatedAt: '2026-11-24T00:00:00Z',
          },
        ],
      },
    ],
  });

  const parsed = parseBackupJson(backupJson);
  assert.equal(parsed.valid, true);
  assert.equal(parsed.entries.length, 2);

  const existingClosures: ClosureRecord[] = [
    {
      id: 'cl_existing',
      ownerId: 'u_1',
      area: 'Area A Old',
      location: 'KM 1',
      coordinate: '',
      sideA: 'A',
      sideB: 'B',
      activeCoreCount: 1,
      createdAt: '2026-11-24T00:00:00Z',
      updatedAt: '2026-11-24T00:00:00Z',
    },
  ];

  const conflicts = detectImportConflicts(existingClosures, parsed.entries);
  assert.equal(conflicts.conflictingEntries.length, 1);
  assert.equal(conflicts.newEntries.length, 1);
  assert.equal(conflicts.newEntries[0].closure.id, 'cl_new');
});

test('validateLocationAttachmentData and parseBackupJson handle optional locationPhoto safely', () => {
  const validPhoto = {
    id: 'location_photo',
    closureId: 'cl_photo',
    ownerId: 'u_1',
    fileName: 'tiang-km1.jpg',
    mimeType: 'image/jpeg',
    dataUrl: 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/',
    sizeBytes: 4096,
    updatedAt: '2026-11-25T00:00:00Z',
  };

  assert.equal(validateLocationAttachmentData(validPhoto), true);
  assert.equal(formatFileSizeKb(4096), '4 KB');
  assert.equal(
    validateLocationAttachmentData({ ...validPhoto, mimeType: 'image/svg+xml' }),
    false,
  );
  assert.equal(
    validateLocationAttachmentData({ ...validPhoto, dataUrl: 'https://example.com/bad.jpg' }),
    false,
  );

  const backupWithPhoto = JSON.stringify({
    app: 'FO Closure Manager',
    version: 1,
    exportedAt: '2026-11-25T00:00:00Z',
    records: [
      {
        closure: {
          id: 'cl_photo',
          ownerId: 'u_1',
          area: 'Area Foto',
          location: 'KM 10',
          coordinate: '',
          sideA: 'A',
          sideB: 'B',
          activeCoreCount: 1,
          createdAt: '2026-11-25T00:00:00Z',
          updatedAt: '2026-11-25T00:00:00Z',
        },
        cores: [
          {
            id: 'core_1',
            closureId: 'cl_photo',
            ownerId: 'u_1',
            coreNumber: 1,
            connectionType: 'TX',
            tubeA: 'Biru',
            coreA: 'Biru',
            tubeB: 'Biru',
            coreB: 'Biru',
            serviceDescription: 'DWDM',
            updatedAt: '2026-11-25T00:00:00Z',
          },
        ],
        locationPhoto: validPhoto,
      },
    ],
  });

  const parsed = parseBackupJson(backupWithPhoto);
  assert.equal(parsed.valid, true);
  assert.equal(parsed.entries[0].locationPhoto?.fileName, 'tiang-km1.jpg');
});

test('Telegram Chat ID validation and message splitting preserve line boundaries', () => {
  assert.equal(isValidTelegramChatId('123456789'), true);
  assert.equal(isValidTelegramChatId('-1001234567890'), true);
  assert.equal(isValidTelegramChatId('@fo_closure_channel'), true);
  assert.equal(isValidTelegramChatId(''), false);
  assert.equal(isValidTelegramChatId('abc'), false);
  assert.equal(isValidTelegramChatId('123/sendMessage'), false);

  const lines = Array.from({ length: 150 }, (_, idx) => `${idx + 1}. Biru 🟢 - Biru (DWDM-LINK-${idx + 1})`);
  const longReport = `SIDUK - N SANDAI\n\n${lines.join('\n')}`;
  const chunks = splitTelegramMessage(longReport, 500);
  assert.ok(chunks.length > 1);
  for (const chunk of chunks) {
    assert.ok(chunk.length <= 500);
  }
  assert.equal(chunks.join('\n'), longReport);

  const caption = buildTelegramPhotoCaption('Siduk - N Sandai', 'KM 1.5 Dari N Sandai');
  assert.ok(caption.includes('Siduk - N Sandai'));
  assert.ok(caption.length <= 1024);

  assert.equal(isValidTelegramBotToken('123456789:AAH_sampleBotToken1234567890'), true);
  assert.equal(isValidTelegramBotToken('invalid-token'), false);
  assert.equal(
    redactTelegramToken('Error calling bot123456:SECRET_XYZ/getMe', '123456:SECRET_XYZ'),
    'Error calling bot[REDACTED]/getMe',
  );
  assert.ok(mapTelegramApiError('Unauthorized').includes('Token Bot Telegram tidak valid'));
});

test('validateTxPowerLogic enforces DWDM/METRO/XL pairing per ID Jalur and MIDI dual power', () => {
  const closure = {
    area: 'Siduk - N Sandai',
    location: 'KM 1.5 Dari N Sandai',
    sideA: 'SIDUK',
    sideB: 'N SANDAI',
  };

  assert.equal(classifyServiceKind('DWDM').kind, 'PAIRED');
  assert.equal(classifyServiceKind('METRO 10G').kind, 'PAIRED');
  assert.equal(classifyServiceKind('XL').kind, 'PAIRED');
  assert.equal(classifyServiceKind('MIDI').kind, 'MIDI');

  // 1. Multiple independent DWDM & XL pairs + 1 MIDI core -> VALID
  const validCores: CoreConnectionRecord[] = [
    {
      id: 'core_1',
      closureId: 'cl_1',
      ownerId: 'u_1',
      coreNumber: 1,
      connectionType: 'TX',
      tubeA: 'Biru',
      coreA: 'Biru',
      tubeB: 'Biru',
      coreB: 'Biru',
      serviceDescription: 'DWDM',
      servicePairId: 'DWDM-1',
      updatedAt: '2026-12-04T00:00:00Z',
    },
    {
      id: 'core_2',
      closureId: 'cl_1',
      ownerId: 'u_1',
      coreNumber: 2,
      connectionType: 'RX',
      tubeA: 'Biru',
      coreA: 'Orange',
      tubeB: 'Biru',
      coreB: 'Orange',
      serviceDescription: 'DWDM',
      servicePairId: 'DWDM-1',
      updatedAt: '2026-12-04T00:00:00Z',
    },
    {
      id: 'core_3',
      closureId: 'cl_1',
      ownerId: 'u_1',
      coreNumber: 3,
      connectionType: 'TX',
      tubeA: 'Biru',
      coreA: 'Hijau',
      tubeB: 'Biru',
      coreB: 'Hijau',
      serviceDescription: 'DWDM',
      servicePairId: 'DWDM-2',
      updatedAt: '2026-12-04T00:00:00Z',
    },
    {
      id: 'core_4',
      closureId: 'cl_1',
      ownerId: 'u_1',
      coreNumber: 4,
      connectionType: 'RX',
      tubeA: 'Biru',
      coreA: 'Coklat',
      tubeB: 'Biru',
      coreB: 'Coklat',
      serviceDescription: 'DWDM',
      servicePairId: 'DWDM-2',
      updatedAt: '2026-12-04T00:00:00Z',
    },
    {
      id: 'core_5',
      closureId: 'cl_1',
      ownerId: 'u_1',
      coreNumber: 5,
      connectionType: 'MIDI',
      tubeA: 'Abu-abu',
      coreA: 'Orange',
      tubeB: 'Abu-abu',
      coreB: 'Orange',
      serviceDescription: 'MIDI',
      servicePairId: '',
      updatedAt: '2026-12-04T00:00:00Z',
    },
  ];

  const validSummary = validateTxPowerLogic(closure, validCores);
  assert.equal(validSummary.status, 'VALID');
  assert.equal(validSummary.headline, 'Konfigurasi TX valid.');
  assert.equal(validSummary.issues.length, 0);

  // 2. Duplicate TX Site A on DWDM-1 -> ERROR: TX DOUBLE / KELIRU
  const doubleTxCores = validCores.map((c) =>
    c.coreNumber === 2 ? { ...c, connectionType: 'TX' as const } : c,
  );
  const errorSummary = validateTxPowerLogic(closure, doubleTxCores);
  assert.equal(errorSummary.status, 'ERROR');
  assert.equal(errorSummary.headline, 'TX DOUBLE / KELIRU. Coba cek ulang data.');
  assert.equal(errorSummary.errorCount, 2);
  assert.equal(errorSummary.issues[0].area, 'Siduk - N Sandai');
  assert.equal(errorSummary.issues[0].location, 'KM 1.5 Dari N Sandai');
  assert.equal(errorSummary.issues[0].tubeLabel, 'Biru');
  assert.equal(errorSummary.issues[0].servicePairId, 'DWDM-1');
  assert.equal(errorSummary.issues[0].txSiteA, true);
  assert.equal(errorSummary.issues[0].txSiteB, false);

  // 3. Paired service without ID Jalur must NOT globally merge with another unlabelled DWDM row
  const noPairIdCores: CoreConnectionRecord[] = [
    { ...validCores[0], connectionType: 'TX', servicePairId: '' },
    { ...validCores[1], connectionType: 'TX', servicePairId: '' },
  ];
  const noPairIdSummary = validateTxPowerLogic(closure, noPairIdCores);
  assert.equal(noPairIdSummary.status, 'INCOMPLETE');
  assert.equal(noPairIdSummary.errorCount, 0);
  assert.ok(noPairIdSummary.issues.every((i) => i.code === 'PAIR_ID_MISSING'));

  // 4. MIDI specific warnings
  const midiOnlyA = validateTxPowerLogic(closure, [
    { ...validCores[4], connectionType: 'TX' },
  ]);
  assert.equal(midiOnlyA.status, 'INCOMPLETE');
  assert.equal(midiOnlyA.issues[0].message, 'WARNING: POWER SITE B BELUM ADA.');

  const midiOnlyB = validateTxPowerLogic(closure, [
    { ...validCores[4], connectionType: 'RX' },
  ]);
  assert.equal(midiOnlyB.status, 'INCOMPLETE');
  assert.equal(midiOnlyB.issues[0].message, 'WARNING: POWER SITE A BELUM ADA.');

  const midiNone = validateTxPowerLogic(closure, [
    { ...validCores[4], connectionType: 'NONE' },
  ]);
  assert.equal(midiNone.status, 'INCOMPLETE');
  assert.equal(midiNone.issues[0].message, 'WARNING: POWER BELUM DIISI.');
});

test('Tim Serpo & Area catalog provides Ketapang presets, merges custom areas without case duplicates, and derives sides', async () => {
  const {
    DEFAULT_TIM_SERPO_AREAS,
    buildTimSerpoDirectory,
    deriveSidesFromArea,
    getAreaOptionsForTimSerpo,
    groupClosuresByTimSerpo,
    normalizeAreaName,
  } = await import('./areaCatalog');

  assert.deepEqual(DEFAULT_TIM_SERPO_AREAS.Ketapang, [
    'Pesaguan - Kendawangan',
    'Ketapang - Pesaguan',
    'Siduk - N Sandai',
    'Ketapang - Siduk',
  ]);

  assert.equal(normalizeAreaName('  Pesaguan   -   Kendawangan '), 'Pesaguan - Kendawangan');
  assert.deepEqual(deriveSidesFromArea('Pesaguan - Kendawangan'), {
    sideA: 'PESAGUAN',
    sideB: 'KENDAWANGAN',
  });
  assert.deepEqual(deriveSidesFromArea('Siduk - N Sandai'), {
    sideA: 'SIDUK',
    sideB: 'N SANDAI',
  });

  const savedClosures: ClosureRecord[] = [
    {
      id: 'c1',
      ownerId: 'u_1',
      timSerpo: 'ketapang',
      area: 'pesaguan  -  kendawangan',
      location: 'KM 12.54 Dari Pesaguan',
      coordinate: '',
      sideA: 'PESAGUAN',
      sideB: 'KENDAWANGAN',
      activeCoreCount: 1,
      createdAt: '2026-12-04T00:00:00Z',
      updatedAt: '2026-12-04T00:00:00Z',
    },
    {
      id: 'c2',
      ownerId: 'u_1',
      timSerpo: 'Ketapang',
      area: 'Kendawangan - Jelai',
      location: 'KM 8 Dari Kendawangan',
      coordinate: '',
      sideA: 'KENDAWANGAN',
      sideB: 'JELAI',
      activeCoreCount: 1,
      createdAt: '2026-12-04T00:00:00Z',
      updatedAt: '2026-12-04T00:00:00Z',
    },
    {
      id: 'c3',
      ownerId: 'u_1',
      timSerpo: 'Sintang',
      area: 'Sintang - Nanga Pinoh',
      location: 'KM 14 Dari Sintang',
      coordinate: '',
      sideA: 'SINTANG',
      sideB: 'NANGA PINOH',
      activeCoreCount: 1,
      createdAt: '2026-12-04T00:00:00Z',
      updatedAt: '2026-12-04T00:00:00Z',
    },
  ];

  const dir = buildTimSerpoDirectory(savedClosures);
  assert.deepEqual(dir.timSerpoList, ['Ketapang', 'Sintang']);
  assert.equal(dir.areasByTimSerpo.Ketapang.length, 5);
  assert.ok(dir.areasByTimSerpo.Ketapang.includes('Kendawangan - Jelai'));
  assert.deepEqual(dir.areasByTimSerpo.Sintang, ['Sintang - Nanga Pinoh']);

  const ketapangOpts = getAreaOptionsForTimSerpo(dir, 'Ketapang');
  assert.equal(ketapangOpts.primaryAreas.length, 5);
  assert.deepEqual(ketapangOpts.otherAreas, ['Sintang - Nanga Pinoh']);

  const groups = groupClosuresByTimSerpo(savedClosures);
  assert.equal(groups.length, 2);
  assert.equal(groups[0].timSerpoLabel, 'Ketapang');
  assert.equal(groups[0].items.length, 2);
  assert.equal(groups[1].timSerpoLabel, 'Sintang');
});

test('Report text, Excel workbook, and JSON backup include optional timSerpo cleanly', async () => {
  const reportWithTim = generateTechnicalTextReport(
    {
      timSerpo: 'Ketapang',
      area: 'Pesaguan - Kendawangan',
      location: 'KM 12.54 Dari Pesaguan',
      coordinate: '',
      sideA: 'PESAGUAN',
      sideB: 'KENDAWANGAN',
    },
    [],
  );
  assert.ok(
    reportWithTim.startsWith(
      'TIM SERPO : KETAPANG\n\nPESAGUAN - KENDAWANGAN\n\nKM 12.54 Dari Pesaguan',
    ),
  );

  const wb = await buildClosureWorkbook(
    {
      timSerpo: 'Ketapang',
      area: 'Pesaguan - Kendawangan',
      location: 'KM 12.54 Dari Pesaguan',
      coordinate: '',
      sideA: 'PESAGUAN',
      sideB: 'KENDAWANGAN',
    },
    [],
  );
  const sheet = wb.getWorksheet('Splice Documentation');
  assert.ok(sheet);
  assert.equal(sheet.getCell('A1').value, 'TIM SERPO : KETAPANG');
  assert.equal(sheet.getCell('A2').value, 'AREA : PESAGUAN - KENDAWANGAN');
  assert.equal(sheet.getCell('A3').value, 'LOKASI : KM 12.54 Dari Pesaguan');

  const backupJson = JSON.stringify({
    app: 'FO Closure Manager',
    version: 1,
    exportedAt: '2026-12-04T00:00:00Z',
    records: [
      {
        closure: {
          id: 'cl_tim',
          ownerId: 'u_1',
          timSerpo: 'Ketapang',
          area: 'Ketapang - Pesaguan',
          location: 'KM 27 Dari Ketapang',
          coordinate: '',
          sideA: 'KETAPANG',
          sideB: 'PESAGUAN',
          activeCoreCount: 0,
          createdAt: '2026-12-04T00:00:00Z',
          updatedAt: '2026-12-04T00:00:00Z',
        },
        cores: [],
      },
    ],
  });
  const parsed = parseBackupJson(backupJson);
  assert.equal(parsed.valid, true);
  assert.equal(parsed.entries[0].closure.timSerpo, 'Ketapang');
});

test('buildSavedAreaGroups lists only Areas with saved closures and filters locations per selected Area', async () => {
  const { buildSavedAreaGroups, filterClosuresBySelection } = await import('./areaCatalog');

  const records: ClosureRecord[] = [
    {
      id: 'c1',
      ownerId: 'u_1',
      timSerpo: 'Ketapang',
      area: 'Pesaguan - Kendawangan',
      location: 'KM 12.54 Dari Pesaguan',
      coordinate: '',
      sideA: 'PESAGUAN',
      sideB: 'KENDAWANGAN',
      activeCoreCount: 6,
      createdAt: '2026-12-04T00:00:00Z',
      updatedAt: '2026-12-04T00:00:00Z',
    },
    {
      id: 'c2',
      ownerId: 'u_1',
      timSerpo: 'ketapang',
      area: 'pesaguan - kendawangan',
      location: 'KM 28 Dari Pesaguan',
      coordinate: '',
      sideA: 'PESAGUAN',
      sideB: 'KENDAWANGAN',
      activeCoreCount: 12,
      createdAt: '2026-12-04T00:00:00Z',
      updatedAt: '2026-12-04T00:00:00Z',
    },
    {
      id: 'c3',
      ownerId: 'u_1',
      timSerpo: 'Ketapang',
      area: 'Ketapang - Siduk',
      location: 'KM 17 Dari Siduk',
      coordinate: '',
      sideA: 'KETAPANG',
      sideB: 'SIDUK',
      activeCoreCount: 4,
      createdAt: '2026-12-04T00:00:00Z',
      updatedAt: '2026-12-04T00:00:00Z',
    },
  ];

  const groups = buildSavedAreaGroups(records);
  assert.equal(groups.length, 1);
  assert.equal(groups[0].timSerpoLabel, 'Ketapang');
  // Only the 2 Areas with actual saved records appear (not empty presets)
  assert.equal(groups[0].areas.length, 2);
  assert.equal(groups[0].areas[0].areaLabel, 'Ketapang - Siduk');
  assert.equal(groups[0].areas[0].closureCount, 1);
  assert.equal(groups[0].areas[1].areaLabel, 'Pesaguan - Kendawangan');
  assert.equal(groups[0].areas[1].closureCount, 2);
  assert.equal(groups[0].areas[1].totalCores, 18);

  const filtered = filterClosuresBySelection(
    records,
    'ketapang',
    'pesaguan - kendawangan',
    '',
  );
  assert.equal(filtered.length, 2);
  assert.deepEqual(
    filtered.map((r) => r.location),
    ['KM 12.54 Dari Pesaguan', 'KM 28 Dari Pesaguan'],
  );

  const searchInArea = filterClosuresBySelection(
    records,
    'ketapang',
    'pesaguan - kendawangan',
    'KM 28',
  );
  assert.equal(searchInArea.length, 1);
  assert.equal(searchInArea[0].id, 'c2');
});


