import subprocess, os, json, time, sys
with open('probe-result.json','w') as out,open('probe-run.log','w') as err:
 t=time.monotonic()
 p=subprocess.Popen(['./launch-offline.sh', *sys.argv[1:]],stdout=out,stderr=err)
 _,status,ru=os.wait4(p.pid,0); p.returncode=os.waitstatus_to_exitcode(status)
 d=dict(returncode=p.returncode,elapsed_s=time.monotonic()-t,launcher_rss_kib=ru.ru_maxrss)
 print(d)
 open('resources.json','w').write(json.dumps(d)+'\n')
 exit(p.returncode)
