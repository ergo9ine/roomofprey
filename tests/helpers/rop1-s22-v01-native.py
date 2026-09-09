"""Execute the APK pause/resume LCD texture lifecycle from roomofprey1_64bit_v6.apk."""
import io
import json
from pathlib import Path
import struct
import sys
import zipfile

ROOT = Path(__file__).resolve().parents[2]
# Explicit runtime paths: never depend on the caller's PYTHONPATH or scratch/.
sys.path[:0] = [
    str(ROOT / '.analysis/native-audit/deps'),
    str(ROOT / '.analysis/rop1/unicorn-runtime'),
]
from capstone import Cs, CS_ARCH_ARM64, CS_MODE_ARM
from elftools.elf.elffile import ELFFile
from unicorn import Uc, UC_ARCH_ARM, UC_ARCH_ARM64, UC_MODE_ARM, UC_HOOK_CODE
from unicorn.arm_const import (
    UC_ARM_REG_LR,
    UC_ARM_REG_PC,
    UC_ARM_REG_R0,
    UC_ARM_REG_R1,
    UC_ARM_REG_R2,
    UC_ARM_REG_R3,
    UC_ARM_REG_SP,
)
from unicorn.arm64_const import (
    UC_ARM64_REG_LR,
    UC_ARM64_REG_SP,
    UC_ARM64_REG_W0,
    UC_ARM64_REG_W1,
    UC_ARM64_REG_X0,
    UC_ARM64_REG_X8,
)

apk = zipfile.ZipFile(ROOT / 'roomofprey1_64bit_v6.apk')
guest_bytes = apk.read('assets/guest/libroomofprey1.arm32')
host_bytes = apk.read('lib/arm64-v8a/libmidas_bridge.so')
dex = apk.read('classes.dex')

u16 = lambda at: struct.unpack_from('<H', dex, at)[0]
u32 = lambda at: struct.unpack_from('<I', dex, at)[0]


def verify_dex():
    def leb(at):
        value = shift = 0
        while True:
            byte = dex[at]
            at += 1
            value |= (byte & 127) << shift
            if byte < 128:
                return value, at
            shift += 7

    strings = []
    for i in range(u32(56)):
        _, at = leb(u32(u32(60) + 4 * i))
        strings.append(dex[at:dex.index(0, at)].decode('utf8', 'replace'))
    types = [strings[u32(u32(68) + 4 * i)] for i in range(u32(64))]
    methods = [
        f'{types[u16(u32(92) + 8 * i)]}.{strings[u32(u32(92) + 8 * i + 4)]}'
        for i in range(u32(88))
    ]

    def invokes_in(code_offset, limit_words=None):
        insns_size = limit_words if limit_words is not None else u32(code_offset + 12)
        pc = code_offset + 16
        end = pc + insns_size * 2
        calls = []
        while pc < end:
            op = u16(pc) & 0xFF
            if op in (0x6E, 0x6F, 0x70, 0x71, 0x72):
                calls.append({'pc': hex(pc), 'method': methods[u16(pc + 2)]})
                pc += 6
            elif op in (0x14, 0x17, 0x26, 0x2B, 0x2C):
                pc += 6
            elif op in (
                0x02, 0x05, 0x08, 0x13, 0x15, 0x16, 0x19, 0x1A, 0x1C, 0x1F,
                0x20, 0x22, 0x23, 0x2D, 0x2E, 0x2F, 0x30, 0x31,
            ) or (0x32 <= op <= 0x3D) or (0x44 <= op <= 0x6D) or (0x90 <= op <= 0xAF):
                pc += 4
            else:
                pc += 2
        return calls

    return {
        'pauseLambda': invokes_in(0x3CE54),
        'resumeHelper': invokes_in(0x3D254),
        'onDrawFrameHead': invokes_in(0x3CF98, limit_words=16),
    }


def verify_host_arm64():
    elf = ELFFile(io.BytesIO(host_bytes))
    segs = [s for s in elf.iter_segments() if s['p_type'] == 'PT_LOAD']
    end = max(s['p_vaddr'] + s['p_memsz'] for s in segs)

    def hread(addr, size):
        for s in segs:
            v, d = s['p_vaddr'], s.data()
            if v <= addr < v + len(d):
                return d[addr - v : addr - v + size]
        return b''

    cs = Cs(CS_ARCH_ARM64, CS_MODE_ARM)
    resolved = {}
    last_page = 0
    last_str = None
    for insn in cs.disasm(hread(0x1AFE70, 20 * 4), 0x1AFE70):
        if insn.mnemonic == 'adrp':
            last_page = int(insn.op_str.split('#')[1], 16)
        elif insn.mnemonic == 'add' and 'x1, x1, #' in insn.op_str:
            raw = hread(last_page + int(insn.op_str.split('#')[1], 16), 80)
            last_str = raw[:raw.index(0)].decode('ascii')
        elif insn.mnemonic == 'str' and '[x28, #' in insn.op_str and last_str:
            slot = int(insn.op_str.split('#')[1].rstrip(']'), 16)
            resolved[hex(slot)] = last_str

    uc = Uc(UC_ARCH_ARM64, UC_MODE_ARM)
    uc.mem_map(0, (end + 4095) & ~4095)
    for s in segs:
        uc.mem_write(s['p_vaddr'], s.data())
    uc.mem_map(0x40000000, 0x100000)

    # Execute guest-pointer translation 0x1bf4ac (used by glTexImage2D 0x1bc7d8) for NULL (w1=0).
    sp = 0x40080000
    ret_stop = 0x400F0000
    uc.reg_write(UC_ARM64_REG_SP, sp)
    uc.reg_write(UC_ARM64_REG_LR, ret_stop)
    uc.reg_write(UC_ARM64_REG_X0, 0x40010000)
    uc.reg_write(UC_ARM64_REG_W1, 0)
    uc.emu_start(0x1BF4AC, ret_stop, count=200)
    null_ptr_result = uc.reg_read(UC_ARM64_REG_X0)

    # Execute post-frame 0x1ab01c: verify it only consumes exit byte [state + 0xb68].
    state_ptr = 0x40020000
    state_obj = 0x40021000
    uc.mem_write(state_ptr, struct.pack('<Q', state_obj))
    uc.mem_write(state_obj + 0xB68, b'\x01')
    uc.reg_write(UC_ARM64_REG_SP, sp)
    uc.reg_write(UC_ARM64_REG_LR, ret_stop)
    uc.reg_write(UC_ARM64_REG_X0, state_ptr)
    uc.emu_start(0x1AB01C, ret_stop, count=50)
    exit_flag_returned = uc.reg_read(UC_ARM64_REG_W0)
    exit_flag_after = uc.mem_read(state_obj + 0xB68, 1)[0]

    return {
        'slots': resolved,
        'nullGuestPointerTranslated': null_ptr_result,
        'postFrameExitConsumed': [exit_flag_returned, exit_flag_after],
    }


def verify_guest_arm32():
    elf = ELFFile(io.BytesIO(guest_bytes))
    segs = [s for s in elf.iter_segments() if s['p_type'] == 'PT_LOAD']
    end = max(s['p_vaddr'] + s['p_memsz'] for s in segs)

    uc = Uc(UC_ARCH_ARM, UC_MODE_ARM)
    uc.mem_map(0, (end + 4095) & ~4095)
    for s in segs:
        uc.mem_write(s['p_vaddr'], s.data())
    uc.mem_map(0x40000000, 0x200000)

    # Apply ELF .rel.dyn relocations so GOT globals/functions resolve natively.
    dynsym = elf.get_section_by_name('.dynsym')
    reldyn = elf.get_section_by_name('.rel.dyn')
    extern_cursor = 0x400E0000
    for rel in reldyn.iter_relocations():
        rtype = rel['r_info_type']
        off = rel['r_offset']
        if rtype == 23:  # R_ARM_RELATIVE
            addend = struct.unpack('<I', uc.mem_read(off, 4))[0]
            uc.mem_write(off, struct.pack('<I', addend))
        elif rtype in (21, 2):  # R_ARM_GLOB_DAT / R_ARM_ABS32
            sym = dynsym.get_symbol(rel['r_info_sym'])
            val = sym['st_value']
            if val == 0:
                val = extern_cursor
                extern_cursor += 0x100
            uc.mem_write(off, struct.pack('<I', val))

    # Set up MIDASKernelManager singleton (*0x76b08 -> s_instance -> mgr).
    mgr = 0x40010000
    s_instance_addr = struct.unpack('<I', uc.mem_read(0x76B08, 4))[0]
    uc.mem_write(s_instance_addr, struct.pack('<I', mgr))

    # Populate manager display fields: 240x400 16bpp RGB565 on 360x640, scale 1.5, nearest (flag 0).
    uc.mem_write(mgr + 0x4F4, struct.pack('<I', 16))
    uc.mem_write(mgr + 0x4FC, struct.pack('<II', 240, 400))
    uc.mem_write(mgr + 0x624, struct.pack('<II', 360, 640))
    uc.mem_write(mgr + 0x63C, struct.pack('<f', 1.5))
    uc.mem_write(mgr + 0x640, struct.pack('<IIII', 0, 0, 0, 20))
    uc.mem_write(mgr + 0x650, struct.pack('<I', 0))

    # Retained 240x400 RGB565 CPU framebuffer with non-black pixels.
    cpu_lcd = 0x40040000
    uc.mem_write(cpu_lcd, struct.pack('<H', 0xF81F) * (240 * 400))

    heap_ptr = [0x40020000]
    next_tex_id = [1]
    now_ms = [1000]
    gl_events = []
    timer_callbacks = []

    def ret_caller(u, val=0):
        u.reg_write(UC_ARM_REG_R0, val & 0xFFFFFFFF)
        u.reg_write(UC_ARM_REG_PC, u.reg_read(UC_ARM_REG_LR))

    def hook_alloc(u, address, size, _):
        n = u.reg_read(UC_ARM_REG_R0)
        out = heap_ptr[0]
        heap_ptr[0] = (out + max(16, (n + 15) & ~15))
        u.mem_write(out, b'\x00' * max(16, n))
        ret_caller(u, out)

    def hook_noop(u, address, size, _):
        ret_caller(u, 0)

    def hook_pow(u, address, size, _):
        words = [u.reg_read(r) for r in (UC_ARM_REG_R0, UC_ARM_REG_R1, UC_ARM_REG_R2, UC_ARM_REG_R3)]
        a, b = struct.unpack('<dd', struct.pack('<4I', *words))
        lo, hi = struct.unpack('<2I', struct.pack('<d', a ** b))
        u.reg_write(UC_ARM_REG_R0, lo)
        u.reg_write(UC_ARM_REG_R1, hi)
        u.reg_write(UC_ARM_REG_PC, u.reg_read(UC_ARM_REG_LR))

    def hook_ftime(u, address, size, _):
        buf = u.reg_read(UC_ARM_REG_R0)
        sec = now_ms[0] // 1000
        millitm = now_ms[0] % 1000
        u.mem_write(buf, struct.pack('<IHhh', sec, millitm, 0, 0))
        ret_caller(u, 0)

    def hook_gen_textures(u, address, size, _):
        count = u.reg_read(UC_ARM_REG_R0)
        dst = u.reg_read(UC_ARM_REG_R1)
        ids = []
        for i in range(count):
            tid = next_tex_id[0]
            next_tex_id[0] += 1
            u.mem_write(dst + 4 * i, struct.pack('<I', tid))
            ids.append(tid)
        gl_events.append({'op': 'glGenTextures', 'ids': ids})
        ret_caller(u, 0)

    def hook_delete_textures(u, address, size, _):
        count = u.reg_read(UC_ARM_REG_R0)
        src = u.reg_read(UC_ARM_REG_R1)
        ids = [struct.unpack('<I', u.mem_read(src + 4 * i, 4))[0] for i in range(count)]
        gl_events.append({'op': 'glDeleteTextures', 'ids': ids})
        ret_caller(u, 0)

    def hook_bind_texture(u, address, size, _):
        gl_events.append({'op': 'glBindTexture', 'id': u.reg_read(UC_ARM_REG_R1)})
        ret_caller(u, 0)

    def hook_tex_image_2d(u, address, size, _):
        sp_val = u.reg_read(UC_ARM_REG_SP)
        width = u.reg_read(UC_ARM_REG_R3)
        height, border, fmt, typ, pixels = struct.unpack('<5I', u.mem_read(sp_val, 20))
        gl_events.append({
            'op': 'glTexImage2D',
            'width': width,
            'height': height,
            'border': border,
            'format': fmt,
            'type': typ,
            'pixels': pixels,
        })
        ret_caller(u, 0)

    def hook_tex_sub_image_2d(u, address, size, _):
        sp_val = u.reg_read(UC_ARM_REG_SP)
        w, h, fmt, typ, pixels = struct.unpack('<5I', u.mem_read(sp_val, 20))
        gl_events.append({'op': 'glTexSubImage2D', 'width': w, 'height': h, 'pixels': pixels})
        ret_caller(u, 0)

    def hook_draw_arrays(u, address, size, _):
        gl_events.append({
            'op': 'glDrawArrays',
            'mode': u.reg_read(UC_ARM_REG_R0),
            'first': u.reg_read(UC_ARM_REG_R1),
            'count': u.reg_read(UC_ARM_REG_R2),
        })
        ret_caller(u, 0)

    def hook_timer_cb(u, address, size, _):
        timer_callbacks.append(now_ms[0])
        ret_caller(u, 0)

    def hook_frame_rate_menu(u, address, size, _):
        ret_caller(u, 0)

    uc.hook_add(UC_HOOK_CODE, hook_alloc, begin=0x1C9A4, end=0x1C9A4)  # operator new
    uc.hook_add(UC_HOOK_CODE, hook_alloc, begin=0x1C6F8, end=0x1C6F8)  # malloc
    for addr in (
        0x1C704, 0x1C980,  # operator delete, free
        0x1C758, 0x1C92C,  # pthread_mutex_lock, pthread_mutex_unlock
        0x1C638, 0x1C644, 0x1C668, 0x1C698, 0x1C6A4, 0x1C6B0, 0x1C6BC,
        0x1C74C, 0x1C764, 0x1C848, 0x1C854, 0x1C86C, 0x1C89C, 0x1C968, 0x1C974,
    ):
        uc.hook_add(UC_HOOK_CODE, hook_noop, begin=addr, end=addr)
    uc.hook_add(UC_HOOK_CODE, hook_pow, begin=0x1C938, end=0x1C938)
    uc.hook_add(UC_HOOK_CODE, hook_ftime, begin=0x1C9C8, end=0x1C9C8)
    uc.hook_add(UC_HOOK_CODE, hook_gen_textures, begin=0x1C9BC, end=0x1C9BC)
    uc.hook_add(UC_HOOK_CODE, hook_delete_textures, begin=0x1C830, end=0x1C830)
    uc.hook_add(UC_HOOK_CODE, hook_bind_texture, begin=0x1C80C, end=0x1C80C)
    uc.hook_add(UC_HOOK_CODE, hook_tex_image_2d, begin=0x1C8A8, end=0x1C8A8)
    uc.hook_add(UC_HOOK_CODE, hook_tex_sub_image_2d, begin=0x1C908, end=0x1C908)
    uc.hook_add(UC_HOOK_CODE, hook_draw_arrays, begin=0x1C8C0, end=0x1C8C0)
    uc.hook_add(UC_HOOK_CODE, hook_timer_cb, begin=0x56874, end=0x56874)
    uc.hook_add(UC_HOOK_CODE, hook_frame_rate_menu, begin=0x56760, end=0x56760)

    stop = 0x400F0000
    sp = 0x40180000

    def call_arm(fn, r0=0, r1=0):
        uc.reg_write(UC_ARM_REG_SP, sp)
        uc.reg_write(UC_ARM_REG_LR, stop)
        uc.reg_write(UC_ARM_REG_R0, r0)
        uc.reg_write(UC_ARM_REG_R1, r1)
        uc.emu_start(fn, stop, count=200000)

    # 1. Initial createTextures + upload of retained CPU framebuffer before pause.
    call_arm(0x68D28, mgr)
    tex_before = struct.unpack('<I', uc.mem_read(mgr + 0x658, 4))[0]
    uc.reg_write(UC_ARM_REG_SP, sp - 16)
    uc.mem_write(sp - 16, struct.pack('<II', 400, cpu_lcd))
    uc.reg_write(UC_ARM_REG_LR, stop)
    uc.reg_write(UC_ARM_REG_R0, tex_before)
    uc.reg_write(UC_ARM_REG_R1, 0)
    uc.reg_write(UC_ARM_REG_R2, 0)
    uc.reg_write(UC_ARM_REG_R3, 240)
    uc.emu_start(0x69EA0, stop, count=20000)  # Texture2D::subImage

    gl_events.clear()
    # 2. Pause: Java_co_kr_eamobile_CletEntry_nativePauseApp (0x65510).
    call_arm(0x65510, 0, 0)
    pause_events = list(gl_events)
    tex_during_pause = struct.unpack('<I', uc.mem_read(mgr + 0x658, 4))[0]

    gl_events.clear()
    # 3. Resume at t=1000: Show arms MyTimer_setTimer (0x56818), then nativeResumeApp (0x65554).
    now_ms[0] = 1000
    g_my_timer_slot = struct.unpack('<I', uc.mem_read(0x770CC, 4))[0]
    if g_my_timer_slot == 0:
        g_my_timer_slot = 0x40030000
        uc.mem_write(0x770CC, struct.pack('<I', g_my_timer_slot))
    call_arm(0x56818)  # MyTimer_setTimer
    call_arm(0x65554, 0, 0)  # nativeResumeApp
    resume_events = list(gl_events)

    # 4. Poll nativeLoop (0x6533c) at t=1000, 1010, 1020 (pre-timerCB) and t=1021 (first due tick).
    loops = []
    for t in (1000, 1010, 1020, 1021):
        now_ms[0] = t
        gl_events.clear()
        before_cb = len(timer_callbacks)
        call_arm(0x6533C, 0, 0)
        loops.append({
            'time': t,
            'timerCallbacks': len(timer_callbacks) - before_cb,
            'uploads': sum(1 for e in gl_events if e['op'] == 'glTexSubImage2D'),
            'draws': sum(1 for e in gl_events if e['op'] == 'glDrawArrays'),
        })

    cpu_nonblack = sum(
        1 for (w,) in struct.iter_unpack('<H', uc.mem_read(cpu_lcd, 240 * 400 * 2)) if w != 0
    )
    return {
        'pauseEvents': pause_events,
        'texClearedOnPause': tex_during_pause == 0,
        'resumeEvents': resume_events,
        'loops': loops,
        'cpuFramebufferNonBlackWords': cpu_nonblack,
    }


print(json.dumps({
    'dex': verify_dex(),
    'host': verify_host_arm64(),
    'guest': verify_guest_arm32(),
}))
