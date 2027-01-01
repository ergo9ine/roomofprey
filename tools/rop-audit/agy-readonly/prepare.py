"""Stage a separate evidence workspace and pinned read-only AGY hook. No launch."""
import argparse
import base64
from contextlib import ExitStack
import hashlib
import json
import os
from pathlib import Path
import shutil
import shlex
import sys
import tempfile
import uuid

from guard import MAX_FILE, safe_regular_file


def digest(raw):
    return hashlib.sha256(raw).hexdigest()


def write_new(path,raw):
    with path.open('xb') as stream:
        stream.write(raw)


def json_bytes(value):
    return (json.dumps(value,ensure_ascii=False,indent=2)+'\n').encode('utf-8')


def quoted(value):
    # Used only inside the explicitly selected PowerShell encoded script.
    return "'"+str(value).replace("'","''")+"'"


def hook_command(python, guard, policy, policy_sha, audit):
    if os.name!='nt':
        return ' '.join(['exec', shlex.quote(str(python)), '-I', '-B', shlex.quote(str(guard)), '--policy', shlex.quote(str(policy)), '--policy-sha256', shlex.quote(str(policy_sha)), '--audit', shlex.quote(str(audit))])
    ps=Path(os.environ['SystemRoot'])/'System32/WindowsPowerShell/v1.0/powershell.exe'
    if not ps.is_file() or any(c in str(ps) for c in ' &|<>^()%!"'):
        raise ValueError('trusted no-space Windows PowerShell path required')
    script="[Console]::InputEncoding=[Text.UTF8Encoding]::new($false);[Console]::OutputEncoding=[Text.UTF8Encoding]::new($false);$OutputEncoding=[Text.UTF8Encoding]::new($false); & "+quoted(python)+' -I -B '+quoted(guard)+' --policy '+quoted(policy)+' --policy-sha256 '+policy_sha+' --audit '+quoted(audit)+'; exit $LASTEXITCODE'
    encoded=base64.b64encode(script.encode('utf-16le')).decode('ascii')
    return str(ps)+' -NoProfile -NonInteractive -EncodedCommand '+encoded


def prepare(sources, parent=None):
    originals=[]
    for value in sources:
        source=safe_regular_file(str(Path(value).resolve(strict=True)))
        raw=source.read_bytes()
        if len(raw)>MAX_FILE:
            raise ValueError('stage bounded evidence shards, not whole large recordings')
        originals.append((source,raw))
    if not originals:
        raise ValueError('at least one evidence file is required')
    if len({p.name.casefold() for p,_ in originals})!=len(originals):
        raise ValueError('duplicate input basenames')
    with ExitStack() as rollback:
        base=Path(tempfile.mkdtemp(prefix='rop-agy-readonly-',dir=parent)).resolve()
        rollback.callback(shutil.rmtree,base,ignore_errors=True)
        workspace=base/'workspace'
        (workspace/'inputs').mkdir(parents=True)
        (workspace/'.agents').mkdir()
        policy={'schema':'rop-agy-readonly-v1','workspace':str(workspace),'files':[]}
        source_records=[]
        for source,raw in originals:
            dest=workspace/'inputs'/source.name
            write_new(dest,raw)
            identity={'path':str(dest),'bytes':len(raw),'sha256':digest(raw)}
            policy['files'].append(identity)
            source_records.append({'original':str(source),**identity})
        guard=base/'guard.py'
        write_new(guard,Path(__file__).with_name('guard.py').read_bytes())
        policy_path=base/'policy.json'
        policy_raw=json_bytes(policy)
        write_new(policy_path,policy_raw)
        audit=base/'decisions.jsonl'
        # Trusted Python is isolated from PYTHONPATH, user site, and workspace imports.
        command=hook_command(sys.executable,guard,policy_path,digest(policy_raw),audit)
        hook={'rop-evidence-readonly':{'enabled':True,'PreToolUse':[{'matcher':'*','hooks':[{'type':'command','command':command,'timeout':10}]}]}}
        hook_path=workspace/'.agents/hooks.json'
        write_new(hook_path,json_bytes(hook))
        package={'schema':'rop-agy-readonly-package-v1','id':str(uuid.uuid4()),'base':str(base),
                 'workspace':str(workspace),'sources':source_records,'policy':str(policy_path),'policy_sha256':digest(policy_raw),
                 'guard':str(guard),'guard_sha256':digest(guard.read_bytes()),
                 'hook':str(hook_path),'hook_sha256':digest(hook_path.read_bytes()),'audit':str(audit),
                 'python':sys.executable,'model_runs':0,'live_enforcement':'NOT_YET_TESTED',
                 'boundary':'AGY tool hook only, not OS process confinement; CLI runtime can write its own logs',
                 'launch_requirement':'AGY workspace and cwd must equal only the staged workspace; no original project add-dir'}
        write_new(base/'package.json',json_bytes(package))
        rollback.pop_all()
        return package


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--input',action='append',required=True)
    args=parser.parse_args()
    print(json.dumps(prepare(args.input),ensure_ascii=False))


if __name__=='__main__':
    main()
