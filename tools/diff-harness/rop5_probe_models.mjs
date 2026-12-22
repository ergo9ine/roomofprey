// Scenario inputs shared by the form and event runners. These are the switch
// seeds, row indices and literal test strings in pack5_ui_oracle.py. Resolve
// display values from the mounted game's sheets, never from a recorded frame.
import { getRoP5Text } from '../../src/packs/rop5/core/tables.js';

const LONG_TEXT = '이것은 자동 줄바꿈 테스트를 위한 \x076강조 텍스트\x0b 포함 긴 한국어 문장입니다.';
const ANSWERS = ['왼쪽 선택지입니다', '오른쪽 선택지입니다', '세 번째 선택지입니다'];
const unlocked = (i) => i < 64 && i % 4 !== 3;
const indices = (n) => Array.from({ length: n }, (_, i) => i);

export function probeModels(tables) {
  const sheet = (set) => tables.sheets['SET_' + String(set).padStart(2, '0')];
  function row(set, i) {
    const { rows, count, stride } = sheet(set);
    if (i < 0 || i >= count) throw new RangeError('Invalid row ' + set + '/' + i);
    return new DataView(rows.buffer, rows.byteOffset + stride * i, stride);
  }
  const value = (set, i, offset) => row(set, i).getInt16(offset, true);
  const text = (set, i, offset = 0) => getRoP5Text(tables, 'pool', row(set, i).getUint32(offset, true));
  const label = (i) => text(39, i);
  function groups(set, offset) {
    const result = new Map();
    for (const i of indices(sheet(set).count)) {
      const title = text(set, i, offset);
      if (!result.has(title)) result.set(title, []);
      result.get(title).push(i);
    }
    return [...result].map(([title, rows]) => ({ title, rows, total: rows.length }));
  }
  function extra(id) {
    const sets = [12, 10, 13, 11];
    if (id === 48) return { unlocked: sets.length * 2, total: sets.reduce((n, s) => n + sheet(s).count, 0) };
    const set = sets[id - 49];
    const total = sheet(set).count;
    const item = (i) => ({ title: text(set, i, id < 51 ? 0 : 8), unlocked: i < 2 });
    if (id < 51) return { unlocked: 2, total, items: indices(total).map(item) };
    const folders = groups(set, id === 51 ? 4 : 12).map(({ title, rows }) => ({
      title, unlocked: rows.filter((i) => i < 2).length, total: rows.length,
      unread: rows.some((i) => i < 2), items: rows.map(item),
    }));
    return { unlocked: 2, total, folders };
  }
  function dossier(viewMode = '1card') {
    const characters = [...new Set(indices(sheet(6).count).map((i) => text(6, i, 4)))].slice(0, 9).map(
      (name, i) => ({ name, unread: unlocked(i) }),
    );
    const notes = [
      ['성별', text(6, 0, 8)], ['연령', String(value(6, 0, 24))], ['생일', text(6, 0, 12)],
      ['신장', value(6, 0, 26) + 'cm'], ['체중', value(6, 0, 28) + 'kg'],
      ['혈액형', text(6, 0, 16)], ['직업', text(6, 0, 20)],
    ].map(([name, val]) => ({ label: name, value: val }));
    const files = indices(sheet(17).count).filter((i) => value(17, i, 0) === 0);
    const cards = files.filter(unlocked).reverse().map(
      (i) => ({ id: i, text: text(17, i, 8), unlocked: true, unread: true, indexValue: i + 1 }),
    );
    return {
      viewMode, charIndex: 0, characters, notes, cards,
      notesUnlocked: cards.length, notesTotal: files.length,
    };
  }
  function theater() {
    const folders = groups(16, 4).map(({ title, rows }) => {
      const count = rows.filter(unlocked).length;
      return { title, unlocked: count, total: rows.length, unread: count > 0, locked: count === 0 };
    });
    const rows = indices(folders[0].total).map((i) => ({ title: text(16, i, 8), unlocked: unlocked(i) }));
    return {
      activeTab: 1, totalFolders: folders.length, folderIndex: 0, folders, rows,
      listUnlocked: folders[0].unlocked, listTotal: folders[0].total,
    };
  }
  function detail(i = 0) {
    const categoryLabel = text(18, i, 4);
    const folder = groups(18, 4).find((g) => g.title === categoryLabel);
    return {
      title: text(18, i, 8), categoryLabel, bodyText: text(18, i, 12),
      itemIndex: folder.rows.indexOf(i) + 1, itemTotal: folder.total,
      imageSetNo: value(18, i, 16), imageNo: value(18, i, 18),
    };
  }
  const charName = text(6, 0, 4);
  const goal = text(8, 0);
  const location = [text(7, 0), text(7, 0, 4)];
  const tabCounts = [48, 48, 48, 42];
  return {
    text, value, label, extra, dossier, theater, detail,
    title: { versionText: '1.0.0', titleState: 'appear' },
    options: {
      fromMainMenu: false,
      initialOptions: { vib: false, push: false, bg: 5, eff: 5, voice: 5, memberNo: '0', version: '1.0.0' },
    },
    menu: { playAppear: true, mainGoal: goal, subGoals: [goal, goal, goal], location, unreadCount: 0 },
    saved: { mode: 'notice', popupType: 0, playAppear: true, bodyText: label(43) },
    confirm: { mode: 'yesno', playAppear: true, popupType: 1, intuitionCount: 109, bodyText: label(79) },
    routeWithKeys: {
      completion: 57, film: 9, maxFilm: 9, token: 105, cash: 105,
      extraCount: 64, collectionCount: tabCounts.reduce((n, count) => n + count, 0),
    },
    intro: {
      chapter: 1, chapterKind: 1, hasContinue: false, summaryText: text(32, 1, 20),
      completionPct: 0, voiceStatus: label(123),
    },
    collection: { unlocked: 173, total: 544 },
    tabs: { tabCounts },
    talk: { text: LONG_TEXT, preserveDrawStages: true },
    select: (count) => ({
      choices: ANSWERS.slice(0, count), question: '\x076두 가지 중 하나를 선택하십시오\x0b', intuitionCount: 109,
    }),
    log: {
      entries: indices(4).map(() => ({ speaker: 0, speakerName: charName, voice: -1, text: '백로그 대사 테스트' })),
    },
    mapName: { name: location[0], subName: location[1], phase: 'idle' },
    goal: { text: goal, phase: 'appear' },
    item: (i) => ({
      title: text(3, i), desc: text(3, i, 4), imgSet: value(3, i, 16), imgNo: value(3, i, 18), phase: 'idle',
    }),
    info: { title: label(50), desc: charName + ' - ' + text(17, 0, 4), imgSet: 661, imgNo: 0, page: 0, phase: 'idle' },
    map: { entries: [0, 1].map((loc) => ({ loc, label: text(15, loc), current: loc === 0 })), cursor: 0 },
    staff: { rows: [{ text: text(38, 0), y: 790, h: 24 }] },
    idleQte: { mode: 'idle', active: false, timerStart: -1 },
  };
}
