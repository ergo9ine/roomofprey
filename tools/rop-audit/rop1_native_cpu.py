#!/usr/bin/env python
"""Execute hash-pinned Pack1 ARM instructions with explicit host boundaries.

This is a CPU/resource oracle, not Android, a browser or a device certificate.
Unknown imports/host calls fail closed. No guest file/network operation reaches
the host. Game/renderer functions are NOT replaced by a translated rule model.
"""
import argparse
import base64
import hashlib
import io
import json
from pathlib import Path
import re
import struct
import sys
import time
import zipfile
import zlib
import rop1_apk_v4_allocator as apk_v4_allocator

ROOT = Path(__file__).resolve().parents[2]
RUNTIME = ROOT / '.analysis' / 'rop1' / 'unicorn-runtime'
if RUNTIME.is_dir():
    sys.path.insert(0, str(RUNTIME))
from elftools.elf.elffile import ELFFile
import elftools
import unicorn
from unicorn import UcError, UC_ARCH_ARM, UC_MODE_ARM, UC_HOOK_CODE, UC_HOOK_MEM_INVALID
from uc_session import UcSession
from unicorn.arm_const import UC_ARM_REG_R0, UC_ARM_REG_R1, UC_ARM_REG_R2, UC_ARM_REG_R3, UC_ARM_REG_SP, UC_ARM_REG_LR, UC_ARM_REG_PC, UC_ARM_REG_CPSR

APK_SHA = 'f59c1a42021bb78f36ab18706e0c29796f748ec5b1a0f70cfc348fc4e63a846a'
GUEST_SHA = 'efbedbeca638108836ab7a01c1a9e56f9a88ef38626a4f6d6de07627a87ba930'
VFS_SHA = '5d4c04ceb8f6e5c1ae6ce1285ace93cb557003ca0f34ab51475ddfa394697c6b'
REGS = (UC_ARM_REG_R0, UC_ARM_REG_R1, UC_ARM_REG_R2, UC_ARM_REG_R3)
BASE, IMPORTS, HEAP, STACK, RETURN = 0x10000000, 0x20000000, 0x30000000, 0x40000000, 0x200ff000
DEFAULT_HEAP_BYTES = 0x4000000
MAX_HEAP_BYTES = 0xc000000
BUMP_ALLOCATOR_PROFILE = 'monotonic-bump-no-reuse'
APK_V4_ALLOCATOR_PROFILE = 'apk-v4-first-fit-8'
APK_V4_ARENA_BYTES = 0x1000000
APK_V4_JNI_MEMORY_BYTES = 0x4000000


def sha(data):
    return hashlib.sha256(data).hexdigest()


def runtime_evidence():
    if unicorn.__version__ != '2.1.4' or elftools.__version__ != '0.33':
        raise ValueError('Unreviewed CPU/ELF runtime version')
    files = {str(Path(__file__).resolve()): sha(Path(__file__).read_bytes())}
    allocator_path = Path(apk_v4_allocator.__file__).resolve()
    files[str(allocator_path)] = sha(allocator_path.read_bytes())
    for module in (unicorn, elftools):
        directory = Path(module.__file__).resolve().parent
        for path in sorted(directory.rglob('*')):
            if path.is_file() and (path.suffix.lower() in ('.py', '.dll', '.so', '.dylib') or '.so.' in path.name.lower()):
                files[str(path)] = sha(path.read_bytes())
    return {'python': sys.version, 'unicorn': unicorn.__version__, 'pyelftools': elftools.__version__, 'files': files}


def resource_hash(name):
    result = 5381
    for byte in name.encode('ascii'):
        result = (result * 33 + byte) & 0xffffffff
    return result


class NativePack1:
    def __init__(self, root=ROOT, *, host_call_limit=10000000, heap_limit_bytes=DEFAULT_HEAP_BYTES,
                 allocator_profile=BUMP_ALLOCATOR_PROFILE):
        if type(host_call_limit) is not int or not 1 <= host_call_limit <= 100000000:
            raise ValueError('Host call limit must be an integer in1..100000000')
        if type(allocator_profile) is not str or allocator_profile not in (BUMP_ALLOCATOR_PROFILE, APK_V4_ALLOCATOR_PROFILE):
            raise ValueError('Unknown native allocator profile')
        if allocator_profile == APK_V4_ALLOCATOR_PROFILE:
            if type(heap_limit_bytes) is not int or heap_limit_bytes != APK_V4_ARENA_BYTES:
                raise ValueError('APK v4 allocator requires an explicit exactly16MiB heap limit')
        elif (type(heap_limit_bytes) is not int or not DEFAULT_HEAP_BYTES <= heap_limit_bytes <= MAX_HEAP_BYTES
                or heap_limit_bytes % 4096):
            raise ValueError('Heap limit must be page-aligned in64..192MiB')
        self.host_call_limit = host_call_limit
        self.heap_limit_bytes = heap_limit_bytes
        self.allocator_profile = allocator_profile
        apk = (Path(root) / 'roomofprey1_64bit_v6.apk').read_bytes()
        if sha(apk) != APK_SHA:
            raise ValueError('Unreviewed APK')
        with zipfile.ZipFile(io.BytesIO(apk)) as archive:
            if len(archive.namelist()) != len(set(archive.namelist())):
                raise ValueError('Duplicate APK members')
            guest = archive.read('assets/guest/libroomofprey1.arm32')
            vfs = archive.read('assets/data.vfs.mp3')
        if sha(guest) != GUEST_SHA or sha(vfs) != VFS_SHA:
            raise ValueError('Unreviewed guest/VFS')
        self.records = {}
        at = 0
        while at < len(vfs):
            name_hash, size = struct.unpack_from('<II', vfs, at)
            at += 8
            if not size or at + size > len(vfs) or name_hash in self.records:
                raise ValueError('Invalid VFS record')
            self.records[name_hash] = vfs[at:at + size]
            at += size
        if at != len(vfs) or len(self.records) != 522:
            raise ValueError('VFS census mismatch')
        self.cpu = UcSession(UC_ARCH_ARM, UC_MODE_ARM)
        self.cpu.mem_map(BASE, 0x100000)
        self.cpu.mem_map(IMPORTS, 0x100000)
        self.cpu.mem_map(HEAP, self.heap_limit_bytes)
        self.cpu.mem_map(STACK, 0x100000)
        self.next_heap = HEAP
        self.allocations = {}
        self.allocator = None
        if allocator_profile == APK_V4_ALLOCATOR_PROFILE:
            self.allocator = apk_v4_allocator.ApkV4FirstFitAllocator(HEAP, self.heap_limit_bytes)
            # This is a read-only LIVE requested-size view, not allocation history.
            self.allocations = self.allocator.requested_sizes
        self.calls = []
        self.observed_calls = []
        self.host_calls = []
        self.host_counts = {}
        self.host_count = 0
        self.host_digest = hashlib.sha256()
        self.resource_reads = []
        self.storage = {}
        self.storage_events = []
        self.audio = {}
        self.audio_events = []
        self.midas_mutex_held = False
        self.clock_ms = 100000
        self.failure = None
        self.elf = ELFFile(io.BytesIO(guest))
        if self.elf.elfclass != 32 or self.elf['e_machine'] != 'EM_ARM':
            raise ValueError('Expected ARM32 ELF')
        for segment in self.elf.iter_segments():
            if segment['p_type'] == 'PT_LOAD':
                self.cpu.mem_write(BASE + segment['p_vaddr'], segment.data())
        self.symbols = {}
        self.symbol_info = {}
        for section in self.elf.iter_sections():
            if section['sh_type'] in ('SHT_DYNSYM', 'SHT_SYMTAB'):
                for symbol in section.iter_symbols():
                    if symbol.name and isinstance(symbol['st_shndx'], int):
                        self.symbols[symbol.name] = BASE + symbol['st_value']
                        self.symbol_info[symbol.name] = (symbol['st_info']['type'], symbol['st_size'])
        dynamic = self.elf.get_section_by_name('.dynsym')
        self.import_functions = {}
        external = {}
        for index, symbol in enumerate(dynamic.iter_symbols()):
            if symbol.name and symbol['st_shndx'] == 'SHN_UNDEF':
                if symbol.name == '__stack_chk_guard':
                    address = self.allocate(4, owner='host:stack-guard')
                    self.write_u32(address, 0xa5d34c19)
                else:
                    address = IMPORTS + index * 4
                    self.import_functions[address] = symbol.name
                external[symbol.name] = address
        self.relocations = {}
        for section in self.elf.iter_sections():
            if not hasattr(section, 'iter_relocations'):
                continue
            for relocation in section.iter_relocations():
                kind = relocation['r_info_type']
                dest = BASE + relocation['r_offset']
                symbol = dynamic.get_symbol(relocation['r_info_sym'])
                value = external.get(symbol.name, BASE + symbol['st_value'])
                if kind == 23:
                    value = BASE + self.read_u32(dest)
                elif kind == 2:
                    value += self.read_u32(dest)
                elif kind not in (21, 22):
                    raise ValueError('Unsupported ARM relocation %d' % kind)
                self.write_u32(dest, value)
                self.relocations[kind] = self.relocations.get(kind, 0) + 1
        self.cpu.hook_add(UC_HOOK_CODE, self._import, begin=IMPORTS, end=IMPORTS + 0xffff)
        self.cpu.hook_add(UC_HOOK_MEM_INVALID, self._invalid)
        self.hooks = []

    def read_u32(self, address):
        return struct.unpack('<I', self.cpu.mem_read(address, 4))[0]

    def write_u32(self, address, value):
        self.cpu.mem_write(address, struct.pack('<I', value & 0xffffffff))

    def allocate(self, size, *, owner='host:explicit-allocation'):
        if getattr(self, 'allocator_profile', 'monotonic-bump-no-reuse') == 'apk-v4-first-fit-8':
            return self.allocator.allocate(size, owner=owner)
        if type(size) is not int or size < 0 or size > 0x1000000:
            raise ValueError('Unbounded allocation')
        address = self.next_heap
        end = address + ((max(1, size) + 15) & ~15)
        if end > HEAP + self.heap_limit_bytes:
            raise MemoryError('Emulated heap exhausted')
        self.next_heap = end
        self.allocations[address] = size
        return address

    def heap_evidence(self):
        if getattr(self, 'allocator_profile', 'monotonic-bump-no-reuse') == 'apk-v4-first-fit-8':
            return self.allocator.heap_evidence()
        # This is a declared host boundary, not Android's live allocator/GC.
        # Free validates addresses but deliberately never reuses guest storage.
        return {'allocator': 'monotonic-bump-no-reuse', 'base': HEAP,
                'limit_bytes': self.heap_limit_bytes, 'used_bytes': self.next_heap - HEAP,
                'free_bytes': HEAP + self.heap_limit_bytes - self.next_heap,
                'allocation_count': len(self.allocations)}

    def cstr(self, address, limit=16384, bounded=False):
        if not isinstance(limit, int) or not 0 <= limit <= 0x100000:
            raise ValueError('Unbounded string read')
        data = bytearray()
        for index in range(limit):
            byte = self.cpu.mem_read(address + index, 1)[0]
            if byte == 0:
                return bytes(data)
            data.append(byte)
        if bounded:
            return bytes(data)
        raise ValueError('Unterminated guest string')

    def args(self, count=4):
        out = [self.cpu.reg_read(r) for r in REGS[:min(count, 4)]]
        sp = self.cpu.reg_read(UC_ARM_REG_SP)
        out.extend(self.read_u32(sp + 4 * (i - 4)) for i in range(4, count))
        return out

    def ret(self, value=0):
        self.cpu.reg_write(UC_ARM_REG_R0, value & 0xffffffff)
        self.cpu.reg_write(UC_ARM_REG_PC, self.cpu.reg_read(UC_ARM_REG_LR))

    def _invalid(self, cpu, access, address, size, value, user):
        self.failure = 'Invalid memory access %d @%#x size%d pc=%#x' % (access, address, size, cpu.reg_read(UC_ARM_REG_PC) - BASE)
        return False

    def record_host_call(self, name, args, return_to):
        self.host_count += 1
        self.host_counts[name] = self.host_counts.get(name, 0) + 1
        entry = {'name': name, 'args': args, 'return_to': return_to}
        # PNG decoding legitimately makes millions of tiny libc calls. Preserve
        # total/per-name counts and an ordered binary digest, not unbounded JSON.
        self.host_digest.update(str(name).encode('utf8') + b'\0')
        self.host_digest.update(struct.pack('<II', len(args), return_to & 0xffffffff))
        self.host_digest.update(struct.pack('<%dI' % len(args), *args))
        if self.host_count <= 2048 or name not in ('memcpy', 'memset', 'strlen', 'strncmp', 'strcmp'):
            if len(self.host_calls) < 10000:
                self.host_calls.append(entry)
        if self.host_count > self.host_call_limit:
            raise ValueError('Host call budget exceeded')
        return entry

    def _import(self, cpu, address, size, user):
        name = self.import_functions.get(address)
        a, b, c, d = self.args()
        try:
            receipt = self.record_host_call(name, [a, b, c, d], cpu.reg_read(UC_ARM_REG_LR) - BASE)
            if name in ('memset', 'memcpy', 'strncpy', 'strncmp') and c > 0x1000000:
                raise ValueError('Unbounded libc operation')
            if name in ('malloc', '_Znwj'):
                value = self.allocate(a, owner='guest:' + name)
            elif name == 'calloc':
                if getattr(self, 'allocator_profile', 'monotonic-bump-no-reuse') == 'apk-v4-first-fit-8':
                    total = a * b  # Original ARM32 words; bridge uses unsigned64 product.
                    if total > 0x1000000:
                        value = 0  # Original bridge NULL branch, no allocation/zero-fill.
                    else:
                        value = self.allocate(total, owner='guest:calloc')
                        if total:
                            cpu.mem_write(value, bytes(total))  # Requested bytes ONLY, not alignment padding.
                else:
                    value = self.allocate(a * b)
            elif name in ('free', '_ZdlPv'):
                if getattr(self, 'allocator_profile', 'monotonic-bump-no-reuse') == 'apk-v4-first-fit-8':
                    # NULL/unknown/interior/double-free are bridge no-ops. The
                    # manager retains bounded invalid-lifetime diagnostics.
                    self.allocator.deallocate(a, owner='guest:' + name)
                elif a and a not in self.allocations:
                    raise ValueError('Invalid free %#x' % a)
                value = 0
            elif name == 'memset':
                cpu.mem_write(a, bytes([b & 255]) * c)
                value = a
            elif name == 'memcpy':
                cpu.mem_write(a, bytes(cpu.mem_read(b, c)))
                value = a
            elif name == 'strlen':
                value = len(self.cstr(a))
            elif name in ('strcmp', 'strncmp'):
                if name == 'strncmp':
                    left, right = self.cstr(a, c, True), self.cstr(b, c, True)
                else:
                    left, right = self.cstr(a), self.cstr(b)
                value = (left > right) - (left < right)
            elif name == 'strcpy':
                cpu.mem_write(a, self.cstr(b) + b'\0')
                value = a
            elif name == 'strncpy':
                data = self.cstr(b, c, True)
                if c:
                    cpu.mem_write(a, data + bytes(c - len(data)))
                value = a
            elif name == 'strcat':
                cpu.mem_write(a + len(self.cstr(a)), self.cstr(b) + b'\0')
                value = a
            elif name == 'strdup':
                data = self.cstr(a) + b'\0'
                value = self.allocate(len(data), owner='guest:strdup')
                cpu.mem_write(value, data)
            elif name == 'vsnprintf':
                template = self.cstr(c)
                receipt['format'] = template.decode('ascii')
                cursor = d
                def format_value(match):
                    nonlocal cursor
                    spec = match.group(0).decode('ascii')
                    if spec == '%%':
                        return b'%'
                    word = self.read_u32(cursor)
                    cursor += 4
                    kind = spec[-1]
                    if kind == 's':
                        word = self.cstr(word)
                    elif kind in 'di' and word & 0x80000000:
                        word -= 0x100000000
                    return (spec.replace('l', '').encode('ascii') % word)
                # Only these integer/string forms are reviewed; never silently
                # substitute unsupported floating/positional/length conversions.
                tokens = re.compile(rb'%%|%[-+ #0]*[0-9]*(?:\.[0-9]+)?l?[diuxXsc]')
                if b'%' in tokens.sub(b'', template):
                    raise ValueError('Unsupported guest printf format')
                data = tokens.sub(format_value, template)
                if b:
                    cpu.mem_write(a, data[:b - 1] + b'\0')
                value = len(data)
            elif name == 'ftime':
                cpu.mem_write(a, struct.pack('<iHhh', self.clock_ms // 1000, self.clock_ms % 1000, 0, 0))
                value = 0
            elif name in ('pthread_mutex_lock', 'pthread_mutex_unlock'):
                # Pinned guest midas_mutex is a four-byte zero-initialized BSS
                # normal mutex. Only the serialized, uncontended CPU lane is
                # supported; this is not Android thread/futex emulation. Keep
                # ownership host-side, never invent a guest libc lock layout.
                if (a != BASE + 0x82c00 or self.symbols.get('midas_mutex') != a
                        or self.symbol_info.get('midas_mutex') != ('STT_OBJECT', 4)):
                    raise ValueError('Unsupported mutex address or definition')
                word = self.read_u32(a)
                if word != 0:
                    raise ValueError('Unsupported mutex state/type %#x' % word)
                held = self.midas_mutex_held
                locking = name == 'pthread_mutex_lock'
                if held == locking:
                    raise ValueError('Reentrant/contended mutex lock' if locking else 'Unbalanced mutex unlock')
                self.midas_mutex_held = locking
                receipt['mutex'] = {'profile': 'single-thread-static-normal', 'address': a,
                                    'guest_word': word, 'held_before': held, 'held_after': locking}
                value = 0
            else:
                raise ValueError('Unimplemented host import %s' % name)
            self.ret(value)
        except Exception as error:
            self.failure = str(error)
            cpu.emu_stop()

    def host_boundary(self, name, function):
        address = self.symbols[name]
        def hook(cpu, pc, size, user):
            try:
                args = self.args(8)
                self.record_host_call(name, args, cpu.reg_read(UC_ARM_REG_LR) - BASE)
                self.ret(function(*args))
            except Exception as error:
                self.failure = '%s: %s' % (name, error)
                cpu.emu_stop()
        self.hooks.append(self.cpu.hook_add(UC_HOOK_CODE, hook, begin=address, end=address))

    def watch(self, name, *, argument_count=12, callback=None):
        self.require_function(name)
        # One original-entry observer per symbol and CPU instance. A repeated
        # registration is not a repeated guest call; never deduplicate receipts.
        # Custom callbacks/argument layouts are not this observer's contract.
        if type(argument_count) is not int or argument_count != 12 or callback is not None:
            raise ValueError('Conflicting native watcher request: ' + name)
        address = self.symbols[name]
        contract = (address, 12, 'original-entry-observer-v1')
        registrations = getattr(self, '_watch_registrations', None)
        if registrations is None:
            registrations = self._watch_registrations = {}
        if type(registrations) is not dict:
            raise ValueError('Invalid native watcher registry')
        if name in registrations:
            if registrations[name] != contract:
                raise ValueError('Conflicting native watcher registration: ' + name)
            return
        # Leave a failed/pending registration visible if hook/cache setup raises;
        # this instance cannot silently retry and add a second partial hook.
        registrations[name] = None
        def hook(cpu, pc, size, user):
            if len(self.observed_calls) >= 100000:
                self.failure = 'Observer budget exceeded'
                cpu.emu_stop()
                return
            self.observed_calls.append({'name': name, 'args': self.args(12),
                                        'return_to': cpu.reg_read(UC_ARM_REG_LR) - BASE})
        self.hooks.append(self.cpu.hook_add(UC_HOOK_CODE, hook, begin=address, end=address))

        # A watcher may be installed after this function has already run.
        # Unicorn 2.1.4 otherwise reuses translated blocks without the new
        # code hook. Invalidate the guest code cache, not guest memory/state.
        self.cpu.ctl_remove_cache(BASE, BASE + 0x100000)
        registrations[name] = contract

    def install_own_effect_bank(self):
        # Approved ROP1-B12 (S03-05). SS_LoadSprite 0x5db50..0x5db78 calls
        # Gbm_CreateGbmData on _imgEffect only when the image name is s/RMES0.
        # Every other effect id is stored by SS_LoadSpriteImage -> MI_LoadImageAll
        # (0x52400) at sprite+0x14. SS_DrawSpriteFrame 0x5d3e0..0x5d414 then
        # ignores that group and blits _imgEffect whenever r0 is _sprEvt+4.
        # The approved draw keeps that function's origin and part offsets and
        # substitutes the own MI group: presenting a copy of the sprite makes
        # the identity test fail, so 0x5d3e4 takes MI_DrawImage (0x5264c).
        # Effect id 0 is left on the original _imgEffect path.
        if getattr(self, '_own_effect_bank', False):
            raise ValueError('own_effect_bank is already installed')
        self._own_effect_bank = True
        self.own_effect_bank_ids = []
        effect_sprite = self.symbols['_sprEvt'] + 4
        load_at = self.symbols['EventMgr_loadSprite']
        draw_at = self.symbols['SS_DrawSpriteFrame']
        state = {'id': None}

        def on_load(cpu, address, size, user):
            state['id'] = cpu.reg_read(UC_ARM_REG_R0)

        def on_draw(cpu, address, size, user):
            if cpu.reg_read(UC_ARM_REG_R0) != effect_sprite or state['id'] in (None, 0):
                return
            sprite = bytes(cpu.mem_read(effect_sprite, 0x1c))
            count = struct.unpack_from('<i', sprite, 0x14)[0]
            if count <= 0:
                return
            copy = self.allocate(len(sprite), owner='host:own-effect-bank')
            cpu.mem_write(copy, sprite)
            cpu.reg_write(UC_ARM_REG_R0, copy)
            self.own_effect_bank_ids.append(int(state['id']))

        self.hooks.append(self.cpu.hook_add(UC_HOOK_CODE, on_load, begin=load_at, end=load_at))
        self.hooks.append(self.cpu.hook_add(UC_HOOK_CODE, on_draw, begin=draw_at, end=draw_at))
        # Same cache rule as watch(): a block translated before the hook
        # would otherwise run SS_DrawSpriteFrame without the substitution.
        self.cpu.ctl_remove_cache(BASE, BASE + 0x100000)

    def install_no_birth_arrow(self):
        # Approved ROP1-B140 (S09-01). EventMgr_drawTextFrame 0x36dbc (framed
        # branch 0x36f34..0x36f68) calls EventMgr_isProceedTalk (0x353e8,
        # _talkPageOffset < _talkPageTotalLength) and tail-branches at 0x36f68
        # to EventMgr_drawDnArrow (0x36114) whenever it returns 0. On a framed
        # textbox created inside EventMgr_tick during EventMgr_Render before
        # EventMgr_tickTextBox (0x373a0) initializes the page, both page
        # counters are 0 while _talkOffset < _talkTotalLength. Skip only that
        # uninitialized birth-frame arrow tail call; completed pages, empty ""
        # text, event popups and minigame popups run unchanged.
        if getattr(self, '_no_birth_arrow', False):
            raise ValueError('no_birth_arrow is already installed')
        self._no_birth_arrow = True
        self.no_birth_arrow_skips = []
        arrow_tail = BASE + 0x36f68
        draw_arrow = self.symbols['EventMgr_drawDnArrow']
        if (self.symbols.get('EventMgr_drawTextFrame') != BASE + 0x36dbc
                or draw_arrow != BASE + 0x36114
                or self.read_u32(BASE + 0x36f34) != 0xebfff92b
                or self.read_u32(arrow_tail) != 0xeafffc69):
            raise ValueError('Unexpected EventMgr_drawTextFrame arrow tail')
        page_total_at = self.symbols['_talkPageTotalLength']
        page_offset_at = self.symbols['_talkPageOffset']
        total_length_at = self.symbols['_talkTotalLength']
        talk_offset_at = self.symbols['_talkOffset']
        state = {'from_text_frame': False}

        def on_tail(cpu, address, size, user):
            state['from_text_frame'] = True

        def on_arrow(cpu, address, size, user):
            from_text_frame = state['from_text_frame']
            state['from_text_frame'] = False
            if not from_text_frame:
                return
            page_total = struct.unpack('<i', cpu.mem_read(page_total_at, 4))[0]
            page_offset = struct.unpack('<i', cpu.mem_read(page_offset_at, 4))[0]
            total_length = struct.unpack('<i', cpu.mem_read(total_length_at, 4))[0]
            talk_offset = struct.unpack('<i', cpu.mem_read(talk_offset_at, 4))[0]
            if page_total == 0 and page_offset == 0 and talk_offset < total_length:
                x, y = (struct.unpack('<i', struct.pack('<I', v))[0] for v in self.args(2))
                self.no_birth_arrow_skips.append({'x': x, 'y': y})
                self.ret(0)

        self.hooks.append(self.cpu.hook_add(UC_HOOK_CODE, on_tail, begin=arrow_tail, end=arrow_tail))
        self.hooks.append(self.cpu.hook_add(UC_HOOK_CODE, on_arrow, begin=draw_arrow, end=draw_arrow))
        self.cpu.ctl_remove_cache(BASE, BASE + 0x100000)

    def attach_resources(self):
        def load(name_ptr, size_ptr, *_):
            name = self.cstr(name_ptr).decode('ascii')
            data = self.records[resource_hash(name)]
            address = self.allocate(len(data), owner='host:resource')
            self.cpu.mem_write(address, data)
            self.write_u32(size_ptr, len(data))
            self.resource_reads.append({'name': name, 'size': len(data), 'sha256': sha(data), 'address': address})
            return address
        self.host_boundary('UM_LoadRes', load)

    def attach_screen(self, width=240, height=400, depth=16):
        if (width, height, depth) != (240, 400, 16):
            raise ValueError('Only explicit240x400 RGB565 screen adapter reviewed')
        self.framebuffer = self.allocate(width * height * 2, owner='host:screen')
        manager = self.allocate(0x700, owner='host:screen-manager')
        descriptor = manager + 0x4e0
        self.cpu.mem_write(descriptor, struct.pack('<5I', width, height, width * 2, depth, self.framebuffer))
        self.write_u32(manager + 0x4f4, depth)
        # Execute the original getter. Only the platform-owned instance/descriptor
        # is supplied; no per-pixel callback or native renderer replacement.
        self.write_u32(self.symbols['_ZN18MIDASKernelManager8instanceE'], manager)

    def attach_environment(self):
        if getattr(self, 'allocator_profile', 'monotonic-bump-no-reuse') == 'apk-v4-first-fit-8':
            # APK bridge JNI services return64MiB, NOT actual arena free/capacity.
            self.host_boundary('_ZN14AndroidService13getFreeMemoryEi', lambda *_: APK_V4_JNI_MEMORY_BYTES)
            self.host_boundary('_ZN14AndroidService14getTotalMemoryEi', lambda *_: APK_V4_JNI_MEMORY_BYTES)
        else:
            self.host_boundary('_ZN14AndroidService13getFreeMemoryEi', lambda *_: HEAP + self.heap_limit_bytes - self.next_heap)
            self.host_boundary('_ZN14AndroidService14getTotalMemoryEi', lambda *_: self.heap_limit_bytes)
        for name in ('_ZN14AndroidService9getVolumeEv', '_ZN14AndroidService14getMusicVolumeEv',
                     '_ZN14AndroidService14getSoundVolumeEv'):
            self.host_boundary(name, lambda *_: 7)

    def attach_storage(self):
        # Boundary below UM_FileWrite's native DES transform. The Android MX
        # database container itself is not reproduced or certified here.
        def read(name_ptr, dest, size, *_):
            name = self.cstr(name_ptr).decode('ascii')
            data = self.storage.get(name)
            self.storage_events.append({'op': 'read', 'name': name, 'size': size, 'exists': data is not None})
            if data is None:
                return -1102
            count = min(size, len(data))
            if count:
                self.cpu.mem_write(dest, data[:count])
            return count
        def write(name_ptr, source, size, *_):
            name = self.cstr(name_ptr).decode('ascii')
            data = bytes(self.cpu.mem_read(source, size))
            self.storage[name] = data
            self.storage_events.append({'op': 'write', 'name': name, 'size': size, 'sha256': sha(data)})
            return size
        def remove(name_ptr, *_):
            name = self.cstr(name_ptr).decode('ascii')
            existed = self.storage.pop(name, None) is not None
            self.storage_events.append({'op': 'delete', 'name': name, 'existed': existed})
            return 0 if existed else -1102
        self.host_boundary('MX_sdLoadData', read)
        self.host_boundary('MX_sdSaveData', write)
        self.host_boundary('MX_sdRemove', remove)

    def attach_audio(self):
        # Opaque platform clips, actual SoundMgr decisions remain native. These
        # are request receipts, NOT decoded audio, durations or speaker output.
        def create(mime, *_):
            handle = self.allocate(4, owner='host:audio-handle')
            self.audio[handle] = {'mime': self.cstr(mime).decode('ascii'), 'name': None, 'volume': 100, 'playing': False}
            self.audio_events.append({'op': 'create', 'handle': handle, **self.audio[handle]})
            return handle
        def load(handle, name_ptr, offset, length, *_):
            clip = self.audio[handle]
            name = self.cstr(name_ptr).decode('ascii')
            data = self.records[resource_hash(name)]
            if not data.startswith(b'OggS') or offset != 0 or length != 0:
                raise ValueError('Unreviewed audio source/range')
            clip['name'] = name
            self.audio_events.append({'op': 'load', 'handle': handle, 'name': name, 'sha256': sha(data), 'size': len(data)})
            return 0
        self.host_boundary('MC_mdaClipCreate', create)
        self.host_boundary('CUSTOM_mdaClipPutDataByFile', load)
        for name, op in [('MC_mdaPlay', 'play'), ('MC_mdaStop', 'stop'), ('MC_mdaPause', 'pause'),
                         ('MC_mdaResume', 'resume'), ('MC_mdaClipFree', 'free'), ('MC_mdaClipSetVolume', 'volume')]:
            def action(handle, parameter, *_, operation=op):
                clip = self.audio[handle]
                self.audio_events.append({'op': operation, 'handle': handle, 'name': clip['name'], 'parameter': parameter})
                if operation in ('play', 'resume'):
                    clip['playing'] = True
                elif operation in ('stop', 'pause', 'free'):
                    clip['playing'] = False
                elif operation == 'volume':
                    clip['volume'] = parameter
                return 0
            self.host_boundary(name, action)
        self.host_boundary('MC_mdaVibrator', lambda mode, duration, *_: self.audio_events.append({'op': 'vibrate', 'mode': mode, 'duration': duration}) or 0)

    def call(self, name, *args, count=0, timeout_ms=30000):
        self.require_function(name)
        if len(args) > 32 or any(type(v) is not int or not -(2 ** 31) <= v < 2 ** 32 for v in args):
            raise ValueError('Invalid native arguments')
        if not isinstance(count, int) or not 0 <= count <= 1000000000 or not 1 <= timeout_ms <= 30000:
            raise ValueError('Invalid native execution budget')
        self.failure = None
        self.cpu.reg_write(UC_ARM_REG_CPSR, 0x10)
        stack = STACK + 0xff000
        self.cpu.reg_write(UC_ARM_REG_SP, stack)
        self.cpu.reg_write(UC_ARM_REG_LR, RETURN)
        for index, value in enumerate(args):
            if index < 4:
                self.cpu.reg_write(REGS[index], value & 0xffffffff)
            else:
                self.write_u32(stack + (index - 4) * 4, value)
        attempt = {'name': name, 'args': list(args), 'at_ms': self.clock_ms,
                   'instruction_limit': count, 'timeout_ms': timeout_ms}
        self.calls.append(attempt)
        started = time.perf_counter()
        try:
            self.cpu.emu_start(self.symbols[name], RETURN, timeout=timeout_ms * 1000, count=count)
        except UcError as error:
            raise RuntimeError(self.failure or '%s pc=%#x' % (error, self.cpu.reg_read(UC_ARM_REG_PC) - BASE)) from error
        finally:
            attempt['elapsed_ms'] = round((time.perf_counter() - started) * 1000, 3)
            attempt['pc'] = self.cpu.reg_read(UC_ARM_REG_PC)
            attempt['lr'] = self.cpu.reg_read(UC_ARM_REG_LR)
            attempt['args_at_return'] = self.args()
            attempt['stack_tail'] = list(struct.unpack('<16I', self.cpu.mem_read(self.cpu.reg_read(UC_ARM_REG_SP), 64)))
        if self.failure:
            raise RuntimeError(self.failure)
        if self.cpu.reg_read(UC_ARM_REG_PC) != RETURN:
            raise RuntimeError('Native budget/timeout reached at%#x' % (self.cpu.reg_read(UC_ARM_REG_PC) - BASE))
        if self.cpu.reg_read(UC_ARM_REG_SP) != stack:
            raise RuntimeError('Unbalanced native stack')
        return self.cpu.reg_read(UC_ARM_REG_R0)

    def require_function(self, name):
        if self.symbol_info.get(name, (None,))[0] != 'STT_FUNC':
            raise ValueError('Unknown or non-function native symbol %s' % name)

    def data_pointer(self, target, size):
        name, offset = target['symbol'], target.get('offset', 0)
        kind, extent = self.symbol_info.get(name, (None, 0))
        if kind != 'STT_OBJECT' or type(offset) is not int or offset < 0 or offset + size > extent:
            raise ValueError('Data access outside declared native object')
        return self.symbols[name] + offset

    def resolve_argument(self, value):
        if isinstance(value, int):
            return value
        if not isinstance(value, dict):
            raise ValueError('Expected integer or explicit symbol/string argument')
        if set(value).issubset({'symbol', 'offset'}) and 'symbol' in value:
            return self.data_pointer(value, 1)
        if set(value) == {'indirect'}:
            return self.read_u32(self.resolve_argument(value['indirect']))
        if set(value) == {'token_hex'}:
            # Hash-pinned Token ABI: {buffer, offset, length}, three u32s.
            # Token_getByte @0x5e2f0 and Token_get @0x5e338 read +0/+4;
            # Token_isEnd @0x5e2dc compares +4/+8. This supplies input
            # bytes to ORIGINAL parsing code; it does not replace its logic.
            data = bytes.fromhex(value['token_hex'])
            if not 1 <= len(data) <= 1024:
                raise ValueError('Token input must contain 1..1024 bytes')
            buffer = self.allocate(len(data), owner='host:token-buffer')
            self.cpu.mem_write(buffer, data)
            pointer = self.allocate(12, owner='host:token-descriptor')
            self.cpu.mem_write(pointer, struct.pack('<III', buffer, 0, len(data)))
            return pointer
        if set(value) == {'hex'}:
            data = bytes.fromhex(value['hex'])
        elif set(value).issubset({'text', 'encoding'}) and 'text' in value:
            data = value['text'].encode(value.get('encoding', 'ascii')) + b'\0'
        else:
            raise ValueError('Unsupported argument object')
        pointer = self.allocate(len(data), owner='host:argument')
        if data:
            self.cpu.mem_write(pointer, data)
        return pointer

    def read_heap(self, target):
        # Read only an explicitly named global pointer's allocator-owned block.
        # No arbitrary address, dereference chain, state writes or null fallback.
        if not isinstance(target, dict) or set(target) != {'symbol', 'allocation_size', 'size'}:
            raise ValueError('Invalid heap read specification')
        size, extent = target['size'], target['allocation_size']
        if type(size) is not int or type(extent) is not int or not 0 < size <= extent <= 65536:
            raise ValueError('Invalid heap read bounds')
        pointer = self.read_u32(self.data_pointer({'symbol': target['symbol']}, 4))
        if pointer == 0 or self.allocations.get(pointer) != extent:
            raise ValueError('Heap pointer is null or allocation size does not match')
        if getattr(self, 'allocator_profile', 'monotonic-bump-no-reuse') == 'apk-v4-first-fit-8':
            live = self.allocator.live_allocation(pointer)
            if live is None or live.requested_size != extent:
                raise ValueError('Heap pointer is not the current live requested extent')
        return {'read_heap': target, 'pointer': pointer, 'allocation_size': extent,
                'hex': bytes(self.cpu.mem_read(pointer, size)).hex()}

    def commands(self, commands, observations, limits, depth=0):
        if not isinstance(commands, list) or len(commands) > 50000 or depth > 3:
            raise ValueError('Unbounded command list')
        for command in commands:
            if not isinstance(command, dict):
                raise ValueError('Invalid command')
            if 'call' in command and set(command).issubset({'call', 'args'}):
                args = [self.resolve_argument(v) for v in command.get('args', [])]
                result = self.call(command['call'], *args, **limits)
                observations.append({'call': command['call'], 'r0': result})
            elif set(command) == {'clock_ms'}:
                value = command['clock_ms']
                if not isinstance(value, int) or not 0 <= value < 2 ** 41:
                    raise ValueError('Invalid supplied clock')
                self.clock_ms = value
                observations.append(command)
            elif set(command) == {'watch'}:
                self.watch(command['watch'])
                observations.append(command)
            elif set(command) == {'frame'}:
                data = bytes(self.cpu.mem_read(self.framebuffer, 240 * 400 * 2))
                observations.append({'frame': command['frame'], 'width': 240, 'height': 400,
                                     'format': 'RGB565LE', 'sha256': sha(data),
                                     'deflate_base64': base64.b64encode(zlib.compress(data)).decode('ascii')})
            elif set(command) == {'read'}:
                target = command['read']
                size = target['size']
                if not isinstance(size, int) or not 0 < size <= 65536:
                    raise ValueError('Invalid read size')
                pointer = self.data_pointer(target, size)
                observations.append({'read': target, 'hex': bytes(self.cpu.mem_read(pointer, size)).hex()})
            elif set(command) == {'read_heap'}:
                observations.append(self.read_heap(command['read_heap']))
            elif set(command) == {'write'}:
                target = command['write']
                data = bytes.fromhex(target['hex'])
                if not 0 < len(data) <= 65536:
                    raise ValueError('Invalid write size')
                pointer = self.data_pointer(target, len(data))
                self.cpu.mem_write(pointer, data)
                observations.append({'supplied_state': target})
            elif set(command) == {'repeat', 'commands'}:
                if not isinstance(command['repeat'], int) or not 0 <= command['repeat'] <= 5000:
                    raise ValueError('Invalid repeat count')
                for _ in range(command['repeat']):
                    self.commands(command['commands'], observations, limits, depth + 1)
            elif set(command) == {'own_effect_bank'}:
                if command['own_effect_bank'] is not True:
                    raise ValueError('own_effect_bank requires true')
                self.install_own_effect_bank()
                observations.append({'own_effect_bank': True})
            elif set(command) == {'no_birth_arrow'}:
                if command['no_birth_arrow'] is not True:
                    raise ValueError('no_birth_arrow requires true')
                self.install_no_birth_arrow()
                observations.append({'no_birth_arrow': True})
            else:
                raise ValueError('Unknown command')
            if len(self.calls) > 100000 or len(observations) > 100000:
                raise ValueError('Command budget exceeded')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--root', type=Path, default=ROOT)
    parser.add_argument('--output', type=Path)
    parser.add_argument('--call', action='append', default=[])
    parser.add_argument('--instruction-limit', type=int, default=0)
    parser.add_argument('--timeout-ms', type=int, default=30000)
    parser.add_argument('--job-stdin', action='store_true')
    parser.add_argument('--allocator-profile', choices=(BUMP_ALLOCATOR_PROFILE, APK_V4_ALLOCATOR_PROFILE), default=BUMP_ALLOCATOR_PROFILE)
    parser.add_argument('--heap-limit-bytes', type=int, default=DEFAULT_HEAP_BYTES)
    args = parser.parse_args()
    if args.output and args.output.exists():
        raise ValueError('Refusing existing evidence')
    runtime_before = runtime_evidence()
    native = NativePack1(args.root, allocator_profile=args.allocator_profile, heap_limit_bytes=args.heap_limit_bytes)
    native.attach_resources()
    native.attach_screen()
    native.attach_environment()
    native.attach_storage()
    native.attach_audio()
    outcomes = []
    observations = []
    error = None
    try:
        if args.job_stdin:
            job = json.load(sys.stdin)
            if set(job) != {'commands'}:
                raise ValueError('Unknown job fields')
            native.commands(job['commands'], observations, {'count': args.instruction_limit, 'timeout_ms': args.timeout_ms})
        else:
            for name in args.call or ['AndroidInit_initGlobal', 'DM_Initialize']:
                outcomes.append({'name': name, 'r0': native.call(name, count=args.instruction_limit, timeout_ms=args.timeout_ms)})
    except Exception as failure:
        error = str(failure)
    runtime_after = runtime_evidence()
    if runtime_before != runtime_after:
        error = 'CPU/runtime changed during audit'
    result = {'kind': 'original-arm-cpu-with-explicit-host-adapters', 'apk_sha256': APK_SHA,
              'guest_sha256': GUEST_SHA, 'vfs_sha256': VFS_SHA, 'relocations': native.relocations,
              'status': 'INCOMPLETE' if error else 'CALLS_RETURNED', 'error': error, 'calls': native.calls,
              'observations': observations,
              'observed_calls': native.observed_calls,
              'runtime_before': runtime_before, 'runtime_after': runtime_after,
              'outcomes': outcomes, 'resource_reads': native.resource_reads, 'host_calls': native.host_calls,
              'host_trace': {'total': native.host_count, 'by_name': native.host_counts,
                             'ordered_sha256': native.host_digest.hexdigest(), 'recorded': len(native.host_calls),
                             'policy': 'First2048 plus non-bulk-libc, at most10000 records; all calls counted/hashed; hard budget10000000'},
              'storage_events': native.storage_events, 'audio_events': native.audio_events,
              'framebuffer_sha256': sha(native.cpu.mem_read(native.framebuffer, 240 * 400 * 2)),
              'scope': 'CPU instructions execute; resources/screen/libc allocator/clock, MX storage and MC audio are supplied. Not Android or full-game parity.'}
    if hasattr(native, 'own_effect_bank_ids'):
        result['own_effect_bank_ids'] = native.own_effect_bank_ids
    if hasattr(native, 'no_birth_arrow_skips'):
        result['no_birth_arrow_skips'] = native.no_birth_arrow_skips
    if native.allocator_profile == APK_V4_ALLOCATOR_PROFILE:
        result.update(allocator_profile=native.allocator_profile, heap=native.heap_evidence(),
                      guest_memory_service={'profile': 'apk-v4-jni-fixed64MiB', 'freeMemory': APK_V4_JNI_MEMORY_BYTES,
                                            'totalMemory': APK_V4_JNI_MEMORY_BYTES, 'not_arena_budget': True},
                      allocator_diagnostics={'invariants': native.allocator.verify_invariants(),
                                             'receipts': [r.stream_fields() for r in native.allocator.receipts],
                                             'receipt_policy': 'Bounded first receipts; all events counted and ordered-digested; once at final output, not per checkpoint'})
    encoded = json.dumps(result, indent=2) + '\n'
    if args.output:
        with args.output.open('x', encoding='utf8') as out:
            out.write(encoded)
        print(json.dumps({'output': str(args.output), 'status': result['status'], 'error': error, 'outcomes': outcomes, 'resource_reads': len(native.resource_reads)}))
    else:
        print(encoded)
    return 2 if error else 0


if __name__ == '__main__':
    sys.exit(main())
