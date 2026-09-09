"""AGY PreToolUse gate: pinned regular-file reads only, deny everything else.

This is tool-level control, not a Windows process/OS sandbox. The host must
load the hook and honor deny. Do not grant terminal/MCP/subagent exceptions.
"""
import argparse
import hashlib
import json
import os
from pathlib import Path
import stat
import sys

MAX_PAYLOAD = 65536
MAX_FILE = 16 * 1024 * 1024


def strict_json(raw):
    def unique(pairs):
        value = {}
        for key, item in pairs:
            if key in value:
                raise ValueError('duplicate-key')
            value[key] = item
        return value
    def bad_constant(value):
        raise ValueError('nonfinite')
    return json.loads(raw, object_pairs_hook=unique, parse_constant=bad_constant)


def digest(raw):
    return hashlib.sha256(raw).hexdigest()


def safe_regular_file(value):
    if not isinstance(value,str) or not value or len(value)>1024 or any(ord(c)<32 for c in value):
        raise ValueError('invalid-path')
    path = Path(value)
    if not path.is_absolute() or '..' in path.parts or '.' in path.parts:
        raise ValueError('noncanonical-path')
    if os.name == 'nt':
        normalized = value.replace('/','\\')
        if normalized.startswith('\\') or ':' in normalized[2:]:
            raise ValueError('device-unc-ads-path')
        if any(p.endswith((' ','.')) for p in path.parts[1:]):
            raise ValueError('ambiguous-windows-path')
    for component in [path,*path.parents]:
        info = component.lstat()
        if stat.S_ISLNK(info.st_mode) or getattr(info,'st_file_attributes',0)&0x400:
            raise ValueError('reparse-path')
    info = path.stat()
    if not stat.S_ISREG(info.st_mode) or info.st_nlink != 1 or info.st_size>MAX_FILE:
        raise ValueError('not-bounded-single-link-file')
    return path.resolve(strict=True)


def deny(reason):
    return {'decision':'deny','reason':'ROP read-only gate: '+reason}


def read_arguments(args):
    # CLI versions can serialize the protobuf argument object as JSON text or
    # use lowerCamel/snake_case names. Recognize only these read-only fields.
    if isinstance(args,str):
        args=strict_json(args)
    if not isinstance(args,dict):
        raise ValueError('non-object-arguments')
    aliases={'AbsolutePath':'AbsolutePath','absolutePath':'AbsolutePath','absolute_path':'AbsolutePath',
             'StartLine':'StartLine','startLine':'StartLine','start_line':'StartLine',
             'EndLine':'EndLine','endLine':'EndLine','end_line':'EndLine',
             'IsSkillFile':'IsSkillFile','isSkillFile':'IsSkillFile','is_skill_file':'IsSkillFile'}
    out={}
    for key,value in args.items():
        # Observed in AGY 1.2.12's real hook arguments. These are inert display
        # labels, not paths, instructions to this gate, or permission overrides.
        if key in {'toolAction','toolSummary'}:
            if not isinstance(value,str) or len(value)>2048:
                raise ValueError('invalid-display-metadata')
            continue
        canonical=aliases.get(key)
        if canonical is None or canonical in out:
            raise ValueError('unknown-or-duplicate-argument')
        # Its protobuf map can carry each argument as serialized JSON, while
        # the CLI stream's tool_info exposes already-decoded values.
        if isinstance(value,str) and (value.startswith('"') or canonical!='AbsolutePath'):
            value=strict_json(value)
        out[canonical]=value
    return out


def evaluate(payload, policy):
    """Closed allowlist. No provider-controlled command is ever executed."""
    if not isinstance(payload,dict) or not isinstance(policy,dict):
        return deny('invalid envelope')
    if set(policy) != {'schema','workspace','files'} or policy['schema']!='rop-agy-readonly-v1':
        return deny('invalid policy')
    workspaces = payload.get('workspacePaths')
    if not isinstance(workspaces,list) or len(workspaces)!=1 or not isinstance(workspaces[0],str):
        return deny('workspace scope missing')
    if Path(workspaces[0]).resolve()!=Path(policy['workspace']).resolve():
        return deny('workspace scope differs')
    call=payload.get('toolCall')
    if not isinstance(call,dict) or set(call)!={'name','args'} or call['name']!='view_file':
        return deny('only view_file is allowed; no writes, commands, or delegates')
    args=read_arguments(call['args'])
    if 'AbsolutePath' not in args:
        return deny('unexpected read arguments')
    if 'IsSkillFile' in args and args['IsSkillFile'] is not False:
        return deny('skill expansion blocked')
    for key in ['StartLine','EndLine']:
        if key in args and (type(args[key]) is not int or args[key]<1 or args[key]>1000000):
            return deny('invalid line bounds')
    if args.get('EndLine',1000000)<args.get('StartLine',1):
        return deny('reversed line bounds')
    requested = safe_regular_file(args['AbsolutePath'])
    workspace = Path(policy['workspace']).resolve(strict=True)
    if not requested.is_relative_to(workspace/'inputs'):
        return deny('read outside evidence directory')
    files=policy['files']
    if not isinstance(files,list):
        return deny('invalid allowlist')
    matches=[item for item in files if isinstance(item,dict) and Path(item.get('path','')).resolve()==requested]
    if len(matches)!=1:
        return deny('file is not uniquely allowlisted')
    entry=matches[0]
    if set(entry)!={'path','bytes','sha256'} or type(entry['bytes']) is not int:
        return deny('invalid file identity')
    with requested.open('rb') as stream:
        before=os.fstat(stream.fileno())
        raw=stream.read(MAX_FILE+1)
        after=os.fstat(stream.fileno())
    if (before.st_dev,before.st_ino,before.st_size,before.st_mtime_ns)!=(after.st_dev,after.st_ino,after.st_size,after.st_mtime_ns):
        return deny('file changed while checking')
    if len(raw)!=entry['bytes'] or len(raw)>MAX_FILE or digest(raw)!=entry['sha256']:
        return deny('file identity changed')
    return {'decision':'allow','reason':'ROP read-only gate: pinned evidence file'}


def main():
    result=deny('guard unavailable')
    args=None
    tool_name='unknown'
    argument_shape={}
    try:
        parser=argparse.ArgumentParser()
        parser.add_argument('--policy',required=True)
        parser.add_argument('--policy-sha256',required=True)
        parser.add_argument('--audit',required=True)
        args=parser.parse_args()
        policy_bytes=Path(args.policy).read_bytes()
        if digest(policy_bytes)!=args.policy_sha256:
            raise ValueError('policy-changed')
        data=sys.stdin.buffer.read(MAX_PAYLOAD+1)
        if len(data)>MAX_PAYLOAD:
            raise ValueError('payload-too-large')
        payload=strict_json(data)
        name=payload.get('toolCall',{}).get('name') if isinstance(payload,dict) else None
        if isinstance(name,str) and name.isascii() and name.replace('_','').isalnum() and len(name)<=80:
            tool_name=name
        if tool_name=='view_file':
            read_args=payload['toolCall'].get('args')
            argument_shape={'type':type(read_args).__name__}
            if isinstance(read_args,str):
                read_args=strict_json(read_args)
            if isinstance(read_args,dict):
                # Names only, never values or content. Unknown names are counted.
                known={'AbsolutePath','absolutePath','absolute_path','StartLine','startLine','start_line',
                       'EndLine','endLine','end_line','IsSkillFile','isSkillFile','is_skill_file','toolAction','toolSummary'}
                argument_shape.update({'known_keys':sorted(k for k in read_args if k in known),
                                       'unknown_key_count':sum(k not in known for k in read_args)})
        result=evaluate(payload,strict_json(policy_bytes))
    except (Exception,SystemExit):
        result=deny('malformed input, changed policy, or read error')
    try:
        if args is None:
            raise ValueError('no audit path')
        # The trusted gate logs decisions, never tool arguments or file content.
        with Path(args.audit).open('a',encoding='utf-8',newline='\n') as stream:
            stream.write(json.dumps({'tool':tool_name,'argument_shape':argument_shape,**result},ensure_ascii=True)+'\n')
            stream.flush()
            os.fsync(stream.fileno())
    except Exception:
        result=deny('audit unavailable')
    print(json.dumps(result,ensure_ascii=True),flush=True)
    return 0  # AGY consumes an explicit deny, not an ambiguous hook error exit.


if __name__=='__main__':
    raise SystemExit(main())
