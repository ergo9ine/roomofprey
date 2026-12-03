/**
 * Lazy read-only developer inspector for Pack 1 (`?inspect=1`).
 *
 * Loaded dynamically by `src/app.js` only when `INSPECT` is true so normal
 * gameplay bundles and boots carry zero inspector DOM construction code.
 */

export function renderInspector({
  inspectorEl,
  manifest,
  maps,
  sprites,
  iconAdvances,
  lastSnap,
  halt,
  lastTerminalReceipts,
  currentTerminalIdentity,
  speakerInfo,
  backgroundName,
  doc = typeof document !== 'undefined' ? document : null,
}) {
  if (!manifest || !inspectorEl || !doc) return;
  inspectorEl.hidden = false;
  const summary = manifest.raw.summary;
  inspectorEl.innerHTML = '';

  const head = doc.createElement('h2');
  head.textContent = '개발자 검사기 (?inspect=1, 읽기 전용)';
  inspectorEl.append(head);

  const overview = doc.createElement('p');
  overview.textContent =
    `VFS ${summary.recordCount}항목·이름 ${summary.namedRecordCount}개·`
    + `이미지 ${summary.imageOccurrences}건(${summary.uniqueImages}종)·오디오 ${summary.audioCount}개·`
    + `맵 ${maps.size}개·스프라이트 ${sprites.size}종·회복 폰트 2350자+ASCII 95자·`
    + `아이콘 너비 c/RPT1 0..8 (${[...(iconAdvances ?? [])].join(',')}). `;
  inspectorEl.append(overview);

  const contract = doc.createElement('p');
  contract.textContent =
    '뷰포트 (0, 52, 240, 296) 확정, 타이틀 50ms·41프레임 확정, 게임 55ms(18fps) 확정, 배경 i/RTBP·코너 s/RPA 확정. '
    + 'os↔o 그림 짝·파트 앵커·전체화면 채우기·팝업 스킨은 잠정 표시 (이름표·중앙 정렬은 확정).';
  inspectorEl.append(contract);

  if (lastSnap) {
    const sessionHead = doc.createElement('h3');
    sessionHead.textContent = `세션 스냅샷 (맵 ${lastSnap.mapId}, 함수 ${lastSnap.funcId}, pc ${lastSnap.pc})`;
    inspectorEl.append(sessionHead);
    const pre = doc.createElement('pre');
    const view = {
      ...lastSnap,
      dialogue: lastSnap.dialogue ? { ...lastSnap.dialogue, speaker: speakerInfo(lastSnap.dialogue.profileId) } : null,
    };
    pre.textContent = JSON.stringify(view, null, 1);
    inspectorEl.append(pre);
    if (halt) {
      const haltLine = doc.createElement('p');
      haltLine.textContent = `정지 경계: ${halt.message}`;
      inspectorEl.append(haltLine);
    }
  } else {
    const idle = doc.createElement('p');
    idle.textContent = '세션 없음 (타이틀 화면). 새 게임을 시작하면 스냅샷이 표시됩니다.';
    inspectorEl.append(idle);
  }

  if (Array.isArray(lastTerminalReceipts) && lastTerminalReceipts.length > 0) {
    const receiptHead = doc.createElement('h3');
    receiptHead.textContent = '원작 터미널 연출 영수증 (실제 성공 페인트만, 읽기 전용)';
    inspectorEl.append(receiptHead);
    const receiptPre = doc.createElement('pre');
    receiptPre.setAttribute('data-terminal-receipts', 'true');
    receiptPre.textContent = JSON.stringify(lastTerminalReceipts.slice(-10), null, 1);
    inspectorEl.append(receiptPre);
  }

  // Readonly current terminal identity, captured atomically with the
  // snapshot + receipts above on one observation. paintSerial 0 before
  // the new owner's first paint rejects older same-map/same-kind
  // receipts; missing/negative/foreign fields never validate.
  try {
    const identity = typeof currentTerminalIdentity === 'function' ? currentTerminalIdentity() : null;
    if (identity) {
      const identityPre = doc.createElement('pre');
      identityPre.setAttribute('data-terminal-identity', 'true');
      identityPre.textContent = JSON.stringify(identity);
      inspectorEl.append(identityPre);
    }
  } catch { /* identity is best-effort evidence */ }

  const table = doc.createElement('table');
  table.innerHTML = '<tr><th>맵</th><th>배경</th><th>음악</th><th>문/오브젝트/스프라이트</th></tr>';
  for (const map of [...maps.values()].sort((a, b) => a.id - b.id)) {
    const row = doc.createElement('tr');
    const name = doc.createElement('td');
    name.textContent = `${map.id} ${map.path}`;
    row.append(name);
    const meta = doc.createElement('td');
    meta.textContent = backgroundName(map);
    row.append(meta);
    const music = doc.createElement('td');
    music.textContent = String(map.musicId);
    row.append(music);
    const counts = doc.createElement('td');
    const objectCount = Object.values(map.objects).flat().length;
    counts.textContent = `${map.doors.length}/${objectCount}/${map.sprites.length}`;
    row.append(counts);
    table.append(row);
  }
  inspectorEl.append(table);
}
