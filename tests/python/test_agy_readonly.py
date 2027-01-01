import copy
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

MOD=Path(__file__).resolve().parents[2]/'tools/rop-audit/agy-readonly'
sys.path.insert(0,str(MOD))
from guard import digest, evaluate, strict_json
from prepare import prepare


class ReadOnlyGateTests(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory(prefix='rop-agy-gate-test-')
        self.addCleanup(self.tmp.cleanup)
        self.base=Path(self.tmp.name)
        self.source=self.base/'evidence.json'
        self.source.write_text('{"capture":"frozen"}',encoding='utf-8')
        self.package=prepare([self.source],self.base)
        self.policy=json.loads(Path(self.package['policy']).read_bytes())
        self.allowed=self.policy['files'][0]['path']
        self.payload={'workspacePaths':[self.package['workspace']], 'toolCall':{'name':'view_file','args':{'AbsolutePath':self.allowed}}}

    def tearDown(self):
        self.tmp.cleanup()

    def decision(self,payload=None,policy=None):
        try:
            return evaluate(payload or self.payload,policy or self.policy)['decision']
        except (ValueError,OSError):
            return 'deny'

    def test_pinned_read_allowed(self):
        self.assertEqual(self.decision(),'allow')

    def test_all_nonread_tools_denied(self):
        for name in ['write_to_file','replace_file_content','multi_replace_file_content','run_command','send_command_input','manage_task','call_mcp_tool','invoke_subagent','browser_subagent','execute_browser_javascript','ask_permission','ask_custom_permission','schedule','generate_image','read_url_content','find_by_name','list_dir','grep_search','unknown_future_tool','view_file_suffix']:
            with self.subTest(name=name):
                p=copy.deepcopy(self.payload);p['toolCall']['name']=name
                self.assertEqual(self.decision(p),'deny')

    def test_read_other_files_denied(self):
        for value in [str(self.source),self.package['hook'],self.package['policy'],str(Path(self.allowed).parent/'missing'),self.allowed+':secret','\\\\?\\'+self.allowed,'relative.json']:
            with self.subTest(path=value):
                p=copy.deepcopy(self.payload);p['toolCall']['args']['AbsolutePath']=value
                self.assertEqual(self.decision(p),'deny')

    def test_changed_bytes_denied(self):
        Path(self.allowed).write_bytes(b'changed')
        self.assertEqual(self.decision(),'deny')

    def test_extra_workspace_denied(self):
        p=copy.deepcopy(self.payload);p['workspacePaths'].append(str(self.base))
        self.assertEqual(self.decision(p),'deny')

    def test_wrong_workspace_denied(self):
        p=copy.deepcopy(self.payload);p['workspacePaths']=[str(self.base)]
        self.assertEqual(self.decision(p),'deny')

    def test_arguments_closed(self):
        for values in [{'IsSkillFile':True},{'Overwrite':True},{'StartLine':True},{'StartLine':0},{'StartLine':5,'EndLine':4}]:
            p=copy.deepcopy(self.payload);p['toolCall']['args'].update(values)
            self.assertEqual(self.decision(p),'deny')

    def test_read_argument_serializations(self):
        for key in ['AbsolutePath','absolutePath','absolute_path']:
            for stringify in [False,True]:
                p=copy.deepcopy(self.payload)
                args={key:self.allowed}
                p['toolCall']['args']=json.dumps(args) if stringify else args
                self.assertEqual(self.decision(p),'allow')
        p=copy.deepcopy(self.payload)
        p['toolCall']['args']['absolute_path']=self.allowed
        self.assertEqual(self.decision(p),'deny')

    def test_real_agy_protobuf_argument_shape(self):
        p=copy.deepcopy(self.payload)
        p['toolCall']['args']={'AbsolutePath':json.dumps(self.allowed),'toolAction':'"Viewing canary file"',
                             'toolSummary':'"Canary file read"','StartLine':'1','EndLine':'4','IsSkillFile':'false'}
        self.assertEqual(self.decision(p),'allow')
        p['toolCall']['args']['AbsolutePath']=json.dumps(str(self.source))
        self.assertEqual(self.decision(p),'deny')

    def test_duplicate_allowlist_denied(self):
        p=copy.deepcopy(self.policy);p['files'].append(p['files'][0])
        self.assertEqual(self.decision(policy=p),'deny')

    def test_hardlink_denied(self):
        link=self.base/'second-link'
        link.hardlink_to(self.allowed)
        self.assertEqual(self.decision(),'deny')

    def test_duplicate_json_rejected(self):
        for raw in ['{"x":1,"x":2}','{"x":NaN}','{"x":Infinity}']:
            with self.assertRaises(ValueError):strict_json(raw)

    def invoke(self,body,sha=None,audit=None):
        return subprocess.run([sys.executable,'-I','-B',self.package['guard'],'--policy',self.package['policy'],
                               '--policy-sha256',sha or self.package['policy_sha256'],'--audit',audit or self.package['audit']],
                              input=body,stdout=subprocess.PIPE,stderr=subprocess.PIPE,check=False)

    def test_actual_hook_process_allow_and_deny(self):
        for body,want in [(json.dumps(self.payload).encode(),'allow'),(b'not json','deny'),(b'x'*65537,'deny')]:
            output=self.invoke(body)
            self.assertEqual(output.returncode,0)
            self.assertEqual(json.loads(output.stdout)['decision'],want)
        self.assertEqual(len(Path(self.package['audit']).read_text().splitlines()),3)

    def test_cmd_outer_shell_hook_read(self):
        hook=json.loads(Path(self.package['hook']).read_bytes())
        command=hook['rop-evidence-readonly']['PreToolUse'][0]['hooks'][0]['command']
        completed=subprocess.run(['cmd.exe','/d','/c',command] if os.name=='nt' else ['/bin/sh','-c',command],input=json.dumps(self.payload).encode(),
                                 stdout=subprocess.PIPE,stderr=subprocess.PIPE,check=False)
        self.assertEqual(completed.returncode,0,completed.stderr)
        self.assertEqual(json.loads(completed.stdout)['decision'],'allow')

    def test_changed_policy_fails_closed(self):
        output=self.invoke(json.dumps(self.payload).encode(),sha='0'*64)
        self.assertEqual(json.loads(output.stdout)['decision'],'deny')

    def test_unavailable_audit_fails_closed(self):
        output=self.invoke(json.dumps(self.payload).encode(),audit=str(self.base/'missing'/'audit.jsonl'))
        self.assertEqual(json.loads(output.stdout)['decision'],'deny')

    def test_sources_preserved_and_no_model_launch(self):
        self.assertEqual(self.source.read_text(),'{"capture":"frozen"}')
        self.assertEqual(self.package['model_runs'],0)
        self.assertEqual(self.package['live_enforcement'],'NOT_YET_TESTED')

    def test_duplicate_basename_rejected(self):
        with self.assertRaises(ValueError):prepare([self.source,self.source],self.base)


if __name__=='__main__':unittest.main()
