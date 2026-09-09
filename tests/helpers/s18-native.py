import io, json, struct, sys, zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path[:0] = [str(ROOT / '.analysis/native-audit/deps'), str(ROOT / '.analysis/rop1/unicorn-runtime')]
from elftools.elf.elffile import ELFFile
from unicorn import Uc, UC_ARCH_ARM, UC_MODE_ARM, UC_HOOK_CODE
from unicorn.arm_const import *

class Native:
    def __init__(self):
        with zipfile.ZipFile(ROOT / 'roomofprey1_64bit_v6.apk') as apk:
            elf = ELFFile(io.BytesIO(apk.read('assets/guest/libroomofprey1.arm32')))
        self.u = Uc(UC_ARCH_ARM, UC_MODE_ARM)
        self.u.mem_map(0, 0x100000)
        self.u.mem_map(0x1000000, 0x200000)
        self.u.mem_map(0x3000000, 0x10000)
        for seg in elf.iter_segments():
            if seg['p_type'] == 'PT_LOAD': self.u.mem_write(seg['p_vaddr'], seg.data())
        self.syms = {s.name: s['st_value'] for s in elf.get_section_by_name('.symtab').iter_symbols() if s.name}
        self.hooks = {}
        self.external = {}
        for section in elf.iter_sections():
            if section['sh_type'] != 'SHT_REL': continue
            syms = elf.get_section(section['sh_link'])
            for rel in section.iter_relocations():
                kind = rel['r_info_type']
                if kind not in [2, 21, 22]: continue
                s = syms.get_symbol(rel['r_info_sym'])
                addr = s['st_value']
                if not addr:
                    if s.name not in self.external:
                        self.external[s.name] = 0x3001000 + len(self.external) * 4
                    addr = self.external[s.name]
                if kind == 2: addr += self.read(rel['r_offset'])
                self.write(rel['r_offset'], addr)
        self.u.hook_add(UC_HOOK_CODE, self.hook)
        self.alloc = 0x1000000
        self.samples = []
        self.reads = []
        self.stub('MC_knlCurrentTime', self.clock)
    def read(self, a, fmt='I'): return struct.unpack('<'+fmt, self.u.mem_read(a, struct.calcsize(fmt)))[0]
    def write(self, a, v, fmt='I'): self.u.mem_write(a, struct.pack('<'+fmt, v & ((1 << (8*struct.calcsize(fmt))) - 1)))
    def allocate(self, n):
        a = self.alloc; self.alloc += (n+7)&~7
        return a
    def pointer(self, name, size):
        a = self.allocate(size); self.write(self.syms[name], a); return a
    def stub(self, name, fn=lambda: 0): self.hooks[self.syms.get(name, self.external.get(name))] = fn
    def clock(self):
        if not self.samples: raise AssertionError('unexpected clock read')
        value = self.samples.pop(0); self.reads.append(value); return value
    def hook(self, u, addr, size, _):
        if addr in self.hooks:
            result = self.hooks[addr]()
            if result is not None:
                u.reg_write(UC_ARM_REG_R0, result & 0xffffffff)
                u.reg_write(UC_ARM_REG_R1, (result >> 32) & 0xffffffff)
            u.reg_write(UC_ARM_REG_PC, u.reg_read(UC_ARM_REG_LR))
        elif addr in self.external.values():
            raise AssertionError('unstubbed external: '+str([k for k,v in self.external.items() if v == addr]))
    def call(self, name, *args):
        self.u.reg_write(UC_ARM_REG_SP, 0x11fff00)
        self.u.reg_write(UC_ARM_REG_LR, 0x3000000)
        for r, a in zip([UC_ARM_REG_R0,UC_ARM_REG_R1,UC_ARM_REG_R2,UC_ARM_REG_R3], args): self.u.reg_write(r,a&0xffffffff)
        self.u.emu_start(self.syms[name], 0x3000000, timeout=2000000, count=100000)
        assert self.u.reg_read(UC_ARM_REG_PC) == 0x3000000, hex(self.u.reg_read(UC_ARM_REG_PC))
        return self.u.reg_read(UC_ARM_REG_R0) | self.u.reg_read(UC_ARM_REG_R1) << 32

def steam():
    n = Native()
    dry = n.pointer('_iIDMiniDry',392)
    info = n.pointer('_iIDMiniInfo',24)
    n.write(info+12,255,'B'); n.write(n.syms['_iCurMiniIdx'],1,'B')
    # Resolve each GOT target directly from the KeyPressed literals.
    got = 0x54000+8+n.read(0x54094)
    key = n.read(got+n.read(0x54098))
    n.write(key,-9999)
    n.samples = [100000,101499,101499,101500]
    n.call('MiniGame_KeyPressed',-5)
    n.call('MiniGame_KeyProc')
    heat = n.read(dry+8,'q')
    motion = n.call('MiniGame_Dry_getBackMotion',heat,0) & 0xffffffff
    return {'reads': n.reads, 'heat': heat, 'stage': motion-1}

def pump(wall):
    # timerLoop 0x690ec: currentTime 0x69110; strict +10 gate 0x69220..24.
    n = Native(); manager = n.allocate(0x600); timer = n.allocate(32); scheduled = []
    n.write(manager+16,timer+8); n.write(timer,100050,'Q'); n.write(timer+24,1,'B')
    n.hooks[0x690b8] = n.clock; n.samples = [wall]
    n.hooks[0x60e04] = lambda: 0
    n.hooks[0x68460] = lambda: scheduled.append(True) or 0
    n.call('_ZN18MIDASKernelManager9timerLoopEv',manager)
    return {'wall':wall,'scheduled':len(scheduled)}

def reservation():
    # MyTimer_setTimerAfterPaint 0x56780 computes delay; SetTimer 0x62104
    # samples again before storing armNow+delay at 0x62128.
    n = Native(); manager = n.allocate(64)
    n.hooks[0x5693c] = lambda: 0
    n.hooks[0x68354] = lambda: 0
    n.hooks[0x68374] = lambda: manager
    n.hooks[0x690b8] = n.clock
    n.write(n.syms['_mTimer'],100000,'Q')
    n.write(n.syms['_mTimer']+8,71,'Q')
    n.samples = [100005,100006]
    n.call('MyTimer_setTimerAfterPaint')
    return {'reads':n.reads,'deadline':n.read(n.syms['_mTimer']+24,'Q')}

def loader_input():
    # LoadFrame_setLoadWhat 0x4d548 -> SetElementFunc 0x4d4ec installs
    # MainFrame_NullKey 0x4d978 for both keys throughout loader6. PointPress
    # 0x4d980 and PointRelease 0x4d9a8 dispatch through their nBASE slots.
    n = Native()
    n.write(n.syms['_lcdG'] + 0x44, 240)
    n.write(n.syms['_lcdG'] + 0x48, 320)
    n.call('LoadFrame_setLoadWhat', 6)
    callbacks = {name: n.read(n.syms['nBASE_' + name])
                 for name in ['KeyPressed', 'KeyReleased', 'PointPress', 'PointRelease']}
    before = bytes(n.u.mem_read(0, 0x100000))
    for key in [-5, -7, -16, 2, 8]:
        n.call('MainFrame_KeyPressed', key)
        n.call('MainFrame_KeyReleased', key)

    cancel_keys, released_points = [], []
    def observe(u, addr, size, _):
        # Observe without replacing either native callback (both bx lr).
        if addr == n.syms['MainFrame_NullKey']:
            key = u.reg_read(UC_ARM_REG_R0)
            cancel_keys.append(key if key < 0x80000000 else key - 0x100000000)
        elif addr == n.syms['MainFrame_NullPoint']:
            released_points.append([u.reg_read(UC_ARM_REG_R0), u.reg_read(UC_ARM_REG_R1)])
    n.u.hook_add(UC_HOOK_CODE, observe)
    # checkPointCancel 0x4dc94..0x4dcf4: (200,300) is inside the
    # 240x320 cancel zone and must dispatch -16 to the installed NullKey.
    n.call('MainFrame_PointPress', 200, 300)
    n.call('MainFrame_PointRelease', 200, 300)
    return {'keys': [hex(callbacks[name]) for name in ['KeyPressed', 'KeyReleased']],
            'pointPress': hex(callbacks['PointPress']), 'pointRelease': hex(callbacks['PointRelease']),
            'cancelKeys': cancel_keys, 'releasedPoints': released_points,
            'unchanged': before == bytes(n.u.mem_read(0, 0x100000))}

def load_timer():
    # loadTimer 0x3d19c -> TimerOn 0x3d15c -> DM_LoadImage 0x3d184
    # -> TimerPause 0x3d110. A successful strip load consumes 15ms.
    n = Native(); state = n.allocate(128); images = []
    n.stub('GameFrame_Get',lambda: state)
    def image():
        a = n.u.reg_read(UC_ARM_REG_R1)
        images.append(bytes(n.u.mem_read(a,32)).split(b'\0')[0].decode())
        return 0
    n.stub('DM_LoadImage',image)
    n.call('GameFrame_TimerInit'); n.samples = [100000,100015]
    n.call('GameFrame_loadTimer',120000,0)
    return {'reads':n.reads,'images':images,'remaining':n.call('GameFrame_getTimerLimit'),'bank':n.read(state+24,'q')}

def callback_start():
    # timerCB 0x5687c/0x56890 records a fresh sample before Process/Render.
    n = Native(); n.samples = [100051]
    n.u.reg_write(UC_ARM_REG_SP,0x11fff00)
    n.u.emu_start(n.syms['timerCB'],0x56894,count=100)
    start = n.read(n.syms['_mTimer'],'Q')
    manager = n.allocate(64)
    n.hooks[0x5693c] = lambda: 0
    n.hooks[0x68354] = lambda: 0
    n.hooks[0x68374] = lambda: manager
    n.hooks[0x690b8] = n.clock
    n.write(n.syms['_mTimer']+8,71,'Q'); n.samples = [100055,100055]
    n.call('MyTimer_setTimerAfterPaint')
    return {'reads':n.reads,'start':start,'deadline':n.read(n.syms['_mTimer']+24,'Q')}

def slate_move(at):
    # Sla_Move 0x52e40 samples at movement; 0x52eac selects 3px iff >500.
    n = Native(); slate = n.pointer('_iIDMiniSla',64)
    n.write(slate+8,103,'H'); n.write(slate+20,103,'H')
    n.write(n.syms['_iCurMiniIdx'],3,'B')
    got = 0x54000+8+n.read(0x54094)
    n.write(n.read(got+n.read(0x54098)),-9999)
    n.samples = [100000,at]
    n.call('MiniGame_KeyPressed',-1); n.call('MiniGame_Sla_Move',1)
    return {'reads':n.reads,'y':n.read(slate+8,'h')}

def lock_popup(mini_id=4, success=False):
    # ROP1-B04 documents an approved deviation: MiniGame_Render repeats at
    # 0x54f74..0x54ffc BEFORE reading the popup byte at 0x55008.
    n = Native(); lock = n.pointer('_iIDMiniLock',64); info = n.pointer('_iIDMiniInfo',24)
    n.write(n.syms['_iCurMiniIdx'],mini_id,'B'); n.write(info+12,255,'B')
    # MiniGame_Lock_Suc 0x52a5c reads LOCK_ANSWER_1 (0x6e670) for ID4.
    digits = list(n.u.mem_read(n.syms['LOCK_ANSWER_1'],3)) if success else [2,0,0]
    for index, digit in enumerate(digits): n.write(lock+1+index,digit,'B')
    n.write(lock+4,0,'H'); n.write(lock+6,0,'B')
    got = 0x54d9c+8+n.read(0x55810)
    anchor_off = n.read(0x55828); release_off = n.read(0x5582c); lock_off = n.read(0x55820)
    n.write(n.read(got+anchor_off),100000,'Q'); n.write(n.read(got+release_off),-1,'Q')
    keygot = 0x54000+8+n.read(0x54094)
    n.write(n.read(keygot+n.read(0x54098)),-9999)
    n.stub('GameFrame_TimerPause'); n.hooks[0x5c6c0] = lambda: 0
    n.samples = [101002]
    n.call('MiniGame_KeyPressed',-5); n.call('MiniGame_KeyProc')
    popup = n.read(info+12,'b'); frames = []
    # Execute the original ARM repeat block with its GOT/stack context;
    # drawing is excluded, but KeyProc and digit mutation run from the APK.
    for wall in range(101003,101007):
        n.u.reg_write(UC_ARM_REG_R4,got); n.u.reg_write(UC_ARM_REG_R7,anchor_off)
        n.u.reg_write(UC_ARM_REG_SP,0x11fff00); n.write(0x11fff00+0x2c,lock_off)
        n.samples=[wall]; n.u.emu_start(0x54f74,0x55000,timeout=2000000,count=500)
        assert n.u.reg_read(UC_ARM_REG_PC) == 0x55000
        frames.append({'counter':n.read(lock+4,'h'),'digit':n.read(lock+1,'b')})
    return {'popup':popup,'frames':frames,'release':n.read(n.read(got+release_off),'q')}

if __name__ == '__main__':
    name = sys.argv[1]
    cases = {'steam':steam, 'pump':lambda: [pump(t) for t in [100525,99500,100040,100041]], 'reservation':reservation, 'load_timer':load_timer, 'callback_start':callback_start, 'lock_popup':lock_popup, 'lock_popup_5':lambda:lock_popup(5), 'lock_popup_success':lambda:lock_popup(4,True), 'slate':lambda:[slate_move(at) for at in [100500,100501]]}
    cases['loader_input'] = loader_input
    print(json.dumps(cases[name]()))
