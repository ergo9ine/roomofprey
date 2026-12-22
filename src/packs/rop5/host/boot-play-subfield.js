// SetSubField @0x14f164 and the op250 completion arm @0x110480.
// The active field owns input, movement, object switches and the script band.
// Keep the parent view intact (including its camera) while the inset is open.
export function rop5BeginSubfield(rt, e) {
  const map = e.map ?? e.args?.[0];
  if (!Number.isInteger(map) || map < 0 || typeof rt.loadField !== 'function') return;
  rt.parentField = {
    map: rt.fieldMap, view: rt.fieldView, offset: rt.session.defOffsetState().offset,
    cursor: rt.fieldCursor, scrollLocked: rt.scrollLocked, observable: rt.fieldObservable,
  };
  rt.subfield = { map, sub: e.sub ?? e.args?.[1], flag: e.flag ?? e.args?.[2], ready: false };
  rt.fieldDrag = null;
  rt.requestField(map);
}

// SetAlignType -> SetPosition @0x194de6. A narrow field is centred at
// 1/3, 1/2 or 2/3 of the viewport. Both hit testing and painting read offsetX.
export function rop5AlignSubfield(rt) {
  const { field, camera } = rt.fieldView;
  const { flag } = rt.subfield;
  const cx = flag === 0 ? 1 / 3 : flag === 2 ? 2 / 3 : 1 / 2;
  const offsetX = field.width < camera.viewW ? (field.width >> 1) - Math.floor(camera.viewW * cx) : 0;
  const offsetY = field.height < camera.viewH ? -((camera.viewH - field.height) >> 1) : 0;
  rt.fieldView = { ...rt.fieldView, camera: { ...camera, offsetX, offsetY } };
  rt.fieldCursor = null;
  rt.fieldDrag = null;
  rt.scrollLocked = false;
  rt.fieldObservable = true;
  rt.subfield.ready = true;
}

export function rop5EndSubfield(rt) {
  const parent = rt.parentField;
  rt.parentField = null;
  rt.subfield = null;
  if (!parent) return;
  rt.requestedFieldMap = parent.map;
  rt.fieldMap = parent.map;
  rt.fieldView = parent.view;
  rt.fieldCursor = parent.cursor;
  rt.fieldDrag = null;
  rt.scrollLocked = parent.scrollLocked;
  rt.fieldObservable = parent.observable;
  const offset = Number.isInteger(parent.map) ? rt.mapBandOf(parent.map).band ?? parent.offset : parent.offset;
  rt.session.setDefScriptOffset(offset, false);
}

export function rop5ParkSubfield(rt) {
  const child = rt.subfield;
  if (!child || child.ready) return rt.session.resolveSubField();
  const band = rt.mapBandOf(child.map);
  if (rt.fieldSets.get(child.map) === undefined) return;
  if (!rt.fieldView || rt.fieldMap !== child.map || !Number.isInteger(band.band)) {
    rop5EndSubfield(rt);
    rt.session.resolveSubField();
    rt.refuse('rop5-play-subfield-load:' + child.map);
    return;
  }
  rop5AlignSubfield(rt);
  rt.session.resolveSubField();
  rt.session.setDefScriptOffset(band.band, false);
  rt.session.loadDefOffset(rt.session.defOffsetState().offset, false);
  // RunMapFirstExec(true) @0x1104a4 queues the child's entry after the
  // current script without the full-screen map transition fade.
  rt.session.runEventScript(0, false, { b1: true, b2: true });
}
