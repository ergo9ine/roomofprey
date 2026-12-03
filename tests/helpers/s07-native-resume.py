import struct, json, io, zipfile
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path[:0] = [
    str(ROOT / '.analysis/native-audit/deps'),
    str(ROOT / '.analysis/rop1/unicorn-runtime'),
]

from elftools.elf.elffile import ELFFile
from unicorn import Uc, UC_ARCH_ARM, UC_MODE_ARM, UC_HOOK_CODE
import pathlib as _uc_pathlib, sys as _uc_sys
_uc_audit = str(_uc_pathlib.Path(__file__).resolve().parents[2] / 'tools' / 'rop-audit')
if _uc_audit not in _uc_sys.path:
    _uc_sys.path.insert(0, _uc_audit)
from uc_session import UcSession
from unicorn.arm_const import UC_ARM_REG_R0, UC_ARM_REG_R2, UC_ARM_REG_SP, UC_ARM_REG_LR, UC_ARM_REG_PC

uc=UcSession(UC_ARCH_ARM,UC_MODE_ARM)
uc.mem_map(0,0x400000)
uc.mem_map(0x60000000,0x1000)
uc.mem_map(0x70000000,0x100000)
with zipfile.ZipFile(ROOT / 'roomofprey1_64bit_v6.apk') as apk:
    elf=ELFFile(io.BytesIO(apk.read('assets/guest/libroomofprey1.arm32')))
    syms={s.name:int(s['st_value']) for sec in elf.iter_sections() if sec['sh_type'] in ['SHT_SYMTAB','SHT_DYNSYM'] for s in sec.iter_symbols()}
    for seg in elf.iter_segments():
        if seg['p_type']=='PT_LOAD': uc.mem_write(int(seg['p_vaddr']),seg.data())
def u32(a): return struct.unpack('<I',uc.mem_read(a,4))[0]
def w32(a,n): uc.mem_write(a,struct.pack('<I',n))
def byte(name,n): uc.mem_write(syms[name],bytes([n]))
clip=0x200000
clip_slot=u32(0x766b0+0x508)
w32(clip_slot,clip); w32(clip,2); w32(clip+4,123)
uc.mem_write(clip+0x1c,b'\x01')
byte('_bOnOffBg',1); byte('_bBgmPlaying',1);byte('_currentBgmClipIdx',8)
# MenuFrame_SetElementFunc0x51f2c passes repeat1 to SM_PlayBg;
# PlayBgmSound0x5c748 retains it in the GOT slot0x9b8 used by0x5ca50.
uc.mem_write(u32(0x766b0+0x9b8),b'\x01')
events=[]; player=True
def hook(uc,pc,size,user):
    global player
    result=None
    if pc==0x60000000: uc.emu_stop(); return
    if pc in [0x65870,0x62930]: result=0
    elif pc==0x65ea4:
        events.append({'call':'clipStopMusic','handle':uc.reg_read(UC_ARM_REG_R2)})
        player=False;result=0
    elif pc==0x65e04:
        events.append({'call':'clipResumeMusic','result':0 if player else -1})
        result=0 if player else 0xffffffff
    elif pc==0x65ef4:
        events.append({'call':'clipPlayMusic','handle':uc.reg_read(UC_ARM_REG_R2),'repeat':u32(uc.reg_read(UC_ARM_REG_SP)),'recreatesReleasedPlayer':not player})
        player=True;result=0
    if result is not None:
        uc.reg_write(UC_ARM_REG_R0,result);uc.reg_write(UC_ARM_REG_PC,uc.reg_read(UC_ARM_REG_LR))
uc.hook_add(UC_HOOK_CODE,hook)
def call(name):
    uc.reg_write(UC_ARM_REG_SP,0x700ff000);uc.reg_write(UC_ARM_REG_LR,0x60000000)
    uc.emu_start(syms[name],0x60000000,count=10000)
    return {'after':name,'player':player,'playingByte':uc.mem_read(syms['_bBgmPlaying'],1)[0],
            'clipIndex':uc.mem_read(syms['_currentBgmClipIdx'],1)[0],'events':list(events)}
trace=[call('StopBgmSound'),call('ResumeSound'),call('CheckPlayBGM'),call('CheckPlayBGM')]
# SM_soundMgrInit0x5c8c8 clears _bBgmPlaying; LoadBGMSound0x5c950
# installs the MEDIAPLAYER clip without changing that byte. The same
# post-Render service therefore starts it during HandsOn's title handoff.
events=[];player=False;byte('_bBgmPlaying',0);byte('_currentBgmClipIdx',255)
entry_service=call('CheckPlayBGM')
print(json.dumps({'trace':trace,'entryService':entry_service},indent=2))
