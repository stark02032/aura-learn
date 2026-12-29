"""Install the fixed-address, per-user Aura Learn service on macOS."""
from pathlib import Path
import os, plistlib, shutil, subprocess, sys, time, urllib.request, json

root=Path(__file__).resolve().parent
home=Path.home()
label='local.auralearn.studio'
domain=f'gui/{os.getuid()}'
service=f'{domain}/{label}'
base=home/'Library/Application Support/Aura Learn'
plist=home/'Library/LaunchAgents'/(label+'.plist')
node=shutil.which('node')
if not node: sys.exit('Node is required')
os.umask(0o077)
def run(*args):
    subprocess.run(args,check=True)
def ready():
    try:
        with urllib.request.urlopen('http://127.0.0.1:3971/health',timeout=1) as res:
            return json.load(res)==dict(app='aura-learn',port=3971)
    except Exception:
        return False
loaded=subprocess.run(['launchctl','print',service],capture_output=True).returncode==0
if '--stop' in sys.argv:
    if loaded:run('launchctl','bootout',service)
    if plist.exists():plist.rename(base/'disabled.plist')
    sys.exit(0)
run(node,str(root/'build.mjs'))
run(node,'--check',str(root/'server.mjs'))
base.mkdir(mode=0o700,parents=True,exist_ok=True)
plist.parent.mkdir(parents=True,exist_ok=True)
for name in ['server.mjs','pairing.mjs','media.mjs','media.py','acp.mjs','.media','public','node_modules/jose','node_modules/jszip/dist/jszip.min.js','node_modules/katex/dist','node_modules/lucide/dist/umd/lucide.min.js','node_modules/pdfjs-dist/build/pdf.mjs','node_modules/pdfjs-dist/build/pdf.worker.mjs']:
    src,dest=root/name,base/name
    if name == ".media" and not src.is_dir():continue
    dest.parent.mkdir(parents=True,exist_ok=True)
    if src.is_dir():shutil.copytree(src,dest,dirs_exist_ok=True)
    else:shutil.copy2(src,dest)
plist.write_bytes(plistlib.dumps(dict(Label=label,EnvironmentVariables={"AURA_PYTHON":sys.executable},ProgramArguments=[node,str(base/'server.mjs')],WorkingDirectory=str(base),RunAtLoad=True,KeepAlive=True,ThrottleInterval=5,ProcessType='Background',StandardErrorPath=str(base/'startup.log'))))
if loaded:
    run('launchctl','kickstart','-k',service)
else:
    run('launchctl','bootstrap',domain,str(plist))
for _ in range(40):
    if ready():
        print('Aura Learn ready at http://127.0.0.1:3971/')
        break
    time.sleep(.25)
else:sys.exit('Startup failed. See the Aura Learn startup log.')
