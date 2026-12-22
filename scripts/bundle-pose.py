import concurrent.futures, json, pathlib, urllib.request
base='https://storage.googleapis.com/tfjs-models/savedmodel/posenet/mobilenet/float/075/'
dest=pathlib.Path('public/models/posenet')
def get(name):
    data=urllib.request.urlopen(base+name,timeout=45).read()
    (dest/name).write_bytes(data)
    print(name,len(data),flush=True)
get('model-stride16.json')
model=json.loads((dest/'model-stride16.json').read_text())
names=[n for group in model['weightsManifest'] for n in group['paths']]
with concurrent.futures.ThreadPoolExecutor(max_workers=5) as pool: list(pool.map(get,names))
